package views

// D715 (tapnow): the Keep page's chips never draw past their column. The
// goal chip carried the whole end sentence on one line (D650: the head says
// its end) and ran across 怎么做. On On hand and the page, every chip, pill
// and single-line label in the shared set is clipped or wrapped by
// construction; this walks the drawn page and fails on anything that crosses
// the reading column's edge or the window's, at 1000, 1180 and 1400, zh and
// en, with the real-length end sentence.

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

func TestKeepHeadChipsStayInTheirColumn(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := tapnowApp(t, lang)
		L := app.L
		end := tapnowEnd(lang)
		for _, w := range []int{1000, 1180, 1400} {
			tt.SetSize(w, 1500)
			for i := 0; i < 4; i++ {
				tt.Frame()
				tt.Advance(150 * time.Millisecond)
			}
			// The side column is where the crossing shows: its first section head.
			side, ok := tt.Find(L.T("keep.how"))
			if !ok {
				t.Fatalf("%s %d: no side column: %q", lang, w, tt.Texts())
			}
			sideX := side.X
			// The head's chips (one of them the whole goal sentence).
			for _, s := range []string{L.T("keep.life.on"), L.T("keep.asks", 1), end, L.T("keep.rounds.n", 3), L.T("keep.since", app.when(tapnowTime()))} {
				r, ok := tt.Find(s)
				if !ok {
					continue
				}
				if r.X+r.W > sideX {
					t.Errorf("%s %d: chip %q runs past the reading column (right %.1f > %.1f) — it must be clipped with an ellipsis", lang, w, s, r.X+r.W, sideX)
				}
			}
			// The generic rule: no element's text on the page crosses from the
			// reading column into the side one, or past the window.
			for _, s := range tt.Texts() {
				r, ok := tt.Find(s)
				if !ok || r.W <= 0 {
					continue
				}
				if r.X < sideX-2 && r.X+r.W > sideX+2 {
					t.Errorf("%s %d: the text %q crosses the column edge (%.1f..%.1f vs %.1f)", lang, w, s, r.X, r.X+r.W, sideX)
				}
				if r.X+r.W > float32(w)+1 {
					t.Errorf("%s %d: the text %q runs past the window (right %.1f > %d)", lang, w, s, r.X+r.W, w)
				}
			}
		}
	}
}

// tapnowTime is the fixture's "since": forty minutes before pastNow, as a
// value `when` can format (the chips' 起/Since fact).
func tapnowTime() time.Time {
	return pastNow.Add(-40 * time.Minute)
}

// TestSharedChipsClipByConstruction: every chip, pill and single-line label in the shared set
// clips itself (D715, tapnow), not just the Keep page's tag: a long word in each control
// never draws past the 320-wide column that holds it.
func TestSharedChipsClipByConstruction(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	long := strings.Repeat("很长的一个状态词", 12)
	view := func(c *ui.Context) {
		ui.Column(c.Key("box")).Width(320).Padding(8).Children(func() {
			app.tag(c, "taglong", long, tagPlain)
			app.chipButton(c, "chiplong", long, long, false, func() {})
			app.factPill(c, "pilllong", long, func() {}, []pillFact{{text: long, lead: true}, {text: long}})
			app.choice(c, "choicelong", long, false, "")
		})
	}
	tt := ui.NewTesterWith(view, 400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	for i := 0; i < 3; i++ {
		tt.Frame()
	}
	for _, s := range tt.Texts() {
		r, ok := tt.Find(s)
		if !ok || r.W <= 0 {
			continue
		}
		if r.X+r.W > 320+8+1 {
			t.Errorf("a shared chip's text draws past its 320 column: %q right %.1f", s, r.X+r.W)
		}
	}
}
