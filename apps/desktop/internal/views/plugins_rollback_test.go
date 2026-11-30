package views

// D-PENDING (research/257 #3): an update keeps the previous version of a plugin; the card's and
// the row's ⋯ offer 回到上一个版本 / Go back to the previous version through the D715 book (busy
// in the frame it lands in, a why on a no); an importer whose new version failed its first run
// says so on its row with the way back as its action. The web's market.tsx is the same pane.

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// rollbackFrames: Midnight at 0.2.0 worn, 0.1.0 kept; Lody at 0.2.0 with 0.1.0 kept, its first run
// since the update failed (failed=true) or not.
func rollbackFrames(t *testing.T, failed, lookOnly bool) (*protocol.ThemesFrame, *protocol.ImportsFrame) {
	t.Helper()
	raw, err := os.ReadFile("../../../../packages/core/test/fixtures/themes/midnight.json")
	if err != nil {
		t.Fatal(err)
	}
	var m protocol.ThemeManifest
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatal(err)
	}
	n := 3
	th := &protocol.ThemesFrame{Active: "midnight", Themes: []protocol.ThemeRow{{
		ID: "midnight", Name: protocol.ThemeName{En: "Midnight", Zh: "午夜"}, Author: "Ducter", Version: "0.2.0",
		Consented: true, Active: true, Reviewed: true, Official: true, RepoID: "official", Theme: &m,
		Previous: &protocol.PluginPrevious{Version: "0.1.0"},
	}}}
	im := &protocol.ImportsFrame{Repositories: []protocol.ImportRepository{{ID: "official", URL: officialURL, Official: true, State: "ready", Plugins: &n}}}
	if lookOnly {
		return th, im
	}
	icon := ""
	if b, err := os.ReadFile(filepath.Join("../../../../.plugins-repo/repo/plugins/lody/icon.png")); err == nil {
		icon = "data:image/png;base64," + base64.StdEncoding.EncodeToString(b)
	}
	im.Sources = []protocol.ImportSourceRow{{
		ID: "lody", App: "Lody", Kind: "plugin", State: "ready", Imported: 214, ImportedDay: "2026-11-28", Consented: true,
		Repo: officialURL, Official: true, SourceName: "wey-gu/ducter-plugins", Reads: []string{"~/.lody/**"}, Reviewed: true, Icon: icon,
		Previous: &protocol.PluginPrevious{Version: "0.1.0"}, FirstRunFailed: failed,
	}}
	return th, im
}

func renderRollback(t *testing.T, app *App, w int, dark bool) *ui.Tester {
	t.Helper()
	app.openTab(TabPlugins)
	tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetDark(dark)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	return tt
}

func sentRollback(sent []any) (look, importer []string) {
	for _, f := range sent {
		switch r := f.(type) {
		case protocol.ThemeRollbackReq:
			look = append(look, r.ID)
		case protocol.ImportRollbackReq:
			importer = append(importer, r.ID)
		}
	}
	return
}

