package views

// D685 (D677 (2), research/249 §root cause 2): an opened task can stand beside up to two
// others. The third zoom level for several things, never a new mode: each column is a whole
// opened task (its head, transcript and composer). The set is per window, saved in this Mac's
// state (hints), and the width decides how many stand side by side: three from 1500, two from
// 1040, one below, the extras folded behind the head's 「旁边还有 n 个」 chip.

import (
	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

const (
	colsThreeFrom = 1500
	colsTwoFrom   = 1040
	colsMax       = 3
	// The narrowest window that may show the folded row at all; a Mac window is never a phone.
	colsFrom = 700
)

// columnsAt is how many columns a window width can stand side by side.
func columnsAt(w float32) int {
	if w >= colsThreeFrom {
		return 3
	}
	if w >= colsTwoFrom {
		return 2
	}
	return 1
}

// visibleColumns are the columns a width shows, in their kept order. The focused column is
// always one of them: the window slides along the order until it holds it, so widening brings
// back the neighbours nearest to it. hidden is how many folded away.
func visibleColumns(ids []string, focus string, w float32) (shown []string, hidden int) {
	if len(ids) == 0 {
		return nil, 0
	}
	n := columnsAt(w)
	if n > len(ids) {
		n = len(ids)
	}
	if n < 1 {
		n = 1
	}
	at := len(ids) - 1
	for i, id := range ids {
		if id == focus {
			at = i
			break
		}
	}
	start := at - (n - 1)
	if start < 0 {
		start = 0
	}
	if start+n > len(ids) {
		start = len(ids) - n
	}
	shown = append([]string(nil), ids[start:start+n]...)
	return shown, len(ids) - len(shown)
}

// keepable says whether a column's task still stands: gone, dropped and superseded ones drop out
// quietly; a done task is still readable, so it stays.
func (a *App) keepable(id string) bool {
	t := a.S.Task(id)
	if t == nil {
		return !a.S.Welcomed // the first frames may not know it yet
	}
	switch t.Attention() {
	case protocol.Dropped, protocol.Superseded:
		return false
	}
	return true
}

func (a *App) saveBeside() {
	if a.Local != nil {
		a.Local.SetBeside(a.beside)
	}
}

// syncBeside forgets what ended or was removed; the focused column takes its neighbour, else
// the task depth ends.
func (a *App) syncBeside() {
	if !a.S.Welcomed {
		return
	}
	before := append([]string(nil), a.beside...)
	kept := a.beside[:0]
	for _, id := range a.beside {
		if a.keepable(id) && !contains(kept, id) {
			kept = append(kept, id)
		}
	}
	a.beside = kept
	if len(a.beside) > colsMax {
		a.beside = a.beside[len(a.beside)-colsMax:]
	}
	if a.Route == RouteTask && !contains(a.beside, a.TaskID) {
		if a.keepable(a.TaskID) {
			a.beside = append(a.beside, a.TaskID)
			if len(a.beside) > colsMax {
				a.beside = a.beside[len(a.beside)-colsMax:]
			}
		} else if n := len(a.beside); n > 0 {
			a.showTask(a.beside[n-1])
		} else {
			a.Route = RouteOnHand
		}
	}
	if len(before) != len(a.beside) {
		a.saveBeside()
	}
}

// touchBeside is a plain open: it replaces the focused column in its place, as today; from
// elsewhere it starts the set of one.
func (a *App) touchBeside(id string) {
	if contains(a.beside, id) {
		return
	}
	if a.Route == RouteTask && contains(a.beside, a.TaskID) {
		for i, x := range a.beside {
			if x == a.TaskID {
				a.beside[i] = id
			}
		}
	} else {
		a.beside = []string{id}
	}
	a.saveBeside()
}

// OpenBeside puts one more task beside the focused one (⌘-click, 旁边打开 / Open beside, ⌘\).
func (a *App) OpenBeside(id string) {
	if id == "" || (a.Route == RouteTask && id == a.TaskID) {
		a.FocusColumn(id)
		return
	}
	if !a.keepable(id) {
		return
	}
	if !contains(a.beside, id) {
		a.beside = append(a.beside, id)
	}
	for len(a.beside) > colsMax {
		drop := -1
		for i, x := range a.beside {
			if x != id {
				drop = i
				break
			}
		}
		if drop < 0 {
			break
		}
		a.beside = append(a.beside[:drop], a.beside[drop+1:]...)
	}
	a.colTabs = false
	a.saveBeside()
	a.showTask(id)
}

// FocusColumn gives the keyboard to a column that already stands: no travel, no re-ordering.
func (a *App) FocusColumn(id string) {
	if !contains(a.beside, id) {
		a.OpenBeside(id)
		return
	}
	if a.Route == RouteTask && a.TaskID == id {
		return
	}
	a.colTabs = false
	a.saveBeside()
	a.showTask(id)
}

// StepColumn moves the keyboard to the neighbour in the shown order (⌃Tab / ⌃⇧Tab).
func (a *App) StepColumn(by int) {
	if a.Route != RouteTask || len(a.beside) < 2 {
		return
	}
	shown, _ := visibleColumns(a.beside, a.TaskID, a.barW())
	for i, id := range shown {
		if id != a.TaskID {
			continue
		}
		if j := i + by; j >= 0 && j < len(shown) {
			a.FocusColumn(shown[j])
		}
		return
	}
}

// CloseColumn is a column's ×: the column goes, its task is untouched. The neighbour takes the
// keyboard; the last one leaves the task depth for On hand.
func (a *App) CloseColumn(id string) {
	at := -1
	for i, x := range a.beside {
		if x == id {
			at = i
			break
		}
	}
	if at < 0 {
		return
	}
	a.beside = append(a.beside[:at], a.beside[at+1:]...)
	a.saveBeside()
	if len(a.beside) == 0 {
		a.Route = RouteOnHand
		return
	}
	if a.Route == RouteTask && a.TaskID == id {
		to := a.beside[min(at, len(a.beside)-1)]
		a.FocusColumn(to)
	}
}

// rowClick says whether the row was clicked, and opens it: ⌘-click (Ctrl-click off a Mac) puts
// the task beside the focused one; a plain click opens it in the focused column.
func (a *App) rowClick(el ui.Element, id string) bool {
	if !el.Clicked() {
		return false
	}
	if m := el.ClickModifiers(); m&(ui.Cmd|ui.Ctrl) != 0 {
		a.OpenBeside(id)
	} else {
		a.OpenTask(id)
	}
	return true
}

// OpenNextBeside is ⌘\: the rail's next task opens beside the focused one.
func (a *App) OpenNextBeside() {
	if a.Route != RouteTask {
		return
	}
	if _, next, _, _ := a.neighbours(a.TaskID); next != "" {
		a.OpenBeside(next)
	}
}

// taskColumns are the tasks to draw side by side this frame, and how many folded away.
func (a *App) taskColumns() (cols []*store.Task, hidden int) {
	a.syncBeside()
	if len(a.beside) < 2 || a.winW < colsFrom {
		if t := a.S.Task(a.TaskID); t != nil {
			return []*store.Task{t}, 0
		}
		return nil, 0
	}
	shown, hidden := visibleColumns(a.beside, a.TaskID, a.winW)
	for _, id := range shown {
		if t := a.S.Task(id); t != nil {
			cols = append(cols, t)
		}
	}
	return cols, hidden
}

// columnsLayout says whether the task depth draws its several columns this frame.
func (a *App) columnsLayout() bool {
	return a.Route == RouteTask && len(a.beside) > 1 && a.winW >= colsFrom
}

var _ = protocol.Working // the state names above stay one vocabulary
