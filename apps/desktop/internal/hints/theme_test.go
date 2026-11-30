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

// A bad colour in the cache never reaches the window's ground.
func TestWindowBackgroundKeepsPebbleForABadColour(t *testing.T) {
	l := Open(t.TempDir())
	l.SetLastTheme(&LastTheme{ID: "odd", Light: protocol.ThemeModeTokens{Bg: "blue); x"}, Dark: protocol.ThemeModeTokens{Bg: "#0E131B"}})
	if got := l.WindowBackground("#FFF6EA", "#17120E"); got != "light-dark(#FFF6EA, #0E131B)" {
		t.Fatalf("ground: %s", got)
	}
}
