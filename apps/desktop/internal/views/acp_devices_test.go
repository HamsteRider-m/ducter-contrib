package views

// D-PENDING: a computer's own ACP agents on its card — the 再登录一个 panel with the ACP part (three
// found; none found; by its command), an added agent's tile and its detail (D763's sheet in the
// panel's own look, off then on), a worker that can't answer yet, and Plugins with no ACP shelf.
//
// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/acp-devices/mac go test ./internal/views -run TestAcpDevicesShots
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

func acpFound(none bool) *protocol.AcpAgentsFoundFrame {
	f := &protocol.AcpAgentsFoundFrame{T: "agents_found", Device: "local", Found: []protocol.AcpFoundRow{}}
	if none {
		return f
	}
	f.Found = []protocol.AcpFoundRow{
		{Key: "gemini-cli", Name: protocol.Name{En: "Gemini CLI"}, Command: "/opt/homebrew/bin/gemini", Args: []string{"--acp"}},
		{Key: "goose", Name: protocol.Name{En: "goose"}, Command: "/Users/you/.local/bin/goose", Args: []string{"acp"}},
		{Key: "qwen-code", Name: protocol.Name{En: "Qwen Code"}, Command: "/Users/you/.nvm/versions/node/v22.11.0/bin/qwen", Args: []string{"--acp"}},
	}
	return f
}

func acpMade(id, name, cmd string, args []string, made string, on bool) protocol.AcpAgentRow {
	r := protocol.AcpAgentRow{ID: id, Name: protocol.Name{En: name}, Version: "1.0.0", Author: "Ducter", Command: cmd, Args: args, Cwd: "task", Env: []string{}, Secrets: []string{}, Acp: protocol.AcpPref{Prefer: "v1"}, Made: made}
	if on {
		r.Granted = &protocol.AgentGrant{At: time.Now().UTC().Format(time.RFC3339)}
	}
	return r
}

// acpHome is the home's card as a person has it: three agents signed in, Cursor not there, and
// Gemini CLI as an ACP agent when it was added (off until its Go, or on).
func acpHome(added string) protocol.DeviceView {
	hs := []protocol.DeviceHarness{
		{Harness: "claude-code", Installed: true, LoggedIn: true, Version: "2.1.322", How: "npm", CanBePartner: true},
		{Harness: "codex", Installed: true, LoggedIn: true, Version: "0.169.1", How: "npm", CanBePartner: true},
		{Harness: "pi", Installed: true, LoggedIn: true},
		{Harness: "cursor", Installable: true},
	}
	if added != "" {
		hs = append(hs, protocol.DeviceHarness{Harness: "gemini-cli", Name: "Gemini CLI", Acp: true, Installed: true, LoggedIn: added == "on"})
	}
	dv := entryHome()
	dv.Name = "Ada's Mac mini"
	dv.Kind = "desktop"
	dv.Platform = "darwin-arm64"
	dv.Harnesses = hs
	return dv
}

// acpDevApp builds Your devices › the home in one state: found, none, typed, sheet, on, worker-old,
// plugins.
func acpDevApp(t *testing.T, lang i18n.Lang, state string) (*App, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.LocaleFixed = true
	added := map[string]string{"sheet": "off", "on": "on"}[state]
	devs := []protocol.DeviceView{acpHome(added)}
	if state == "worker-old" {
		devs = append(devs, haswell(protocol.DeviceHarness{Harness: "claude-code", Installed: true, LoggedIn: true}))
	}
	app.Receive(protocol.ServerFrame{T: "devices", Devices: devs})
	if state == "plugins" {
		app.S.Themes = &protocol.ThemesFrame{Active: "pebble"}
		app.openTab(TabPlugins)
		return app, sent
	}
	app.Route = RouteDevices
	switch state {
	case "found", "none", "typed":
		app.devState().card.sheet.coin = coinKey("local", "+")
		app.Receive(protocol.ServerFrame{T: "agents_found", AgentsFound: acpFound(state == "none")})
		if state == "typed" {
			app.dev.acp.add = &acpAddState{device: "local", open: true, name: "Kestrel", line: "kestrel --acp"}
		}
	case "sheet", "on":
		app.devState().card.sheet.coin = coinKey("local", "gemini-cli")
		app.Receive(protocol.ServerFrame{T: "agents", Agents: &protocol.AcpAgentsFrame{T: "agents", Device: "local", Agents: []protocol.AcpAgentRow{acpMade("gemini-cli", "Gemini CLI", "/opt/homebrew/bin/gemini", []string{"--acp"}, "found", added == "on")}}})
	case "worker-old":
		app.devState().sel = "hw1"
		app.devState().card.sheet.coin = coinKey("hw1", "+")
		app.Receive(protocol.ServerFrame{T: "agents_found", AgentsFound: &protocol.AcpAgentsFoundFrame{T: "agents_found", Device: "hw1", Found: []protocol.AcpFoundRow{}, Cant: "old"}})
	}
	return app, sent
}

