package views

import (
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D676 (research/247 §5, "The List stands on its own") on the Mac: the views are
// reachable and removable on a one-project board, the row keeps a PR's other holders, and a
// batch's answer says what it did not do.

// oneProject is the author's week with every task in one repository: no project column.
func oneProject(t *testing.T, lang i18n.Lang) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, tt, sent := listApp(t, lang, false)
	oh := *app.S.OnHand
	cards := append([]protocol.TaskCard(nil), oh.Tasks...)
	for i := range cards {
		cards[i].ProjectKey, cards[i].ProjectName = "github.com/nowledge-co/mem", "mem"
	}
	// The first card holds a PR another agent wrote.
	cards[0].Holders = []protocol.TruthAttr{{Role: "author", Harness: "codex", Device: "hel"}}
	oh.Tasks = cards
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	app.Receive(protocol.ServerFrame{T: "view_saved", Views: []protocol.BoardView{{ID: "v_morning", Name: "Morning look", Filter: protocol.TaskFilter{State: "waiting"}, Sort: "age", Mode: "list"}}})
	app.setBoardList(true)
	tt.Frame()
	tt.Frame()
	return app, tt, sent
}

func TestListViewsOnOneProject(t *testing.T) {
	app, tt, sent := oneProject(t, i18n.EN)
	if lensOn(app.lensGroups(app.S.Board())) {
		t.Fatal("the fixture still has a project column")
	}
	if err := tt.Click("Views"); err != nil {
		t.Fatalf("no Views control: %v (%q)", err, tt.Texts())
	}
	tt.Frame()
	menu := strings.Join(tt.Menu(), "|")
	for _, want := range []string{"Morning look", "Remove a view…"} {
		if !strings.Contains(menu, want) {
			t.Fatalf("the views menu lacks %q: %s", want, menu)
		}
	}
	if err := tt.ChooseMenuItem("Morning look"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if app.oh.tbl.filter.State != "waiting" || app.oh.tbl.sort != "age" {
		t.Fatalf("applied %#v %q", app.oh.tbl.filter, app.oh.tbl.sort)
	}
	// Remove, with Undo: the wire's remove:true, then the same view back.
	if err := tt.Click("Views"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if err := tt.ChooseMenuItem("Remove a view…", "Morning look"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	last := (*sent)[len(*sent)-1].(protocol.ViewSave)
	if !last.Remove || last.View.ID != "v_morning" {
		t.Fatalf("remove sent %#v", last)
	}
	if !strings.Contains(strings.Join(tt.Texts(), " "), "Removed the view “Morning look”") {
		t.Fatalf("no word on the removal: %q", tt.Texts())
	}
	if err := tt.Click("Undo"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	back := (*sent)[len(*sent)-1].(protocol.ViewSave)
	if back.Remove || back.View.ID != "v_morning" {
		t.Fatalf("undo sent %#v", back)
	}
}

func TestListViewsFull(t *testing.T) {
	app, tt, sent := oneProject(t, i18n.ZH)
	var vs []protocol.BoardView
	for i := 0; i < protocol.ViewsMax; i++ {
		vs = append(vs, protocol.BoardView{ID: "v" + string(rune('a'+i%26)) + string(rune('a'+i/26)), Name: "看", Sort: "urgency", Mode: "list"})
	}
	app.Receive(protocol.ServerFrame{T: "view_saved", Views: vs})
	// D702: 存成视图 is on the filter's own line, so it exists only while a filter is on.
	app.oh.tbl.filter.State = "waiting"
	tt.Frame()
	tt.Frame()
	before := len(*sent)
	if err := tt.Click("存成视图"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if app.oh.tbl.saving || len(*sent) != before {
		t.Fatal("a 41st view was offered")
	}
	if !strings.Contains(strings.Join(tt.Texts(), " "), "已经存了 40 个视图，先在「视图」里移除一个。") {
		t.Fatalf("no word on the limit: %q", tt.Texts())
	}
}

func TestListRowKeepsHolders(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := oneProject(t, lang)
		task := app.S.Task(app.S.OnHand.Tasks[0].TaskID)
		want := map[i18n.Lang]string{i18n.ZH: "作者：hel 上的 Codex", i18n.EN: "By Codex on hel"}[lang]
		if !strings.Contains(strings.Join(tt.Texts(), " "), want) {
			t.Fatalf("%s: the row lost its holder %q", lang, want)
		}
		if l := app.tableLabel(task); !strings.Contains(l, want) {
			t.Fatalf("%s: the row's name %q lacks its holder", lang, l)
		}
		// Narrow: the computer and agent columns step out; the holder stays in the row.
		for _, w := range []int{1000, 1150} {
			tt.SetSize(w, 1000)
			app.winW = float32(w)
			tt.Frame()
			tt.Frame()
			n, ok := tt.AccessByRole(ui.RoleButton, app.tableLabel(task))
			if !ok || n.Bounds.H > tableRowH+0.5 {
				t.Fatalf("%s %d: the holder's row %v", lang, w, n.Bounds)
			}
		}
	}
}

func TestListBatchSaysWhatItDidNot(t *testing.T) {
	app, tt, _ := listApp(t, i18n.ZH, false)
	app.setBoardList(true)
	tt.Frame()
	// Eight working ended: none yet, eight finish their round. Never "结束了 0 个".
	head, lines, undo := app.bulkSaid(protocol.BulkResult{Op: "end", Total: 8, Pending: 8})
	if head != "8 个正在做，做完这一轮就结束" || len(lines) != 0 || !undo {
		t.Fatalf("end 8 working: %q %q %v", head, lines, undo)
	}
	head, lines, undo = app.bulkSaid(protocol.BulkResult{Op: "move", Total: 5, Done: 2, Skipped: 3, Skips: []protocol.BulkSkipped{{Why: "finished", N: 2}, {Why: "refused", N: 1}}})
	if head != "换到别处 2 个" || strings.Join(lines, "|") != "2 个已经做完，没动|1 个没做成，原样留着" || !undo {
		t.Fatalf("move: %q %q %v", head, lines, undo)
	}
	head, lines, undo = app.bulkSaid(protocol.BulkResult{Op: "pause", Total: 3, Skipped: 3, Skips: []protocol.BulkSkipped{{Why: "idle", N: 3}}})
	if head != "一个也没动" || strings.Join(lines, "|") != "3 个没在做，不用暂停" || undo {
		t.Fatalf("pause none: %q %q %v", head, lines, undo)
	}
	// The toast: the head as its title, the reasons under it, no Undo when nothing changed.
	app.Receive(protocol.ServerFrame{T: "task_bulk_result", Bulk: &protocol.BulkResult{BatchID: "b9", Op: "pause", Total: 3, Skipped: 3, Skips: []protocol.BulkSkipped{{Why: "idle", N: 3}}}})
	tt.Frame()
	tt.Frame()
	all := strings.Join(tt.Texts(), " ")
	if !strings.Contains(all, "一个也没动") || !strings.Contains(all, "3 个没在做，不用暂停") || strings.Contains(all, "撤销") {
		t.Fatalf("the toast: %q", all)
	}
	// Move names the finished it will leave.
	tasks := tableTasks(app.S.Board())
	_, done := bulkCounts(tasks)
	if got := app.bulkAsk("move", tasks, "haswell"); !strings.Contains(got, "已经做完，不动") || done == 0 {
		t.Fatalf("move ask: %q", got)
	}
}
