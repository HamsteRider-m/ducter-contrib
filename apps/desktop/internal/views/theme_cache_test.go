package views

import (
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// #302 (D262, D673): a launch's first frame is in the look last worn on this Mac, before the
// home's themes frame arrives, and that frame arriving with the same look changes nothing (no
// Pebble first, no fade). The frame keeps the cache current, and Back to Pebble clears it.
func TestFirstFrameWearsTheLastTheme(t *testing.T) {
	dir := t.TempDir()
	f := themeFrame("midnight")
	{
		a := &App{S: &store.Store{Themes: f}, Local: hints.Open(dir)}
		a.rememberTheme()
	}

	// The next launch: no themes frame yet.
	a := &App{S: &store.Store{}, Local: hints.Open(dir)}
	if got := a.activeThemeID(); got != "midnight" {
		t.Fatalf("before the frame the theme is %q, want midnight", got)
	}
	if got := a.activeThemeFor(false); got.Bg != ui.Hex("#EEF2F7") {
		t.Fatalf("the first light frame is not Midnight: bg=%v", got.Bg)
	}
	if got := a.activeThemeFor(true); got.Bg != ui.Hex("#0E131B") {
		t.Fatalf("the first dark frame is not Midnight: bg=%v", got.Bg)
	}
	if got := a.Local.WindowBackground("#FFF6EA", "#17120E"); got != "light-dark(#EEF2F7, #0E131B)" {
		t.Fatalf("the window's ground: %s", got)
	}
	before := a.activeThemeID()
	a.S.Themes = themeFrame("midnight")
	if a.activeThemeID() != before {
		t.Fatalf("the same look arriving changed the theme id (%q to %q): it would fade", before, a.activeThemeID())
	}

	// Back to Pebble: the frame clears the cache, so the launch after starts in Pebble.
	a.S.Themes = themeFrame("pebble")
	a.rememberTheme()
	b := &App{S: &store.Store{}, Local: hints.Open(dir)}
	if got := b.activeThemeID(); got != "pebble" {
		t.Fatalf("after Back to Pebble the next launch starts in %q", got)
	}
	if got := b.activeThemeFor(true); got.Bg != ui.Hex("#17120E") {
		t.Fatalf("after Back to Pebble the first dark frame is not Pebble: bg=%v", got.Bg)
	}
}