func acpFrames(tt *ui.Tester) {
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(300 * time.Millisecond)
	}
}

// What each state says: the computer's own name on the ACP part, what was found with the file it
// runs, the tile's detail with what it will run and its Go, and Plugins with no ACP shelf.
func TestAcpDevicesSurfaces(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") != "" {
		t.Skip("the shots test draws these")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := func(k string, args ...any) string { return i18n.New(lang).T(k, args...) }
		check := func(state string, want []string, not []string) {
			app, _ := acpDevApp(t, lang, state)
			tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			acpFrames(tt)
			for _, w := range want {
				if !hasText(tt, w) {
					t.Errorf("%s %s: lacks %q: %q", lang, state, w, tt.Texts())
				}
			}
			for _, w := range not {
				if hasText(tt, w) {
					t.Errorf("%s %s: should not say %q", lang, state, w)
				}
			}
		}
		check("found", []string{L("acp.dev.found", "Ada's Mac mini"), "Gemini CLI", "/opt/homebrew/bin/gemini --acp", "Qwen Code", L("acp.dev.typed")}, nil)
		check("none", []string{L("acp.dev.none", "Ada's Mac mini"), L("acp.dev.typed")}, []string{"Gemini CLI"})
		check("typed", []string{L("acp.dev.name"), L("acp.dev.line"), L("acp.dev.line.note", "Ada's Mac mini"), L("acp.dev.from.source")}, nil)
		check("sheet", []string{L("acp.dev.will"), "/opt/homebrew/bin/gemini --acp", L("acp.dev.made.found", "Ada's Mac mini"), L("acp.dev.turnon"), L("acp.dev.off")}, nil)
		check("on", []string{L("acp.dev.on"), L("acp.dev.on.line", "ACP v1"), L("acp.dev.turnoff")}, []string{L("acp.dev.will")})
		check("worker-old", []string{L("acp.dev.old", "haswell")}, nil)
		check("plugins", nil, []string{"ACP agent"})
	}
}

// Every ask names its computer; an add's answer opens the new tile, or says why under its part.
func TestAcpDevicesAsksAndAnswers(t *testing.T) {
	app, sent := acpDevApp(t, i18n.EN, "found")
	tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	acpFrames(tt)
	finds := 0
	for _, f := range *sent {
		if r, ok := f.(protocol.AgentsFindReq); ok {
			finds++
			if r.Device != "local" {
				t.Fatalf("find without its computer: %+v", r)
			}
		}
	}
	if finds != 1 {
		t.Fatalf("the open panel asks once, not every frame: %d finds", finds)
	}
	// An add of a found one, answered: the new tile opens on its own detail.
	app.dev.acp.add = &acpAddState{device: "local", busy: "gemini-cli"}
	app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{acpHome("off")}})
	app.Receive(protocol.ServerFrame{T: "agent_added", AgentAdded: &protocol.AcpAgentAddedFrame{T: "agent_added", Device: "local", OK: true, ID: "gemini-cli"}})
	acpFrames(tt)
	if got := app.devState().card.sheet.coin; got != coinKey("local", "gemini-cli") {
		t.Fatalf("the new tile did not open: %q", got)
	}
	// A typed add refused: said under the command, the busy button back.
	app.dev.acp.add = &acpAddState{device: "local", open: true, busy: "typed", name: "Osprey", line: "osprey | tee"}
	app.Receive(protocol.ServerFrame{T: "agent_added", AgentAdded: &protocol.AcpAgentAddedFrame{T: "agent_added", Device: "local", OK: false, Error: "line_shell"}})
	app.acpInit()
	if ad := app.dev.acp.add; ad == nil || ad.errAt != "typed" || !strings.Contains(ad.err, "shell") || ad.busy != "" {
		t.Fatalf("a refused add should say why under the command: %+v", ad)
	}
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/acp-devices/mac go test ./internal/views -run TestAcpDevicesShots
func TestAcpDevicesShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	states := []string{"found", "none", "typed", "sheet", "on", "worker-old", "plugins"}
	if ss := os.Getenv("DUCTER_SHOTS_STATES"); ss != "" {
		states = splitCSV(ss)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, w := range []int{1000, 1150, 1400} {
				for _, state := range states {
					app, _ := acpDevApp(t, lang, state)
					tt := ui.NewTesterWith(app.View, w, 1100, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					acpFrames(tt)
					shotTester(t, tt, fmt.Sprintf("mac-acpdev-%s-%d-%s-%s", state, w, lang, mode))
				}
			}
		}
	}
}
