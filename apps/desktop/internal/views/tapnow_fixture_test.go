package views

import (
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D715 (tapnow): the author's Keep page — Nowledge Mem PR Babysitter —
// with a long testable end, held PRs, one ask and its actions. It is the
// fixture for two fixes: the head's chips never draw past their column, and
// a tap that sends an action turns busy in the same frame.

const (
	tapnowEndZH = "对接手的 Mem PR 主动维护到可合并：逐条读取 change request 并修好，CI 全绿后交还给你，再通过 Bridge 回话。"
	tapnowEndEN = "Keep handed-over Mem PRs actively maintained until each can merge: read every change request, fix it, hand it back when CI is green, and answer over Bridge."
)

func tapnowEnd(lang i18n.Lang) string {
	if lang == i18n.ZH {
		return tapnowEndZH
	}
	return tapnowEndEN
}

// tapnowApp is the babysitter's page, drawn from the store without a home:
// the Keep's sheet on On hand, its page (a decision under way, two PRs held,
// a hand-off nobody took, rounds behind it), and the page open. sent is what
// the app sent (the frames the taps make).
func tapnowApp(t *testing.T, lang i18n.Lang) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, sent := pastApp(t, lang)
	now := pastNow.Add(-40 * time.Minute).UTC().Format(time.RFC3339)
	title := "Nowledge Mem PR Babysitter"
	// D481: the open question its held PR's task asks (the card on the page).
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(1, now, "default", "channel", protocol.OriginSystem, protocol.KindDecision,
			protocol.Decision{DecisionID: "d_10932", TaskID: "t_10932", Question: "e2e-linux 是 runner 断线挂的，和改动无关。要我在 #10932 上评论 /test 重跑一遍吗？", GoLabel: "评论 /test", DefaultOption: "hold", Reversible: false}),
	}})
	items := []protocol.KeepItem{
		{TaskID: "t_10932", Title: "修 #10932 的 lint，等 e2e 重跑", At: "work", PR: "nowledge-co/mem#10932"},
		{TaskID: "t_11030", Title: "处理 #11030 的评审意见", At: "work", PR: "nowledge-co/mem#11030"},
	}
	sheet := protocol.KeepSheet{
		ID: "kp_bs", Title: title, Life: "on", Run: "perItem", Since: now, Week: 3,
		Wakes: []protocol.KeepWake{{Kind: "changes"}, {Kind: "arrives"}},
		Asks:  1, Items: items, TaskIDs: []string{"t_10932", "t_11030"}, RoundsRun: 3,
		End: &protocol.KeepEnd{Sentence: tapnowEnd(lang), Look: &protocol.KeepEndLook{Kind: "pr", Ref: "nowledge-co/mem#1", What: "merged"}},
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{
		Keeps: []protocol.KeepSheet{sheet},
		Tasks: []protocol.TaskCard{
			{TaskID: "t_10932", Title: items[0].Title, Attention: protocol.Working, UpdatedAt: now},
			{TaskID: "t_11030", Title: items[1].Title, Attention: protocol.Working, UpdatedAt: now},
		},
	}})
	page := &protocol.KeepPage{
		KeepSheet: sheet,
		Said:      "做一个 Codex 的 loop agent，叫 Nowledge Mem PR babysitter：我的 agent 把 PR 交给它，它修 CI 和评审意见，一直跟到能合并，再通过 Bridge 回话。",
		Decisions: []string{"d_10932"},
		Handoffs: []protocol.HandoffLine{
			{ID: "h_11179", State: "given", Item: protocol.HandoffItem{Kind: "pr", Ref: "nowledge-co/mem#11179", Title: "修 11179 的评审意见"}, Sender: "Codex", To: title, GivenAt: pastNow.Add(-2 * time.Hour).UTC().Format(time.RFC3339), At: pastNow.Add(-2 * time.Hour).UTC().Format(time.RFC3339)},
		},
		Rounds: []protocol.KeepRound{
			{At: now, Woke: "time", Did: "#11030 的 lint 修好了，等 CI；#10932 的 e2e 断线重跑中。", Spoke: "silent", State: "done"},
			{At: pastNow.Add(-85 * time.Minute).UTC().Format(time.RFC3339), Woke: "time", Did: "又看过一次，都没有变化。", Spoke: "silent", State: "done"},
		},
	}
	if app.S.KeepPages == nil {
		app.S.KeepPages = map[string]*protocol.KeepPage{}
	}
	app.S.KeepPages["kp_bs"] = page
	app.openKeep("kp_bs")
	tt := ui.NewTesterWith(app.View, 1280, 1500, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(150 * time.Millisecond)
	}
	return app, tt, sent
}
