package views

// Settings Batch D (design/reviews/2026-12-01-settings.md, "Batch D"): the words that changed —
// 你用的语言 under 怎么说话, Memory's 记得你 and the connected-empty page, Agent messaging's one
// voice and 查看 links, Notifications' 够用多久 and the one pill, Accounts' Tuwa voice row in its
// one state, Plugins' 安装 / 预览. Mac at 1180, zh and en, light and dark, with a 2x crop of each
// pane's first card.
//
//	DUCTER_SETTINGS_WORDS_SHOTS=<.shots/settings-words/mac> \
//	  go test ./internal/views -run SettingsWordsShots -count=1
import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestSettingsWordsShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SETTINGS_WORDS_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SETTINGS_WORDS_SHOTS not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	panes := []struct {
		name, tab string
		findZH    string
		seed      func(t *testing.T, app *App)
	}{
		{"partner", TabPartner, "你用的语言", seedWordsPartner},
		{"memory", TabMemory, "记得你", seedMemory},
		{"peers", TabPeers, "让它们能找到我", seedWordsPeers},
		{"notify", TabNotify, "够用多久", seedWordsNotify},
		{"accounts", TabAccounts, "去 Tuwa 录", seedWordsAccounts},
		{"plugins", TabPlugins, "安装", seedWordsPlugins},
	}
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, p := range panes {
				p := p
				paper := "light"
				if dark {
					paper = "dark"
				}
				name := "mac-" + p.name + "-1180-" + map[i18n.Lang]string{i18n.ZH: "zh", i18n.EN: "en"}[lg] + "-" + paper
				t.Run(name, func(t *testing.T) {
					app, _ := iaApp(t, lg)
					app.Receive(settingsFrame())
					p.seed(t, app)
					app.openTab(p.tab)
					tt := ui.NewTesterWith(app.View, 1180, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetDark(dark)
					for i := 0; i < 6; i++ {
						tt.Frame()
						tt.Advance(200 * time.Millisecond)
					}
					img := tt.Image()
					writePNG(t, filepath.Join(dir, name+".png"), img)
					find := p.findZH
					if lg == i18n.EN {
						find = map[string]string{
							"partner": "Languages you write in", "memory": "I remember you", "peers": "Let them reach me",
							"notify": "How long it lasts", "accounts": "Record on Tuwa", "plugins": "Install",
						}[p.name]
					}
					if r, ok := findText(tt, find); ok {
						cropAround(t, img, 1180, 1400, 0, r.Y-24, 760, 260, filepath.Join(dir, name+"-crop.png"))
					} else {
						t.Logf("no %q to crop (%s)", find, name)
					}
				})
			}
		}
	}
}

func seedWordsPartner(t *testing.T, app *App) {
	t.Helper()
	f := settingsFrame()
	f.Settings.Languages = &protocol.YourLanguages{Tags: []string{"pt-BR", "en"}, By: "inferred", Heard: []string{"pt-BR"}}
	app.Receive(f)
}

func seedWordsPeers(t *testing.T, app *App) {
	t.Helper()
	f := settingsFrame()
	f.Settings.Peers = &protocol.Peers{Reach: "own", Trusted: []string{}, Muted: []string{}}
	f.OwnAgents = []string{"claude-code", "codex"}
	f.Bridge = &protocol.BridgeView{State: "connected", Identity: "ducter", Home: "Hetzner Server", Space: &protocol.BridgeSpace{ID: "6f1c0d2e-personal", Label: "Only me"}}
	app.Receive(f)
}

func seedWordsNotify(t *testing.T, app *App) {
	t.Helper()
	f := settingsFrame()
	f.Settings.Proactive = "useful"
	b := int64(4_000_000)
	f.Settings.ProactiveBudget = &b
	app.Receive(f)
}

func seedWordsAccounts(t *testing.T, app *App) {
	t.Helper()
	app.Receive(protocol.ServerFrame{T: "connections", Connections: []protocol.ConnectionView{{
		ID: "tuwa", Name: "Tuwa", Source: "tuwa", Via: "tuwa", State: "ok",
		Phone: &protocol.PhoneView{Provider: "Tuwa", CapUSD: 10, SpentTodayUSD: 1.6, Calls: 1, Voice: &struct {
			Enrolled bool `json:"enrolled"`
			On       bool `json:"on"`
		}{}},
	}}})
}

func seedWordsPlugins(t *testing.T, app *App) {
	t.Helper()
	app.Receive(protocol.ServerFrame{T: "themes", Themes: &protocol.ThemesFrame{Active: "pebble"}})
	app.Receive(protocol.ServerFrame{T: "imports", Imports: &protocol.ImportsFrame{
		Repositories: []protocol.ImportRepository{{ID: "official", Official: true, State: "ready"}},
		Looks:        []protocol.ImportAvailableLook{{ID: "midnight", Name: protocol.ThemeName{En: "Midnight", Zh: "午夜"}, Version: "0.1.0", Source: "official", Reviewed: true}},
		Available:    []protocol.ImportAvailable{{ID: "lody", App: "Lody", Name: "Lody", Version: "1.2.0", Source: "official", Reviewed: true}},
	}})
}
