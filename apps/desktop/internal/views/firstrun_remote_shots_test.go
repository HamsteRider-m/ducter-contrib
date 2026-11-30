package views

import (
	"fmt"
	"image"
	"os"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/local"
)

// Issue #303 shots: the first card's quiet way to a home elsewhere, the connect card, and the
// Settings row that can still stop a local Ducter an earlier first run left behind.
//
//	DUCTER_FIRSTRUN_SHOTS=$PWD/../../../../.shots/firstrun-303 go test ./internal/views -run TestFirstRunRemoteShots
func TestFirstRunRemoteShots(t *testing.T) {
	dir := os.Getenv("DUCTER_FIRSTRUN_SHOTS")
	if dir == "" {
		t.Skip("set DUCTER_FIRSTRUN_SHOTS")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, width := range []int{1000, 1150, 1400} {
			for _, mode := range []string{"light", "dark"} {
				f := &fakeBackend{reports: []local.Report{blockedReport()}}
				h := newSetup(t, lang, f)
				h.app.Pair = func(string, string) error { return nil }
				h.app.StartLocal()
				h.app.Local.SetAppearance(mode)
				h.tt.SetSize(width, 860)
				h.tt.SetScale(2)
				for i := 0; i < 3; i++ {
					h.tt.Frame()
					h.tt.Advance(200 * time.Millisecond)
				}
				name := fmt.Sprintf("mac-firstrun-%s-%s-%d", lang, mode, width)
				d596Write(t, dir, name, h.tt.Image())
				if r, ok := h.tt.Find(h.app.L.T("firstrun.elsewhere")); ok {
					img := h.tt.Image()
					b := img.Bounds()
					x0, y0 := max(0, int((r.X-40)*2)), max(0, int((r.Y-60)*2))
					x1, y1 := min(b.Max.X, int((r.X+r.W+40)*2)), min(b.Max.Y, int((r.Y+r.H+60)*2))
					d596Write(t, dir, name+"-crop-2x", img.SubImage(image.Rect(x0, y0, x1, y1)))
				}
				h.click(h.app.L.T("firstrun.elsewhere"))
				h.tt.Frame()
				d596Write(t, dir, fmt.Sprintf("mac-connect-%s-%s-%d", lang, mode, width), h.tt.Image())
				h.tt.SetScale(1)
				h.app.Local.SetAppearance("system")
			}
		}
	}

	// Settings › Where it runs, after a relaunch onto the home elsewhere: Stop the local Ducter.
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, mode := range []string{"light", "dark"} {
			f := &fakeBackend{reports: []local.Report{readyReport()}, background: true}
			h := newSetup(t, lang, f)
			h.app.Backend = nil
			h.app.URL = "wss://hel.example.com/ws"
			h.app.Pair = func(string, string) error { return nil }
			h.app.hereBackend, h.app.askStopHere, h.app.askStopUnused = f, true, true
			h.app.Route, h.app.settings.tab = RouteSettings, TabRun
			h.app.Local.SetAppearance(mode)
			h.tt.SetSize(1150, 1100)
			h.tt.SetScale(2)
			for i := 0; i < 3; i++ {
				h.tt.Frame()
				h.tt.Advance(200 * time.Millisecond)
			}
			name := fmt.Sprintf("mac-settings-stop-%s-%s", lang, mode)
			d596Write(t, dir, name, h.tt.Image())
			if r, ok := h.tt.Find(h.app.L.T("settings.home.still")); ok {
				img := h.tt.Image()
				b := img.Bounds()
				x0, y0 := max(0, int((r.X-40)*2)), max(0, int((r.Y-90)*2))
				x1, y1 := min(b.Max.X, int((r.X+r.W+260)*2)), min(b.Max.Y, int((r.Y+r.H+140)*2))
				d596Write(t, dir, name+"-crop-2x", img.SubImage(image.Rect(x0, y0, x1, y1)))
			}
			// After a relaunch onto the home elsewhere: the local Ducter still runs, and Settings
			// keeps the one row that can stop it.
			h.app.askStopHere, h.app.hereBackend = false, nil
			h.app.LocalHome = &fakeLocalHome{running: true}
			h.tt.Frame()
			name = fmt.Sprintf("mac-settings-local-running-%s-%s", lang, mode)
			d596Write(t, dir, name, h.tt.Image())
			if r, ok := h.tt.Find(h.app.L.T("settings.home.still")); ok {
				img := h.tt.Image()
				b := img.Bounds()
				x0, y0 := max(0, int((r.X-40)*2)), max(0, int((r.Y-90)*2))
				x1, y1 := min(b.Max.X, int((r.X+r.W+260)*2)), min(b.Max.Y, int((r.Y+r.H+140)*2))
				d596Write(t, dir, name+"-crop-2x", img.SubImage(image.Rect(x0, y0, x1, y1)))
			}
			h.tt.SetScale(1)
			h.app.Local.SetAppearance("system")
		}
	}
}
