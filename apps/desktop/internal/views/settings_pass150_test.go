package views

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (D697's leftovers): one count and one door on a to-do source; a source down said once,
// on its own row; the Agent messaging switch's Local note says what turning it off reaches in
// Mem's own word.

func TestTodoSourceOneCountOneDoor(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _, tt := todoApp(t, lang, 1000, 1700)
		L := app.L
		v := app.S.Sources
		if v == nil || len(v.Sources) == 0 {
			t.Fatal("no sources")
		}
		v.Sources[0].Review, v.Sources[0].Taken = 1, 2
		app.openTab(TabTodos)
		todoFrames(tt, 4)
		if !hasText(tt, L.T("todos.open", "3")) {
			t.Fatalf("%s: no open count in %q", lang, tt.Texts())
		}
		for _, no := range []string{L.T("todos.review.one"), L.T("todos.taken", "2")} {
			if hasText(tt, no) {
				t.Errorf("%s: %q still stands beside the count", lang, no)
			}
		}
		// The review waiting is the head's sentence, once.
		if !strings.Contains(strings.Join(tt.Texts(), "\n"), L.T("say.todos.asked.item", "GitHub")) {
			t.Errorf("%s: the head doesn't say the PR waiting: %q", lang, tt.Texts())
		}
	}
}

func TestAccountsFaultSaidOnce(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := homeApp(t, lang, true)
		L := app.L
		app.openTab(TabAccounts)
		tt := ui.NewTesterWith(app.View, 1000, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		for i := 0; i < 4; i++ {
			tt.Advance(150 * time.Millisecond)
			tt.Frame()
		}
		all := strings.Join(tt.Texts(), "\n")
		if strings.Contains(all, L.T("need.source", "OOMOL")) {
			t.Errorf("%s: the head still says the source is down", lang)
		}
		if !strings.Contains(all, L.T("card.unreachable.src")) || !hasText(tt, L.T("acct.retry")) {
			t.Errorf("%s: the source's row doesn't say it with its fix: %q", lang, all)
		}
		// Overview still names it, with the way to the row.
		if len(app.needsOf(TabAccounts)) != 1 {
			t.Errorf("%s: the need left Overview", lang)
		}
	}
}

func TestPeersLocalNoteSaysWhatOffReaches(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		L := app.L
		b := &protocol.BridgeView{State: "connected", Backend: "local", Space: &protocol.BridgeSpace{ID: "p1", Label: "Only me"}}
		for revoke, key := range map[string]string{"server": "peers.switch.on.local.server", "device": "peers.switch.on.local", "": "peers.switch.on.local.place"} {
			b.Revoke = revoke
			if got := app.peersOnNote(b, "plain"); got != L.T(key, "Only me") {
				t.Errorf("%s %q: %q", lang, revoke, got)
			}
		}
		if got := app.peersOnNote(&protocol.BridgeView{State: "connected", Backend: "cloud", Revoke: "server"}, "plain"); got != "plain" {
			t.Errorf("%s: Cloud got %q", lang, got)
		}
		for _, k := range []string{"peers.switch.on.local", "peers.switch.on.local.server", "peers.switch.on.local.place"} {
			w := L.T(k, "x")
			if strings.Contains(w, "信箱") || strings.Contains(strings.ToLower(w), "mailbox") || strings.Contains(w, " — ") {
				t.Errorf("%s %s: %q", lang, k, w)
			}
		}
	}
}
