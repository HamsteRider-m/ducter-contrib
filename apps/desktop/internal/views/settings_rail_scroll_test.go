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

// D-PENDING (Batch A): the rail is the same width and the same order at the window's usual widths,
// and 概览 / Overview is its first tab (the web's wide Settings shares this order).
func TestSettingsRailHoldsAt1000And1400(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		app.Receive(settingsFrame())
		app.openTab(TabPartner)
		home := app.tabName(TabHome)
		for _, w := range []int{1000, 1400} {
			tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.Frame()
			tt.Frame()
			// The rail's first tab is 概览, in the window's first line, the rail itself railW wide.
			if r, ok := tt.Find(home); !ok {
				t.Fatalf("%s %d: no %q in the rail: %q", lang, w, home, tt.Texts())
			} else if r.Y < 0 || r.Y+r.H > 900 {
				t.Errorf("%s %d: 概览 at y=%v..%v is not within the first screen", lang, w, r.Y, r.Y+r.H)
			}
			if r, ok := tt.Find(app.tabName(TabPartner)); ok && (r.X < 0 || r.X+r.W > railW+1) {
				t.Errorf("%s %d: 伙伴's row %+v runs out of the %v-wide rail", lang, w, r, railW)
			}
		}
	}
}
