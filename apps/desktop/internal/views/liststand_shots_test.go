package views

import (
	"fmt"
	"os"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The shots of D676 (research/247 §5): DUCTER_SHOTS_DIR=<dir> go test ./internal/views -run ListStandShots
// A one-project board in the List (Views beside Save as view, a row with its PR's author), the
// Move ask over finished tasks, and a batch's answer that says what it left.
func TestListStandShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS_DIR") == "" {
		t.Skip("DUCTER_SHOTS_DIR=<dir> to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			paper := ""
			if dark {
				paper = "-dark"
			}
			for _, w := range []int{1000, 1400} {
				app, _, _ := oneProject(t, lang)
				tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetScale(2)
				tt.SetDark(dark)
				app.winW = float32(w)
				tt.Frame()
				tt.Frame()
				writeShot(t, tt, fmt.Sprintf("mac-one-%d-%s%s", w, lang, paper))
				// Move: two waiting and two done picked, haswell chosen; the ask names the finished.
				all := tableTasks(app.S.Board())
				app.oh.tbl.sel = map[string]bool{}
				var wait, done int
				for _, x := range all {
					switch truthState(x) {
					case "waiting":
						if wait < 2 {
							app.oh.tbl.sel[x.ID] = true
							wait++
						}
					case "done":
						if done < 2 {
							app.oh.tbl.sel[x.ID] = true
							done++
						}
					}
				}
				app.oh.tbl.ask, app.oh.tbl.to, app.oh.tbl.toName = "move", "haswell", "haswell"
				tt.Frame()
				tt.Frame()
				writeShot(t, tt, fmt.Sprintf("mac-move-ask-%d-%s%s", w, lang, paper))
				app.clearSel()
				app.Receive(protocol.ServerFrame{T: "task_bulk_result", Bulk: &protocol.BulkResult{BatchID: "b1", Op: "end", Total: 8, Pending: 8}})
				tt.Frame()
				tt.Frame()
				writeShot(t, tt, fmt.Sprintf("mac-end-working-%d-%s%s", w, lang, paper))
				app.Receive(protocol.ServerFrame{T: "task_bulk_result", Bulk: &protocol.BulkResult{BatchID: "b2", Op: "move", Total: 5, Done: 2, Skipped: 3, Skips: []protocol.BulkSkipped{{Why: "finished", N: 2}, {Why: "refused", N: 1}}}})
				tt.Frame()
				tt.Frame()
				writeShot(t, tt, fmt.Sprintf("mac-move-said-%d-%s%s", w, lang, paper))
			}
		}
	}
}
