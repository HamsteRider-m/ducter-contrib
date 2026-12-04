package views

import (
	"fmt"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/mock"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The Isles stage (D81) in every scene of the scripted demo, at 1280 and
// 900 wide, zh and en: the words in the scene never overlap.
//
//	DUCTER_SHOTS=1 go test ./internal/views -run Isles   # writes isles-*.png
func TestIslesScenes(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, size := range [][2]int{{1280, 800}, {900, 800}} {
			t.Run(fmt.Sprintf("%s-%d", lang, size[0]), func(t *testing.T) {
				h := openDevices(t, lang, false)
				h.tt.SetSize(size[0], size[1])
				for _, scene := range mock.Scenes {
					h.scene(scene)
					checkLabels(t, scene, h.app.devState().labels)
					h.shotAs(fmt.Sprintf("isles-%s-%d-%s", lang, size[0], scene))
				}
				// Six devices arriving in another order: every spot filled afresh.
				h.app.devState().slotOf = nil
				h.scene("one")
				h.scene("six")
				checkLabels(t, "six-fresh", h.app.devState().labels)
			})
		}
	}
}

// scene sets a demo scene and waits until the app has all of it: the hub
// sends the scene's connections last, so once that frame is applied the
// scene is whole. Then the layout settles: the scene's words are measured
// a frame late, so they are read only after frames with nothing new.
func (h *harness) scene(name string) {
	h.t.Helper()
	n := h.got["connections"]
	if !h.hub.Scene(name) {
		h.t.Fatalf("no scene %s", name)
	}
	h.until("scene "+name, func() bool { return h.got["connections"] > n })
	h.settle(400 * time.Millisecond)
}

// checkLabels fails when two words in the scene overlap.
func checkLabels(t *testing.T, scene string, labels map[string]ui.Rect) {
	t.Helper()
	keys := make([]string, 0, len(labels))
	for k := range labels {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for i, a := range keys {
		for _, b := range keys[i+1:] {
			// An island's name and line sit inside its own tag.
			if strings.SplitN(a, ":", 2)[1] == strings.SplitN(b, ":", 2)[1] {
				continue
			}
			ra, rb := labels[a], labels[b]
			if ra.W == 0 || rb.W == 0 {
				continue
			}
			if ra.X < rb.X+rb.W-1 && rb.X < ra.X+ra.W-1 && ra.Y < rb.Y+rb.H-1 && rb.Y < ra.Y+ra.H-1 {
				t.Errorf("%s: %s %v overlaps %s %v", scene, a, ra, b, rb)
			}
		}
	}
}

// Working: parcels cross cloud-1's bridge and its line says so; the
// account lifts every island it's signed in on, with the shared line.
func TestIslesWorkingAndAccount(t *testing.T) {
	h := openDevices(t, i18n.ZH, false)
	L := h.app.L
	h.hub.Scene("cloud-working")
	h.until("cloud", func() bool { return h.app.S.Device("cloud1") != nil && h.app.runningOn(h.app.S.Device("cloud1")) == 1 })
	h.settle(200 * time.Millisecond)
	if !hasText(h.tt, L.T("list.state.tasks.one")) || !hasText(h.tt, L.T("isles.working.one")) {
		t.Fatalf("no working line: %q", h.tt.Texts())
	}
	h.click(spoken(L, "Claude Code", h.app.deviceNameIn(h.app.homeDevice())))
	h.settle(400 * time.Millisecond)
	if h.app.devState().lit != "claude-code" {
		t.Fatal("not lit")
	}
	lift := h.app.liftOf(h.app.isles(), h.tt.Now(), true, nil)
	if lift["dev:local"] == 0 || lift["dev:cloud1"] == 0 {
		t.Fatalf("not lifted: %v", lift)
	}
	h.shotAs("isles-zh-account-lit")
}

// Pairing happens in the scene: the code is on a sign, and a device that
// joins rises on its own island.
func TestIslesPairingInScene(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		t.Run(string(lang), func(t *testing.T) {
			h := openDevices(t, lang, true)
			L := h.app.L
			h.hub.Scene("phone")
			h.hub.AnywhereStage("on") // a code is only shown with an address that a phone can open (research/264)
			h.until("phone", func() bool { return h.app.S.Reach != nil && len(h.app.S.Reach.Clients) == 1 })
			h.settle(300 * time.Millisecond)
			// D358: 加一台设备 › 用它和 {name} 说话 puts the code's sign in the scene.
			h.click(L.T("add.row"))
			h.settle(300 * time.Millisecond)
			h.click(L.T("add.talk", h.app.S.PersonaName))
			h.until("code", func() bool { return h.app.S.PairCode != nil })
			h.settle(700 * time.Millisecond)
			if !hasText(h.tt, "K7QM-4XPA") || !hasText(h.tt, L.T("pair.waiting")) {
				t.Fatalf("no sign: %q", h.tt.Texts())
			}
			h.shotAs(fmt.Sprintf("isles-%s-pairing", lang))
			h.hub.Scene("joined")
			h.until("joined", func() bool { return h.app.devState().pair.joined == "dev:mini1" })
			h.settle(500 * time.Millisecond)
			h.shotAs(fmt.Sprintf("isles-%s-joining", lang))
			h.settle(1500 * time.Millisecond)
			if h.app.devState().pair.open || h.app.shownDevice().ID != "mini1" {
				t.Fatalf("joined device not chosen: %+v", h.app.devState().pair)
			}
			h.shotAs(fmt.Sprintf("isles-%s-joined", lang))
		})
	}
}

