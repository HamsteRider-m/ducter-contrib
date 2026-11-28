package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D683: a tidy (or a review/install that shares its task) ended with the same trouble still
// there: the row says 上次没理成：{reason}, with 看看 to that task and 再试一次. A check that finds
// one copy left takes the row away.

func tidyLast() *protocol.MemPluginLastTry {
	return &protocol.MemPluginLastTry{TaskID: "tsk7", Kind: "tidy", Outcome: "still"}
}

func tidyDev(last *protocol.MemPluginLastTry) []protocol.DeviceView {
	return []protocol.DeviceView{{ID: "local", Name: "hel", Kind: "laptop", Home: true, State: protocol.DeviceAwake, Harnesses: []protocol.DeviceHarness{
		{Harness: "codex", Installed: true, LoggedIn: true, Mem: &protocol.MemPluginView{State: "review", Why: "multiple", Versions: []string{"0.1.10", "0.1.59"}, LastTry: last}},
	}}}
}

func TestMemPluginTidyRememberedWords(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		L := app.L
		for _, tc := range []struct{ kind, outcome string }{
			{"tidy", "still"}, {"tidy", "failed"}, {"tidy", "stopped"}, {"review", "still"}, {"install", "still"},
		} {
			m := &protocol.MemPluginView{State: "review", Why: "multiple", LastTry: &protocol.MemPluginLastTry{TaskID: "tsk7", Kind: tc.kind, Outcome: tc.outcome}}
			if tc.kind == "review" {
				m = &protocol.MemPluginView{State: "review", Why: "unclear", LastTry: m.LastTry}
			}
			if tc.kind == "install" {
				m = &protocol.MemPluginView{State: "absent", LastTry: m.LastTry}
			}
			line, action, busy := app.memPluginWords(m, "codex")
			want := L.T("memp.last."+tc.kind, L.T("memp.last."+tc.outcome))
			if line != want || action != L.T("memp.last.retry") || busy != "" {
				t.Fatalf("%s %s/%s: %q %q %q, want %q %q", lang, tc.kind, tc.outcome, line, action, busy, want, L.T("memp.last.retry"))
			}
		}
		// A successful tidy is installed: no remembered line, no row.
		installed := &protocol.MemPluginView{State: "installed", Version: "0.1.59", LastTry: tidyLast()}
		if line, action, _ := app.memPluginWords(installed, "codex"); line != L.T("memp.installed", "0.1.59") || action != "" {
			t.Fatalf("%s installed: %q %q", lang, line, action)
		}
		if rows := memPluginRowsFor(tidyDev(nil)); len(rows) != 1 {
			t.Fatalf("%s: rows %d", lang, len(rows))
		}
		gone := []protocol.DeviceView{{ID: "local", Name: "hel", Home: true, Harnesses: []protocol.DeviceHarness{{Harness: "codex", Installed: true, Mem: installed}}}}
		if rows := memPluginRowsFor(gone); len(rows) != 0 {
			t.Fatalf("%s: a row after a successful tidy: %d", lang, len(rows))
		}
	}
}

func tidyApp(t *testing.T, lang i18n.Lang, last *protocol.MemPluginLastTry) (*App, *[]any) {
	t.Helper()
	app, sent := memApp(t, lang, "on")
	app.S.Mem.Health = &protocol.MemHealth{}
	app.Receive(protocol.ServerFrame{T: "devices", Devices: tidyDev(last)})
	app.openTab(TabMemory)
	return app, sent
}

func tidyFrames(tt *ui.Tester) {
	for i := 0; i < 8; i++ {
		tt.Advance(150 * time.Millisecond)
		tt.Frame()
	}
}

