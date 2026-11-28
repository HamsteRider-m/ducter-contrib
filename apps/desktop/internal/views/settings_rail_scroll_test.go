package views

import (
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// The Settings rail's tabs scroll when the window is shorter than all of them: at 600 tall the
// last tab (关于) starts below the fold, a scroll over the rail brings it up, and a tab chosen
// from elsewhere is brought into view by itself. Before, the rail clipped the tabs that did not fit.
func TestSettingsRailScrollsOnAShortWindow(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.Receive(settingsFrame())
	app.openTab(TabPartner)
	const h = 600
	tt := ui.NewTesterWith(app.View, 1000, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	tt.Frame()
	last := app.tabName(TabAbout)
	r, ok := tt.Find(last)
	if !ok {
		t.Fatalf("no %q tab in the rail: %q", last, tt.Texts())
	}
	if r.Y+r.H <= h {
		t.Fatalf("the window is meant to be too short for the rail: %q ends at %v", last, r.Y+r.H)
	}
	tt.Scroll(railW/2, h/2, 0, 2000)
	tt.Frame()
	tt.Frame()
	if r, _ = tt.Find(last); r.Y < 0 || r.Y+r.H > h {
		t.Errorf("after a scroll over the rail %q is at y=%v..%v, not in the window (0..%d)", last, r.Y, r.Y+r.H, h)
	}
	// Back to the top, then choose the last tab from elsewhere: it is brought into view.
	tt.Scroll(railW/2, h/2, 0, -2000)
	tt.Frame()
	app.openTab(TabAbout)
	tt.Frame()
	tt.Frame()
	tt.Frame()
	if r, _ = tt.Find(last); r.Y < 0 || r.Y+r.H > h {
		t.Errorf("the chosen tab %q is at y=%v..%v, not in the window (0..%d)", last, r.Y, r.Y+r.H, h)
	}
}