// A phone is an island too; choosing it says what it is for.
func TestIslesPhone(t *testing.T) {
	h := openDevices(t, i18n.EN, false)
	L := h.app.L
	h.hub.Scene("phone")
	h.until("phone", func() bool { return h.app.S.Reach != nil && len(h.app.S.Reach.Clients) == 1 })
	h.settle(200 * time.Millisecond)
	line, _ := h.app.clientWord(&h.app.S.Reach.Clients[0]) // D161: one word of state
	h.click(spoken(L, "iPhone", line))
	h.settle(200 * time.Millisecond)
	if h.app.devState().selClient != "c-iphone" || hasText(h.tt, L.T("devices.grid")) {
		t.Fatalf("phone card: %q", h.tt.Texts())
	}
	_ = protocol.AbilityWeb
}

// D263: an iPad and a Pixel Fold are drawn as a tablet and a foldable, in
// the list, on their islands and on their cards; an iPhone stays a phone.
//
//	DUCTER_SHOTS=1 go test ./internal/views -run IslesHandhelds
func TestIslesHandhelds(t *testing.T) {
	h := openDevices(t, i18n.EN, false)
	h.tt.SetSize(1280, 800)
	h.scene("handhelds")
	want := map[string]string{"c-iphone": "phone", "c-ipad": "tablet", "c-fold": "foldable"}
	for i := range h.app.S.Reach.Clients {
		cl := &h.app.S.Reach.Clients[i]
		if got := clientArt(cl); got != want[cl.ID] {
			t.Errorf("%s: art %q, want %q", cl.ID, got, want[cl.ID])
		}
	}
	isles := map[string]string{}
	for _, is := range h.app.isles() {
		isles[is.key] = is.art
	}
	for id, art := range want {
		if isles["cl:"+id] != art {
			t.Errorf("island %s: %q, want %q", id, isles["cl:"+id], art)
		}
	}
	// An iPad paired before D263 (no shape) is still a tablet by its name.
	if got := clientArt(&protocol.ReachClient{Name: "iPad · Safari", Platform: "ios"}); got != "tablet" {
		t.Errorf("legacy iPad: %q", got)
	}
	h.shotAs("handhelds-en-1280")
	for _, name := range []string{"iPad · Ducter", "Pixel Fold · Ducter"} {
		for i := range h.app.S.Reach.Clients {
			cl := &h.app.S.Reach.Clients[i]
			if cl.Name != name {
				continue
			}
			line, _ := h.app.clientWord(cl)
			h.click(spoken(h.app.L, name, line))
			h.settle(300 * time.Millisecond)
			h.shotAs("handhelds-en-card-" + cl.ID)
		}
	}
}
