package views

// D-PENDING: Plugins' looks as one grid of equal cards and its importers as rows. The geometry and
// the words the author's critique named: cards of one height whose actions stand on one baseline,
// a grid that fills the pane (no empty half at 1000 and wider), and no card repeating the promise its
// group already says. Fixtures are the official repository read as data (plugins_market_test.go).

import (
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// cardBox is a look's card: the element labelled with its name that is as wide as a grid column.
func cardBox(t *testing.T, tt *ui.Tester, name string) ui.Rect {
	t.Helper()
	r, ok := tt.Find(name)
	if !ok {
		t.Fatalf("no card %q", name)
	}
	return r
}

func TestPluginsLooksGridFillsAndAligns(t *testing.T) {
	for _, w := range []int{1000, 1180, 1400} {
		for _, state := range []string{"market", "looks"} {
			app, _ := iaApp(t, i18n.EN)
			app.S.Themes, app.S.Imports = marketFrames(t, state)
			tt := renderPlugins(t, app, w, 1600, false)
			peb, mid := cardBox(t, tt, "Pebble"), cardBox(t, tt, "Midnight")
			if peb.W < plugCardMin-1 || mid.W < plugCardMin-1 {
				t.Fatalf("%d %s: a card is narrower than %d: %v %v", w, state, plugCardMin, peb, mid)
			}
			if peb.Y != mid.Y {
				t.Fatalf("%d %s: the two looks are not on one row: %v %v", w, state, peb, mid)
			}
			if peb.H != mid.H {
				t.Fatalf("%d %s: the cards are not one height: %v %v", w, state, peb, mid)
			}
			// No empty half: the row of cards spans the pane's content width.
			_, cw := app.plugGridW(float32(w), 2)
			span := mid.X + mid.W - peb.X
			if span < 2*cw || span < 0.95*(2*cw+app.T.S4) {
				t.Fatalf("%d %s: the looks span %v of the pane (a card %v)", w, state, span, cw)
			}
			// One baseline for the actions: every foot's control sits at the same height.
			var foots []ui.Rect
			if r, ok := tt.Find("In use"); ok && r.Y > peb.Y && r.Y < peb.Y+peb.H {
				foots = append(foots, r)
			}
			for _, name := range []string{"Pebble", "Midnight"} {
				for _, label := range []string{"Use it", "Install", "Try it", "Update"} {
					for _, l := range []string{spoken(app.L, label, name)} {
						if r, ok := tt.Find(l); ok && r.Y > peb.Y && r.Y < peb.Y+peb.H {
							foots = append(foots, r)
							break
						}
					}
				}
			}
			if len(foots) < 2 {
				t.Fatalf("%d %s: found %d actions on the looks' row", w, state, len(foots))
			}
			for _, f := range foots[1:] {
				if d := (f.Y + f.H/2) - (foots[0].Y + foots[0].H/2); d > 1 || d < -1 {
					t.Fatalf("%d %s: the actions are not on one baseline: %v %v (cards %v %v)", w, state, foots[0], f, peb, mid)
				}
			}
			if bottom := peb.Y + peb.H - (foots[0].Y + foots[0].H); bottom > 3*app.T.S3 {
				t.Fatalf("%d %s: the actions float %v above the card's foot", w, state, bottom)
			}
		}
	}
}

// The importers are rows in one card, not art tiles, and each row says one fact.
func TestPluginsImportersAreRows(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.S.Themes, app.S.Imports = marketFrames(t, "market")
	tt := renderPlugins(t, app, 1180, 1600, false)
	if len(app.S.Imports.Available) < 2 {
		t.Skip("the official repository lists fewer than two importers")
	}
	a, _ := tt.Find(app.S.Imports.Available[0].App)
	b, _ := tt.Find(app.S.Imports.Available[1].App)
	if a.X != b.X || b.Y <= a.Y {
		t.Fatalf("the importers are not rows on one text edge: %v %v", a, b)
	}
	if b.Y-a.Y > 90 {
		t.Fatalf("an importer row is %v tall, a tile not a row", b.Y-a.Y)
	}
}

// No card or row repeats what its group already says, and the abstract note is gone.
func TestPluginsWordsSayEachThingOnce(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, state := range []string{"market", "looks"} {
			app, _ := iaApp(t, lang)
			app.S.Themes, app.S.Imports = marketFrames(t, state)
			tt := renderPlugins(t, app, 1180, 1600, false)
			texts := tt.Texts()
			count := func(sub string) int {
				n := 0
				for _, x := range texts {
					if strings.Contains(x, sub) {
						n++
					}
				}
				return n
			}
			// The importers' promise (Past tasks, read only) is said once, by the group.
			past := map[i18n.Lang]string{i18n.ZH: "「做过的事」", i18n.EN: "Past tasks"}[lang]
			if n := count(past); n != 1 {
				t.Fatalf("%s %s: %q is said %d times: %q", lang, state, past, n, texts)
			}
			// The looks' promise (reads nothing) is said once, by the group.
			nothing := map[i18n.Lang]string{i18n.ZH: "不读任何东西", i18n.EN: "reads nothing"}[lang]
			if n := count(nothing); n != 1 {
				t.Fatalf("%s %s: %q is said %d times", lang, state, nothing, n)
			}
			// Official and built-in say nothing; no segment filter; no ghost shelves.
			for _, gone := range []string{"自带", "官方", "Built in", "Official", "全部", "装了的", "快有了", "Coming", "一套外观", "插件给 Ducter", "Plugins add things"} {
				for _, x := range texts {
					if x == gone || (len([]rune(gone)) > 4 && strings.HasPrefix(x, gone)) {
						t.Fatalf("%s %s: still shows %q", lang, state, x)
					}
				}
			}
			// A look's character line is a word or two.
			for _, x := range []string{app.lookCharWords(nil)} {
				if n := len([]rune(x)); lang == i18n.ZH && (n < 2 || n > 6) {
					t.Fatalf("Pebble's line %q is %d characters", x, n)
				}
			}
		}
	}
}

