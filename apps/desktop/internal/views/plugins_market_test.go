package views

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (D677 part 4): Plugins as a clay marketplace. The fixture is the local copy of the
// official plugin repository (.plugins-repo/repo), read as data: every plugin its index lists, its
// manifest, Midnight's theme.json and each importer's own icon. No app is named here.

const officialURL = "https://github.com/wey-gu/ducter-plugins"

type repoPlugin struct {
	ID      string             `json:"id"`
	Kind    string             `json:"kind"`
	Version string             `json:"version"`
	Name    protocol.ThemeName `json:"name"`
	Summary *protocol.ThemeName
	App     struct {
		Name string `json:"name"`
		Icon string `json:"icon"`
	} `json:"app"`
	Reads []string             `json:"reads"`
	Uses  []protocol.ImportUse `json:"uses"`
	// filled from the folder
	icon         string
	theme        *protocol.ThemeManifest
	commit, hash string
}

// officialRepo reads the local official repository; the test skips where it isn't checked out.
func readOfficialRepo(t *testing.T) []repoPlugin {
	t.Helper()
	root := "../../../../.plugins-repo/repo"
	raw, err := os.ReadFile(filepath.Join(root, "index.json"))
	if err != nil {
		t.Skipf("the official plugin repository is not in this checkout: %v", err)
	}
	var idx struct {
		Plugins []struct{ ID, Path, Commit, Hash string } `json:"plugins"`
	}
	if err := json.Unmarshal(raw, &idx); err != nil {
		t.Fatal(err)
	}
	var out []repoPlugin
	for _, e := range idx.Plugins {
		dir := filepath.Join(root, e.Path)
		mb, err := os.ReadFile(filepath.Join(dir, "ducter-plugin.json"))
		if err != nil {
			t.Fatal(err)
		}
		var p repoPlugin
		if err := json.Unmarshal(mb, &p); err != nil {
			t.Fatal(err)
		}
		var sum struct {
			Summary *protocol.ThemeName `json:"summary"`
		}
		_ = json.Unmarshal(mb, &sum)
		p.Summary = sum.Summary
		p.commit, p.hash = e.Commit, e.Hash
		if p.App.Icon != "" {
			if b, err := os.ReadFile(filepath.Join(dir, p.App.Icon)); err == nil {
				p.icon = "data:image/png;base64," + base64.StdEncoding.EncodeToString(b)
			}
		}
		if p.Kind == "theme" {
			tb, err := os.ReadFile(filepath.Join(dir, "theme.json"))
			if err != nil {
				t.Fatal(err)
			}
			var m protocol.ThemeManifest
			if err := json.Unmarshal(tb, &m); err != nil {
				t.Fatal(err)
			}
			p.theme = &m
		}
		out = append(out, p)
	}
	return out
}

