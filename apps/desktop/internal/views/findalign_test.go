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

// A drawn glyph leading the words of a field in one row (the find fields: Settings' 找设置 / Find
// a setting, On hand's, the to-dos', Past tasks', Done for you's, Mem's): the glyph's ink and the
// words' ink share one middle line, within 1 px at 1x, and the space from the glyph's right ink
// edge to the first character's left ink edge is the row's own gap token. Measured on the rendered
// pixels at 2x, placeholder and typed words, zh and en, so a padding inside the input or a line
// box that sits its words lower than its middle shows as it does to the eye.

// inkRun is a stretch of columns holding ink, with its rows' extent, in 2x pixels.
type inkRun struct{ x0, x1, y0, y1 int }

// mid2 is the run's middle row times two (no halves): 1 px at 1x is 4 of these.
func (r inkRun) mid2() int { return r.y0 + r.y1 }

// inkRuns finds the ink inside r: the columns that hold a pixel standing off the ground (the
// colour at ground), split where a blank stretch of at least minGap columns lies between them.
func inkRuns(img *image.RGBA, r image.Rectangle, ground image.Point, minGap int) []inkRun {
	g := img.RGBAAt(ground.X, ground.Y)
	d := func(a, b uint8) int {
		if a > b {
			return int(a - b)
		}
		return int(b - a)
	}
	off := func(x, y int) bool {
		p := img.RGBAAt(x, y)
		// About a third of the way from the ground to the muted ink: antialiased edges count,
		// the ground's own shading doesn't.
		return d(p.R, g.R)+d(p.G, g.G)+d(p.B, g.B) > 60
	}
	var runs []inkRun
	var cur *inkRun
	blank := 0
	for x := r.Min.X; x < r.Max.X; x++ {
		y0, y1 := -1, -1
		for y := r.Min.Y; y < r.Max.Y; y++ {
			if off(x, y) {
				if y0 < 0 {
					y0 = y
				}
				y1 = y
			}
		}
		if y0 < 0 {
			blank++
			continue
		}
		if cur == nil || blank >= minGap {
			runs = append(runs, inkRun{x, x, y0, y1})
			cur = &runs[len(runs)-1]
		} else {
			cur.x1 = x
			cur.y0, cur.y1 = min(cur.y0, y0), max(cur.y1, y1)
		}
		blank = 0
	}
	return runs
}

// fieldAt is the box of the text field labelled label (not a heading with the same words).
func fieldAt(t *testing.T, tt *ui.Tester, label string) ui.Rect {
	t.Helper()
	f, ok := tt.AccessByRole(ui.RoleTextField, label)
	if !ok {
		t.Fatalf("no field labelled %q: %q", label, tt.Texts())
	}
	return f.Bounds
}

// fieldInk is a field's lead glyph's ink and its words' ink.
type fieldInk struct{ glyph, words inkRun }

// measureField finds the field labelled label in the tester's last frame (2x) and the ink of its
// glyph (the last run left of the input) and its words (the runs inside the input).
func measureField(t *testing.T, tt *ui.Tester, label string, band float32) fieldInk {
	t.Helper()
	r := fieldAt(t, tt, label)
	img := tt.Image()
	mid := r.Y + r.H/2
	in := image.Rect(int(2*(r.X-40)), int(2*(mid-band)), int(2*(r.X+r.W)), int(2*(mid+band))).Intersect(img.Bounds())
	runs := inkRuns(img, in, image.Pt(int(2*r.X)+1, in.Min.Y), 6)
	var k fieldInk
	found := false
	for _, run := range runs {
		switch {
		case run.x1 < int(2*r.X):
			k.glyph = run
		case !found:
			k.words, found = run, true
		default:
			k.words.x1 = run.x1
			k.words.y0, k.words.y1 = min(k.words.y0, run.y0), max(k.words.y1, run.y1)
		}
	}
	if k.glyph == (inkRun{}) || !found {
		t.Fatalf("%q: no glyph and words found: %v (input at %v)", label, runs, r)
	}
	return k
}

func checkFieldInk(t *testing.T, what string, k fieldInk, gap float32) {
	t.Helper()
	t.Logf("%s: glyph %v words %v", what, k.glyph, k.words)
	if d := k.glyph.mid2() - k.words.mid2(); d > 4 || d < -4 {
		t.Errorf("%s: the glyph's ink middle (rows %d–%d) is %.1f px at 1x off the words' (rows %d–%d)",
			what, k.glyph.y0, k.glyph.y1, float32(d)/4, k.words.y0, k.words.y1)
	}
	// The blank columns between them, the glyph before the words or after them.
	if got := float32(max(k.words.x0-k.glyph.x1, k.glyph.x0-k.words.x1)-1) / 2; got < gap-1 || got > gap+1 {
		t.Errorf("%s: %.1f px from the glyph's ink to the first character's, want the row's gap %.0f", what, got, gap)
	}
}

