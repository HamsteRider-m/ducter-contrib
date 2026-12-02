package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #379: the round-done ask in the conversation, as the reporter met it: the
// person asked for a flaky test to be watched until CI is green three times,
// and the round says it is done. Evidence, not source (D75):
//
//	DUCTER_KEEP379_SHOTS=$PWD/../../../../.shots/fix379/after/mac go test ./internal/views -run KeepDoneAskShots
func keepDoneTitle(lang i18n.Lang) string {
	if lang == i18n.EN {
		return "Fix test_sync_retry until CI is green three times in a row"
	}
	return "盯着 test_sync_retry 修到 CI 连续三轮全绿"
}

func keepDoneWorld(lang i18n.Lang) []protocol.LogEvent {
	w := func(zh, en string) string {
		if lang == i18n.EN {
			return en
		}
		return zh
	}
	at := func(min int) string {
		return time.Now().Add(time.Duration(min) * time.Minute).UTC().Format(time.RFC3339Nano)
	}
	title := keepDoneTitle(lang)
	report := w(
		"Ducter：test_sync_retry 的竞态已修（#11418 加了锁），#11412、#11415、#11418 三轮 CI 全绿，没有再出现 flaky。可以结束看守。",
		"Ducter: the race in test_sync_retry is fixed (#11418 adds the lock); CI on #11412, #11415 and #11418 is green, with no flake since. The Keep can end.",
	)
	return []protocol.LogEvent{
		protocol.NewEvent(1, at(-90), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: w("mem 那个 test_sync_retry 老是 flaky，帮我修好，盯到 CI 连续三轮全绿为止", "test_sync_retry in mem keeps flaking. Fix it and watch until CI is green three times in a row")}),
		protocol.NewEvent(2, at(-89), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: w("好，我来修，每轮 CI 跑完看一次，三轮全绿就来问你要不要结束。", "On it. I'll look after each CI run and ask you once it's green three times in a row.")}),
		protocol.NewEvent(3, at(-1), "default", "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{
			DecisionID: "d_done", Question: w("「"+title+"」这一轮说做完了。结束它吗？", "“"+title+"” says it is done this round. End it?"),
			GoLabel: w("结束", "End"), HoldLabel: w("再看 6 轮", "Six more rounds"),
			DefaultOption: "go", Reversible: true, DefaultAt: time.Now().Add(24 * time.Hour).UTC().Format(time.RFC3339),
			Keep: &protocol.KeepAsk{ID: "kp_flaky", Title: title, Ask: "stall", Round: &protocol.KeepAskRound{
				Line:   w("连续三轮 CI 全绿，flaky 的测试修好了", "CI is green three times in a row; the flaky test is fixed"),
				Report: report,
				Evidence: []protocol.EvidenceRef{
					{Kind: "url", Label: "#11418", Ref: "https://github.com/nowledge-co/mem/pull/11418"},
					{Kind: "ci", Label: w("CI 3/3 全绿", "CI 3/3 green"), Ref: "https://github.com/nowledge-co/mem/actions/runs/11418"},
				},
				TaskID: "t_flaky", Done: true,
			}},
		}),
	}
}

func TestKeepDoneAskShots(t *testing.T) {
	dir := os.Getenv("DUCTER_KEEP379_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_KEEP379_SHOTS not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			paper := "light"
			if dark {
				paper = "dark"
			}
			for _, wd := range []int{1000, 1150, 1400} {
				for _, st := range []string{"closed", "details"} {
					app, _ := iaApp(t, lang)
					app.Status = client.Connected
					app.LocaleFixed = true
					app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{TaskID: "t_flaky", Title: keepDoneTitle(lang), Persona: "default", Harness: "codex", Attention: protocol.Blocked}}}})
					app.Receive(protocol.ServerFrame{T: "events", Events: keepDoneWorld(lang)})
					app.Route = RouteConversation
					tt := ui.NewTesterWith(app.View, wd, 820, ui.TesterOptions{})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetDark(dark)
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(300 * time.Millisecond)
					}
					if st == "details" {
						if err := tt.Click(i18n.New(lang).T("details.show")); err != nil {
							t.Logf("%s %s %d: no Details (%v)", lang, paper, wd, err)
							continue
						}
						for i := 0; i < 4; i++ {
							tt.Frame()
							tt.Advance(300 * time.Millisecond)
						}
					}
					out, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%d-%s-%s-%s.png", wd, lang, paper, st)))
					if err != nil {
						t.Fatal(err)
					}
					if err := png.Encode(out, tt.Image()); err != nil {
						t.Fatal(err)
					}
					out.Close()
				}
			}
		}
	}
}
