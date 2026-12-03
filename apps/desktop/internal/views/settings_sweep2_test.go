package views

// The settings sweep, pass 2 (2026-12-04) on the Mac: Memory's 详情 carries the shared text
// action's chevron; 做事的规则's closed line is one rule per line, folded at two; 做事的's head mark
// is the partner's own figure when it picks, an agent's coin only when every task goes to that
// agent; an open row drops its closed-state line. The web's settings-sweep2.test.ts holds the web's
// half and reads both clients' 更多 order.

import (
	"os"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestMemoryDetailsHasTheTextActionsChevron(t *testing.T) {
	for _, f := range []string{"memory_pane.go", "peers_pane.go"} {
		b, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(b), `a.L.T("mem.details"), "Nowledge Mem", a.memDetails, 0)`) ||
			strings.Contains(string(b), `a.L.T("mem.details"), "Nowledge Mem", a.peersStuckFact, 0)`) {
			t.Errorf("%s: 详情 is a text action with no chevron again", f)
		}
	}
	b, _ := os.ReadFile("memory_pane.go")
	if !strings.Contains(string(b), `map[bool]int{false: 1, true: 2}[a.memDetails]`) {
		t.Errorf("Memory's 详情 doesn't turn its chevron down while open")
	}
}

func TestRulesFoldOnePerLineFoldedAtTwo(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		if got := app.rulesFold([]string{"a"}); got != "a" {
			t.Errorf("%s one: %q", lang, got)
		}
		if got := app.rulesFold([]string{"a", "b"}); got != "a\nb" {
			t.Errorf("%s two: %q", lang, got)
		}
		if got, want := app.rulesFold([]string{"a", "b", "c"}), "a\n"+app.L.T("loadout.rules.more", 2); got != want {
			t.Errorf("%s three: %q, want %q", lang, got, want)
		}
		if strings.Contains(app.rulesFold([]string{"a", "b", "c", "d"}), app.L.T("acct.sep")) {
			t.Errorf("%s: the rules are joined with 、 again", lang)
		}
	}
}

// partnerWith renders the Partner pane with the given agents signed in, noting each figure drawn.
func partnerWith(t *testing.T, lang i18n.Lang, agents ...string) (*App, *ui.Tester, *[]drawnFig) {
	app, _ := iaApp(t, lang)
	app.OpenPartner()
	app.Receive(settingsFrame())
	var hs []protocol.DeviceHarness
	for _, h := range agents {
		hs = append(hs, protocol.DeviceHarness{Harness: h, Installed: true, LoggedIn: true, CanBePartner: true})
	}
	dev := readyFrame()
	dev.Devices[0].Harnesses = hs
	app.Receive(dev)
	app.Receive(protocol.ServerFrame{T: "first_screen", First: &protocol.FirstScreen{Visit: "returning"}})
	figs := &[]drawnFig{}
	app.figs = figs
	tt := ui.NewTesterWith(app.View, 1150, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	for i := 0; i < 4; i++ {
		tt.Frame()
	}
	return app, tt, figs
}

func TestTasksHeadMarkIsThePartnersWhenItPicks(t *testing.T) {
	drew := func(figs *[]drawnFig) bool {
		for _, f := range *figs {
			if f.Key == "stone:tasks-pick" {
				return true
			}
		}
		return false
	}
	app, tt, figs := partnerWith(t, i18n.ZH, "codex", "claude-code")
	if !hasText(tt, app.L.T("loadout.tasks.how")) {
		t.Fatalf("做事的 doesn't say it picks: %q", tt.Texts())
	}
	if !drew(figs) {
		t.Errorf("做事的 says 我挑 under one agent's coin, not the partner's figure")
	}
	app, tt, figs = partnerWith(t, i18n.ZH, "codex")
	if !hasText(tt, app.L.T("loadout.tasks.only", "Codex")) {
		t.Fatalf("one agent: 做事的 doesn't say every task goes to it: %q", tt.Texts())
	}
	if drew(figs) {
		t.Errorf("one agent: every task goes to Codex, yet the mark is the partner's figure")
	}
}

func TestOpenRowDropsItsClosedLine(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := partnerWith(t, lang, "codex", "claude-code")
		state := app.L.T("partner.trust.state")
		if !hasText(tt, state) {
			t.Fatalf("%s: 要不要先问 closed doesn't say where it stands: %q", lang, tt.Texts())
		}
		if err := tt.Click(app.L.T("partner.trust.title")); err != nil {
			t.Fatal(err)
		}
		for i := 0; i < 3; i++ {
			tt.Frame()
		}
		if hasText(tt, state) {
			t.Errorf("%s: 要不要先问 open still says its closed line over what it opened", lang)
		}
		if !hasText(tt, app.L.T("partner.trust.own")) {
			t.Errorf("%s: 要不要先问 didn't open: %q", lang, tt.Texts())
		}
	}
}
