package views

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (research/257 #4): while `ducter plugin dev` wears a local look, Settings › 插件 /
// Plugins says so in one quiet row above the looks with 停止 / Stop; the window wears the dev look
// like any look; the dev look is never a card nor a Look and sound row, and the Mac doesn't keep it
// for its next open.

// mossLook is a whole look (Pebble's token file with its own paper, ink and accent), read as data.
func mossLook(t *testing.T) *protocol.ThemeManifest {
	t.Helper()
	raw, err := os.ReadFile("../../../../packages/protocol/themes/pebble.json")
	if err != nil {
		t.Fatal(err)
	}
	var m protocol.ThemeManifest
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatal(err)
	}
	m.Name = protocol.ThemeName{En: "Moss", Zh: "苔绿"}
	l, d := &m.Tokens.Light, &m.Tokens.Dark
	l.Bg, l.Surface, l.SurfaceRaised, l.Ink, l.InkMuted, l.Accent, l.OnAccent, l.Line = "#F1F5EE", "#FFFFFF", "#F7FAF5", "#1F2A1C", "#55644F", "#3D7330", "#FFFFFF", "#D5E0CF"
	l.UserBubble, l.OnUserBubble = "#3D7330", "#FFFFFF"
	d.Bg, d.Surface, d.SurfaceRaised, d.Ink, d.InkMuted, d.Accent, d.OnAccent, d.Line = "#121812", "#1B231A", "#222B21", "#E6EEE2", "#A3B39C", "#86C46F", "#122010", "#2C3A2A"
	d.UserBubble, d.OnUserBubble = "#86C46F", "#122010"
	return &m
}

// wholeMidnight is themeFrame with a whole Midnight (the Look pane draws every tile colour).
func wholeMidnight(t *testing.T, active string) *protocol.ThemesFrame {
	f := themeFrame(active)
	m := mossLook(t)
	m.Name = f.Themes[0].Name
	m.Tokens.Light.Bg, m.Tokens.Light.Accent, m.Tokens.Dark.Bg, m.Tokens.Dark.Accent = "#EEF2F7", "#3F74C2", "#0E131B", "#7FB3FF"
	m.Tokens.Light.UserBubble, m.Tokens.Dark.UserBubble = "#3F74C2", "#7FB3FF"
	f.Themes[0].Theme = m
	return f
}

func devFrames(t *testing.T, was string) *protocol.ThemesFrame {
	f := wholeMidnight(t, was)
	moss := mossLook(t)
	for i := range f.Themes {
		f.Themes[i].Active = false
	}
	f.Themes = append(f.Themes, protocol.ThemeRow{ID: "dev:moss", Name: moss.Name, Version: "0.1.0", Consented: true, Active: true, Unreviewed: true, Dev: true, Theme: moss})
	f.Active = "dev:moss"
	f.Dev = &protocol.ThemeDevLook{ID: "dev:moss", Name: moss.Name, Dir: "/Users/me/looks/moss", Was: was}
	return f
}

func TestPluginsDevLineAndStop(t *testing.T) {
	for _, c := range []struct {
		lang        i18n.Lang
		title, note string
		stop        string
	}{
		{i18n.ZH, "正在试本地外观：苔绿", "每存一次就换上一次。停止后换回午夜。", "停止"},
		{i18n.EN, "Trying a local look: Moss", "Each save shows here. Stop goes back to Midnight.", "Stop"},
	} {
		app, sent := iaApp(t, c.lang)
		app.S.Themes = devFrames(t, "midnight")
		tt := renderPlugins(t, app, 1180, 900, false)
		for _, want := range []string{c.title, c.note} {
			if _, ok := tt.Find(want); !ok {
				t.Fatalf("%s: Plugins does not show %q", c.lang, want)
			}
		}
		// The window wears the dev look.
		if app.T.Bg != ui.Hex("#F1F5EE") {
			t.Fatalf("the dev look is not worn: bg=%v", app.T.Bg)
		}
		// Never a card: its name shows only in the line.
		if _, ok := tt.Find(app.pick(protocol.ThemeName{En: "Moss", Zh: "苔绿"})); ok {
			t.Fatalf("%s: the dev look has a card of its own", c.lang)
		}
		n := len(*sent)
		if err := tt.Click(c.stop); err != nil {
			t.Fatal(err)
		}
		got := false
		for _, f := range (*sent)[n:] {
			if r, ok := f.(protocol.ThemeDevStopReq); ok && r.T == "theme_dev_stop" {
				got = true
			}
		}
		if !got {
			t.Fatalf("%s: Stop sent %v", c.lang, (*sent)[n:])
		}
	}
}

func TestPluginsDevLookIsNotKeptNorListed(t *testing.T) {
	app, _ := iaApp(t, i18n.EN)
	app.S.Themes = wholeMidnight(t, "midnight")
	app.rememberTheme()
	kept := app.Local.LastTheme()
	if kept == nil || kept.ID != "midnight" {
		t.Fatalf("midnight was not kept: %+v", kept)
	}
	app.S.Themes = devFrames(t, "midnight")
	app.rememberTheme()
	if lt := app.Local.LastTheme(); lt == nil || lt.ID != "midnight" {
		t.Fatalf("the dev look was kept for the next open: %+v", lt)
	}
	tt := renderTab(t, app, TabLook)
	if _, ok := tt.Find("Moss"); ok {
		t.Fatalf("Look and sound lists the dev look as a row")
	}
	if _, ok := tt.Find("Midnight"); !ok {
		t.Fatalf("Look and sound lost Midnight")
	}
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/plugins-dev go test ./internal/views -run PluginsDevShots
func TestPluginsDevShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			app, _ := iaApp(t, lang)
			app.Local.SetAppearance(mode)
			app.S.Themes = devFrames(t, "midnight")
			app.openTab(TabPlugins)
			tt := ui.NewTesterWith(app.View, 1180, 760, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetScale(2)
			tt.SetDark(dark)
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			for i := 0; i < 5; i++ {
				tt.Frame()
				tt.Advance(300 * time.Millisecond)
			}
			shotTester(t, tt, fmt.Sprintf("mac-plugins-dev-1180-%s-%s", lang, mode))
		}
	}
}
