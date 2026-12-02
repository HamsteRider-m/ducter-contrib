package views

// D-PENDING (issue #365): the reporter's setup on the Mac. One MacBook that browses, with
// Antigravity, pi and DeepSeek Harness signed in; Antigravity on, DeepSeek Harness's Use it for
// tasks off. 做事的 / Who does the tasks and the agent's detail on Devices say
// 不在网页上做事 / Doesn't work on web pages beside Antigravity's switch (never beside pi's), and
// turning pi off says that web pages now have no AI agent, naming the ones to turn back on.
// With DUCTER_SHOTS_DIR set, the shots go there (mac-webtasks-*).

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func webTasksDevices(webOn bool) []protocol.DeviceView {
	var ab []protocol.DeviceAbility
	if webOn {
		ab = []protocol.DeviceAbility{{ID: "web", State: "on", Where: "ducter"}}
	}
	return []protocol.DeviceView{{ID: "local", Name: "MacBook", Kind: "laptop", Home: true, State: protocol.DeviceAwake, Platform: "darwin-arm64", Abilities: ab, Harnesses: []protocol.DeviceHarness{
		{Harness: "antigravity", Installed: true, LoggedIn: true, Version: "1.5.20", How: "installer", NoWebTasks: true},
		{Harness: "pi", Installed: true, LoggedIn: true, CanBePartner: true, Billing: "usage", Version: "0.71.0", How: "npm"},
		{Harness: "deepseek-harness", Installed: true, LoggedIn: true, CanBePartner: true, Billing: "usage", Version: "0.3.0", How: "npm"},
	}}}
}

func webTasksApp(t *testing.T, lang i18n.Lang, w, h int, dark bool) (*App, *ui.Tester) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status = 1 // client.Connected
	app.OpenPartner()
	f := settingsFrame()
	f.Settings.Brain = &protocol.Brain{Harness: "pi"}
	f.Settings.TaskAccounts = map[string]protocol.TaskAccount{"deepseek-harness": {Enabled: false}}
	app.Receive(f)
	app.Receive(protocol.ServerFrame{T: "devices", Devices: webTasksDevices(true)})
	app.Receive(protocol.ServerFrame{T: "first_screen", First: &protocol.FirstScreen{Visit: "returning"}})
	if dark {
		app.Local.SetAppearance("dark")
	} else {
		app.Local.SetAppearance("light")
	}
	t.Cleanup(func() { app.Local.SetAppearance("system") })
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.SetDark(dark)
	return app, tt
}

func webTasksShot(t *testing.T, tt *ui.Tester, name string) {
	if os.Getenv("DUCTER_SHOTS_DIR") != "" {
		d302Write(t, tt, name)
	}
}

func TestWebTasksLimitBesideTheSwitch365(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			for _, dark := range []bool{false, true} {
				mode := map[bool]string{false: "light", true: "dark"}[dark]
				app, tt := webTasksApp(t, lang, w, 1500, dark)
				L := app.L
				limit := L.T("switch.cant.webpages")
				app.lo.tasksOpen = true
				settle := func() {
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(300 * time.Millisecond)
					}
				}
				settle()
				if !hasText(tt, limit) {
					t.Fatalf("%s %d: no %q in 做事的: %q", lang, w, limit, tt.Texts())
				}
				// Said once, on Antigravity's row only: under its name, above pi's.
				ag, _ := tt.Find("Antigravity")
				pi, _ := tt.Find("pi")
				at, _ := tt.Find(limit)
				if strings.Count(strings.Join(tt.Texts(), "\n"), limit) != 1 || at.Y <= ag.Y || at.Y >= pi.Y {
					t.Errorf("%s %d: the limit is not Antigravity's own line (Antigravity %.0f, line %.0f, pi %.0f)", lang, w, ag.Y, at.Y, pi.Y)
				}
				webTasksShot(t, tt, "mac-webtasks-doingwork-"+itoa(int64(w))+"-"+mode+"-"+string(lang))

				// pi off, with DeepSeek Harness already off: the word says web pages now have no AI agent.
				if err := tt.Click(L.T("loadout.acct.tasks") + ", pi"); err != nil {
					t.Fatal(err)
				}
				for i := 0; i < 3; i++ {
					tt.Frame()
					tt.Advance(150 * time.Millisecond)
				}
				want := L.T("said.tasks.off.noweb", "pi", "pi"+L.T("said.tasks.web.or")+"DeepSeek Harness")
				if !hasText(tt, want) {
					t.Errorf("%s %d: after pi off, no %q: %q", lang, w, want, tt.Texts())
				}
				webTasksShot(t, tt, "mac-webtasks-doingwork-off-"+itoa(int64(w))+"-"+mode+"-"+string(lang))

				// The agent's detail on Devices: the same line under Use it for tasks.
				app.OpenDevices()
				app.devState().sel = "local"
				app.devState().card.sheet.coin = coinKey("local", "antigravity")
				settle()
				if !hasText(tt, "1.5.20") {
					t.Fatalf("%s %d: Antigravity's detail isn't open: %q", lang, w, tt.Texts())
				}
				sw, ok := tt.Find(L.T("loadout.acct.tasks"))
				at, ok2 := tt.Find(limit)
				if !ok || !ok2 || at.Y <= sw.Y || at.Y-sw.Y > 40 {
					t.Errorf("%s %d: the agent's detail doesn't say %q under Use it for tasks: %q", lang, w, limit, tt.Texts())
				}
				webTasksShot(t, tt, "mac-webtasks-agent-detail-"+itoa(int64(w))+"-"+mode+"-"+string(lang))
				// pi's detail: nothing said.
				app.devState().card.sheet.coin = coinKey("local", "pi")
				settle()
				if hasText(tt, limit) {
					t.Errorf("%s %d: pi's detail says %q", lang, w, limit)
				}
			}
		}
	}
}