// marketFrames builds the themes and imports frames for one state: market (nothing installed),
// looks (Midnight worn, the first importer brought in), offline, mismatch, withdrawn.
func marketFrames(t *testing.T, state string) (*protocol.ThemesFrame, *protocol.ImportsFrame) {
	repo := readOfficialRepo(t)
	n := len(repo)
	th := &protocol.ThemesFrame{Active: "pebble"}
	im := &protocol.ImportsFrame{Repositories: []protocol.ImportRepository{{ID: "official", URL: officialURL, Official: true, State: "ready", Plugins: &n}}}
	installedLook := state == "looks" || state == "offline" || state == "withdrawn"
	firstImporter := ""
	for _, p := range repo {
		if p.Kind == "theme" {
			if installedLook {
				th.Active = p.ID
				th.Themes = append(th.Themes, protocol.ThemeRow{ID: p.ID, Name: p.Name, Author: "Ducter", Version: p.Version, Consented: true, Active: true, Reviewed: true, Summary: p.Summary, Official: true, RepoID: "official", Theme: p.theme})
				continue
			}
			l := protocol.ImportAvailableLook{ID: p.ID, Name: p.Name, Summary: p.Summary, Author: "Ducter", Version: p.Version, Commit: p.commit, Hash: p.hash, Source: "official", SourceURL: officialURL, SourceName: "wey-gu/ducter-plugins", Official: true, Reviewed: true, Theme: p.theme}
			if state == "mismatch" {
				l.Problem, l.Theme = "hash_mismatch", nil
			}
			im.Looks = append(im.Looks, l)
			continue
		}
		online := false
		for _, u := range p.Uses {
			online = online || u.Online
		}
		if installedLook && firstImporter == "" {
			firstImporter = p.ID
			im.Sources = append(im.Sources, protocol.ImportSourceRow{ID: p.ID, App: p.App.Name, Kind: "plugin", State: "ready", Imported: 2, ImportedDay: "2026-11-28", Consented: true, Repo: officialURL, Official: true, SourceName: "wey-gu/ducter-plugins", Reads: p.Reads, Uses: p.Uses, Online: online, Reviewed: true, Icon: p.icon})
			continue
		}
		im.Available = append(im.Available, protocol.ImportAvailable{ID: p.ID, App: p.App.Name, Name: p.Name.En, Version: p.Version, Commit: p.commit, Hash: p.hash, Source: "official", SourceURL: officialURL, SourceName: "wey-gu/ducter-plugins", Official: true, Reads: p.Reads, Uses: p.Uses, Online: online, Reviewed: true, Icon: p.icon})
	}
	switch state {
	case "offline":
		im.Repositories[0].State, im.Repositories[0].Plugins = "failed", nil
		im.Looks, im.Available = nil, nil
	case "withdrawn":
		im.Withdrawn = []string{th.Themes[0].ID}
	}
	return th, im
}

func renderPlugins(t *testing.T, app *App, w, h int, dark bool) *ui.Tester {
	t.Helper()
	app.openTab(TabPlugins)
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetDark(dark)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	return tt
}

func TestPluginsMarketSaysTheState(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.S.Themes, app.S.Imports = marketFrames(t, "market")
	k := len(app.S.Imports.Looks) + len(app.S.Imports.Available)
	if got, want := app.pluginsSay(), fmt.Sprintf("还没装别的，现在是 Ducter 自带的 Pebble。官方仓库里有 %d 个可以看看。", k); got != want {
		t.Fatalf("zh head, nothing installed: %q, want %q", got, want)
	}
	app.S.Themes, app.S.Imports = marketFrames(t, "looks")
	k = len(app.S.Imports.Looks) + len(app.S.Imports.Available)
	if got, want := app.pluginsSay(), fmt.Sprintf("装了 2 个。官方仓库里还有 %d 个可以看看。", k); got != want {
		t.Fatalf("zh head, two installed: %q, want %q", got, want)
	}
	app.S.Themes, app.S.Imports = marketFrames(t, "offline")
	if got := app.pluginsSay(); got != "官方仓库现在连不上，装了的照常用。" {
		t.Fatalf("zh head, offline: %q", got)
	}
}

// The pane: the segments, the shelves, Pebble's card in use, the ghosts, the repositories; and the
// Import pane points here instead of listing what can come in.
func TestPluginsMarketShelves(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.S.Themes, app.S.Imports = marketFrames(t, "market")
	tt := renderPlugins(t, app, 1000, 900, false)
	for _, want := range []string{"全部", "装了的", "可以装的", "外观", "带进来", "页面", "连接", "快有了", "Pebble", "正在用", "试试", "装上", "官方", "只改外观，不读任何东西", "插件仓库"} {
		if _, ok := tt.Find(want); !ok {
			t.Fatalf("Plugins does not show %q", want)
		}
	}
	app.S.Themes, app.S.Imports = marketFrames(t, "mismatch")
	tt = renderPlugins(t, app, 1000, 900, false)
	if _, ok := tt.Find("内容和登记的不一样，先不打开"); !ok {
		t.Fatalf("a mismatched look is not locked")
	}
	itt := renderTab(t, app, TabImport)
	if _, ok := itt.Find("去插件"); !ok {
		t.Fatalf("Import does not point to Plugins")
	}
	if _, ok := itt.Find("可以带进来的"); ok {
		t.Fatalf("Import still lists what can come in")
	}
}

