package views

import (
	"encoding/json"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING: 交给 Ducter / Hand it to Ducter on the Mac. A handed-over conversation too large to
// resume says so in its steps; Past tasks' card for a session still open offers 等你在那边退出就接上
// instead of a dead end, and says it waits once the home took it.
func TestHandoverWords(t *testing.T) {
	for _, c := range []struct {
		lang                       i18n.Lang
		large, open, wait, waiting string
	}{
		{"zh", "这段对话太长，没有整段接回来：新会话从它自己的摘要和交接说明接着做", "还在 Claude Code 里开着", "等你在那边退出就接上", "等你退出就接上"},
		{"en", "This conversation is too long to pick up whole: a new session carries on from its own summary and hand-over", "Still open in Claude Code", "Pick it up when you close it there", "Picked up when you close it"},
	} {
		app, _ := iaApp(t, c.lang)
		b, ok := noteOf("its Claude Code transcript is too large to resume; a new session carries it on", json.RawMessage(`{"fresh":"large"}`))
		if !ok || b.Say != "fresh_large" {
			t.Fatalf("large: %+v %v", b, ok)
		}
		if got := app.L.T("note." + b.Say); got != c.large {
			t.Errorf("%s note: %q", c.lang, got)
		}
		if got := app.L.T("past.out.open", "Claude Code"); got != c.open {
			t.Errorf("%s open: %q", c.lang, got)
		}
		if got := app.L.T("past.out.wait"); got != c.wait {
			t.Errorf("%s wait: %q", c.lang, got)
		}
		// Refused as still open: the card offers the wait; the home's yes: it waits.
		app.past.adopting = "claude-code:abc"
		app.outsideAdopted(&protocol.PastFrame{Agent: "claude-code", ID: "abc", Open: "running"})
		if !app.past.stillOpen["claude-code:abc"] || app.past.outMsg != "" {
			t.Errorf("%s still open: %+v %q", c.lang, app.past.stillOpen, app.past.outMsg)
		}
		app.past.adopting = "claude-code:abc"
		app.outsideAdopted(&protocol.PastFrame{Agent: "claude-code", ID: "abc", OK: true, Waiting: true})
		if !app.past.waiting["claude-code:abc"] || app.past.stillOpen["claude-code:abc"] {
			t.Errorf("%s waiting: %+v %+v", c.lang, app.past.waiting, app.past.stillOpen)
		}
		if got := app.L.T("past.out.waiting"); got != c.waiting {
			t.Errorf("%s waiting words: %q", c.lang, got)
		}
	}
}
