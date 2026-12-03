package views

// The settings sweep (2026-12-04) on the Mac: two of a source's rows that would read the same
// say their app; 做事的's allowance is one agent per line; every closed row of 更多 says where it
// stands; About's hero doesn't name a Mac the versions group's line to run already names. The
// web's settings-sweep.test.ts holds the phone's half.

import (
	"os"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestRowAppSaysTheAppOnlyWhenTwoReadTheSame(t *testing.T) {
	titles := []string{"w@nowledge-labs.ai", "weyl.gu@gmail.com", "w@nowledge-labs.ai", "Nowledge Labs, Inc", "Nowledge Labs, Inc", "Nowledge Community"}
	for i, want := range map[int]string{0: "Gmail", 2: "日历", 3: "Slack", 4: "Slack bot"} {
		if got := rowApp(titles, i, want); got != want {
			t.Errorf("row %d: %q, want %q", i, got, want)
		}
	}
	for i, app := range map[int]string{1: "Gmail", 5: "Discord bot"} {
		if got := rowApp(titles, i, app); got != "" {
			t.Errorf("row %d has a name of its own, yet says %q", i, got)
		}
	}
	if got := rowApp([]string{"Notion", "Notion"}, 0, "Notion"); got != "" {
		t.Errorf("an account-less row said its app twice: %q", got)
	}
}

func TestTasksAllowanceOneAgentPerLine(t *testing.T) {
	b, err := os.ReadFile("loadout.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), `strings.Join(quotas, "\n")`) {
		t.Errorf("做事的's allowance is joined into one run-on line again")
	}
	r, err := os.ReadFile("settings_rows.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(r), `strings.Split(line, "\n")`) {
		t.Errorf("openRow draws a line of several facts as one cut line")
	}
}

func TestPartnerMoreRowsSayWhereTheyStand(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, _ := iaApp(t, lang)
		app.OpenPartner()
		app.Receive(settingsFrame())
		dev := readyFrame()
		dev.Devices[0].Harnesses = append(dev.Devices[0].Harnesses,
			protocol.DeviceHarness{Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true})
		app.Receive(dev)
		app.Receive(protocol.ServerFrame{T: "first_screen", First: &protocol.FirstScreen{Visit: "returning"}})
		tt := ui.NewTesterWith(app.View, 1000, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		for i := 0; i < 4; i++ {
			tt.Frame()
		}
		handoff := L.T("handoff.state.off")
		if app.S.Settings != nil && app.S.Settings.LimitHandoff {
			handoff = L.T("handoff.row")
		}
		for _, want := range []string{handoff, L.T("partner.trust.state")} {
			if !hasText(tt, want) {
				t.Errorf("%s: 更多 doesn't say %q: %q", lang, want, tt.Texts())
			}
		}
		if app.newTasksShown() && !hasText(tt, L.T("newtasks.state.auto")) {
			t.Errorf("%s: 新任务默认 with nothing set reads blank: %q", lang, tt.Texts())
		}
		// Each line stands under its own title, on the title's edge.
		title, ok := tt.Find(L.T("partner.trust.title"))
		line, ok2 := tt.Find(L.T("partner.trust.state"))
		if !ok || !ok2 || line.Y <= title.Y || line.X != title.X {
			t.Errorf("%s: 要不要先问's line isn't under its title: %v %v", lang, title, line)
		}
	}
}

func TestAboutHeroDoesntNameAMacTheLineToRunNames(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	L := app.L
	behindMac := func(id, name string) protocol.DeviceView {
		return protocol.DeviceView{ID: id, Name: name, Version: "0.0.93", State: protocol.DeviceAwake,
			Update: &protocol.DeviceUpdate{Available: true, Latest: "0.0.94", How: "app"}}
	}
	app.S.Devices = []protocol.DeviceView{behindMac("m1", "Macbook Pro M3"), behindMac("m2", "MacBook Air")}
	app.S.UpdateAll = &protocol.UpdateAllView{
		Offer:  []protocol.UpdateAllItem{{Key: "home"}},
		NotNow: []protocol.UpdateAllNotNow{{Device: "m1", DeviceName: "Macbook Pro M3", Why: "app_old"}, {Device: "m2", DeviceName: "MacBook Air", Why: "app_old"}, {Device: "w", DeviceName: "haswell", Why: "offline"}},
	}
	lines := app.updAllNotNowLines()
	all := strings.Join(lines, "\n")
	if strings.Contains(all, "MacBook Air") || strings.Contains(all, "Macbook Pro M3") {
		t.Errorf("the hero names a Mac the line to run already names: %q", lines)
	}
	if !strings.Contains(all, L.T("upall.notnow.offline", "haswell")) {
		t.Errorf("a computer the line doesn't cover lost its why: %q", lines)
	}
}
