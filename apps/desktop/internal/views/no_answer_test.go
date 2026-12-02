package views

import (
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Issue #368: an install that ended well and the agent still doesn't
// answer on haswell (a worker): its row says so in one plain line, with the
// Node it runs under against the one it needs, its own first line, or that
// it said nothing; never back to 安装 without a word.
func noAnswerCard(setup *protocol.AgentSetupState) protocol.DeviceView {
	return haswell(
		protocol.DeviceHarness{Harness: "claude-code", Installed: true, LoggedIn: true, Version: "2.1.322", How: "npm", CanBePartner: true},
		protocol.DeviceHarness{Harness: "codex", Installed: true, LoggedIn: true, Version: "0.169.1", How: "npm", CanBePartner: true},
		protocol.DeviceHarness{Harness: "deepseek-harness", Installable: true, Setup: setup},
	)
}

var noAnswerStates = []struct {
	name  string
	setup *protocol.AgentSetupState
}{
	{"before", nil},
	{"node", &protocol.AgentSetupState{Phase: "failed", Reason: "no_answer", Node: &protocol.AgentSetupNode{Have: "20.19.2", Need: "24.9.0"}}},
	{"error", &protocol.AgentSetupState{Phase: "failed", Reason: "no_answer", Detail: "SyntaxError: Unexpected identifier 'assert'"}},
	{"silent", &protocol.AgentSetupState{Phase: "failed", Reason: "no_answer"}},
}

func noAnswerApp(t *testing.T, lang i18n.Lang, setup *protocol.AgentSetupState, dark bool) (*App, *ui.Tester) {
	app, _ := iaApp(t, lang)
	now := lendNow
	app.Now = func() time.Time { now = now.Add(time.Second); return now }
	app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{entryHome(), noAnswerCard(setup)}})
	app.Route = RouteDevices
	tt := ui.NewTesterWith(app.View, 1440, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.SetDark(dark)
	app.devState().sel = "hw1"
	app.devState().card.sheet.coin = coinKey("hw1", "+")
	tt.Frame()
	tt.Frame()
	return app, tt
}

func TestNoAnswerSaysSo(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		for _, st := range noAnswerStates[1:] {
			_, tt := noAnswerApp(t, lang, st.setup, false)
			if _, ok := tt.Find(L.T("ag.failed.no_answer")); !ok {
				t.Errorf("%s %s: the row should say %q", lang, st.name, L.T("ag.failed.no_answer"))
			}
			if _, ok := tt.Find(L.T("ag.retry")); !ok {
				t.Errorf("%s %s: the row should offer %q", lang, st.name, L.T("ag.retry"))
			}
			want := map[string]string{
				"node":   L.T("ag.no_answer.node", "24.9.0", "haswell", "20.19.2"),
				"error":  "SyntaxError: Unexpected identifier 'assert'",
				"silent": L.T("ag.no_answer.silent"),
			}[st.name]
			if _, ok := tt.Find(want); !ok {
				t.Errorf("%s %s: the row should say %q", lang, st.name, want)
			}
		}
		for _, k := range []string{"ag.failed.no_answer", "ag.no_answer.node", "ag.no_answer.silent"} {
			if got := L.T(k); got == k || got == "" {
				t.Errorf("%s: missing %s", lang, k)
			}
		}
	}
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../.shots/issue368b go test ./internal/views -run NoAnswerShots
func TestNoAnswerShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	dir := shotsDir(t)
	for _, dark := range []bool{false, true} {
		mode := "light"
		if dark {
			mode = "dark"
		}
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			for _, st := range noAnswerStates {
				_, tt := noAnswerApp(t, lang, st.setup, dark)
				f, err := os.Create(filepath.Join(dir, "mac-1440-"+string(lang)+"-"+mode+"-"+st.name+".png"))
				if err != nil {
					t.Fatal(err)
				}
				if err := png.Encode(f, tt.Image()); err != nil {
					t.Fatal(err)
				}
				f.Close()
			}
		}
	}
}
