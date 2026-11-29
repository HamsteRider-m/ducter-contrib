package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D690 (#280, #276): the updates rows (the home, a Windows worker, a Mac app worker that
// can be asked from here, and one that can't) and New tasks start with a Windows worker selected,
// zh and en, light and dark, 1180 and 390, 2x crops only (each under 4096 px).
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/workers go test ./internal/views -run TestWorkersShots
func TestWorkersShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	at := time.Now().Add(-3 * time.Hour).UTC().Format(time.RFC3339)
	behind := func(id, name, platform, how string, home bool, fromHere bool) protocol.DeviceView {
		return protocol.DeviceView{
			ID: id, Name: name, Kind: "laptop", Platform: platform, Home: home, State: protocol.DeviceAwake, Version: "0.1.108",
			Harnesses: []protocol.DeviceHarness{{Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true}, {Harness: "codex", Installed: true, LoggedIn: true, CanBePartner: true}},
			Update:    &protocol.DeviceUpdate{Current: "0.1.108", Latest: "0.1.109", Available: true, How: how, CheckedAt: at, FromHere: fromHere},
		}
	}
	home := protocol.DeviceView{ID: "local", Name: "hel", Kind: "server", Home: true, State: protocol.DeviceAwake, Version: "0.1.109",
		Harnesses: []protocol.DeviceHarness{{Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true}, {Harness: "codex", Installed: true, LoggedIn: true, CanBePartner: true}},
		Update:    &protocol.DeviceUpdate{Current: "0.1.109", Latest: "0.1.109", How: "self", CheckedAt: at}}
	win := behind("dev_win", "Win Worker", "win32-x64", "self", false, false)
	win.Harnesses = []protocol.DeviceHarness{
		{Harness: "claude-code", Installed: false, LoggedIn: false},
		{Harness: "codex", Installed: true, LoggedIn: true, CanBePartner: true},
		{Harness: "pi", Installed: true, LoggedIn: true},
	}
	devices := []protocol.DeviceView{
		home,
		win,
		behind("dev_mac", "MacBook", "darwin-arm64", "app", false, true),
		behind("dev_macair", "MacBook Air", "darwin-arm64", "app", false, false),
		behind("dev_oldwin", "Old Win", "win32-x64", "source", false, false),
	}
	appFor := func(lang i18n.Lang, where string) *App {
		t.Helper()
		app, _ := iaApp(t, lang)
		f := settingsFrame()
		f.Settings.Quiet = &protocol.QuietHours{Start: "23:00", End: "08:00"}
		f.Settings.AutoUpdate = true
		if where != "" {
			f.Settings.NewTasks = &protocol.NewTasks{Where: where}
		}
		app.Receive(f)
		app.Receive(protocol.ServerFrame{T: "devices", Devices: devices})
		return app
	}
	crop := func(tt *ui.Tester, name string, y0, h int) {
		t.Helper()
		img := tt.Image()
		b := img.Bounds()
		top := y0 * 2
		if top < 0 {
			top = 0
		}
		bottom := top + h*2
		if bottom > b.Dy() {
			bottom = b.Dy()
		}
		if bottom-top > 4096 {
			bottom = top + 4096
		}
		sub := img.SubImage(image.Rect(0, top, b.Dx(), bottom))
		f, err := os.Create(filepath.Join(shotsDir(t), name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		_ = png.Encode(f, sub)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, width := range []int{1180} {
			for _, dark := range []bool{false, true} {
				mode := "light"
				if dark {
					mode = "dark"
				}
				tag := fmt.Sprintf("%d-%s-%s", width, lang, mode)
				settle := func(tt *ui.Tester) {
					for i := 0; i < 5; i++ {
						tt.Frame()
						tt.Advance(200 * time.Millisecond)
					}
				}
				// The versions card: the home's row, a Windows worker (更新), a Mac app asked from
				// here (更新), a Mac app that can't (why + the installer line), an old Windows worker
				// (why + the PowerShell line), and the night switch naming its coverage.
				app := appFor(lang, "")
				app.openTab(TabAbout)
				tt := ui.NewTesterWith(app.View, width, 2200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetDark(dark)
				settle(tt)
				y := 0
				if r, ok := tt.Find(app.L.T("settings.versions.title")); ok {
					y = int(r.Y) - 12
				}
				crop(tt, "updates-rows-"+tag, y, 760)
				// New tasks start + Add another AI agent, with the Windows worker selected: Who
				// offers only what is on it, the Add group says what it is missing there.
				app2 := appFor(lang, "dev_win")
				app2.OpenPartner()
				tt2 := ui.NewTesterWith(app2.View, width, 3000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt2.SetScale(2)
				tt2.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt2.SetDark(dark)
				settle(tt2)
				y2 := 0
				if r, ok := tt2.Find(app2.L.T("newtasks.title")); ok {
					y2 = int(r.Y) - 12
				}
				crop(tt2, "newtasks-worker-"+tag, y2, 900)
			}
		}
	}
}