// 试试 wears the look on the whole window and nothing is sent; 换回 restores; 留着 installs.
func TestPluginsTryOnWearsThenKeeps(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.S.Themes, app.S.Imports = marketFrames(t, "market")
	tt := renderPlugins(t, app, 1000, 900, false)
	before := app.T.Bg
	n := len(*sent)
	l := app.S.Imports.Looks[0]
	app.market.try = &tryOn{id: l.ID, name: l.Name.Zh, tokens: l.Theme.Tokens, source: l.Source, until: app.Now().Add(tryLen)}
	tt.Frame()
	tt.Advance(200 * time.Millisecond)
	tt.Frame()
	if app.T.Bg != ui.Hex(l.Theme.Tokens.Light.Bg) {
		t.Fatalf("trying did not wear the look: bg=%v", app.T.Bg)
	}
	if _, ok := tt.Find("留着"); !ok {
		t.Fatalf("no try bar")
	}
	for _, f := range (*sent)[n:] {
		if _, ok := f.(protocol.ThemeInstallReq); ok {
			t.Fatalf("trying installed something")
		}
	}
	app.market.try = nil
	tt.Frame()
	tt.Advance(200 * time.Millisecond)
	tt.Frame()
	if app.T.Bg != before {
		t.Fatalf("the try did not go back: bg=%v", app.T.Bg)
	}
}

// The cards stand in the content column without overlapping, at 1000 and 1400.
func TestPluginsMarketGeometry(t *testing.T) {
	for _, w := range []int{1000, 1400} {
		app, _ := iaApp(t, i18n.EN)
		app.S.Themes, app.S.Imports = marketFrames(t, "looks")
		tt := renderPlugins(t, app, w, 1400, false)
		var boxes []ui.Rect
		for _, key := range []string{"Pebble", "Midnight"} {
			r, ok := tt.Find(key)
			if !ok {
				t.Fatalf("%d: no card %q", w, key)
			}
			if r.X < railW || r.X+r.W > float32(w) {
				t.Fatalf("%d: %q outside the content column: %v", w, key, r)
			}
			boxes = append(boxes, r)
		}
		if boxes[0].X+boxes[0].W > boxes[1].X && boxes[0].Y == boxes[1].Y {
			t.Fatalf("%d: cards overlap: %v %v", w, boxes[0], boxes[1])
		}
		_, cw := app.plugGridW(float32(w))
		if cw < 180 || cw > 270 {
			t.Fatalf("%d: a card is %v wide", w, cw)
		}
	}
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/market/mac go test ./internal/views -run PluginsMarketShots
func TestPluginsMarketShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, w := range []int{1000, 1400} {
				for _, state := range []string{"market", "looks", "offline", "mismatch", "withdrawn", "try", "sheet", "import"} {
					if (state == "offline" || state == "mismatch" || state == "withdrawn" || state == "import") && w == 1400 {
						continue
					}
					app, _ := iaApp(t, lang)
					app.Local.SetAppearance(mode)
					fs := state
					if state == "try" || state == "sheet" {
						fs = "market"
					}
					if state == "import" {
						fs = "looks"
					}
					app.S.Themes, app.S.Imports = marketFrames(t, fs)
					tab := TabPlugins
					if state == "import" {
						tab = TabImport
					}
					app.openTab(tab)
					h := 1100
					if state == "try" || state == "sheet" {
						h = 860
					}
					tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					for i := 0; i < 3; i++ {
						tt.Frame()
						tt.Advance(300 * time.Millisecond)
					}
					switch state {
					case "try":
						l := app.S.Imports.Looks[0]
						app.market.try = &tryOn{id: l.ID, name: app.pick(l.Name), tokens: l.Theme.Tokens, source: l.Source, until: app.Now().Add(tryLen)}
					case "sheet":
						av := app.S.Imports.Available[0]
						app.market.sheet = &av
					}
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(300 * time.Millisecond)
					}
					shotTester(t, tt, fmt.Sprintf("mac-plugins-%s-%d-%s-%s", state, w, lang, mode))
				}
			}
		}
	}
}
