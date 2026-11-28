package views

// D685 (D677 (2), research/249 §root cause 2): two or three tasks side by side. The set is
// per window, saved in this Mac's state; a plain open replaces the focused column; ⌘-click and
// 旁边打开 add one; the width shows three from 1500, two from 1040, one below with the folded
// ones behind the 「旁边还有 n 个」 chip; a column's × closes the column, never its task.

import (
	"sort"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func colsApp(t *testing.T, lang i18n.Lang) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Local = hints.Open(t.TempDir())
	app.Status = 2
	at := "2026-11-28T09:00:00Z"
	place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/mem", Branch: "ducter/x", BaseBranch: "main"}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
		{TaskID: "t1", Title: "Task A refactors settings", Persona: "default", Place: place, Harness: "claude-code", Attention: protocol.Working, OpenedAt: at, UpdatedAt: at},
		{TaskID: "t2", Title: "Task B follows the PR", Persona: "default", Place: place, Harness: "codex", Attention: protocol.Working, OpenedAt: at, UpdatedAt: at},
		{TaskID: "t3", Title: "Task C reads the diff", Persona: "default", Place: place, Harness: "claude-code", Attention: protocol.Working, OpenedAt: at, UpdatedAt: at},
		{TaskID: "t4", Title: "Task D is fixed", Persona: "default", Place: place, Harness: "codex", Attention: protocol.Working, OpenedAt: at, UpdatedAt: at},
	}}})
	return app
}

func TestColumnsAtWidths(t *testing.T) {
	cases := map[float32]int{1700: 3, 1500: 3, 1499: 2, 1400: 2, 1180: 2, 1040: 2, 1039: 1, 900: 1, 390: 1}
	var ws []float32
	for w := range cases {
		ws = append(ws, w)
	}
	sort.Slice(ws, func(i, j int) bool { return ws[i] > ws[j] })
	for _, w := range ws {
		if got := columnsAt(w); got != cases[w] {
			t.Errorf("%v wide: %d columns, want %d", w, got, cases[w])
		}
	}
}

func TestVisibleColumnsKeepOrderAndFocus(t *testing.T) {
	if shown, hidden := visibleColumns([]string{"a", "b", "c"}, "c", 1600); strings.Join(shown, "") != "abc" || hidden != 0 {
		t.Errorf("at 1600 with c focused: %v hidden %d", shown, hidden)
	}
	if shown, hidden := visibleColumns([]string{"a", "b", "c"}, "c", 1180); strings.Join(shown, "") != "bc" || hidden != 1 {
		t.Errorf("at 1180 with c focused: %v hidden %d", shown, hidden)
	}
	if shown, hidden := visibleColumns([]string{"c", "a", "b"}, "a", 1600); strings.Join(shown, "") != "cab" || hidden != 0 {
		t.Errorf("the kept order was re-sorted: %v", shown)
	}
	if shown, hidden := visibleColumns([]string{"a", "b", "c"}, "b", 900); strings.Join(shown, "") != "b" || hidden != 2 {
		t.Errorf("at 900 with b focused: %v hidden %d", shown, hidden)
	}
}

func TestOpenBesideFocusAndClose(t *testing.T) {
	app := colsApp(t, i18n.ZH)
	app.OpenTask("t1")
	if strings.Join(app.beside, "") != "t1" {
		t.Fatalf("a plain open starts the set of one: %v", app.beside)
	}
	app.OpenTask("t2")
	if strings.Join(app.beside, "") != "t2" {
		t.Fatalf("a plain open replaces the focused column: %v", app.beside)
	}
	app.OpenBeside("t3")
	if strings.Join(app.beside, "") != "t2t3" || app.TaskID != "t3" {
		t.Fatalf("open beside: %v focused %s", app.beside, app.TaskID)
	}
	app.OpenBeside("t4")
	app.OpenBeside("t1")
	if strings.Join(app.beside, "") != "t3t4t1" {
		t.Fatalf("a fourth column keeps the newest three: %v", app.beside)
	}
	// ⌃Tab moves the keyboard, in the shown order.
	app.winW = 1700
	app.FocusColumn("t3")
	app.StepColumn(1)
	if app.TaskID != "t4" {
		t.Fatalf("⌃Tab went to %s, want t4", app.TaskID)
	}
	app.StepColumn(-1)
	if app.TaskID != "t3" {
		t.Fatalf("⌃⇧Tab went to %s, want t3", app.TaskID)
	}
	// Closing a column never touches its task; the neighbour takes the keyboard.
	before := app.S.Task("t3").Attention()
	app.CloseColumn("t3")
	if strings.Join(app.beside, "") != "t4t1" || app.TaskID != "t4" {
		t.Fatalf("close: %v focused %s", app.beside, app.TaskID)
	}
	if app.S.Task("t3") == nil || app.S.Task("t3").Attention() != before {
		t.Fatalf("closing the column stopped or removed t3")
	}
	// The saved set is this Mac's, in order.
	if got := app.Local.Beside(); strings.Join(got, "") != "t4t1" {
		t.Fatalf("saved beside: %v", got)
	}
	// The last one leaves the task depth for On hand.
	app.CloseColumn("t4")
	app.CloseColumn("t1")
	if app.Route != RouteOnHand {
		t.Fatalf("the last column left the window on route %v", app.Route)
	}
}

func TestOpenNextBeside(t *testing.T) {
	app := colsApp(t, i18n.ZH)
	app.OpenTask("t1")
	app.OpenNextBeside()
	if app.TaskID != "t2" || len(app.beside) != 2 {
		t.Fatalf("⌘\\ opened %s with %v", app.TaskID, app.beside)
	}
}

