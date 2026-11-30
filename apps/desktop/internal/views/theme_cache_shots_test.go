package views

// #302: a cold start's first frame, before (Pebble) and after (the look last worn, Midnight),
// in both papers, from the test renderer only: no real window is opened and no screen is driven.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/pr314 \
//	  go test ./internal/views -run ThemeCacheShots -count=1 -v
import (
	"encoding/json"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

func themeCacheShot(t *testing.T, tt *ui.Tester, name string) {
	t.Helper()
	f, err := os.Create(filepath.Join(shotsDir(t), name+".png"))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, tt.Image()); err != nil {
		t.Fatal(err)
	}
}

func realMidnight(t *testing.T) protocol.ThemeManifest {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "packages", "core", "test", "fixtures", "themes", "midnight.json"))
	if err != nil {
		t.Fatal(err)
	}
	var m protocol.ThemeManifest
	if err := json.Unmarshal(b, &m); err != nil {
		t.Fatal(err)
	}
	return m
}

func setRealMidnight(t *testing.T, l *hints.Local) {
	m := realMidnight(t)
	l.SetLastTheme(&hints.LastTheme{ID: "midnight", Light: m.Tokens.Light, Dark: m.Tokens.Dark})
}

func cachedLook(t *testing.T, app *App, appearance string, cached bool) {
	t.Helper()
	app.Local = hints.Open("")
	app.Local.SetAppearance(appearance)
	if cached {
		setRealMidnight(t, app.Local)
	}
}

func mainFirstFrame(t *testing.T, lang i18n.Lang, appearance string, cached bool) (*App, *ui.Tester) {
	t.Helper()
	app := New(store.New(), theme.Pebble(), i18n.New(lang))
	cachedLook(t, app, appearance, cached)
	app.Status = client.Connecting
	tt := ui.NewTesterWith(app.View, 1280, 820, ui.TesterOptions{Dark: appearance == "dark", Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	return app, tt
}

func miniFirstFrame(t *testing.T, appearance string, cached bool) (*App, *ui.Tester) {
	t.Helper()
	app, _, _ := floatApp(t, i18n.EN, "quiet")
	app.Local.SetAppearance(appearance)
	if cached {
		setRealMidnight(t, app.Local)
	}
	tt := ui.NewTesterWith(app.FloatView, FloatW, 220, ui.TesterOptions{Dark: appearance == "dark", Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.Frame()
	return app, tt
}

func appFirstFrame(t *testing.T, appearance string, cached bool) (*App, *ui.Tester) {
	t.Helper()
	app := New(store.New(), theme.Pebble(), i18n.New(i18n.EN))
	cachedLook(t, app, appearance, cached)
	w := app.NewAppWin("a1b2c3")
	tt := ui.NewTesterWith(app.AppWinView(w), 600, 860, ui.TesterOptions{Dark: appearance == "dark", Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.SetTitleBar(ui.TitleBar{Height: AppWinHeadH, Left: 78})
	tt.Frame()
	return app, tt
}

func TestThemeCacheShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	theme.LoadFonts()
	for _, paper := range []string{"light", "dark"} {
		for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
			app, tt := mainFirstFrame(t, lang, paper, false)
			if app.T.Bg != theme.For(paper == "dark").Bg {
				t.Fatalf("the %s/%s before frame is not Pebble: %v", paper, lang, app.T.Bg)
			}
			themeCacheShot(t, tt, "main-before-"+paper+"-"+string(lang))
			app, tt = mainFirstFrame(t, lang, paper, true)
			want := ui.Hex("#EEF2F7")
			if paper == "dark" {
				want = ui.Hex("#0E131B")
			}
			if app.T.Bg != want {
				t.Fatalf("the %s/%s after frame is not Midnight: %v", paper, lang, app.T.Bg)
			}
			themeCacheShot(t, tt, "main-after-"+paper+"-"+string(lang))
		}

		_, tt := miniFirstFrame(t, paper, false)
		themeCacheShot(t, tt, "mini-before-"+paper)
		_, tt = miniFirstFrame(t, paper, true)
		themeCacheShot(t, tt, "mini-after-"+paper)

		_, tt = appFirstFrame(t, paper, false)
		themeCacheShot(t, tt, "app-before-"+paper)
		_, tt = appFirstFrame(t, paper, true)
		themeCacheShot(t, tt, "app-after-"+paper)
	}
}
