package views

// issue #343 (supersedes D749): the ACP agent plugin's visible moments beyond its computer's card
// (D-PENDING: found, added and turned on there, acp_devices_test.go) — the agent in the New task's
// who list (named by its plugin name), and a task running on it with its degraded line under who
// does it.
//
// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/acp-plugin/mac go test ./internal/views -run TestAcpPluginShots
//
// The states: who (the New task candidate list), task (an opened task on the agent, its degraded line).
import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func acpRow(id, label string, granted bool) protocol.AcpAgentRow {
	r := protocol.AcpAgentRow{
		ID: id, Name: protocol.Name{En: label, Zh: label}, Version: "0.9.2", Author: "Example",
		Command: "kestrel", Args: []string{"acp"}, Cwd: "task",
		Env: []string{"KESTREL_TOKEN", "KESTREL_REGION"}, Secrets: []string{"KESTREL_TOKEN"},
		Mcp: []string{"ducter"},
		Acp: protocol.AcpPref{Prefer: "v2", Fallback: true},
	}
	if granted {
		r.Granted = &protocol.AgentGrant{Env: []string{"KESTREL_TOKEN", "KESTREL_REGION"}, Secrets: []string{"KESTREL_TOKEN"}, Mcp: []string{"ducter"}, At: time.Now().UTC().Format(time.RFC3339)}
	}
	return r
}

// acpShotsApp builds one surface for one state (who / task).
func acpShotsApp(t *testing.T, lang i18n.Lang, state string) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	switch state {
	case "who":
		app.S.Themes = &protocol.ThemesFrame{Active: "pebble"}
		app.Receive(protocol.ServerFrame{T: "task_new_options", Places: []protocol.PlaceChoice{{Place: protocol.Place{Kind: "none"}}}, Candidates: []protocol.Candidate{
			{Harness: "claude-code", Reason: protocol.CandidateReason{Kind: "fit"}, Current: true},
			{Harness: "kestrel", Name: "Kestrel", Reason: protocol.CandidateReason{Kind: "fast"}},
		}})
		app.drainNewTask()
		app.OpenNewTask(nil)
	case "task":
		now := time.Now().UTC().Format(time.RFC3339)
		app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
			protocol.NewEvent(1, now, "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: "把这三个 PR 接过来看看。"}),
		}})
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{
			TaskID: "t_acp", Persona: "default", Title: "审一下 acp-rfc 的改动", Project: "", Place: protocol.Place{Kind: "none"},
			Harness: "kestrel", HarnessName: "Kestrel", Acp: &protocol.AcpCapabilities{Version: 2, Spec: "agentclientprotocol 2.0 (Preview) — the schema of @agentclientprotocol/sdk 1.9.0", Resume: false, Tools: true, Streaming: true, Degraded: []string{"steer", "resume", "mcp"}},
			Attention: protocol.Working, Residency: protocol.Hot, UpdatedAt: now,
		}}, Waiters: []protocol.Waiter{}}})
		app.OpenTask("t_acp")
	}
	return app
}

// The surfaces say what they must: the who list names the plugin (never its id), and the task
// card's degraded line is in plain words.
func TestAcpPluginSurfaces(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") != "" {
		t.Skip("the shots test draws these")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app3 := acpShotsApp(t, lang, "who")
		tt3 := ui.NewTesterWith(app3.View, 1000, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		for i := 0; i < 3; i++ {
			tt3.Frame()
			tt3.Advance(200 * time.Millisecond)
		}
		app3.nt.whoOpen = true
		tt3.Frame()
		if !hasText(tt3, "Kestrel") {
			t.Errorf("%s: the who list does not name the plugin agent: %q", lang, tt3.Texts())
		}
		app4 := acpShotsApp(t, lang, "task")
		tt4 := ui.NewTesterWith(app4.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		for i := 0; i < 3; i++ {
			tt4.Frame()
			tt4.Advance(200 * time.Millisecond)
		}
		for _, want := range []string{app4.L.T("acp.cant.steer"), app4.L.T("acp.cant.resume")} {
			if !hasText(tt4, want) {
				t.Errorf("%s: the task card lacks the degraded line %q: %q", lang, want, tt4.Texts())
			}
		}
	}
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/acp-plugin/mac go test ./internal/views -run TestAcpPluginShots
func TestAcpPluginShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	widths := []int{1000, 1180}
	if ws := os.Getenv("DUCTER_SHOTS_WIDTHS"); ws != "" {
		widths = nil
		for _, x := range splitCSV(ws) {
			var n int
			fmt.Sscanf(x, "%d", &n)
			widths = append(widths, n)
		}
	}
	states := []string{"who", "task"}
	if ss := os.Getenv("DUCTER_SHOTS_STATES"); ss != "" {
		states = splitCSV(ss)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, w := range widths {
				for _, state := range states {
					app := acpShotsApp(t, lang, state)
					h := 1100
					tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					if state == "who" {
						app.nt.whoOpen = true
					}
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(300 * time.Millisecond)
					}
					shotTester(t, tt, fmt.Sprintf("mac-acp-%s-%d-%s-%s", state, w, lang, mode))
				}
			}
		}
	}
}

func splitCSV(s string) []string {
	var out []string
	cur := ""
	for _, r := range s {
		if r == ',' {
			out = append(out, cur)
			cur = ""
			continue
		}
		cur += string(r)
	}
	if cur != "" {
		out = append(out, cur)
	}
	return out
}

// The shots land in the topic's own folder: .shots/acp-plugin/mac.
func shotsDirAcp() string {
	root := os.Getenv("DUCTER_SHOTS_DIR")
	if root == "" {
		root = filepath.Join("..", "..", "..", "..", ".shots")
	}
	dir := filepath.Join(root, "acp-plugin", "mac")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		panic(err)
	}
	return dir
}