func TestColumnsDrawAt1400And1700(t *testing.T) {
	for _, w := range []int{1400, 1700} {
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			app := colsApp(t, lang)
			app.OpenTask("t1")
			app.OpenBeside("t2")
			app.OpenBeside("t3")
			app.Route, app.TaskID = RouteTask, "t1"
			tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			tt.Frame()
			tt.Frame()
			want := 2
			if w >= 1500 {
				want = 3
			}
			seen := map[string]bool{}
			for _, a := range tt.AccessAll() {
				if a.Role == ui.RoleButton && a.Name == app.L.T("cols.close") {
					seen["close"] = true
				}
			}
			if !seen["close"] {
				t.Errorf("%s %d: no column ×: %q", lang, w, tt.Texts())
			}
			// Each column has its own ×; the folded ones say how many behind a quiet chip.
			closes := 0
			for _, a := range tt.AccessAll() {
				if a.Role == ui.RoleButton && a.Name == app.L.T("cols.close") {
					closes++
				}
			}
			if closes != want {
				t.Errorf("%s %d: %d columns, want %d: %q", lang, w, closes, want, tt.Texts())
			}
			// They stand side by side: the × of each column is at its own x, left to right.
			var xs []float32
			for _, a := range tt.AccessAll() {
				if a.Role == ui.RoleButton && a.Name == app.L.T("cols.close") {
					xs = append(xs, a.Bounds.X)
				}
			}
			sort.Slice(xs, func(i, j int) bool { return xs[i] < xs[j] })
			for i := 1; i < len(xs); i++ {
				if xs[i]-xs[i-1] < 40 {
					t.Errorf("%s %d: two columns overlap: %v", lang, w, xs)
				}
			}
			if want == 2 {
				more := app.L.T("cols.more.one")
				if !strings.Contains(strings.Join(tt.Texts(), "|"), more) {
					t.Errorf("%s %d: no folded chip %q: %q", lang, w, more, tt.Texts())
				}
			}
		}
	}
}

func TestColumnMenuAndKeys(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := colsApp(t, lang)
		app.OpenTask("t1")
		app.OpenBeside("t2")
		app.Route, app.TaskID = RouteTask, "t2"
		for _, k := range []string{"cols.open", "cols.close", "keys.cols", "keys.beside"} {
			if app.L.T(k) == k {
				t.Errorf("%s: %s is missing", lang, k)
			}
		}
		tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.Frame()
		tt.Frame()
		if err := tt.Click(app.L.T("task.more")); err != nil {
			t.Fatalf("%s: no ⋯: %v", lang, err)
		}
		menu := strings.Join(tt.Menu(), "|")
		if !strings.Contains(menu, app.L.T("cols.open")) || !strings.Contains(menu, app.L.T("cols.close")) {
			t.Errorf("%s: ⋯ lacks 旁边打开 / 关掉这一栏: %q", lang, menu)
		}
		tt.CloseMenu()
		tt.Frame()
		// ⌃Tab moves the keyboard between the columns.
		tt.Key(ui.Ctrl|ui.Shift, ui.KeyTab)
		tt.Frame()
		if app.TaskID != "t1" {
			t.Errorf("%s: ⌃⇧Tab left the keyboard on %s, want t1", lang, app.TaskID)
		}
	}
}

func TestABesideTaskDropsOutQuietly(t *testing.T) {
	app := colsApp(t, i18n.ZH)
	app.OpenTask("t1")
	app.OpenBeside("t2")
	at := "2026-11-28T09:00:00Z"
	place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/mem"}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
		{TaskID: "t1", Title: "Task A", Persona: "default", Place: place, Harness: "claude-code", Attention: protocol.Working, OpenedAt: at, UpdatedAt: at},
		{TaskID: "t2", Title: "Task B", Persona: "default", Place: place, Harness: "codex", Attention: protocol.Dropped, OpenedAt: at, UpdatedAt: at},
	}}})
	app.syncBeside()
	if strings.Join(app.beside, "") != "t1" || app.TaskID != "t1" {
		t.Fatalf("a dropped column did not drop out: %v focused %s", app.beside, app.TaskID)
	}
}

func TestFocusedHeadCarriesTheLedge(t *testing.T) {
	app := colsApp(t, i18n.ZH)
	app.OpenTask("t1")
	app.OpenBeside("t2")
	app.Route, app.TaskID = RouteTask, "t1"
	tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	tt.Frame()
	// Both columns are drawn, each with its × (the visual ledge is shot, not measured here).
	closes := 0
	for _, a := range tt.AccessAll() {
		if a.Role == ui.RoleButton && a.Name == app.L.T("cols.close") {
			closes++
		}
	}
	if closes != 2 {
		t.Fatalf("%d columns drawn, want 2: %q", closes, tt.Texts())
	}
}

func TestWorkbenchIsASheetOverItsColumn(t *testing.T) {
	app := colsApp(t, i18n.ZH)
	app.OpenTask("t1")
	app.OpenBeside("t2")
	app.Route, app.TaskID = RouteTask, "t1"
	// The workbench has a page to show, and is open on the focused column.
	app.bench.had = "t1"
	app.bench.open, app.bench.owner = true, "t1"
	tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	tt.Frame()
	texts := strings.Join(tt.Texts(), "|")
	if !strings.Contains(texts, app.L.T("wb.toggle")) && !strings.Contains(texts, app.L.T("wb.tab.changes")) {
		t.Errorf("the workbench sheet is not drawn over its column: %q", texts)
	}
}
