package views

// D702: the List's head, its adaptive columns, the keys behind ?, and one left edge.

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// withSource binds the first card to a GitHub to-do, so 来自 / From is one dimension of the one
// filter and its fact is in the head's line.
func withSource(t *testing.T, app *App, tt *ui.Tester) {
	t.Helper()
	oh := *app.S.OnHand
	cards := append([]protocol.TaskCard(nil), oh.Tasks...)
	cards[0].Source = &protocol.TaskSource{SourceItemRef: protocol.SourceItemRef{Source: "src_gh", Kind: "github", Ref: "o/r#1", Label: "#1", Title: "one"}, State: "open"}
	oh.Tasks = cards
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	tt.Frame()
	tt.Frame()
}

func TestListFilterHead(t *testing.T) {
	app, tt, _ := oneProject(t, i18n.ZH)
	withSource(t, app, tt)
	app.oh.source = srcLensPrefix + "src_gh"
	app.oh.tbl.filter.State = "waiting"
	tt.Frame()
	tt.Frame()
	all := tableTasks(app.S.Board())
	rows := app.tableRows(all, app.oh.tbl.filter, "", "", "src_gh")
	allText := strings.Join(tt.Texts(), " ")
	if want := app.L.T("onhand.filter.count", len(rows), len(all)); !strings.Contains(allText, want) {
		t.Fatalf("the filter head lacks %q: %q", want, allText)
	}
	if !strings.Contains(allText, "GitHub") {
		t.Fatalf("the filter head lacks the source fact: %q", allText)
	}
	if !strings.Contains(allText, app.L.T("onhand.filter.clear")) {
		t.Fatalf("the filter head lacks Clear: %q", allText)
	}
}

func TestNeedsYouSkipsStopped(t *testing.T) {
	tr := &protocol.TaskTruth{State: protocol.TruthStopped}
	task := &store.Task{Card: &protocol.TaskCard{Truth: tr}}
	if needsYou(task) {
		t.Fatal("a stopped row counted as needs-you")
	}
	tr.State = protocol.TruthNeedsYou
	if !needsYou(task) {
		t.Fatal("a needs-you row did not count")
	}
}

func TestListFilteredBrief(t *testing.T) {
	app, tt, _ := oneProject(t, i18n.ZH)
	all := tableTasks(app.S.Board())
	if len(all) == 0 {
		t.Fatal("no rows")
	}
	app.oh.tbl.filter.State = truthState(all[0])
	tt.Frame()
	tt.Frame()
	rows := app.tableRows(all, app.oh.tbl.filter, "", "", "")
	needs := 0
	for _, x := range rows {
		if s := truthState(x); s == "needs_you" || s == "stopped" {
			needs++
		}
	}
	want := app.L.T("onhand.filter.brief", len(rows), needs)
	if len(rows) == 0 {
		want = app.L.T("onhand.filter.brief.empty")
	} else if needs == 0 {
		want = app.L.T("onhand.filter.brief.none", len(rows))
	} else if needs == 1 {
		want = app.L.T("onhand.filter.brief.one", len(rows))
	}
	if !hasText(tt, want) {
		t.Fatalf("the filtered partner line lacks %q: %q", want, tt.Texts())
	}
	// Clearing the filter returns the board's line.
	app.oh.tbl.filter = protocol.TaskFilter{}
	tt.Frame()
	tt.Frame()
	if !hasText(tt, app.headLine(app.S.Board(), "", app.stateCounts(app.S.Board(), ""))) {
		t.Fatalf("the board's line did not return: %q", tt.Texts())
	}
}

func TestRailFootLeftEdge(t *testing.T) {
	app, tt, _ := listApp(t, i18n.ZH, false)
	app.setBoardList(true)
	tt.Frame()
	tt.Frame()
	all, ok := tt.Find(app.L.T("onhand.lens.all"))
	if !ok {
		t.Fatal("no All row in the rail")
	}
	foot, ok := tt.Find(app.L.T("past.link"))
	if !ok {
		t.Fatal("no Past tasks at the rail's foot")
	}
	if d := all.X - foot.X; d > 1 || d < -1 {
		t.Fatalf("the rail's All starts at %.1f, its foot at %.1f", all.X, foot.X)
	}
}

