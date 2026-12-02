package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// settings-pass-151 (D-PENDING): Where it runs says each computer in the glossary's device states,
// in the word and ink its row in Your devices says, never 待命; Look and sound shows each look as
// its own window in miniature, the one in use ringed, the same drawing Plugins' cards use.

// fourComputers is the home, a worker awake, one asleep and one out of reach.
func fourComputers() []protocol.DeviceView {
	return []protocol.DeviceView{
		{ID: "home", Name: "Hetzner Server", Kind: "server", Home: true, State: protocol.DeviceAwake},
		{ID: "w1", Name: "Macbook Pro M3", Kind: "laptop", State: protocol.DeviceAwake, Harnesses: []protocol.DeviceHarness{{Harness: "codex", Installed: true}}},
		{ID: "w2", Name: "MacBook Air", Kind: "laptop", State: protocol.DeviceAsleep, Harnesses: []protocol.DeviceHarness{{Harness: "codex", Installed: true}}},
		{ID: "w3", Name: "haswell", Kind: "desktop", State: protocol.DeviceUnreachable, LastSeen: "2026-12-02T08:00:00Z", Harnesses: []protocol.DeviceHarness{{Harness: "claude-code", Installed: true}}},
	}
}

func TestWhereItRunsSaysEachComputerAsYourDevices(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		app.S.Devices = fourComputers()
		tt := renderTab(t, app, TabRun)
		texts := strings.Join(tt.Texts(), "\n")
		for _, gone := range []string{"待命", "Ready", "这会儿连不上", "Out of reach now"} {
			if strings.Contains(texts, gone) {
				t.Errorf("%s: Where it runs still says %q", lang, gone)
			}
		}
		// Each worker's state is its Your devices row's word, and the role stays the role.
		for i := 1; i < 4; i++ {
			dv := &app.S.Devices[i]
			word, _ := app.listWord(dv)
			if !hasText(tt, word) {
				t.Errorf("%s: %s's card does not say %q (its row in Your devices): %q", lang, dv.Name, word, tt.Texts())
			}
		}
		if got := app.L.T("list.state.ready"); got != map[i18n.Lang]string{i18n.ZH: "醒着", i18n.EN: "Awake"}[lang] {
			t.Errorf("%s: a free computer is %q, not the glossary's awake", lang, got)
		}
		does := 0
		for _, s := range tt.Texts() {
			if s == app.L.T("home.role.worker") {
				does++
			}
		}
		if does != 3 {
			t.Errorf("%s: %d of three workers keep their role line (asleep and out of reach too)", lang, does)
		}
	}
}

func TestLookTilesRingTheLookInUse(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.S.Themes = midnightFrame(t, "midnight")
	tt := renderLook(t, app, "light")
	if !lookTileSays(tt, "午夜", true) || !lookTileSays(tt, "换回 Pebble", false) {
		t.Fatalf("the tiles are not Midnight chosen beside Pebble as the way back")
	}
	// The ring says it; no word or check beside it on Look.
	if hasText(tt, "正在用") {
		t.Fatalf("Look says 正在用 beside the ring")
	}
	if err := tt.Click("Pebble"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	found := false
	for _, f := range *sent {
		if r, ok := f.(protocol.ThemeSetReq); ok && r.ID == "pebble" {
			found = true
		}
	}
	if !found {
		t.Fatalf("Pebble's tile sent no theme_set pebble: %v", *sent)
	}
	// A look not agreed to yet opens its consent card under the tiles, and wears nothing.
	app2, sent2 := iaApp(t, i18n.ZH)
	fr := midnightFrame(t, "pebble")
	fr.Themes[0].Consented = false
	app2.S.Themes = fr
	tt2 := renderLook(t, app2, "light")
	if err := tt2.Click("午夜"); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 3; i++ {
		tt2.Frame()
	}
	if !hasText(tt2, app2.L.T("theme.consent.look")) {
		t.Fatalf("an unconsented look's tile opened no consent card: %q", tt2.Texts())
	}
	for _, f := range *sent2 {
		if _, ok := f.(protocol.ThemeSetReq); ok {
			t.Fatalf("an unconsented look was worn before its consent")
		}
	}
	// A broken look says why under its name and wears nothing.
	app3, sent3 := iaApp(t, i18n.EN)
	fr3 := midnightFrame(t, "pebble")
	fr3.Themes[0].Problem = "broken"
	app3.S.Themes = fr3
	tt3 := renderLook(t, app3, "dark")
	if !hasText(tt3, app3.L.T("theme.broken")) {
		t.Fatalf("a broken look does not say why: %q", tt3.Texts())
	}
	_ = tt3.Click("Midnight")
	tt3.Frame()
	for _, f := range *sent3 {
		if _, ok := f.(protocol.ThemeSetReq); ok {
			t.Fatalf("a broken look was worn")
		}
	}
}

// TestSettingsPass151StateShots draws both panes over the fixtures above (four computers in their
// states; Pebble beside Midnight, then Pebble alone), 1000 and 1400, zh and en, light and dark, 2x,
// with a 2x crop of each changed area. Only with DUCTER_SHOTS_DIR set.
func TestSettingsPass151StateShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS_DIR") == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	dir := shotsDir(t)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1000, 1400} {
				for _, stage := range []string{"run-states", "look-two", "look-broken"} {
					app, _ := iaApp(t, lang)
					app.S.Devices = fourComputers()
					tab := TabRun
					switch stage {
					case "look-two":
						app.S.Themes = midnightFrame(t, "midnight")
						tab = TabLook
					case "look-broken":
						fr := midnightFrame(t, "pebble")
						fr.Themes[0].Problem = "needs_newer"
						app.S.Themes = fr
						tab = TabLook
					}
					paper := map[bool]string{false: "light", true: "dark"}[dark]
					app.Local.SetAppearance(paper)
					app.openTab(tab)
					tt := ui.NewTesterWith(app.View, w, 1100, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetDark(dark)
					tt.SetScale(2)
					for i := 0; i < 6; i++ {
						tt.Frame()
						tt.Advance(200 * time.Millisecond)
					}
					name := fmt.Sprintf("mac-%d-%s-%s-%s", w, lang, paper, stage)
					f, err := os.Create(filepath.Join(dir, name+".png"))
					if err != nil {
						t.Fatal(err)
					}
					if err := png.Encode(f, tt.Image()); err != nil {
						t.Fatal(err)
					}
					f.Close()
					anchor := "haswell"
					if tab == TabLook {
						anchor = "Pebble"
					}
					if r, ok := tt.Find(anchor); ok {
						d539Crop(t, tt, w, image.Rect(267+16, int(r.Y)-180, w-16, int(r.Y)+120), name+"-crop@2x")
					}
				}
			}
		}
	}
}