// fieldPlace is one field to measure: how it is drawn alone, its label, its words, the row's gap,
// and the band of rows (each side of the input's middle, at 1x) that holds its glyph and words and
// nothing of its track's edge.
type fieldPlace struct {
	name  string
	draw  func(a *App, c *ui.Context)
	label func(a *App) string
	typed func(a *App) *string
	gap   func(a *App) float32
	band  float32
	w, h  int
}

func fieldPlaces() []fieldPlace {
	s2 := func(a *App) float32 { return a.T.S2 }
	s3 := func(a *App) float32 { return a.T.S3 }
	return []fieldPlace{
		{name: "findBox", w: 300, h: 40, band: 12, gap: s2,
			draw:  func(a *App, c *ui.Context) { a.setFindField(c) },
			label: func(a *App) string { return a.L.T("setfind.field") },
			typed: func(a *App) *string { return &a.sf.q }},
		{name: "onhand-find", w: 300, h: 40, band: 12, gap: s2,
			draw:  func(a *App, c *ui.Context) { a.findField(c) },
			label: func(a *App) string { return a.L.T("onhand.find.placeholder") },
			typed: func(a *App) *string { return &a.oh.find }},
		{name: "todo-find", w: 400, h: 60, band: 12, gap: s2,
			draw:  func(a *App, c *ui.Context) { a.todoFoldBody(c, nil, nil) },
			label: func(a *App) string { return a.L.T("onhand.todos.find") },
			typed: func(a *App) *string { return &a.todos.fold.q }},
		{name: "mem-find", w: 400, h: 44, band: 12, gap: s2,
			draw:  func(a *App, c *ui.Context) { a.memSearch(c) },
			label: func(a *App) string { return a.L.T("mem.find.label") },
			typed: func(a *App) *string { return &a.memPage.query }},
		{name: "past-find", w: 500, h: 80, band: 14, gap: s3,
			draw:  func(a *App, c *ui.Context) { a.pastField(c, &protocol.PastFrame{}) },
			label: func(a *App) string { return a.L.T("past.find") },
			typed: func(a *App) *string { return &a.past.q }},
		{name: "did-find", w: 500, h: 52, band: 14, gap: s3,
			draw:  func(a *App, c *ui.Context) { a.didField(c) },
			label: func(a *App) string { return a.L.T("did.find") },
			typed: func(a *App) *string { return &a.did.q }},
		{name: "palette", w: 1000, h: 700, band: 14, gap: s3,
			draw:  func(a *App, c *ui.Context) { a.oh.sw = true; a.palette(c) },
			label: func(a *App) string { return a.L.T("pal.placeholder") },
			typed: func(a *App) *string { return &a.oh.swQuery }},
		{name: "handover-ask", w: 600, h: 200, band: 14, gap: s2,
			draw:  func(a *App, c *ui.Context) { a.handWhat(c, true) },
			label: func(a *App) string { return a.L.T("hand.ask", a.personaName()) },
			typed: func(a *App) *string { return &a.ho.query }},
	}
}

// drawField draws one place alone at 2x, light, with typed words (or the placeholder), settled.
func drawField(t *testing.T, lang i18n.Lang, p fieldPlace, typed string) (*App, *ui.Tester) {
	t.Helper()
	app, _ := iaApp(t, lang)
	*p.typed(app) = typed
	const pad = 20
	view := func(c *ui.Context) {
		if app.uiTheme == nil {
			app.uiTheme = app.T.UITheme(c.Theme())
		}
		c.SetTheme(app.uiTheme)
		ui.Column(c).Grow(1).Background(app.T.Bg).Padding(pad).Children(func() {
			ui.Column(c).Width(float32(p.w)).Children(func() { p.draw(app, c) })
		})
	}
	tt := ui.NewTesterWith(view, p.w+2*pad, p.h+2*pad, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	for i := 0; i < 3; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	if d := os.Getenv("FINDALIGN_DUMP"); d != "" {
		f, _ := os.Create(filepath.Join(d, fmt.Sprintf("%s-%s-%s.png", p.name, lang, map[bool]string{true: "typed", false: "empty"}[typed != ""])))
		png.Encode(f, tt.Image())
		f.Close()
	}
	return app, tt
}

func TestFindFieldsGlyphMeetsItsWords(t *testing.T) {
	typed := map[i18n.Lang]string{i18n.ZH: "免打扰", i18n.EN: "quiet"}
	for _, p := range fieldPlaces() {
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			for _, words := range []string{"", typed[lang]} {
				app, tt := drawField(t, lang, p, words)
				k := measureField(t, tt, p.label(app), p.band)
				checkFieldInk(t, fmt.Sprintf("%s %s %q", p.name, lang, words), k, p.gap(app))
			}
		}
	}
}