// The head is the concrete state: the look in use, then what can still be installed.
func TestPluginsHeadSaysTheState(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.S.Themes, app.S.Imports = marketFrames(t, "market")
	looks, imps := app.canInstall()
	if looks != 1 || imps != 2 {
		t.Skipf("the official repository offers %d looks and %d importers", looks, imps)
	}
	if got, want := app.pluginsSay(), "你在用 Pebble。还有 1 套外观、2 个导入能装。"; got != want {
		t.Fatalf("zh head: %q, want %q", got, want)
	}
	app.L = i18n.New(i18n.EN)
	if got, want := app.pluginsSay(), "You're using Pebble. You can still install 1 look and 2 importers."; got != want {
		t.Fatalf("en head: %q, want %q", got, want)
	}
	app.L = i18n.New(i18n.ZH)
	app.S.Themes, app.S.Imports = marketFrames(t, "looks")
	if got, want := app.pluginsSay(), "你在用午夜。还有 1 个导入能装。"; got != want {
		t.Fatalf("zh head, Midnight worn: %q, want %q", got, want)
	}
	app.S.Themes, app.S.Imports = marketFrames(t, "offline")
	if got, want := app.pluginsSay(), "你在用午夜。官方仓库现在连不上，装了的照常用。"; got != want {
		t.Fatalf("zh head, offline: %q", got)
	}
}

func TestLookCharIsMeasured(t *testing.T) {
	cases := []struct{ bg, accent, want string }{
		{"#F4EFE6", "#E8743B", "warm"},
		{"#EEF2F7", "#3F74C2", "cool"},
		{"#F5F5F5", "#777777", "plain"},
		{"#101214", "#E8743B", "dark"},
	}
	for _, c := range cases {
		if got := lookChar(ui.Hex(c.bg), ui.Hex(c.accent)); got != c.want {
			t.Fatalf("%s on %s: %s, want %s", c.accent, c.bg, got, c.want)
		}
	}
}
