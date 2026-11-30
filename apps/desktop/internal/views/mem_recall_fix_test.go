package views

// D708: the 想起了 card's 改. The corrected words go back to Nowledge Mem like the Settings row's
// 改 (a new memory of the same kind supersedes the old id, whoever wrote it; D652); the card waits,
// and a refusal leaves the card as it was with one line in the failed ink. The corrected title and
// its quiet 你改过 mark are the confirmation (no standing said line). The editor is the shared
// multi-line field: a 60+ character memory wraps in it, 2–6 lines, with the whole memory in view.
// 忘掉 afterwards names the memory that now holds the words. Nothing reaches Mem here (fakes only).

import (
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// longMemory is a realistic 60+ character memory: long enough that the editor must wrap it.
const longMemory = "每周五下午发周报：先给结论和三个关键数字，再列风险和需要大家决定的事，最后是下一步；发给 Nowledge 全组和产品、设计、增长三个小组的负责人。"
const longFixed = "每周四下午发周报：先给结论和三个关键数字，再列风险和需要大家决定的事，最后是下一步；发给 Nowledge 全组和产品、设计、增长三个小组的负责人。"
const longMemoryEN = "The weekly report goes out Friday afternoons: the conclusion and three key numbers first, then risks and what the team must decide, then next steps; it goes to the whole Nowledge team and the leads of product, design and growth."
const longFixedEN = "The weekly report goes out Thursday afternoons: the conclusion and three key numbers first, then risks and what the team must decide, then next steps; it goes to the whole Nowledge team and the leads of product, design and growth."

func recalledBySeq(a *App, seq int64) *store.Recalled {
	for _, r := range a.S.Recalled {
		if r.Seq == seq {
			return r
		}
	}
	return nil
}

func TestRecallCardFixesInPlace(t *testing.T) {
	app, sent := recallApp(t, i18n.ZH)
	r := recalledBySeq(app, 4)
	if r == nil {
		t.Fatal("no recalled line at seq 4")
	}
	r.Kind = "preference" // the partner carries the memory's kind (D708)
	r.Title = longMemory  // long enough that the editor must wrap
	tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if err := tt.Click("想起了你 11 月 10 日说的"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	// The card offers Fix beside Forget and Open, matching the Settings row (D321).
	if !hasText(tt, "修改") || !hasText(tt, "忘掉") || !hasText(tt, "在 Nowledge Mem 里打开") {
		t.Fatalf("the card's actions: %q", tt.Texts())
	}
	if err := tt.Click("修改"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if app.recall.fixRecall != 4 || app.recall.fixText != longMemory {
		t.Fatalf("Fix didn't open the words in place: %#v", app.recall)
	}
	if !hasText(tt, "改好") || !hasText(tt, "取消") {
		t.Fatalf("no Save / Cancel: %q", tt.Texts())
	}

	// D708: Esc takes the editor away first (the card stays open; the second Esc closes it, D304).
	tt.Key(0, ui.KeyEscape)
	tt.Frame()
	if app.recall.fixRecall != 0 || app.recall.open != 4 {
		t.Fatalf("Esc didn't cancel the editor first: %#v", app.recall)
	}
	if err := tt.Click("修改"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()

	// D533/D708: 改好 is the row's primary, first on the left, and disabled until the words
	// changed; 取消 follows it as a text button.
	*sent = nil
	if err := tt.Click("改好"); err != nil {
		t.Fatal(err)
	}
	if len(*sent) != 0 {
		t.Fatalf("the unchanged words saved: %#v", *sent)
	}
	app.recall.fixText = longFixed
	tt.Frame()
	if err := tt.Click("改好"); err != nil {
		t.Fatal(err)
	}
	if len(*sent) != 1 {
		t.Fatalf("fix sent %#v", *sent)
	}
	if got := (*sent)[0]; got != (protocol.MemFix{T: "mem_fix", ID: "m_w1", Title: longFixed, Kind: "preference", Seq: 4}) {
		t.Fatalf("fix sent %#v", got)
	}
	tt.Frame()
	if !hasText(tt, "正在等 Nowledge Mem 回应…") {
		t.Fatalf("the card doesn't wait for Mem: %q", tt.Texts())
	}

	// Mem answered: busy ends, the reading is corrected, and its quiet 你改过 is the confirmation.
	app.Receive(protocol.ServerFrame{T: "mem_done", MemDone: &protocol.MemDone{ID: "m_w1", Op: "fix", OK: true, Title: longFixed, NewID: "m_w2", Seq: 4}})
	m := *app.S.Mem
	m.RecallFixed = []protocol.RecallFixed{{Seq: 4, Title: longFixed, MemoryID: "m_w2"}}
	app.Receive(protocol.ServerFrame{T: "settings", Mem: &m})
	tt.Frame()
	if app.recall.busySeq != 0 || app.recall.failedSeq != 0 {
		t.Fatalf("the card still waits: %#v", app.recall)
	}
	if !hasText(tt, longFixed) || !hasText(tt, "你改过") {
		t.Errorf("the card doesn't read the corrected words: %q", tt.Texts())
	}
	if hasText(tt, "好，改成") {
		t.Errorf("a standing said line repeats the change: %q", tt.Texts())
	}
	// 忘掉 names the line (the home forgets the memory that now holds it, D708).
	*sent = nil
	app.forgetNoted(r.Seq, longFixed)
	if len(*sent) != 1 || (*sent)[0] != (protocol.MemoryForget{T: "memory_forget", Seq: 4}) {
		t.Errorf("forget sent %#v", *sent)
	}
}

func TestRecallCardFixRefusedStaysAsItWas(t *testing.T) {
	app, _ := recallApp(t, i18n.ZH)
	r := recalledBySeq(app, 4)
	if r == nil {
		t.Fatal("no recalled line at seq 4")
	}
	r.Title = longMemory
	tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if err := tt.Click("想起了你 11 月 10 日说的"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	app.recallFix(r, r.MemoryID, longFixed, r.Kind)
	app.Receive(protocol.ServerFrame{T: "mem_done", MemDone: &protocol.MemDone{ID: "m_w1", Op: "fix", OK: false, Why: "signed_out", Seq: 4}})
	tt.Frame()
	if app.recall.busySeq != 0 || app.recall.failedSeq != 4 || app.recall.failedOp != "fix" {
		t.Fatalf("the refusal didn't settle on the card: %#v", app.recall)
	}
	if !hasText(tt, "没改成功") || !hasText(tt, "登录失效") {
		t.Fatalf("no failed line with why: %q", tt.Texts())
	}
	// The card's reading is unchanged and the actions are still there for a retry.
	if !hasText(tt, longMemory) || !hasText(tt, "修改") || !hasText(tt, "忘掉") {
		t.Errorf("the card after a refusal: %q", tt.Texts())
	}
	if strings.Contains(strings.Join(tt.Texts(), "\n"), "好，改成") {
		t.Errorf("a refusal says the correction went through")
	}
}

// A past conversation with another tool has no memory to fix (D433): Open is its only action.
func TestRecallCardThreadHasNoFix(t *testing.T) {
	app, _ := recallApp(t, i18n.ZH)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		recallEv(8, protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: "上周那个 flaky 测试后来怎么修好的？"}),
		recallEv(9, protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "它抢在索引建立前跑了，现在先等 indexReady()。", ReplyTo: 8}),
		recallEv(10, protocol.OriginPartner, protocol.KindMemoryRecalled, protocol.MemoryRecalled{MemoryID: "t_1", Title: "Fix flaky recall test", By: "tool", From: "Codex", Thread: true, Date: "2026-11-12", AboutSeq: 9, ReplyTo: 8}),
	}})
	tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if err := tt.Click("想起了你 11 月 12 日和 Codex 聊的"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if !hasText(tt, "你和 Codex 的对话") || !hasText(tt, "在 Nowledge Mem 里打开") {
		t.Fatalf("the thread card: %q", tt.Texts())
	}
	if hasText(tt, "修改") || hasText(tt, "忘掉") {
		t.Errorf("a thread card offers a fix or a forget: %q", tt.Texts())
	}
}
