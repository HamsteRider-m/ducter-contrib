package views

import (
	"fmt"
	"image"
	"os"
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING: the conversation's summaries in the person's Nowledge Mem,
// opt-in. The web's twin: apps/web/test/mem-talk.test.tsx.

func memTalkPatches(sent *[]any) []protocol.SettingsPatch {
	var out []protocol.SettingsPatch
	for _, f := range *sent {
		if s, ok := f.(protocol.SettingsSet); ok {
			out = append(out, s.Patch)
		}
	}
	return out
}

// The switch in Settings › 记忆: off by default with its line; a tap turns
// it on (and off) and the partner's word says what happens to what's there.
func TestMemTalkRow(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent := memApp(t, lang, "on")
		L := app.L
		app.openTab(TabMemory)
		tt := ui.NewTesterWith(app.View, 1150, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		if !hasText(tt, L.T("memtalk.row")) || !hasText(tt, L.T("memtalk.row.line")) {
			t.Fatalf("%s: no row: %q", lang, tt.Texts())
		}
		if app.S.Settings.MemTalk {
			t.Fatalf("%s: on by default", lang)
		}
		*sent = nil
		clickRowSwitch(tt, L.T("memtalk.row"), L.T("memtalk.row.line"), func() bool { return len(memTalkPatches(sent)) > 0 })
		ps := memTalkPatches(sent)
		if len(ps) != 1 || ps[0].MemTalk == nil || !*ps[0].MemTalk {
			t.Fatalf("%s: the switch sent %#v", lang, ps)
		}
		if !hasText(tt, L.T("said.memtalk.on")) {
			t.Fatalf("%s: no word after turning it on: %q", lang, tt.Texts())
		}
		app.setMemTalk(false)
		app.say("memtalk", L.T("said.memtalk.off"))
		tt.Frame()
		if !hasText(tt, L.T("said.memtalk.off")) {
			t.Fatalf("%s: no word after turning it off: %q", lang, tt.Texts())
		}
	}
}

// The one offer: under the 想起了 line it waits under (Claude Code's, seq 7),
// never under the person's own (seq 4); 打开 sends memTalk and says where to
// turn it off; 不用了 sends the decline and the line goes.
func TestMemTalkOffer(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, sent := recallApp(t, lang)
		app.S.Settings.MemTalkOffer = 7
		tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		if !hasText(tt, L.T("memtalk.offer")) {
			t.Fatalf("%s: no offer: %q", lang, tt.Texts())
		}
		*sent = nil
		if err := tt.Click(spoken(L, L.T("memtalk.offer.go"), L.T("memtalk.row"))); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		ps := memTalkPatches(sent)
		if len(ps) != 1 || ps[0].MemTalk == nil || !*ps[0].MemTalk {
			t.Fatalf("%s: 打开 sent %#v", lang, ps)
		}
		if hasText(tt, L.T("memtalk.offer")) || !hasText(tt, L.T("memtalk.offer.done")) {
			t.Fatalf("%s: after 打开: %q", lang, tt.Texts())
		}

		app2, sent2 := recallApp(t, lang)
		app2.S.Settings.MemTalkOffer = 7
		tt2 := ui.NewTesterWith(app2.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt2.Frame()
		*sent2 = nil
		if err := tt2.Click(spoken(L, L.T("memtalk.offer.no"), L.T("memtalk.row"))); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt2.Frame()
		ps = memTalkPatches(sent2)
		if len(ps) != 1 || !ps[0].MemTalkDecline || ps[0].MemTalk != nil {
			t.Fatalf("%s: 不用了 sent %#v", lang, ps)
		}
		if hasText(tt2, L.T("memtalk.offer")) || hasText(tt2, L.T("memtalk.offer.done")) {
			t.Fatalf("%s: the offer stays after a no: %q", lang, tt2.Texts())
		}

		// Waiting under another line, or none waiting: nothing here.
		app3, _ := recallApp(t, lang)
		app3.S.Settings.MemTalkOffer = 4
		tt3 := ui.NewTesterWith(app3.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt3.Frame()
		if n := countText(tt3, L.T("memtalk.offer")); n != 1 {
			t.Fatalf("%s: the offer shows %d times", lang, n)
		}
		app3.S.Settings.MemTalkOffer = 0
		tt3.Frame()
		if hasText(tt3, L.T("memtalk.offer")) {
			t.Fatalf("%s: an offer with none waiting", lang)
		}
	}
}

// clickRowSwitch taps the switch at a settings row's trailing edge: the
// row's title is its label too, and Find returns the title first.
func clickRowSwitch(tt *ui.Tester, title, line string, done func() bool) {
	a, _ := tt.Find(title)
	b, ok := tt.Find(line)
	if !ok {
		b = a
	}
	y := (a.Y + b.Y + b.H) / 2
	for x := float32(1140); x > a.X+a.W && !done(); x -= 8 {
		tt.ClickAt(x, y)
		tt.Frame()
	}
}

// Shots: DUCTER_MEMTALK_SHOTS=<dir> go test ./internal/views -run TestMemTalkShots
func TestMemTalkShots(t *testing.T) {
	dir := os.Getenv("DUCTER_MEMTALK_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_MEMTALK_SHOTS not set")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, mode := range []string{"light", "dark"} {
			// The Memory pane, the switch off and on.
			for _, on := range []bool{false, true} {
				app, _ := memApp(t, lang, "on")
				L := app.L
				app.S.Settings.MemTalk = on
				app.Local.SetAppearance(mode)
				app.openTab(TabMemory)
				tt := ui.NewTesterWith(app.View, 1150, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.Frame()
				tt.Frame()
				state := map[bool]string{false: "off", true: "on"}[on]
				if on {
					app.say("memtalk", L.T("said.memtalk.on"))
					tt.Frame()
				}
				img := tt.Image()
				r, ok := tt.Find(L.T("memtalk.row"))
				if !ok {
					t.Fatalf("%s: no row", lang)
				}
				y0 := max(0, int((r.Y-260)*2))
				d596Write(t, dir, fmt.Sprintf("mac-memory-%s-1150-%s-%s-2x", state, lang, mode), img.SubImage(image.Rect(0, y0, 1150*2, min(img.Bounds().Max.Y, int((r.Y+420)*2)))))
				d596Write(t, dir, fmt.Sprintf("mac-memory-%s-1150-%s-%s-crop-2x", state, lang, mode), img.SubImage(image.Rect(int((r.X-40)*2), int((r.Y-24)*2), min(img.Bounds().Max.X, int((r.X+r.W+460)*2)), int((r.Y+120)*2))))
			}
			// The offer under the 想起了 line, then after 打开.
			for _, st := range []string{"offer", "done"} {
				app, _ := recallApp(t, lang)
				L := app.L
				app.S.Settings.MemTalkOffer = 7
				app.Local.SetAppearance(mode)
				tt := ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.Frame()
				if st == "done" {
					app.memTalkJustOn = 7
					app.setMemTalk(true)
					tt.Frame()
				}
				img := tt.Image()
				d596Write(t, dir, fmt.Sprintf("mac-conv-%s-1150-%s-%s-2x", st, lang, mode), img)
				want := L.T("memtalk.offer")
				if st == "done" {
					want = L.T("memtalk.offer.done")
				}
				r, ok := tt.Find(want)
				if !ok {
					t.Fatalf("%s %s: no %q in %q", lang, st, want, tt.Texts())
				}
				d596Write(t, dir, fmt.Sprintf("mac-conv-%s-1150-%s-%s-crop-2x", st, lang, mode), img.SubImage(image.Rect(int((r.X-80)*2), max(0, int((r.Y-150)*2)), min(img.Bounds().Max.X, int((r.X+760)*2)), min(img.Bounds().Max.Y, int((r.Y+r.H+80)*2)))))
			}
		}
	}
}
