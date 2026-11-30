package views

// D708: the 想起了 card's 改 on the Mac, at the common 1180 window, zh and en, light and dark:
// the card with Fix, its shared multi-line editor (a 60+ character memory, wrapped), the corrected
// reading with its quiet 你改过 (no said line), a wait, and a refusal's one line in the failed ink.
// Fixtures only (recallApp), never a real Mem.
//
//	DUCTER_MEMDEEP_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/memdeep/after/mac \
//	  go test ./internal/views -run MemdeepShots -v

import (
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestMemdeepShots(t *testing.T) {
	if os.Getenv("DUCTER_MEMDEEP_SHOTS") == "" {
		t.Skip("DUCTER_MEMDEEP_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := recallApp(t, lang)
		r := recalledBySeq(app, 4)
		if r == nil {
			t.Fatal("no recalled line at seq 4")
		}
		r.Kind = "preference"
		long, fixed := longMemory, longFixed
		if lang == i18n.EN {
			long, fixed = longMemoryEN, longFixedEN
		}
		r.Title = long
		tt := ui.NewTesterWith(app.View, 1180, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle := func() {
			for i := 0; i < 4; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
		}
		settle()
		app.recall.open = r.Seq
		d302Both(t, app, tt, settle, "recall-1180-card", lang)

		app.recall.fixRecall = r.Seq
		app.recall.fixText = r.Title
		d302Both(t, app, tt, settle, "recall-1180-editor", lang)

		app.recall.fixText = fixed
		app.recall.fixRecall = 0
		app.recall.busySeq = r.Seq
		d302Both(t, app, tt, settle, "recall-1180-waiting", lang)

		app.recall.busySeq = 0
		app.recall.failedSeq = 0
		app.S.Mem.RecallFixed = []protocol.RecallFixed{{Seq: r.Seq, Title: fixed, MemoryID: "m_w2"}}
		d302Both(t, app, tt, settle, "recall-1180-fixed", lang)

		app.S.Mem.RecallFixed = nil
		app.recall.failedSeq, app.recall.failedOp, app.recall.failedWhy = r.Seq, "fix", "signed_out"
		d302Both(t, app, tt, settle, "recall-1180-refused", lang)

		// The touched card, at 2x (the skill's corner and edge review): the card with Fix, and its
		// editor, from the same fixtures and the same 1180 window.
		two := ui.NewTesterWith(app.View, 1180, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		two.SetScale(2)
		two.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle2 := func() {
			for i := 0; i < 4; i++ {
				two.Frame()
				two.Advance(200 * time.Millisecond)
			}
		}
		app.recall.open, app.recall.fixRecall, app.recall.busySeq, app.recall.failedSeq = r.Seq, 0, 0, 0
		d302Both(t, app, two, settle2, "recall-1180-card-2x", lang)
		app.recall.fixRecall, app.recall.fixText = r.Seq, r.Title
		d302Both(t, app, two, settle2, "recall-1180-editor-2x", lang)
	}
}