func TestMemPluginTidyRememberedRow(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		// 看看 opens the task that tried; 再试一次 asks in place and starts one new task.
		app, _ := tidyApp(t, lang, tidyLast())
		tt := ui.NewTesterWith(app.View, 1280, 2200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tidyFrames(tt)
		where := app.deviceNameIn(app.S.Device("local"))
		for _, s := range []string{
			L.T("memp.row", "Codex", where),
			L.T("memp.last.tidy", L.T("memp.last.still")),
			L.T("memp.last.open"),
			L.T("memp.last.retry"),
		} {
			if _, ok := tt.Find(s); !ok {
				t.Fatalf("%s: no %q in %q", lang, s, tt.Texts())
			}
		}
		if err := tt.Click(spoken(L, L.T("memp.last.open"), spoken(L, "Codex", where, "Nowledge Mem"))); err != nil {
			t.Fatalf("%s 看看: %v", lang, err)
		}
		tidyFrames(tt)
		if app.Route != RouteTask || app.TaskID != "tsk7" {
			t.Fatalf("%s: 看看 went to %v/%q", lang, app.Route, app.TaskID)
		}

		app2, sent2 := tidyApp(t, lang, tidyLast())
		tt2 := ui.NewTesterWith(app2.View, 1280, 2200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tidyFrames(tt2)
		if err := tt2.Click(spoken(L, L.T("memp.last.retry"), spoken(L, "Codex", where, "Nowledge Mem"))); err != nil {
			t.Fatalf("%s 再试一次: %v", lang, err)
		}
		tidyFrames(tt2)
		if _, ok := tt2.Find(L.T("memp.ask.tidy", "Codex", where)); !ok {
			t.Fatalf("%s: no tidy ask in %q", lang, tt2.Texts())
		}
		if err := tt2.Click(spoken(L, L.T("memp.ok.tidy"), spoken(L, "Codex", "Nowledge Mem"))); err != nil {
			t.Fatalf("%s ok: %v", lang, err)
		}
		tidyFrames(tt2)
		found := false
		for _, f := range *sent2 {
			if m, ok := f.(protocol.MemPluginInstall); ok && m.Device == "local" && m.Harness == "codex" {
				found = true
			}
		}
		if !found {
			t.Fatalf("%s: 再试一次 sent nothing", lang)
		}
	}
}

// TestMemPluginTidyShots writes the before/after pair and a 2x crop of the row:
//
//	DUCTER_SHOTS_DIR=$PWD/.shots/memtidy/mac go test ./internal/views -run TidyShots
func TestMemPluginTidyShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	langs := []i18n.Lang{i18n.ZH, i18n.EN}
	for _, lang := range langs {
		for _, w := range []int{1000, 1150, 1400} {
			for _, mode := range []string{"light", "dark"} {
				for _, before := range []bool{true, false} {
					last := (*protocol.MemPluginLastTry)(nil)
					stage := "after"
					if before {
						stage = "before"
					} else {
						last = tidyLast()
					}
					app, _ := tidyApp(t, lang, last)
					app.Local.SetAppearance(mode)
					dark := mode == "dark"
					tt := ui.NewTesterWith(app.View, w, 2200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}, Dark: dark})
					tidyFrames(tt)
					name := fmt.Sprintf("mac-tidy-%s-%s-%d-%s", stage, lang, w, mode)
					tidyWrite(t, tt, filepath.Join(dir, name+".png"))
					// 2x crop of the row: the line and both actions, full width.
					tt.SetScale(2)
					tidyFrames(tt)
					L := app.L
					where := app.deviceNameIn(app.S.Device("local"))
					line := L.T("memp.review.two", "0.1.10", "0.1.59")
					if !before {
						line = L.T("memp.last.tidy", L.T("memp.last.still"))
					}
					r, ok := tt.Find(line)
					if !ok {
						t.Fatalf("%s: no %q for the crop", name, line)
					}
					img := tt.Image()
					x0 := int(8 * 2)
					y0 := int((r.Y - 26) * 2)
					x1 := int(float64(w-8) * 2)
					y1 := int((r.Y + r.H + 26) * 2)
					if y0 < 0 {
						y0 = 0
					}
					if y1 > img.Bounds().Dy() {
						y1 = img.Bounds().Dy()
					}
					tidyCrop(t, img, image.Rect(x0, y0, x1, y1), filepath.Join(dir, name+"-row@2x.png"))
					_ = where
				}
			}
		}
	}
}

func tidyWrite(t *testing.T, tt *ui.Tester, path string) {
	t.Helper()
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, tt.Image()); err != nil {
		t.Fatal(err)
	}
}

func tidyCrop(t *testing.T, img *image.RGBA, r image.Rectangle, path string) {
	t.Helper()
	r = r.Intersect(img.Bounds())
	out := image.NewRGBA(image.Rect(0, 0, r.Dx(), r.Dy()))
	draw.Draw(out, out.Bounds(), img, r.Min, draw.Src)
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, out); err != nil {
		t.Fatal(err)
	}
}
