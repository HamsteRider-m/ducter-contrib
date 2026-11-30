package views

import (
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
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

// setMidnightCache writes the look `themeFrame("midnight")` carries, as the home last sent it.
func setMidnightCache(l *hints.Local) {
	f := themeFrame("midnight")
	l.SetLastTheme(&hints.LastTheme{ID: f.Active, Light: f.Themes[0].Theme.Tokens.Light, Dark: f.Themes[0].Theme.Tokens.Dark})
	l.SetAppearance("dark")
}

// #302: the main window's first frame is drawn in the cached look, not only its native ground.
func TestMainWindowFirstFrameInTheCachedLook(t *testing.T) {
	app := New(store.New(), theme.Pebble(), i18n.New(i18n.EN))
	app.Local = hints.Open(t.TempDir())
	setMidnightCache(app.Local)
	app.Status = client.Connecting
	tt := ui.NewTesterWith(app.View, 1280, 820, ui.TesterOptions{Dark: true, Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	if !app.T.Dark || app.T.Bg != ui.Hex("#0E131B") {
		t.Fatalf("the first frame is not Midnight dark: dark=%v bg=%v", app.T.Dark, app.T.Bg)
	}
	// The matching frame that follows is not a change: no Pebble, no fade.
	app.S.Themes = themeFrame("midnight")
	tt.Frame()
	if app.appear.from != nil || app.T.Bg != ui.Hex("#0E131B") {
		t.Fatalf("the matching frame started a fade or changed the paper: from=%v bg=%v", app.appear.from != nil, app.T.Bg)
	}
}

// #302: the mini window follows the same cached look when it is the first window drawn.
func TestMiniWindowFirstFrameInTheCachedLook(t *testing.T) {
	app, _, _ := floatApp(t, i18n.EN, "quiet")
	setMidnightCache(app.Local)
	tt := ui.NewTesterWith(app.FloatView, FloatW, 220, ui.TesterOptions{Dark: true, Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if !app.T.Dark || app.T.Bg != ui.Hex("#0E131B") {
		t.Fatalf("the mini window's first frame is not Midnight dark: dark=%v bg=%v", app.T.Dark, app.T.Bg)
	}
}

// #302: an app window is a view of its own; its first frame must not draw Pebble while the
// native ground behind it is already the cached look.
func TestAppWindowFirstFrameInTheCachedLook(t *testing.T) {
	app := New(store.New(), theme.Pebble(), i18n.New(i18n.EN))
	app.Local = hints.Open(t.TempDir())
	setMidnightCache(app.Local)
	w := app.NewAppWin("a1b2c3")
	tt := ui.NewTesterWith(app.AppWinView(w), 600, 860, ui.TesterOptions{Dark: true, Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: AppWinHeadH, Left: 78})
	tt.Frame()
	if !app.T.Dark || app.T.Bg != ui.Hex("#0E131B") {
		t.Fatalf("the app window's first frame is not Midnight dark: dark=%v bg=%v", app.T.Dark, app.T.Bg)
	}
}

// #302: a themes frame whose active look keeps its id but carries new tokens is still a change:
// the window applies it (a different frame fades; reduced motion applies at once).
func TestADifferentFrameOfTheSameLookApplies(t *testing.T) {
	app := New(store.New(), theme.Pebble(), i18n.New(i18n.EN))
	app.Local = hints.Open(t.TempDir())
	setMidnightCache(app.Local)
	app.Status = client.Connecting
	tt := ui.NewTesterWith(app.View, 1280, 820, ui.TesterOptions{Dark: true, Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	if app.T.Bg != ui.Hex("#0E131B") {
		t.Fatalf("the first frame is not Midnight dark: bg=%v", app.T.Bg)
	}
	next := themeFrame("midnight")
	next.Themes[0].Theme.Tokens.Dark.Bg = "#101826"
	app.S.Themes = next
	tt.Frame()
	if app.T.Bg != ui.Hex("#101826") {
		t.Fatalf("the same look's new dark paper was not applied: bg=%v", app.T.Bg)
	}
}

// #302: a different frame from the home still cross-fades (a matching one does not), even when
// the look keeps its id and only its tokens changed.
func TestADifferentFrameOfTheSameLookFades(t *testing.T) {
	app := New(store.New(), theme.Pebble(), i18n.New(i18n.EN))
	app.Local = hints.Open(t.TempDir())
	setMidnightCache(app.Local)
	app.Status = client.Connecting
	tt := ui.NewTesterWith(app.View, 1280, 820, ui.TesterOptions{Dark: true})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	if app.appear.from != nil {
		t.Fatalf("the cached first frame started a fade")
	}
	next := themeFrame("midnight")
	next.Themes[0].Theme.Tokens.Dark.Bg = "#101826"
	app.S.Themes = next
	tt.Frame()
	if app.appear.from == nil {
		t.Fatalf("a different themes frame did not start a fade")
	}
	tt.Advance(500 * time.Millisecond)
	tt.Frame()
	if app.T.Bg != ui.Hex("#101826") {
		t.Fatalf("the fade did not land on the new dark paper: bg=%v", app.T.Bg)
	}
}

// #302: a corrupted cached colour never reaches the first frame (ui.Hex panics on a non-hex).
func TestFirstFrameIgnoresABadCachedColour(t *testing.T) {
	app := New(store.New(), theme.Pebble(), i18n.New(i18n.EN))
	app.Local = hints.Open(t.TempDir())
	app.Local.SetAppearance("dark")
	app.Local.SetLastTheme(&hints.LastTheme{
		ID:    "odd",
		Light: protocol.ThemeModeTokens{Bg: "blue); x"},
		Dark:  protocol.ThemeModeTokens{Bg: "#0E131B", Ink: "#E8EDF5"},
	})
	app.Status = client.Connecting
	tt := ui.NewTesterWith(app.View, 1280, 820, ui.TesterOptions{Dark: true, Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	if !app.T.Dark || app.T.Bg != ui.Hex("#17120E") {
		t.Fatalf("a bad cache reached the first frame: dark=%v bg=%v", app.T.Dark, app.T.Bg)
	}
}