// The clear × that typed words bring stands on the same middle line as the words.
func TestFindBoxClearMeetsItsWords(t *testing.T) {
	for _, c := range []struct {
		lang  i18n.Lang
		typed string
	}{{i18n.ZH, "免打扰"}, {i18n.EN, "quiet"}} {
		p := fieldPlaces()[0]
		app, tt := drawField(t, c.lang, p, c.typed)
		r := fieldAt(t, tt, p.label(app))
		x, ok := tt.Find(app.L.T("setfind.clear"))
		if !ok {
			t.Fatalf("%s: no clear ×", c.lang)
		}
		k := measureField(t, tt, p.label(app), p.band)
		mid := r.Y + r.H/2
		top := int(2 * (mid - 12))
		runs := inkRuns(tt.Image(), image.Rect(int(2*x.X), top, int(2*(x.X+x.W)), int(2*(mid+12))), image.Pt(int(2*x.X)+1, top), 6)
		if len(runs) != 1 {
			t.Fatalf("%s: the clear ×'s ink: %v", c.lang, runs)
		}
		if d := runs[0].mid2() - k.words.mid2(); d > 4 || d < -4 {
			t.Errorf("%s: the clear ×'s ink middle (rows %d–%d) is %.1f px at 1x off the words' (rows %d–%d)",
				c.lang, runs[0].y0, runs[0].y1, float32(d)/4, k.words.y0, k.words.y1)
		}
	}
}

// The shared small controls with a drawn mark beside their words: Back's ‹ before them and a
// quiet button's › after them (quietButton: a 12 box at a gap of 4, ink t.S2 from the words by
// construction), a chip's × after its words (chipButtonClose, D722). Each mark's ink on the words'
// middle line within 1 px, t.S2 from the words' ink within 1 px.
func TestMarksBesideWordsInSmallControls(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		words := map[i18n.Lang]string{i18n.ZH: "返回设置", i18n.EN: "Back to settings"}[lang]
		chip := map[i18n.Lang]string{i18n.ZH: "移动端", i18n.EN: "mobile"}[lang]
		view := func(c *ui.Context) {
			if app.uiTheme == nil {
				app.uiTheme = app.T.UITheme(c.Theme())
			}
			c.SetTheme(app.uiTheme)
			ui.Column(c).Grow(1).Background(app.T.Bg).Padding(20).Gap(20).Children(func() {
				ui.Row(c).Children(func() { app.quietButton(c, "back", words, "", false, -1) })
				ui.Row(c).Children(func() { app.quietButton(c, "more", words, "", false, 1) })
				ui.Row(c).Children(func() { app.chipButtonClose(c, "x", chip, chip, false, true, func() {}) })
			})
		}
		tt := ui.NewTesterWith(view, 400, 200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetScale(2)
		for i := 0; i < 3; i++ {
			tt.Frame()
			tt.Advance(200 * time.Millisecond)
		}
		img := tt.Image()
		var buttons []ui.Rect
		for _, a := range tt.AccessAll() {
			if a.Role == ui.RoleButton {
				buttons = append(buttons, a.Bounds)
			}
		}
		if len(buttons) != 3 {
			t.Fatalf("%s: %d buttons, want back, more and the chip", lang, len(buttons))
		}
		for i, name := range []string{"back", "more", "chip"} {
			r := buttons[i]
			in := image.Rect(int(2*r.X)+1, int(2*r.Y)+2, int(2*(r.X+r.W))-1, int(2*(r.Y+r.H))-2)
			runs := inkRuns(img, in, in.Min, 6)
			if len(runs) < 2 {
				t.Fatalf("%s %s: no mark and words: %v", lang, name, runs)
			}
			// The mark is the first run (back) or the last; the words the runs between.
			at, rest := 0, runs[1:]
			if name != "back" {
				at, rest = len(runs)-1, runs[:len(runs)-1]
			}
			k := fieldInk{glyph: runs[at], words: rest[0]}
			for _, w := range rest[1:] {
				k.words.x1, k.words.y0, k.words.y1 = w.x1, min(k.words.y0, w.y0), max(k.words.y1, w.y1)
			}
			checkFieldInk(t, fmt.Sprintf("%s %s", name, lang), k, app.T.S2)
		}
	}
}