func TestListAdaptiveColumns(t *testing.T) {
	app, _, _ := listApp(t, i18n.EN, false)
	at := app.Now().UTC().Format(time.RFC3339)
	mk := func(id, project, device, harness string, pr bool) *store.Task {
		c := &protocol.TaskCard{TaskID: id, Title: id, ProjectKey: project, ProjectName: project, Harness: harness, Place: protocol.Place{Kind: "repo", Device: device, RepoPath: "/w/x", Branch: "b"}}
		if pr {
			c.PRs = []protocol.TaskPR{{PR: "o/r#" + id, State: "open", At: at}}
		}
		return &store.Task{ID: id, Card: c}
	}
	one := app.tableShape([]*store.Task{mk("1", "p1", "local", "codex", true)}, 1180)
	if one.project || one.computer || one.agent || one.header || !one.pr {
		t.Fatalf("one row's shape: %+v", one)
	}
	many := app.tableShape([]*store.Task{
		mk("1", "p1", "local", "codex", true),
		mk("2", "p2", "haswell", "claude-code", false),
		mk("3", "p3", "mac-mini", "pi", false),
		mk("4", "p4", "local", "codex", false),
	}, 1180)
	if !many.project || !many.computer || !many.agent || !many.header {
		t.Fatalf("many rows' shape: %+v", many)
	}
	// A header only earns its place from four rows on.
	if app.tableShape([]*store.Task{mk("1", "p1", "local", "codex", false), mk("2", "p2", "haswell", "pi", false), mk("3", "p3", "mac-mini", "claude-code", false)}, 1180).header {
		t.Fatal("three rows drew a header")
	}
	// Under 760 the computer and agent columns step out; the project still appears while it varies.
	narrow := app.tableShape([]*store.Task{mk("1", "p1", "local", "codex", false), mk("2", "p2", "haswell", "pi", false)}, 700)
	if narrow.computer || narrow.agent {
		t.Fatalf("the narrow shape keeps the wide columns: %+v", narrow)
	}
}

func TestListKeysBehindQuestion(t *testing.T) {
	app, tt, _ := listApp(t, i18n.ZH, false)
	app.setBoardList(true)
	tt.Frame()
	tt.Frame()
	tt.Key(ui.Shift, ui.KeySlash)
	tt.Frame()
	tt.Frame()
	if !app.keysOpen {
		t.Fatal("? did not open 键盘")
	}
	if !app.oh.tbl.keysUsed {
		t.Fatal("? did not mark the keyboard as used in the list")
	}
	all := strings.Join(tt.Texts(), " ")
	if !strings.Contains(all, app.L.T("keys.g.list")) || !strings.Contains(all, app.L.T("keys.list.help")) {
		t.Fatalf("the sheet lacks the list's own keys: %q", all)
	}
}

func TestListRowMenu(t *testing.T) {
	app, tt, _ := oneProject(t, i18n.EN)
	all := tableTasks(app.S.Board())
	if len(all) == 0 {
		t.Fatal("no rows")
	}
	if err := tt.RightClick(app.tableLabel(all[0])); err != nil {
		t.Fatalf("no row menu: %v", err)
	}
	menu := strings.Join(tt.Menu(), "|")
	for _, want := range []string{app.L.T("onhand.keys.open"), app.L.T("onhand.keys.pick"), app.L.T("onhand.keys.end"), app.L.T("onhand.keys.pause"), app.L.T("onhand.keys.move"), app.L.T("onhand.keys.agent"), app.L.T("onhand.keys.drop")} {
		if !strings.Contains(menu, want) {
			t.Fatalf("the row menu lacks %q: %s", want, menu)
		}
	}
	tt.Key(0, ui.KeyEscape)
}

func TestListOneLeftEdge(t *testing.T) {
	app, tt, _ := oneProject(t, i18n.EN)
	all := tableTasks(app.S.Board())
	if len(all) == 0 {
		t.Fatal("no rows")
	}
	chip, ok := tt.Find(app.L.T("onhand.filter"))
	if !ok {
		t.Fatalf("no filter control: %q", tt.Texts())
	}
	row, ok := tt.Find(app.tableLabel(all[0]))
	if !ok {
		t.Fatalf("no first row: %q", tt.Texts())
	}
	// One left edge: the table's first cell content and the filter control's words both start
	// S3 inside the column (the row's own padding); the boxes need not, their text does.
	if d := chip.X - row.X; d < app.T.S3-2 || d > app.T.S3+2 {
		t.Fatalf("the filter control's words start at %.1f, the row at %.1f (padding %.1f)", chip.X, row.X, app.T.S3)
	}
}
