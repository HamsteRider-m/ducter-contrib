package views

// D-PENDING: the 想起了 card for a past conversation with another AI tool (D433) shows which part of it
// the answer leaned on: the lines Nowledge Mem returned to that turn's search, each with who said it
// (你 / the tool), and 不再显示这条 / Don't show this again, which only hides the line (the
// conversation is the tool's; nothing is written to Mem). An older line without lines keeps the
// card as it was. The web has the same rules (apps/web/test/mem-thread-lines.test.ts). Fakes only.

import (
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

type threadWords struct{ ask, said, title, you, tool, line, open, hide, leaned, oldWhy string }

var threadSeed = map[i18n.Lang]threadWords{
	i18n.ZH: {
		ask: "上周那个 recall 测试老挂，后来怎么修好的？", said: "它抢在索引建好之前就查了。现在测试先等 indexReady()，再发第一个查询。",
		title: "修 recall 测试的偶发失败", you: "那个 recall 测试又挂了，十次里挂两三次", tool: "它在索引建好之前就开始查了；先 await indexReady()，再发第一个查询。",
		line: "想起了你 11 月 12 日和 Codex 聊的", open: "在 Nowledge Mem 里打开", hide: "不再显示这条", leaned: "我刚才的回答用到了这几句。", oldWhy: "我刚才的回答用到了这段对话。",
	},
	i18n.EN: {
		ask: "How did I fix that flaky recall test last week?", said: "It queried before the index was built. The test now awaits indexReady() before its first query.",
		title: "Fix flaky recall test", you: "the recall test is flaky again, two or three runs in ten", tool: "It queries before the index is built; await indexReady() before the first query.",
		line: "Remembered your talk with Codex on Nov 12", open: "Open in Nowledge Mem", hide: "Don't show this again", leaned: "My answer just now leaned on these lines.", oldWhy: "My answer just now leaned on this conversation.",
	},
}

func threadApp(t *testing.T, lang i18n.Lang, lines bool) (*App, *[]any) {
	t.Helper()
	app, sent := recallApp(t, lang)
	w := threadSeed[lang]
	rc := protocol.MemoryRecalled{MemoryID: "t_flaky", Title: w.title, By: "tool", From: "Codex", Thread: true, Date: "2026-11-12", AboutSeq: 9, ReplyTo: 8}
	if lines {
		rc.Lines = []protocol.RecallThreadLine{{Who: "user", Text: w.you}, {Who: "assistant", Text: w.tool}}
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		recallEv(8, protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: w.ask}),
		recallEv(9, protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: w.said, ReplyTo: 8}),
		recallEv(10, protocol.OriginPartner, protocol.KindMemoryRecalled, rc),
	}})
	return app, sent
}

func TestRecallThreadCardShowsItsLines(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		w := threadSeed[lang]
		app, _ := threadApp(t, lang, true)
		tt := ui.NewTesterWith(app.View, 1280, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		if err := tt.Click(w.line); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		for _, s := range []string{w.you, w.tool, w.leaned, w.hide, w.open, "Codex"} {
			if !hasText(tt, s) {
				t.Errorf("%s: the thread card lacks %q: %q", lang, s, tt.Texts())
			}
		}
		if !hasText(tt, map[i18n.Lang]string{i18n.ZH: "你", i18n.EN: "You"}[lang]) {
			t.Errorf("%s: the person's line has no speaker", lang)
		}
		if hasText(tt, w.oldWhy) {
			t.Errorf("%s: the card says the whole conversation when it shows its lines", lang)
		}
		// Still the tool's conversation: nothing to fix or forget (D433).
		if hasExact(tt, app.L.T("learned.fix")) || hasExact(tt, app.L.T("partner.memory.forget")) {
			t.Errorf("%s: a thread card offers a fix or a forget: %q", lang, tt.Texts())
		}
	}
}

func TestRecallThreadCardWithoutLinesKeepsItsWords(t *testing.T) {
	w := threadSeed[i18n.ZH]
	app, _ := threadApp(t, i18n.ZH, false)
	tt := ui.NewTesterWith(app.View, 1280, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if err := tt.Click(w.line); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if !hasText(tt, w.oldWhy) || hasText(tt, w.leaned) {
		t.Errorf("an older line without lines changed its words: %q", tt.Texts())
	}
	if !hasText(tt, w.hide) {
		t.Errorf("an older line can't be hidden: %q", tt.Texts())
	}
}

func TestRecallThreadCardHidesTheLineOnly(t *testing.T) {
	w := threadSeed[i18n.ZH]
	app, sent := threadApp(t, i18n.ZH, true)
	tt := ui.NewTesterWith(app.View, 1280, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if err := tt.Click(w.line); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if err := tt.Click(w.hide); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	var got *protocol.MemoryForget
	for _, f := range *sent {
		if m, ok := f.(protocol.MemoryForget); ok {
			got = &m
		}
	}
	if got == nil || got.Seq != 10 {
		t.Fatalf("hide sent %#v, want memory_forget for seq 10 (the home only hides a thread line)", got)
	}
	if hasText(tt, w.line) || hasText(tt, w.tool) {
		t.Errorf("the line or its card is still there: %q", tt.Texts())
	}
}