// A look's ⋯ offers 回到上一个版本 only when a version is kept; choosing it sends one rollback and
// the card is busy until the answer, which the shelf says in one line.
func TestPluginsRollbackLookMenu(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.S.Themes, app.S.Imports = rollbackFrames(t, false, true)
	tt := renderRollback(t, app, 1180, false)
	if err := tt.Click(app.L.T("plugins.more")); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	menu := strings.Join(tt.Menu(), "|")
	if !strings.Contains(menu, "回到上一个版本") || !strings.Contains(menu, "删掉") {
		t.Fatalf("the look's ⋯ is %q", menu)
	}
	if strings.Index(menu, "回到上一个版本") > strings.Index(menu, "删掉") {
		t.Fatalf("Remove comes before the way back: %q", menu)
	}
	if err := tt.ChooseMenuItem("回到上一个版本"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	look, _ := sentRollback(*sent)
	if fmt.Sprint(look) != "[midnight]" {
		t.Fatalf("the rollback sent %v", look)
	}
	if _, ok := tt.Find("正在换回…"); !ok {
		t.Fatalf("the card is not busy while it goes back")
	}
	// A second tap while it waits sends nothing.
	app.goBack("midnight", true)
	if look, _ := sentRollback(*sent); len(look) != 1 {
		t.Fatalf("a second tap sent again: %v", look)
	}
	// The answer: the same look, worn, now its previous version; the shelf says so.
	app.Receive(protocol.ServerFrame{T: "theme_answer", Themes: &protocol.ThemesFrame{Op: "rollback", OK: true, ID: "midnight", Active: "midnight", Version: "0.1.0", From: "0.2.0"}})
	th, _ := rollbackFrames(t, false, true)
	th.Themes[0].Version, th.Themes[0].Previous = "0.1.0", nil
	app.Receive(protocol.ServerFrame{T: "themes", Themes: th})
	for i := 0; i < 3; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	if _, ok := tt.Find("正在换回…"); ok {
		t.Fatalf("still busy after the answer")
	}
	if !hasText(tt, "换回了午夜的 0.1.0 版。") {
		t.Fatalf("the shelf does not say where the look is now: %q", tt.Texts())
	}
	// Nothing kept: the ⋯ has no way back.
	if err := tt.Click(app.L.T("plugins.more")); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if strings.Contains(strings.Join(tt.Menu(), "|"), "回到上一个版本") {
		t.Fatalf("a look with nothing kept offers to go back")
	}
	tt.CloseMenu()
}

// An importer whose new version failed its first run: one line, the way back as the row's action;
// a no comes back as its why on the row.
func TestPluginsRollbackImporterFailedFirstRun(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.S.Themes, app.S.Imports = rollbackFrames(t, true, false)
	tt := renderRollback(t, app, 1180, false)
	if !hasText(tt, "新版本没能带进来") {
		t.Fatalf("the failed first run is not said: %q", tt.Texts())
	}
	if err := tt.Click(spoken(app.L, "回到上一个版本", "Lody")); err != nil {
		if err2 := tt.Click("回到上一个版本"); err2 != nil {
			t.Fatal(err, err2)
		}
	}
	tt.Frame()
	if _, imp := sentRollback(*sent); fmt.Sprint(imp) != "[lody]" {
		t.Fatalf("the row's action sent %v", imp)
	}
	if !hasText(tt, "正在换回…") {
		t.Fatalf("the row is not busy while it goes back")
	}
	app.Receive(protocol.ServerFrame{T: "import_answer", Imports: &protocol.ImportsFrame{Op: "rollback", OK: false, ID: "lody", Error: "hash_mismatch"}})
	for i := 0; i < 3; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	if !hasText(tt, "没能换回上一个版本：留着的那一版被改过，先不打开") {
		t.Fatalf("the no's why is not on the row: %q", tt.Texts())
	}
	// Tappable again after a no.
	app.goBack("lody", false)
	if _, imp := sentRollback(*sent); len(imp) != 2 {
		t.Fatalf("a tap after a no did not send again: %v", imp)
	}
	// The importer's ⋯ offers it too, whatever the row says.
	app2, _ := iaApp(t, i18n.EN)
	app2.S.Themes, app2.S.Imports = rollbackFrames(t, false, false)
	app2.S.Themes = &protocol.ThemesFrame{Active: "pebble"}
	tt2 := renderRollback(t, app2, 1180, false)
	if hasText(tt2, "The new version didn't work") {
		t.Fatalf("a row whose run worked says it failed")
	}
	if err := tt2.Click(app2.L.T("plugins.more")); err != nil {
		t.Fatal(err)
	}
	tt2.Frame()
	menu := strings.Join(tt2.Menu(), "|")
	if !strings.Contains(menu, "Go back to the previous version") || !strings.Contains(menu, "Open in Import") {
		t.Fatalf("the importer's ⋯ is %q", menu)
	}
	tt2.CloseMenu()
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/plugins-rollback go test ./internal/views -run PluginsRollbackShots
func TestPluginsRollbackShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, state := range []string{"menu", "failed", "busy", "back"} {
				app, _ := iaApp(t, lang)
				app.Local.SetAppearance(mode)
				app.S.Themes, app.S.Imports = rollbackFrames(t, state == "failed", state == "menu")
				app.openTab(TabPlugins)
				tt := ui.NewTesterWith(app.View, 1180, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				for i := 0; i < 3; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
				switch state {
				case "menu":
					if err := tt.Click(app.L.T("plugins.more")); err != nil {
						t.Fatal(err)
					}
					tt.Key(0, ui.KeyDown)
				case "busy":
					app.goBack("midnight", true)
				case "back":
					app.say("plugins-importers", app.L.T("plugins.rolledBack", "Lody", "0.1.0"))
					app.S.Imports.Sources[0].Previous = nil
				}
				for i := 0; i < 3; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
				shotTester(t, tt, fmt.Sprintf("mac-plugins-rollback-%s-1180-%s-%s", state, lang, mode))
				if state == "menu" {
					tt.CloseMenu()
				}
			}
		}
	}
}