// The word after a change, its four cases: only the last agent that can work on web pages, on a
// computer that browses and can be reached, says the new line.
func TestSaidTasksOffWebPages365(t *testing.T) {
	app, _ := iaApp(t, i18n.EN)
	off := map[string]protocol.TaskAccount{"deepseek-harness": {Enabled: false}}
	app.Receive(protocol.ServerFrame{T: "devices", Devices: webTasksDevices(true)})
	if got := app.saidTasksOff("pi", off); got != "Got it: pi won't get new tasks for now. That leaves no AI agent for work on web pages; turn pi or DeepSeek Harness back on if you need it." {
		t.Errorf("the last web agent off: %q", got)
	}
	if got := app.saidTasksOff("pi", nil); got != app.L.T("said.tasks.off", "pi") {
		t.Errorf("DeepSeek Harness still on: %q", got)
	}
	if got := app.saidTasksOff("antigravity", map[string]protocol.TaskAccount{"pi": {Enabled: false}}); got != app.L.T("said.tasks.off", "Antigravity") {
		t.Errorf("Antigravity off: %q", got)
	}
	app.Receive(protocol.ServerFrame{T: "devices", Devices: webTasksDevices(false)})
	if got := app.saidTasksOff("pi", off); got != app.L.T("said.tasks.off", "pi") {
		t.Errorf("no computer browses: %q", got)
	}
	zh := i18n.New(i18n.ZH)
	if got := zh.T("said.tasks.off.noweb", "pi", "pi"+zh.T("said.tasks.web.or")+"DeepSeek Harness"); got != "好，pi 先不接新的事了。这样网页上的事就没有 AI agent 能做了，需要的话再打开 pi 或 DeepSeek Harness。" {
		t.Errorf("zh: %q", got)
	}
}

// The refused web-page task's line in the conversation, as the home writes it in the person's
// language (protocol refusal.ts): the Mac draws it as it came, whole, in either language.
func TestWebTaskRefusedLine365(t *testing.T) {
	cases := map[i18n.Lang][2]string{
		i18n.ZH: {"帮我读一下这个网页，看看新版本改了什么", "现在没有 AI agent 能接「读一下这篇发布说明」：Antigravity 在 Ducter 里不做网页上的事。pi 和 DeepSeek Harness 可以做网页上的事，在 设置 › 伙伴 里把「用它做事」打开就行。"},
		i18n.EN: {"Read this page and tell me what changed in the new version", "Read the release notes page: No AI agent can take this task right now (Antigravity: it doesn't work on web pages in Ducter). pi and DeepSeek Harness can work on web pages: turn Use it for tasks back on for pi or DeepSeek Harness in Settings › Partner."},
	}
	for lang, c := range cases {
		for _, w := range []int{1000, 1400} {
			for _, dark := range []bool{false, true} {
				mode := map[bool]string{false: "light", true: "dark"}[dark]
				app, _ := iaApp(t, lang)
				app.Status = 1 // client.Connected
				app.Receive(protocol.ServerFrame{T: "first_screen", First: &protocol.FirstScreen{Visit: "returning"}})
				now := app.Now()
				app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
					protocol.NewEvent(1, now.Add(-time.Minute).UTC().Format(time.RFC3339), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: c[0]}),
					protocol.NewEvent(2, now.Add(-50*time.Second).UTC().Format(time.RFC3339), "default", "channel", protocol.OriginPartner, protocol.KindJobStatus, protocol.JobStatus{JobID: "j1", Text: c[1], State: "failed"}),
				}})
				if dark {
					app.Local.SetAppearance("dark")
				} else {
					app.Local.SetAppearance("light")
				}
				tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
				all := strings.Join(tt.Texts(), "")
				if !strings.Contains(strings.ReplaceAll(all, "\n", ""), "Antigravity") || !hasTextLike(tt.Texts(), "DeepSeek") {
					t.Errorf("%s %d: the refused line isn't drawn: %q", lang, w, tt.Texts())
				}
				webTasksShot(t, tt, "mac-webtasks-failed-"+itoa(int64(w))+"-"+mode+"-"+string(lang))
				app.Local.SetAppearance("system")
			}
		}
	}
}
