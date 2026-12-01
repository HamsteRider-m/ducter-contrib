package views

// D-PENDING: 添加 ACP agent / Add an ACP agent on the Mac — the ACP agents shelf always there (with
// none, and with a found and a typed one), the add sheet (found on this computer, by its command,
// an add that didn't take, from a folder or git address), and the D763 sheet a found agent's Add
// opens.
//
// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/acp-add/mac go test ./internal/views -run TestAcpAddShots
import (
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func acpFound() *protocol.AcpAgentsFoundFrame {
	return &protocol.AcpAgentsFoundFrame{T: "agents_found", Found: []protocol.AcpFoundRow{
		{Key: "gemini-cli", Name: protocol.Name{En: "Gemini CLI"}, Command: "/opt/homebrew/bin/gemini", Args: []string{"--acp"}},
		{Key: "goose", Name: protocol.Name{En: "goose"}, Command: "/Users/you/.local/bin/goose", Args: []string{"acp"}},
		{Key: "qwen-code", Name: protocol.Name{En: "Qwen Code"}, Command: "/Users/you/.nvm/versions/node/v22.11.0/bin/qwen", Args: []string{"--acp"}},
	}}
}

func acpMade(id, name, cmd string, args []string, made string, on bool) protocol.AcpAgentRow {
	r := protocol.AcpAgentRow{ID: id, Name: protocol.Name{En: name}, Version: "1.0.0", Author: "Ducter", Command: cmd, Args: args, Cwd: "task", Env: []string{}, Secrets: []string{}, Acp: protocol.AcpPref{Prefer: "v1"}, Made: made}
	if on {
		r.Granted = &protocol.AgentGrant{At: time.Now().UTC().Format(time.RFC3339)}
	}
	return r
}

// acpAddApp builds Plugins in one state: shelf-empty, add, add-err, source, go-sheet, shelf-added.
func acpAddApp(t *testing.T, lang i18n.Lang, state string) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	app.S.Themes = &protocol.ThemesFrame{Active: "pebble"}
	app.S.Agents = &protocol.AcpAgentsFrame{T: "agents", Agents: []protocol.AcpAgentRow{}}
	switch state {
	case "shelf-added":
		app.S.Agents.Agents = []protocol.AcpAgentRow{
			acpMade("gemini-cli", "Gemini CLI", "/opt/homebrew/bin/gemini", []string{"--acp"}, "found", false),
			acpMade("kestrel", "Kestrel", "/Users/you/bin/kestrel", []string{"acp", "--profile", "work"}, "typed", true),
		}
	case "add", "add-err", "source":
		app.market.agentAdd = &agentAddState{}
		app.S.AgentsFound = acpFound()
		if state == "add-err" {
			app.market.agentAdd = &agentAddState{name: "Kestrel", line: "osprey --acp", errAt: "typed", err: app.L.T("plugins.agent.cant.no_command", "osprey")}
		}
		if state == "source" {
			app.market.agentAdd = &agentAddState{fromSource: true, source: "~/agents/kestrel"}
		}
	case "go-sheet":
		row := acpMade("gemini-cli", "Gemini CLI", "/opt/homebrew/bin/gemini", []string{"--acp"}, "found", false)
		app.S.Agents.Agents = []protocol.AcpAgentRow{row}
		app.market.agentSheet = &row
	}
	noteAcpAgents(app.S.Agents) // what Receive does with an agents frame (D760's coin)
	app.openTab(TabPlugins)
	return app
}

func runFrames(tt *ui.Tester) {
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(300 * time.Millisecond)
	}
}

// What each state must say: the shelf is there with none; the sheet names what it found and the
// file it will run; an add that didn't take says why; a found agent's sheet is D763's, with what
// Ducter wrote said instead of a version.
func TestAcpAddSurfaces(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") != "" {
		t.Skip("the shots test draws these")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		check := func(state string, want ...string) {
			app := acpAddApp(t, lang, state)
			tt := ui.NewTesterWith(app.View, 1000, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			runFrames(tt)
			for _, w := range want {
				if !hasText(tt, w) {
					t.Errorf("%s %s: lacks %q: %q", lang, state, w, tt.Texts())
				}
			}
		}
		L := func(k string, args ...any) string { return i18n.New(lang).T(k, args...) }
		check("shelf-empty", L("plugins.shelf.agents"), L("plugins.agent.add"), L("plugins.agent.add.help"))
		check("add", L("plugins.agent.add.found"), "Gemini CLI", "/opt/homebrew/bin/gemini --acp", "Qwen Code", L("plugins.agent.add.typed"))
		check("add-err", L("plugins.agent.cant.no_command", "osprey"))
		check("source", L("plugins.agent.add.source"), L("plugins.agent.add.from.line"))
		check("go-sheet", L("plugins.agent.sheet.runs"), "/opt/homebrew/bin/gemini --acp", L("plugins.agent.made.found"), L("plugins.agent.sheet.go"))
		check("shelf-added", "Gemini CLI", "Kestrel", L("plugins.agent.turnon"), L("plugins.agent.line.made", L("acp.v1")))
	}
}

// The add's answer opens the new agent's own sheet (D763's Go), or says why under the part it came from.
func TestAcpAddAnswer(t *testing.T) {
	app := acpAddApp(t, i18n.EN, "add")
	app.market.agentAdd.busy = "gemini-cli"
	app.S.Agents.Agents = []protocol.AcpAgentRow{acpMade("gemini-cli", "Gemini CLI", "/opt/homebrew/bin/gemini", []string{"--acp"}, "found", false)}
	app.S.AgentAdded = &protocol.AcpAgentAddedFrame{T: "agent_added", OK: true, ID: "gemini-cli"}
	app.marketInit()
	if app.market.agentAdd != nil || app.market.agentSheet == nil || app.market.agentSheet.ID != "gemini-cli" {
		t.Fatalf("the found agent's sheet did not open: %+v", app.market)
	}
	app2 := acpAddApp(t, i18n.EN, "add")
	app2.market.agentAdd.busy = "typed"
	app2.S.AgentAdded = &protocol.AcpAgentAddedFrame{T: "agent_added", OK: false, Error: "line_shell"}
	app2.marketInit()
	if ad := app2.market.agentAdd; ad == nil || ad.errAt != "typed" || !strings.Contains(ad.err, "shell") || ad.busy != "" {
		t.Fatalf("a refused add should say why under the command: %+v", ad)
	}
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/acp-add/mac go test ./internal/views -run TestAcpAddShots
func TestAcpAddShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, w := range []int{1000, 1150, 1400} {
				for _, state := range []string{"shelf-empty", "add", "add-err", "source", "go-sheet", "shelf-added"} {
					app := acpAddApp(t, lang, state)
					tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					runFrames(tt)
					shotTester(t, tt, fmt.Sprintf("mac-acpadd-%s-%d-%s-%s", state, w, lang, mode))
				}
			}
		}
	}
}
