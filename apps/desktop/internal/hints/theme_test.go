package hints

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #302 (D262, D673): the look last worn is remembered across launches, and its papers become the
// window's ground before the first frame; Back to Pebble forgets it.
func TestLastThemeIsRememberedAndForgotten(t *testing.T) {
	dir := t.TempDir()
	l := Open(dir)
	if l.LastTheme() != nil {
		t.Fatal("a theme before any was worn")
	}
	if got := l.WindowBackground("#FFF6EA", "#17120E"); got != "light-dark(#FFF6EA, #17120E)" {
		t.Fatalf("fresh ground: %s", got)
	}
	l.SetLastTheme(&LastTheme{
		ID:    "midnight",
		Light: protocol.ThemeModeTokens{Bg: "#EEF2F7"},
		Dark:  protocol.ThemeModeTokens{Bg: "#0E131B"},
	})
	again := Open(dir)
	if lt := again.LastTheme(); lt == nil || lt.ID != "midnight" || lt.Dark.Bg != "#0E131B" {
		t.Fatalf("not remembered across launches: %+v", lt)
	}
	if got := again.WindowBackground("#FFF6EA", "#17120E"); got != "light-dark(#EEF2F7, #0E131B)" {
		t.Fatalf("ground: %s", got)
	}
	again.SetLastTheme(&LastTheme{ID: "pebble"})
	if Open(dir).LastTheme() != nil {
		t.Fatal("Back to Pebble did not forget it")
	}
}

// A bad colour in the cache never reaches the window's ground, in either paper.
func TestWindowBackgroundKeepsPebbleForABadColour(t *testing.T) {
	l := Open(t.TempDir())
	l.SetLastTheme(&LastTheme{ID: "odd", Light: protocol.ThemeModeTokens{Bg: "blue); x"}, Dark: protocol.ThemeModeTokens{Bg: "#0E131B"}})
	if got := l.WindowBackground("#FFF6EA", "#17120E"); got != "light-dark(#FFF6EA, #17120E)" {
		t.Fatalf("ground: %s", got)
	}
}

// A cached look is one whole set of tokens: a corrupt token anywhere drops the cache, so a
// half-valid theme can never reach a frame (ui.Hex panics on a non-hex).
func TestLastThemeRejectsAPartlyBadCache(t *testing.T) {
	for _, tc := range []struct {
		name  string
		light protocol.ThemeModeTokens
		dark  protocol.ThemeModeTokens
	}{
		{"light paper", protocol.ThemeModeTokens{Bg: "blue); x"}, protocol.ThemeModeTokens{Bg: "#0E131B"}},
		{"dark ink", protocol.ThemeModeTokens{Bg: "#EEF2F7"}, protocol.ThemeModeTokens{Bg: "#0E131B", Ink: "not-a-hex"}},
		{"state dot", protocol.ThemeModeTokens{Bg: "#EEF2F7"}, protocol.ThemeModeTokens{Bg: "#0E131B", Decide: protocol.ThemeStateColors{Dot: "rgb(1,2,3)"}}},
		{"no paper", protocol.ThemeModeTokens{}, protocol.ThemeModeTokens{Bg: "#0E131B"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			l := Open(t.TempDir())
			l.SetLastTheme(&LastTheme{ID: "odd", Light: tc.light, Dark: tc.dark})
			if lt := l.LastTheme(); lt != nil {
				t.Fatalf("a corrupt cache was read back: %+v", lt)
			}
			if got := l.WindowBackground("#FFF6EA", "#17120E"); got != "light-dark(#FFF6EA, #17120E)" {
				t.Fatalf("ground: %s", got)
			}
		})
	}
}
