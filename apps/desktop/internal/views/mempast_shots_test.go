package views

// D710: a corrected memory's past on the Mac, at 1180, zh and en, light and dark: the quiet
// 改过了 · {day} fact on the 想起了 card, in 这周记下的 and on Settings › 记忆's row, and the pair
// behind it on request (what it said before, who wrote the original and when). Before: the same
// fixtures without Mem's answer (the fixed card's plain 你改过, no fact, no pair). Fixtures only
// (recallApp), never a real Mem: nothing here reads or writes Mem.
//
//	DUCTER_MEMPAST_SHOTS=1 DUCTER_SCROLL=0 DUCTER_SHOTS_DIR=<repo>/.shots/mempast/after/mac \
//	  go test ./internal/views -run MempastShots -v
//	DUCTER_MEMPAST_SHOTS=1 DUCTER_MEMPAST_BEFORE=1 DUCTER_SHOTS_DIR=<repo>/.shots/mempast/before/mac \
//	  go test ./internal/views -run MempastShots -v
import (
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// otherRow is an ordinary memory beside the corrected one, in the shot's language.
func otherRow(lang i18n.Lang) string {
	if lang == i18n.EN {
		return "Likes the conclusion first, details after"
	}
	return "喜欢先看结论，细节放后面"
}

func TestMempastShots(t *testing.T) {
	if os.Getenv("DUCTER_MEMPAST_SHOTS") == "" {
		t.Skip("DUCTER_MEMPAST_SHOTS=1 to write the shots")
	}
	before := os.Getenv("DUCTER_MEMPAST_BEFORE") == "1"
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		past := pastFixture(lang)
		if before {
			past = nil
		}
		app := recallAppWithPast(t, lang, past)
		// Settings › 记忆: the corrected memory (with its past after; the same row without before),
		// and one ordinary row beside it.
		g := &protocol.MemGlance{Total: 12, About: []protocol.MemItem{
			{ID: "m_w2", Title: fixedTitle(lang), Kind: "preference", By: "said", At: "2026-11-16T09:00:00Z", Past: past},
			{ID: "m_x", Title: otherRow(lang), Kind: "preference", By: "said", At: "2026-11-16T08:00:00Z"},
		}, Tools: []protocol.MemTool{}}
		m := *app.S.Mem
		m.Glance = g
		if n := len(m.Noted); n > 0 {
			m.Noted = append([]protocol.Noted{}, m.Noted...)
			m.Noted[0] = protocol.Noted{Seq: 101, Title: fixedTitle(lang), At: m.Noted[0].At, MemoryID: "m_w2", Corrected: true, Past: past}
		}
		app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "Ducter", Language: "auto", Memory: true, Notify: true, DefaultAfterMin: 30}, Mem: &m})
		tt := ui.NewTesterWith(app.View, 1180, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle := func() {
			for i := 0; i < 4; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
		}
		// The 想起了 card (the conversation): the fact, then the pair opened.
		app.recall.open, app.recall.pastOpen = 4, false
		d302Both(t, app, tt, settle, "card", lang)
		app.recall.pastOpen = true
		d302Both(t, app, tt, settle, "card-pair", lang)
		app.recall.open, app.recall.pastOpen = 0, false

		// The touched card, at 2x (the skill's corner and edge review).
		two := ui.NewTesterWith(app.View, 1180, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		two.SetScale(2)
		two.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle2 := func() {
			for i := 0; i < 4; i++ {
				two.Frame()
				two.Advance(200 * time.Millisecond)
			}
		}
		app.recall.open, app.recall.pastOpen = 4, true
		d302Both(t, app, two, settle2, "card-pair-2x", lang)
		app.recall.open, app.recall.pastOpen = 0, false

		// Settings › 记忆: the corrected row, closed (the fact on it after), then opened (the pair).
		app.openTab(TabMemory)
		settle()
		app.memPage.open = ""
		d302Both(t, app, tt, settle, "row", lang)
		app.memPage.open = "m_w2"
		d302Both(t, app, tt, settle, "row-open", lang)
		app.memPage.open = ""

		// 这周记下的: the corrected line (the fact), then the pair opened.
		app.recall.learned = memLearnedKey
		d302Both(t, app, tt, settle, "learned", lang)
		app.recall.learnedPast = 101
		d302Both(t, app, tt, settle, "learned-pair", lang)
		app.recall.learned, app.recall.learnedPast = "", 0
	}
}
