package views

import (
	"fmt"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// D677 (research/249): an opened task's composer shows how it is steered:
// the chip names the agent, model and effort even before the agent's live
// list; the box names the agent in its words' place; quiet caps say / and
// ⌘L while it is empty; the context ring warms at 70% and offers 压缩 /
// Compact where /compact reaches the agent, else 快满了 / Almost full and a
// new task that carries on.
func TestComposerShowsHowItIsSteered(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			app, sent, tt := newTaskApp(t, lang)
			ctxUI.askedU, ctxUI.memo, ctxUI.asked, ctxUI.open = map[string]time.Time{}, map[*store.Task]meterMemo{}, "", false
			L := app.L
			tt.SetSize(w, 820)
			app.OpenTask("t_newtask") // Claude Code on Opus, working
			tt.Frame()
			tt.Frame()
			// The chip before any live list: the agent, its model.
			if _, ok := tt.Find(spoken(L, "Claude Code", "Opus", "")); !ok {
				t.Fatalf("%s %d: no chip naming the agent and model before the live list: %q", lang, w, tt.Texts())
			}
			// Idle, the words' place names the agent; the caps while empty.
			tk := app.S.Tasks["t_newtask"]
			tk.State, tk.Card.Attention = nil, protocol.NeedsYou
			tt.Frame()
			if !hasPlaceholder(tt, L.T("composer.task.agent", "Claude Code")) {
				t.Fatalf("%s %d: the box doesn't name the agent", lang, w)
			}
			for _, s := range []string{L.T("composer.hint.slash"), L.T("composer.hint.focus")} {
				if !hasText(tt, s) {
					t.Fatalf("%s %d: no %q cap: %q", lang, w, s, tt.Texts())
				}
			}
			composerTuneShot(t, tt, fmt.Sprintf("composer-mac-idle-%d-%s", w, lang))
			// ⌘L puts the keyboard in the box.
			app.focusComposer = false
			app.FocusComposer()
			if !app.focusComposer {
				t.Fatalf("%s: ⌘L doesn't ask the composer for the keyboard", lang)
			}
			tt.Frame()
			// Warm at 70%: 压缩 beside the ring on Claude Code.
			at := time.Now().UTC().Format(time.RFC3339Nano)
			ts := protocol.TaskStream("t_newtask")
			ctx := func(seq int64, tokens int) protocol.LogEvent {
				return protocol.NewEvent(seq, at, "default", ts, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "t_newtask", Role: "system",
					Raw: []byte(fmt.Sprintf(`{"kind":"context","contextTokens":%d,"contextWindow":200000,"compactAt":190000}`, tokens))})
			}
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{ctx(900, 138000)}})
			tt.Frame()
			if hasText(tt, L.T("ctx.warm.compact")) {
				t.Fatalf("%s %d: 压缩 offered at 69%%", lang, w)
			}
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{ctx(901, 144000)}})
			tt.Frame()
			if !hasText(tt, L.T("ctx.warm.compact")) {
				t.Fatalf("%s %d: no 压缩 at 72%%: %q", lang, w, tt.Texts())
			}
			composerTuneShot(t, tt, fmt.Sprintf("composer-mac-warm-%d-%s", w, lang))
			click(t, tt, L.T("ctx.warm.compact"))
			if s, ok := lastFrame[protocol.TaskSend](sent); !ok || s.Text != "/compact" {
				t.Fatalf("%s: 压缩 sends the person's /compact: %+v", lang, s)
			}
			tt.Frame()
			if hasText(tt, L.T("ctx.warm.compact")) {
				t.Fatalf("%s: 压缩 stays after it was asked", lang)
			}
			// An agent /compact doesn't reach: 快满了, and the card's new task that carries on.
			ctxUI.asked = ""
			tk.Card.Harness = "antigravity"
			tt.Frame()
			if !hasText(tt, L.T("ctx.full")) || hasText(tt, L.T("ctx.warm.compact")) {
				t.Fatalf("%s %d: no 快满了 on an agent /compact doesn't reach: %q", lang, w, tt.Texts())
			}
			click(t, tt, L.T("ctx.full"))
			if !hasText(tt, L.T("ctx.fresh")) || hasText(tt, L.T("ctx.compact")) {
				t.Fatalf("%s %d: the card offers no new task that carries on: %q", lang, w, tt.Texts())
			}
			composerTuneShot(t, tt, fmt.Sprintf("composer-mac-full-%d-%s", w, lang))
			click(t, tt, L.T("ctx.fresh"))
			if !app.nt.open || app.past.from == nil || app.past.from.TaskID != "t_newtask" {
				t.Fatalf("%s: the new task doesn't carry this one on: open %v from %+v", lang, app.nt.open, app.past.from)
			}
			app.past.from = nil
			ctxUI.open = false
		}
	}
}

func hasPlaceholder(tt *ui.Tester, s string) bool {
	for _, n := range tt.AccessAll() {
		if n.Placeholder == s {
			return true
		}
	}
	return hasText(tt, s)
}
