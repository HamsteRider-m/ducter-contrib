package views

// 列表 / List (D662, private research, 2026-11-27 §3.5; D702): the same board as one dense table, for the
// builder with forty tasks over five repositories, three computers and seven agents. One row per
// task (tableRow, 40 tall): its state glyph, title, project, computer, agent, age, last step (its
// gist; before it, the task's own words muted behind 它说), and its PR as one fact. One filter with
// a count and its head, a quiet sort, the selection's bar with its one ask and ten seconds of Undo,
// saved views, and the keys in the 键盘 sheet behind ?. Offered from eight tasks on by the unfiltered
// board and kept per Mac; never the default by itself. The web's onhand-list.tsx.

import (
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

const (
	// listFrom is how many tasks it takes before the list is offered (the web's LIST_FROM).
	listFrom = 8
	// listMax is the widest the table runs; listNarrow the width under which
	// the computer and agent columns step out (their filter chips stay).
	listMax    = 1060
	listNarrow = 760
	longRun    = 6 * time.Hour
)

// tableState is the list's state that outlives a frame (onHandState.tbl).
type tableState struct {
	filter protocol.TaskFilter
	sort   string // urgency (""), changed, age
	sel    map[string]bool
	anchor string
	// ask is the bulk action whose one ask stands in the bar; to and toName
	// its computer or agent (move, reassign).
	ask, to, toName string
	// gAt is when g was pressed (g p, g s).
	gAt time.Time
	// saving: 存成视图's name field is open, with its draft.
	saving, focusName bool
	draft             string
	// keysUsed: the keyboard has been used in this list, so its one quiet hint shows (D702).
	keysUsed bool
	// done are the bulk answers still to be said (a toast needs a frame).
	done []protocol.BulkResult
	// field is the name field this frame (the keys stand aside while it has focus).
	field ui.Element
}

// tableTasks are the board's tasks, one row each: a card shown under
// another holder's PR is not a second row (D661 rule 5).
func tableTasks(b store.Board) []*store.Task {
	var out []*store.Task
	for _, l := range b.Lanes {
		for _, x := range l {
			if x.HeldUnder() != nil {
				continue
			}
			if att := x.Attention(); att == protocol.Superseded || att == protocol.Dropped {
				continue
			}
			out = append(out, x)
		}
	}
	return out
}

// listOffered: eight tasks or more on the board, and not beside an opened task.
func (a *App) listOffered(b store.Board) bool {
	return a.oh.room != "rail" && len(tableTasks(b)) >= listFrom
}

// listOn: this Mac chose 列表 and the board offers it.
func (a *App) listOn(b store.Board) bool {
	return a.Local.BoardList() && a.listOffered(b)
}

// setBoardList switches the way of looking on this Mac.
func (a *App) setBoardList(on bool) {
	a.Local.SetBoardList(on)
	a.oh.tbl.ask = ""
}

// truthState is the task's one state as the list sorts it (D661); a
// failure is the done tier's, as the references order them.
func truthState(task *store.Task) string {
	if tr := task.Truth(); tr != nil {
		switch tr.State {
		case protocol.TruthNeedsYou, protocol.TruthStopped, protocol.TruthWorking, protocol.TruthWaiting:
			return string(tr.State)
		}
		return "done"
	}
	switch task.Attention() {
	case protocol.NeedsYou:
		return "needs_you"
	case protocol.Working, protocol.Queued:
		return "working"
	case protocol.Blocked:
		return "waiting"
	}
	return "done"
}

// needsYou is the one needs-you predicate (D661, D702): a stopped wait is its own state,
// never a need. The board's line and the filtered line count the same thing.
func needsYou(task *store.Task) bool { return truthState(task) == "needs_you" }

var stateRank = map[string]int{"needs_you": 0, "stopped": 1, "working": 2, "waiting": 3, "done": 4}

// stateSince is when the task came into the state it is in.
func stateSince(task *store.Task) time.Time {
	if tr := task.Truth(); tr != nil && tr.Since != "" {
		if t := store.ParseTime(tr.Since); !t.IsZero() {
			return t
		}
	}
	if task.Card != nil {
		if t := store.ParseTime(task.Card.UpdatedAt); !t.IsZero() {
			return t
		}
		return store.ParseTime(task.Card.OpenedAt)
	}
	return time.Time{}
}

func lastChange(task *store.Task) time.Time {
	if task.Card != nil {
		if t := store.ParseTime(task.Card.UpdatedAt); !t.IsZero() {
			return t
		}
		return store.ParseTime(task.Card.OpenedAt)
	}
	return time.Time{}
}

func taskDevice(task *store.Task) string {
	p := task.Place()
	if p.Kind == "none" && p.Device == "" {
		return ""
	}
	if p.Device == "" {
		return "local"
	}
	return p.Device
}

func taskSource(task *store.Task) string {
	if s := taskTodo(task); s != nil {
		return s.Source
	}
	return ""
}

// runningLong: working, or in rounds, for more than six hours.
func runningLong(task *store.Task, now time.Time) bool {
	s := truthState(task)
	if s != "working" && (task.Card == nil || task.Card.Rounds == nil) {
		return false
	}
	at := stateSince(task)
	return !at.IsZero() && now.Sub(at) >= longRun
}

// prWaiting: an open PR (or one ready to merge) has something to say.
func prWaiting(task *store.Task) bool {
	if task.Card == nil {
		return false
	}
	pr := store.PROf(task.Card.PRs)
	if pr == nil {
		return false
	}
	ph := store.SayPR(*pr).Phase
	return pr.State == "open" && ph != "merged" && ph != "closed" && ph != "let_go" && ph != "duplicate"
}

// tableMatches says whether the task is in the filter.
// listMatches is the filter plus 来自 / From (a source is one dimension of the one filter).
func listMatches(task *store.Task, f protocol.TaskFilter, source string, now time.Time) bool {
	if source != "" && taskSource(task) != source {
		return false
	}
	return tableMatches(task, f, now)
}

func tableMatches(task *store.Task, f protocol.TaskFilter, now time.Time) bool {
	switch {
	case f.State != "" && truthState(task) != f.State:
		return false
	case f.Project != "" && lensKey(task) != f.Project:
		return false
	case f.Computer != "" && taskDevice(task) != f.Computer:
		return false
	case f.Agent != "" && task.Harness() != f.Agent:
		return false
	case f.Source != "" && taskSource(task) != f.Source:
		return false
	case f.Long && !runningLong(task, now):
		return false
	case f.PR && !prWaiting(task):
		return false
	}
	return true
}

// tableRows are the rows drawn: the filter, Find's words, then the order.
func (a *App) tableRows(tasks []*store.Task, f protocol.TaskFilter, by, q, source string) []*store.Task {
	now := a.Now()
	var rows []*store.Task
	for _, x := range tasks {
		if listMatches(x, f, source, now) && (q == "" || a.findMatches(x, q)) {
			rows = append(rows, x)
		}
	}
	sort.SliceStable(rows, func(i, j int) bool {
		x, y := rows[i], rows[j]
		switch by {
		case "age":
			return stateSince(x).Before(stateSince(y))
		case "changed":
			return lastChange(x).After(lastChange(y))
		}
		if d := stateRank[truthState(x)] - stateRank[truthState(y)]; d != 0 {
			return d < 0
		}
		return stateSince(x).Before(stateSince(y))
	})
	return rows
}

// shownCount is how many of a lens's tasks the current filter shows; the rail says the same
// number as the list (or 1 / 9), never the unfiltered total beside a filtered list.
func (a *App) shownCount(tasks []*store.Task) int {
	f := protocol.TaskFilter{}
	if a.Local.BoardList() {
		f = a.oh.tbl.filter
	}
	src := strings.TrimPrefix(a.oh.source, srcLensPrefix)
	now := a.Now()
	n := 0
	for _, x := range tasks {
		if listMatches(x, f, src, now) {
			n++
		}
	}
	return n
}

// prCell is one row's one PR fact (D702): its number and where it stands in a word or two
// (检查 2/3, 已合并, 可合并), in the phase's own ink. The old two cells (PR, CI) repeated one fact.
func (a *App) prCell(task *store.Task) (num, word string, ink ui.Color) {
	if task.Card == nil {
		return "", "", ui.Color{}
	}
	p := store.PROf(task.Card.PRs)
	if p == nil {
		return "", "", ui.Color{}
	}
	if i := strings.LastIndex(p.PR, "#"); i >= 0 {
		num = p.PR[i:]
	}
	s := store.SayPR(*p)
	return num, a.prChipWord(s), prChipInk(a.T, s.Phase)
}

// tableAge is the state's own time, short.
func (a *App) tableAge(task *store.Task) string {
	at := stateSince(task)
	if at.IsZero() {
		return ""
	}
	if d := a.Now().Sub(at); d >= 48*time.Hour {
		return a.L.T("time.ago.day", int(d.Hours()/24+0.5))
	}
	return a.ago(at.UTC().Format(time.RFC3339Nano))
}

// tableProject is the row's project words.
func (a *App) tableProject(task *store.Task) string {
	if n := task.ProjectName(); n != "" {
		return n
	}
	if k := lensKey(task); k != lensOther && k != lensComputers {
		return k
	}
	return a.lensName(lensKey(task))
}

// viewName is a built-in's own words, else the person's name for it.
func (a *App) viewName(v protocol.BoardView) string {
	if v.Builtin != "" {
		return a.L.T("onhand.view." + v.Builtin)
	}
	return v.Name
}

// boardViews are what the project column lists: the built-ins with rows,
// then the person's own.
func (a *App) boardViews(tasks []*store.Task) []protocol.BoardView {
	now := a.Now()
	var out []protocol.BoardView
	for _, v := range protocol.BuiltinViews {
		for _, x := range tasks {
			if tableMatches(x, v.Filter, now) {
				out = append(out, v)
				break
			}
		}
	}
	return append(out, a.S.Views...)
}

// applyView takes a view's filter, sort and mode (a source rides on 来自's chip).
func (a *App) applyView(v protocol.BoardView) {
	f := v.Filter
	a.oh.source = ""
	if f.Source != "" {
		a.oh.source = srcLensPrefix + f.Source
		f.Source = ""
	}
	a.oh.tbl.filter = f
	a.oh.tbl.sort = v.Sort
	if v.Sort == "urgency" {
		a.oh.tbl.sort = ""
	}
	a.Local.SetLens("")
	a.setBoardList(v.Mode != "overview")
}

// saveView sends 存成视图 to the home (views.json).
func (a *App) saveView(name string) {
	f := a.oh.tbl.filter
	f.Source = strings.TrimPrefix(a.oh.source, srcLensPrefix)
	by := a.oh.tbl.sort
	if by == "" {
		by = "urgency"
	}
	if len([]rune(name)) > protocol.ViewNameMax {
		name = string([]rune(name)[:protocol.ViewNameMax])
	}
	a.send(protocol.ViewSave{T: "view_save", View: protocol.BoardView{ID: "v_" + strconv.FormatInt(a.Now().UnixNano(), 36), Name: name, Filter: f, Sort: by, Mode: "list"}})
}

// viewRows lists the views in the project column, under the projects.
func (a *App) viewRows(c *ui.Context, b store.Board) {
	t := a.T
	tasks := tableTasks(b)
	if len(tasks) < listFrom {
		return // the consumer stays calm: no views, as there is no list
	}
	vs := a.boardViews(tasks)
	if len(vs) == 0 {
		return
	}
	ui.Column(c.Key("views")).Gap(2).Padding(t.S4, 0, 0, 0).Label(a.L.T("onhand.views")).Children(func() {
		// D702: one view is a row, not a section under an orphan heading.
		if len(vs) > 1 {
			uiText(c.Key("vh"), a.L.T("onhand.views")).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).Padding(0, t.S3)
		} else {
			ui.Box(c.Key("vgap")).Height(t.S2)
		}
		for _, v := range vs {
			v := v
			ui.Row(c.Key("v:"+v.ID)).Padding(0, t.S3).Children(func() {
				if a.quietButton(c, "view:"+v.ID, a.viewName(v), a.L.T("onhand.views"), false, 0) {
					a.applyView(v)
				}
			})
		}
	})
}

// viewsChip is the list toolbar's quiet 视图 / Views control (D676, research/247 §5.1): every view on
// every board, a one-project board too (where there is no project column), and the person's own
// can be removed, with Undo.
func (a *App) viewsChip(c *ui.Context, all []*store.Task) {
	t := a.T
	vs := a.boardViews(all)
	if len(vs) == 0 {
		return
	}
	a.menuOpener(c, "f:views", a.L.T("onhand.views"), "", btnText, t.ControlSM, t.Bg, func(m *ui.Menu) {
		for _, v := range vs {
			if m.Item(a.viewName(v)).Chosen() {
				a.applyView(v)
			}
		}
		if len(a.S.Views) == 0 {
			return
		}
		m.Separator()
		m.Submenu(a.L.T("onhand.view.remove"), func(sm *ui.Menu) {
			for _, v := range a.S.Views {
				if sm.Item(a.viewName(v)).Danger().Chosen() {
					a.removeView(c, v)
				}
			}
		})
	})
}

// removeView takes one of the person's views off the home, with Undo for ten seconds.
func (a *App) removeView(c *ui.Context, v protocol.BoardView) {
	a.send(protocol.ViewSave{T: "view_save", View: v, Remove: true})
	c.AddToast(ui.Toast{ID: "view-removed:" + v.ID, Title: a.L.T("onhand.view.removed", a.viewName(v)), Timeout: UndoWindow, Action: a.L.T("undo.action"), OnAction: func() {
		a.send(protocol.ViewSave{T: "view_save", View: v})
	}})
}

// ---------- the table ----------

// tableGlyph is the state's drawn mark, 18 points.
func (a *App) tableGlyph(c *ui.Context, s string) {
	t := a.T
	box := ui.Box(c.Key("g")).Size(18, 18).Shrink(0).AccessHidden(true)
	switch s {
	case "needs_you":
		box.Draw(drawGroupMark("needs", t.NeedsYou.Dot, t.Surface))
	case "stopped":
		box.Draw(drawStoppedMark(t.NeedsYou.Ink))
	case "working":
		box.Draw(drawPebble(t.Working.Dot, time.Time{}, true))
	case "waiting":
		box.Draw(drawRing(t.Waiting.Ink.Alpha(0.5), t.Waiting.Ink, 0))
	default:
		box.Draw(drawGroupMark("done", t.Done.Dot, t.Surface))
	}
}

// drawStoppedMark is the stopped row's grey ⊗ (D661, D702): a thin ring with an ×, the
// same mark the web draws. A stopped task is its own state, never the filled needs ! mark.
func drawStoppedMark(ink ui.Color) func(p *ui.Painter, r ui.Rect) {
	return func(p *ui.Painter, r ui.Rect) {
		cx, cy := r.X+r.W/2, r.Y+r.H/2
		var ring ui.Path
		ring.Circle(cx, cy, 8.2)
		p.StrokePath(&ring, 1.6, ink)
		var x ui.Path
		x.MoveTo(cx-3, cy-3)
		x.LineTo(cx+3, cy+3)
		x.MoveTo(cx+3, cy-3)
		x.LineTo(cx-3, cy+3)
		p.StrokePath(&x, 2.1, ink)
	}
}

// cell is one column's words: one line, cut at its end.
func (a *App) cell(c *ui.Context, key, words string, w float32, ink ui.Color) {
	t := a.T
	e := uiText(c.Key(key), words).FontSize(t.XS).TextColor(ink).SingleLine().MinWidth(0)
	if w > 0 {
		e.Width(w).Shrink(0)
	}
	if words != "" {
		e.Tooltip(words)
	}
}

// tableShape is which columns earn their place (D702): project, computer and agent each
// are drawn only while the rows differ, PR and CI are one fact, and the title and last step take
// whatever is left. The header is drawn only from four rows on: four labels over one row are noise.
type tableShape struct {
	project, computer, agent, pr bool
	header                       bool
	pw, cw, aw, gw, rw           float32
	narrow                       bool
}

func (a *App) tableShape(rows []*store.Task, w float32) tableShape {
	sh := tableShape{narrow: w < listNarrow}
	p, c, ag := map[string]bool{}, map[string]bool{}, map[string]bool{}
	for _, x := range rows {
		p[lensKey(x)] = true
		if d := taskDevice(x); d != "" {
			c[d] = true
		}
		if h := x.Harness(); h != "" {
			ag[h] = true
		}
		if num, _, _ := a.prCell(x); num != "" {
			sh.pr = true
		}
	}
	sh.project = len(p) > 1
	sh.computer = !sh.narrow && len(c) > 1
	sh.agent = !sh.narrow && len(ag) > 1
	sh.header = len(rows) >= 4
	// The fixed columns stay as narrow as their words ("这台 Mac", "Claude Code", "20 分钟前",
	// "#11230 Checks 2/3") so the title and the last step keep the room.
	sh.pw, sh.cw, sh.aw, sh.gw, sh.rw = 104, 84, 92, 68, 132
	return sh
}

func (a *App) tableHead(c *ui.Context, sh tableShape) {
	t := a.T
	if !sh.header {
		return
	}
	ui.Row(c.Key("thead")).Height(28).Gap(t.S2).Padding(0, t.S3).AlignItems(ui.Center).Background(t.SurfaceSunken).Shrink(0).
		BorderWidth(0, 0, 1, 0).BorderColor(t.LineSoft).AccessHidden(true).Children(func() {
		ui.Box(c.Key("h0")).Size(18, 1).Shrink(0)
		head := func(k, words string, w float32) {
			e := uiText(c.Key(k), words).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).SingleLine().MinWidth(0)
			if w > 0 {
				e.Width(w).Shrink(0)
			}
		}
		uiText(c.Key("ht"), a.L.T("onhand.col.title")).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).SingleLine().Grow(2.2).Basis(0).MinWidth(0)
		if sh.project {
			head("hp", a.L.T("onhand.col.project"), sh.pw)
		}
		if sh.computer {
			head("hc", a.L.T("onhand.col.computer"), sh.cw)
		}
		if sh.agent {
			head("ha", a.L.T("onhand.col.agent"), sh.aw)
		}
		head("hg", a.L.T("onhand.col.age"), sh.gw)
		uiText(c.Key("hs"), a.L.T("onhand.col.step")).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).SingleLine().Grow(1.4).Basis(0).MinWidth(0)
		if sh.pr {
			head("hr", "PR", sh.rw)
		}
	})
}

// tableRowMenu is a row's own menu (D421): the actions that fit it, each with its key as the
// row's hint, so the keyboard legend no longer has to stand under the table.
func (a *App) tableRowMenu(task *store.Task) func(m *ui.Menu) {
	return func(m *ui.Menu) {
		if m.Item(a.L.T("onhand.keys.open")).Shortcut(0, ui.KeyEnter).Chosen() {
			a.oh.focus, a.oh.walked = task.ID, task.ID
			a.OpenTask(task.ID)
		}
		if m.Item(a.L.T("onhand.keys.pick")).Shortcut(0, ui.KeyX).Chosen() {
			a.tablePick(task.ID)
		}
		m.Separator()
		act := func(word string, mods ui.Modifiers, key ui.Key, op string) {
			if m.Item(word).Shortcut(mods, key).Chosen() {
				a.oh.focus, a.oh.walked = task.ID, task.ID
				a.oh.tbl.sel = map[string]bool{task.ID: true}
				a.oh.tbl.anchor = task.ID
				a.barAct(op)
			}
		}
		act(a.L.T("onhand.keys.end"), 0, ui.KeyE, "end")
		act(a.L.T("onhand.keys.pause"), 0, ui.KeyP, "pause")
		act(a.L.T("onhand.keys.move"), 0, ui.KeyM, "move")
		act(a.L.T("onhand.keys.agent"), 0, ui.KeyA, "reassign")
		act(a.L.T("onhand.keys.drop"), ui.Cmd, ui.KeyBackspace, "drop")
	}
}

func (a *App) tableLine(c *ui.Context, task *store.Task, sh tableShape) {
	t := a.T
	s := truthState(task)
	st := a.storyOf(task)
	num, pword, pink := a.prCell(task)
	title := task.Title()
	label := a.tableLabel(task)
	clicked, mods := a.tableRow(c, task.ID, label, a.oh.focus == task.ID, a.oh.tbl.sel[task.ID], func() {
		a.tableGlyph(c, s)
		ink, wt := t.Ink, 600
		if s == "needs_you" {
			ink = t.NeedsYou.Ink
		} else if s == "stopped" {
			ink = t.InkMuted
		}
		// D676 (research/247 §5.2): the PR's other holders after the title, each its own
		// muted fact; the first keeps up to half the cell, the title the rest (both cut at their ends).
		var holders []string
		for _, h := range task.Card.Holders {
			if f := a.holderFact(h); f != "" {
				holders = append(holders, f)
			}
		}
		ui.Row(c.Key("tc")).Grow(2.2).Basis(0).MinWidth(0).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			uiText(c.Key("t"), sayName(title, 80)).FontSize(t.SM).FontWeight(wt).TextColor(ink).MaxLines(2).LineHeight(1.25).MinWidth(0).Shrink(1).Tooltip(title)
			for i, h := range holders {
				e := uiText(c.Key("h:"+strconv.Itoa(i)), h).FontSize(t.XS).TextColor(t.InkMuted).SingleLine().MinWidth(0).Tooltip(h)
				if i == 0 {
					e.Shrink(0.4)
				} else {
					e.Shrink(1000)
				}
			}
		})
		if sh.project {
			a.cell(c, "p", a.tableProject(task), sh.pw, t.InkMuted)
		}
		if sh.computer {
			dev := taskDevice(task)
			where := ""
			if dev != "" {
				where = a.computerName(dev)
			}
			a.cell(c, "c", where, sh.cw, t.InkMuted)
		}
		if sh.agent {
			a.cell(c, "a", harnessName(task.Harness()), sh.aw, t.InkMuted)
		}
		uiText(c.Key("age"), a.tableAge(task)).FontSize(t.XS).TextColor(t.InkMuted).FontFeatures("tnum").SingleLine().Width(sh.gw).Shrink(0)
		step := uiText(c.Key("s"), st.words).FontSize(t.XS).TextColor(t.InkMuted).MaxLines(2).LineHeight(1.25).Grow(1.4).Basis(0).MinWidth(0)
		if st.said {
			step.TextColor(t.InkMuted.Alpha(0.8))
		}
		if st.words != "" {
			step.Tooltip(st.words)
		}
		if sh.pr {
			ui.Row(c.Key("pr")).Width(sh.rw).Shrink(0).Gap(4).AlignItems(ui.Center).Children(func() {
				a.glyph(c, 12, drawAskKind("pr", pink))
				uiText(c.Key("n"), num).FontSize(t.XS).FontWeight(700).TextColor(t.InkSoft).FontFeatures("tnum").SingleLine().Shrink(0)
				uiText(c.Key("w"), pword).FontSize(t.XS).TextColor(pink).SingleLine().MinWidth(0)
			})
		}
	}, a.tableRowMenu(task))
	if !clicked {
		return
	}
	switch {
	case mods&ui.Shift != 0:
		a.tableExtend(task.ID)
	case mods&ui.Cmd != 0:
		a.tablePick(task.ID)
	default:
		a.oh.focus, a.oh.walked = task.ID, task.ID
		a.OpenTask(task.ID)
	}
}

// tableLabel is a row's spoken name: its state, its title, then the PR's other holders.
func (a *App) tableLabel(task *store.Task) string {
	label := spoken(a.L, a.L.T("onhand.state."+truthState(task)), task.Title())
	for _, h := range task.Card.Holders {
		if f := a.holderFact(h); f != "" {
			label = spoken(a.L, label, f)
		}
	}
	return label
}

// onHandTable draws 列表: the filter-on line, the table, and the one quiet keys hint. The
// toolbar above it is the board's (boardTop): one filter control, the views, the sort and the
// way of looking. The source filter is part of the one filter, so the rows and the count agree.
func (a *App) onHandTable(c *ui.Context, full store.Board, w float32) {
	t := a.T
	all := tableTasks(full)
	tb := &a.oh.tbl
	if tb.sel == nil {
		tb.sel = map[string]bool{}
	}
	ids := map[string]bool{}
	for _, x := range all {
		ids[x.ID] = true
	}
	for id := range tb.sel {
		if !ids[id] {
			delete(tb.sel, id)
		}
	}
	src := strings.TrimPrefix(a.oh.source, srcLensPrefix)
	rows := a.tableRows(all, tb.filter, tb.sort, strings.TrimSpace(a.oh.find), src)
	a.oh.order = a.oh.order[:0]
	for _, x := range rows {
		a.oh.order = append(a.oh.order, x.ID)
	}
	sh := a.tableShape(rows, w)
	a.sayBulk(c)
	a.filterLine(c, all, rows, true)
	ui.Column(c.Key("otable")).Radius(t.RadiusMD).Background(t.Surface).Border(1, t.LineSoft).Clip().Label(a.L.T("onhand.list")).Children(func() {
		a.tableHead(c, sh)
		for i, x := range rows {
			if i > 0 {
				ui.Box(c.Key("rule:" + x.ID)).Height(1).Background(t.LineSoft).Shrink(0)
			}
			a.tableLine(c.Key("row"), x, sh)
		}
	})
	if len(rows) == 0 {
		uiText(c.Key("none"), a.L.T("onhand.list.none")).FontSize(t.SM).TextColor(t.InkMuted)
	}
	// The keys are in the 键盘 sheet behind ?; after the keyboard has been used here, one quiet
	// line says so. Never the wall of caps.
	if tb.keysUsed {
		ui.Row(c.Key("list-keys")).Children(func() {
			if a.quietButton(c, "list-keys", a.L.T("onhand.keys.hint"), a.L.T("onhand.keys.help"), false, 1) {
				a.keysOpen = true
			}
		})
	}
}

// filterCount is how many filters are on: the list's own in 列表, and 来自 / From in both ways of
// looking. The count is what the toolbar's one control says.
func (a *App) filterCount(listOn bool) int {
	n := 0
	if listOn {
		f := a.oh.tbl.filter
		if f.State != "" {
			n++
		}
		if f.Project != "" {
			n++
		}
		if f.Computer != "" {
			n++
		}
		if f.Agent != "" {
			n++
		}
		if f.Long {
			n++
		}
		if f.PR {
			n++
		}
	}
	if a.oh.source != "" {
		n++
	}
	return n
}

// filterFacts are the active filters in the person's words, each its own element.
func (a *App) filterFacts(all []*store.Task, listOn bool) []string {
	f := a.oh.tbl.filter
	var out []string
	if listOn {
		if f.State != "" {
			out = append(out, a.L.T("onhand.state."+f.State))
		}
		if f.Project != "" {
			out = append(out, a.filterProjectName(all, f.Project))
		}
		if f.Computer != "" {
			out = append(out, a.computerName(f.Computer))
		}
		if f.Agent != "" {
			out = append(out, harnessName(f.Agent))
		}
		if f.Long {
			out = append(out, a.L.T("onhand.view.running_long"))
		}
		if f.PR {
			out = append(out, a.L.T("onhand.view.prs_waiting"))
		}
	}
	if a.oh.source != "" {
		out = append(out, a.filterSourceName(all, strings.TrimPrefix(a.oh.source, srcLensPrefix)))
	}
	return out
}

func (a *App) filterProjectName(all []*store.Task, key string) string {
	for _, x := range all {
		if lensKey(x) == key {
			return a.tableProject(x)
		}
	}
	return key
}

func (a *App) filterSourceName(all []*store.Task, id string) string {
	for _, x := range all {
		if s := taskTodo(x); s != nil && s.Source == id {
			return a.sourceLensName(s.SourceItemRef)
		}
	}
	return id
}

// filterLine is the filter that is on, unmistakable at the head of the list (D702): every
// active fact, how many the filter shows of how many, then Clear and Save as view. It is drawn
// only while a filter is on, so the calm of the unfiltered list is kept.
func (a *App) filterLine(c *ui.Context, all, shown []*store.Task, listOn bool) {
	t := a.T
	tb := &a.oh.tbl
	facts := a.filterFacts(all, listOn)
	if len(facts) == 0 {
		return
	}
	ui.Row(c.Key("filter-line")).Gap(t.S2).Wrap().AlignItems(ui.Center).Padding(t.S2, t.S3).Radius(t.RadiusMD).
		Background(t.SurfaceSunken).Label(a.L.T("onhand.filter")).Children(func() {
		uiText(c.Key("lab"), a.L.T("onhand.filter")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Shrink(0)
		for i, f := range facts {
			uiText(c.Key("fact:"+strconv.Itoa(i)), f).FontSize(t.XS).FontWeight(600).TextColor(t.InkMuted).SingleLine().Shrink(0)
		}
		uiText(c.Key("n"), a.L.T("onhand.filter.count", len(shown), len(all))).FontSize(t.SM).FontWeight(700).
			TextColor(t.Ink).FontFeatures("tnum").Shrink(0)
		ui.Spacer(c)
		if a.quietButton(c, "filter-clear", a.L.T("onhand.filter.clear"), "", false, 0) {
			tb.filter = protocol.TaskFilter{}
			a.oh.source = ""
			tb.saving, tb.draft = false, ""
		}
		if !listOn {
			return
		}
		if !tb.saving {
			if a.quietButton(c, "filter-save", a.L.T("onhand.view.save"), "", true, 0) {
				if len(a.S.Views) >= protocol.ViewsMax {
					c.AddToast(ui.Toast{ID: "views-full", Title: a.L.T("onhand.view.full", protocol.ViewsMax)})
				} else {
					tb.saving, tb.draft, tb.focusName = true, "", true
				}
			}
			return
		}
		save := func() {
			if n := strings.TrimSpace(tb.draft); n != "" {
				a.saveView(n)
				tb.saving, tb.draft = false, ""
			}
		}
		tb.field = a.lineField(c, "view-name", a.L.T("onhand.view.name"), &tb.draft, a.L.T("onhand.view.name.ph"), false, save)
		tb.field.Width(220).Height(t.ControlSM).FontSize(t.SM)
		if tb.focusName {
			tb.field.Focus()
			tb.focusName = false
		}
		if a.buttonFor(c, a.L.T("onhand.view.save.go"), "", btnSecondary, t.ControlSM, t.Bg) {
			save()
		}
		if a.quietButton(c, "filter-save-no", a.L.T("onhand.bulk.cancel"), "", false, 0) {
			tb.saving, tb.draft = false, ""
		}
	})
}

// filterChip is the one Filter control (D702): its label carries how many filters are on,
// and the menu holds every dimension the way of looking has. 来自 / From is one dimension, never
// a row of chips of its own.
func (a *App) filterChip(c *ui.Context, all []*store.Task, listOn bool) {
	t := a.T
	n := a.filterCount(listOn)
	if !listOn && len(a.sourceOptions(all)) == 0 {
		return
	}
	label, about := a.L.T("onhand.filter"), a.L.T("onhand.filter.about")
	kind := btnText
	if n > 0 {
		label, about = a.L.T("onhand.filter.n", n), a.L.T("onhand.filter.about.n", n)
		kind = btnSecondary
	}
	a.menuOpener(c, "f:filter", label, about, kind, t.ControlSM, t.Bg, func(m *ui.Menu) {
		a.filterMenu(m, all, listOn)
	})
}

type filterOpt struct{ v, words string }

func (a *App) sourceOptions(all []*store.Task) []filterOpt {
	var out []filterOpt
	seen := map[string]bool{}
	for _, x := range all {
		s := taskTodo(x)
		if s == nil || s.Source == "" || seen[s.Source] {
			continue
		}
		seen[s.Source] = true
		out = append(out, filterOpt{s.Source, a.sourceLensName(s.SourceItemRef)})
	}
	return out
}

func (a *App) filterMenu(m *ui.Menu, all []*store.Task, listOn bool) {
	tb := &a.oh.tbl
	section := func(title string, opts []filterOpt, cur *string) {
		if len(opts) == 0 {
			return
		}
		m.Submenu(title, func(sm *ui.Menu) {
			if sm.Item(a.L.T("onhand.filter.any")).Checked(*cur == "").Chosen() {
				*cur = ""
			}
			for _, o := range opts {
				if sm.Item(o.words).Checked(*cur == o.v).Chosen() {
					*cur = o.v
				}
			}
		})
	}
	if listOn {
		var projects, computers, agents []filterOpt
		seen := map[string]bool{}
		for _, x := range all {
			if k := lensKey(x); !seen["p:"+k] {
				seen["p:"+k] = true
				projects = append(projects, filterOpt{k, a.tableProject(x)})
			}
			if d := taskDevice(x); d != "" && !seen["c:"+d] {
				seen["c:"+d] = true
				computers = append(computers, filterOpt{d, a.computerName(d)})
			}
			if h := x.Harness(); h != "" && !seen["a:"+h] {
				seen["a:"+h] = true
				agents = append(agents, filterOpt{h, harnessName(h)})
			}
		}
		states := []filterOpt{{"needs_you", a.L.T("onhand.state.needs_you")}, {"stopped", a.L.T("onhand.state.stopped")}, {"working", a.L.T("onhand.state.working")}, {"waiting", a.L.T("onhand.state.waiting")}, {"done", a.L.T("onhand.state.done")}}
		section(a.L.T("onhand.filter.state"), states, &tb.filter.State)
		section(a.L.T("onhand.filter.project"), projects, &tb.filter.Project)
		section(a.L.T("onhand.filter.computer"), computers, &tb.filter.Computer)
		section(a.L.T("onhand.filter.agent"), agents, &tb.filter.Agent)
	}
	src := strings.TrimPrefix(a.oh.source, srcLensPrefix)
	if opts := a.sourceOptions(all); len(opts) > 0 || src != "" {
		m.Submenu(a.L.T("onhand.filter.source"), func(sm *ui.Menu) {
			if sm.Item(a.L.T("onhand.filter.any")).Checked(src == "").Chosen() {
				a.oh.source = ""
			}
			for _, o := range opts {
				if sm.Item(o.words).Checked(src == o.v).Chosen() {
					a.oh.source = srcLensPrefix + o.v
				}
			}
		})
	}
	if a.filterCount(listOn) > 0 {
		m.Separator()
		if m.Item(a.L.T("onhand.filter.clear")).Chosen() {
			tb.filter = protocol.TaskFilter{}
			a.oh.source = ""
		}
	}
}

// sortChip is the sort, quiet at the toolbar's right end: the current order in two words, the
// full words and the other two under it. Never a label for a control that is already a menu.
func (a *App) sortChip(c *ui.Context) {
	t := a.T
	tb := &a.oh.tbl
	by := tb.sort
	if by == "" {
		by = "urgency"
	}
	a.menuOpener(c, "f:sort", a.L.T("onhand.sort.short."+by), a.L.T("onhand.sort."+by), btnText, t.ControlSM, t.Bg, func(m *ui.Menu) {
		for _, s := range []string{"urgency", "changed", "age"} {
			if m.Item(a.L.T("onhand.sort." + s)).Checked(by == s).Chosen() {
				tb.sort = s
				if s == "urgency" {
					tb.sort = ""
				}
			}
		}
	})
}

// ---------- many at once ----------

// bulkCounts: how many of the selection are at work, and how many are done.
func bulkCounts(rows []*store.Task) (working, done int) {
	for _, x := range rows {
		switch truthState(x) {
		case "working":
			working++
		case "done":
			done++
		}
	}
	return
}

// bulkAsk is the one ask's words: the count, and what is skipped.
func (a *App) bulkAsk(op string, rows []*store.Task, to string) string {
	n := len(rows)
	working, done := bulkCounts(rows)
	switch op {
	case "end":
		if working > 0 {
			return a.L.T("onhand.bulk.ask.end", n, working)
		}
		return a.L.T("onhand.bulk.ask.end.all", n)
	case "pause":
		if n-working > 0 {
			return a.L.T("onhand.bulk.ask.pause", n, n-working)
		}
		return a.L.T("onhand.bulk.ask.pause.all", n)
	case "continue":
		if working > 0 {
			return a.L.T("onhand.bulk.ask.continue", n, working)
		}
		return a.L.T("onhand.bulk.ask.continue.all", n)
	case "drop":
		if done > 0 {
			return a.L.T("onhand.bulk.ask.drop", n, done)
		}
		return a.L.T("onhand.bulk.ask.drop.all", n)
	// D676 (research/247 §5.3): the finished are named, never moved or reassigned silently.
	case "move":
		if done > 0 {
			return a.L.T("onhand.bulk.ask.move.skip", n-done, to, done)
		}
		return a.L.T("onhand.bulk.ask.move", n, to)
	case "reassign":
		if done > 0 {
			return a.L.T("onhand.bulk.ask.reassign.skip", n-done, to, done)
		}
		return a.L.T("onhand.bulk.ask.reassign", n, to)
	}
	return ""
}

func (a *App) selected(all []*store.Task) []*store.Task {
	var out []*store.Task
	for _, x := range all {
		if a.oh.tbl.sel[x.ID] {
			out = append(out, x)
		}
	}
	return out
}

// bulkBar is the selection's bar: the six actions, or the one ask in their place.
func (a *App) bulkBar(c *ui.Context, all []*store.Task) {
	t := a.T
	tb := &a.oh.tbl
	rows := a.selected(all)
	working, done := bulkCounts(rows)
	if a.selectionBar(c, a.L.T("onhand.sel.n", len(rows)), a.L.T("onhand.sel.clear"), func() {
		if tb.ask != "" {
			// D702: m and a first choose where to; the one ask names the count only once
			// the target is known. A row's own menu comes through the same path.
			if (tb.ask == "move" || tb.ask == "reassign") && tb.to == "" {
				word := a.L.T("onhand.bulk.to.computer")
				if tb.ask == "reassign" {
					word = a.L.T("onhand.bulk.to.agent")
				}
				a.menuOpener(c, "ask-to", word, "", btnSecondary, t.ControlSM, t.Surface, func(m *ui.Menu) {
					if tb.ask == "move" {
						for _, d := range a.S.Devices {
							id := d.ID
							if d.Home {
								id = "local"
							}
							if m.Item(a.deviceName(&d)).Chosen() {
								tb.to, tb.toName = id, a.deviceName(&d)
							}
						}
						return
					}
					seen := map[string]bool{}
					for _, x := range all {
						h := x.Harness()
						if h == "" || seen[h] {
							continue
						}
						seen[h] = true
						if m.Item(harnessName(h)).Chosen() {
							tb.to, tb.toName = h, harnessName(h)
						}
					}
				})
				if a.quietButton(c, "ask-no", a.L.T("onhand.bulk.cancel"), "", false, 0) {
					tb.ask, tb.to, tb.toName = "", "", ""
				}
				return
			}
			uiText(c.Key("ask"), a.bulkAsk(tb.ask, rows, tb.toName)).FontSize(t.SM).TextColor(t.Ink).MinWidth(0).Shrink(1)
			if a.buttonFor(c, a.L.T("onhand.bulk.go"), a.bulkAsk(tb.ask, rows, tb.toName), btnSecondary, t.ControlSM, t.Surface) {
				a.runBulk(rows)
			}
			if a.quietButton(c, "ask-no", a.L.T("onhand.bulk.cancel"), "", false, 0) {
				tb.ask, tb.to, tb.toName = "", "", ""
			}
			return
		}
		act := func(op string, n int) {
			if n > 0 && a.quietButton(c, "b:"+op, a.L.T("onhand.bulk."+op), "", true, 0) {
				tb.ask = op
			}
		}
		act("end", len(rows))
		act("pause", working)
		act("continue", len(rows)-working)
		if len(rows)-done > 0 {
			a.menuOpener(c, "b:move", a.L.T("onhand.bulk.move"), "", btnText, t.ControlSM, t.Surface, func(m *ui.Menu) {
				for _, d := range a.S.Devices {
					id := d.ID
					if d.Home {
						id = "local"
					}
					if m.Item(a.deviceName(&d)).Chosen() {
						tb.ask, tb.to, tb.toName = "move", id, a.deviceName(&d)
					}
				}
			})
			a.menuOpener(c, "b:reassign", a.L.T("onhand.bulk.reassign"), "", btnText, t.ControlSM, t.Surface, func(m *ui.Menu) {
				seen := map[string]bool{}
				for _, x := range all {
					h := x.Harness()
					if h == "" || seen[h] {
						continue
					}
					seen[h] = true
					if m.Item(harnessName(h)).Chosen() {
						tb.ask, tb.to, tb.toName = "reassign", h, harnessName(h)
					}
				}
			})
		}
		act("drop", len(rows)-done)
	}) {
		a.clearSel()
	}
}

func (a *App) clearSel() {
	a.oh.tbl.sel = map[string]bool{}
	a.oh.tbl.ask = ""
	a.oh.tbl.anchor = ""
}

// runBulk sends the gesture; the home runs each task through its own path.
func (a *App) runBulk(rows []*store.Task) {
	tb := &a.oh.tbl
	fr := protocol.TaskBulk{T: "task_bulk", Op: tb.ask}
	for _, x := range rows {
		fr.TaskIDs = append(fr.TaskIDs, x.ID)
	}
	switch tb.ask {
	case "move":
		fr.Device = tb.to
	case "reassign":
		fr.Harness = tb.to
	}
	a.send(fr)
	a.clearSel()
}

// bulkCame keeps a batch's answer for the next frame's toast.
func (a *App) bulkCame(f protocol.ServerFrame) {
	if f.Bulk == nil {
		return
	}
	r := *f.Bulk
	if f.T == "task_bulk_undone" {
		r.Op = "undone"
	}
	a.oh.tbl.done = append(a.oh.tbl.done, r)
}

// sayBulk says each answer once: what was done, with Undo for ten seconds.
func (a *App) sayBulk(c *ui.Context) {
	for _, r := range a.oh.tbl.done {
		r := r
		switch {
		case r.Message != "":
			c.AddToast(ui.Toast{ID: "bulk:" + r.BatchID, Title: r.Message, Timeout: UndoWindow})
		case r.Op == "undone":
			c.AddToast(ui.Toast{ID: "bulk-undo:" + r.BatchID, Title: a.L.T("onhand.bulk.undone", r.Undone), Timeout: UndoWindow})
		default:
			head, lines, undo := a.bulkSaid(r)
			tt := ui.Toast{ID: "bulk:" + r.BatchID, Title: head, Description: strings.Join(lines, "\n"), Timeout: UndoWindow}
			if undo {
				tt.Action, tt.OnAction = a.L.T("undo.action"), func() {
					a.send(protocol.TaskBulkUndo{T: "task_bulk_undo", BatchID: r.BatchID})
				}
			}
			c.AddToast(tt)
		}
	}
	a.oh.tbl.done = a.oh.tbl.done[:0]
}

// bulkSaid is a batch's answer (D676, research/247 §5.3; the web's bulk-said.ts): the head
// is what was done, else what finishes its round, else that nothing changed; under it, each on its
// own line, the tasks finishing their round and each group left as it was, with its reason.
func (a *App) bulkSaid(r protocol.BulkResult) (head string, lines []string, undo bool) {
	pending := 0
	if r.Op == "end" {
		pending = r.Pending
	}
	var skips []string
	for _, g := range r.Skips {
		if g.N > 0 {
			skips = append(skips, a.L.N("onhand.bulk.skip."+g.Why, g.N, g.N))
		}
	}
	switch {
	case r.Done > 0:
		head = a.L.T("onhand.bulk.said."+r.Op, r.Done)
		if pending > 0 {
			lines = append(lines, a.L.N("onhand.bulk.said.pending", pending, pending))
		}
	case pending > 0:
		head = a.L.N("onhand.bulk.said.pending", pending, pending)
	default:
		head = a.L.T("onhand.bulk.said.none")
	}
	return head, append(lines, skips...), r.Done > 0 || pending > 0
}

// ---------- the keys ----------

func (a *App) tablePick(id string) {
	tb := &a.oh.tbl
	if tb.sel == nil {
		tb.sel = map[string]bool{}
	}
	if tb.sel[id] {
		delete(tb.sel, id)
	} else {
		tb.sel[id] = true
	}
	tb.anchor = id
	tb.ask = ""
}

func (a *App) tableExtend(id string) {
	tb := &a.oh.tbl
	if tb.sel == nil {
		tb.sel = map[string]bool{}
	}
	from := tb.anchor
	if from == "" {
		from = a.oh.focus
	}
	i, j := -1, -1
	for n, x := range a.oh.order {
		if x == from {
			i = n
		}
		if x == id {
			j = n
		}
	}
	if i < 0 || j < 0 {
		a.tablePick(id)
		return
	}
	if i > j {
		i, j = j, i
	}
	for _, x := range a.oh.order[i : j+1] {
		tb.sel[x] = true
	}
	tb.ask = ""
}

// barAct: e, p, ⌘⌫ raise the bar's one ask (the focused row joins an empty
// selection); a key never acts unasked.
func (a *App) barAct(op string) {
	tb := &a.oh.tbl
	if len(tb.sel) == 0 {
		if a.oh.focus == "" {
			return
		}
		if tb.sel == nil {
			tb.sel = map[string]bool{}
		}
		tb.sel[a.oh.focus] = true
	}
	tb.ask = op
}

// tableKeys are the list's own keys, before On hand's (j/k, ⏎, /, Esc).
// They say whether they took the key.
func (a *App) tableKeys(c *ui.Context) bool {
	tb := &a.oh.tbl
	if tb.field.Valid() && tb.field.Focused() {
		return true // the name field has the keys (Esc closes it, tableEsc)
	}
	switch {
	case c.Shortcut(ui.Shift, ui.KeySlash):
		a.keysOpen = true
	case c.Shortcut(ui.Cmd, ui.KeyA):
		tb.sel = map[string]bool{}
		for _, id := range a.oh.order {
			tb.sel[id] = true
		}
		if len(a.oh.order) > 0 {
			tb.anchor = a.oh.order[0]
		}
	case c.Shortcut(ui.Cmd, ui.KeyBackspace):
		a.barAct("drop")
	case c.Shortcut(ui.Shift, ui.KeyJ), c.Shortcut(ui.Shift, ui.KeyDown):
		a.shiftMove(1)
	case c.Shortcut(ui.Shift, ui.KeyK), c.Shortcut(ui.Shift, ui.KeyUp):
		a.shiftMove(-1)
	case !tb.gAt.IsZero() && a.Now().Sub(tb.gAt) < 1200*time.Millisecond && (c.Shortcut(0, ui.KeyP) || c.Shortcut(0, ui.KeyS)):
		tb.gAt = time.Time{}
		if task := a.S.Task(a.oh.focus); task != nil {
			if c.Shortcut(0, ui.KeyP) {
				tb.filter.Project = lensKey(task)
			} else {
				tb.filter.State = truthState(task)
			}
		}
	case c.Shortcut(0, ui.KeyG):
		tb.gAt = a.Now()
	case c.Shortcut(0, ui.KeyX) && a.oh.focus != "":
		a.tablePick(a.oh.focus)
	case c.Shortcut(0, ui.KeyE):
		a.barAct("end")
	case c.Shortcut(0, ui.KeyP):
		a.barAct("pause")
	case c.Shortcut(0, ui.KeyM):
		a.barAct("move")
	case c.Shortcut(0, ui.KeyA):
		a.barAct("reassign")
	default:
		return false
	}
	tb.keysUsed = true
	return true
}

// tableEsc lets go one step: the ask, then the selection, then the filter.
func (a *App) tableEsc() bool {
	tb := &a.oh.tbl
	if !a.Local.BoardList() || a.oh.keep.open != "" {
		return false
	}
	switch {
	case tb.saving:
		tb.saving, tb.draft = false, ""
	case tb.ask != "":
		tb.ask = ""
	case len(tb.sel) > 0:
		a.clearSel()
	case !tb.filter.Empty():
		tb.filter = protocol.TaskFilter{}
	default:
		return false
	}
	return true
}

// shiftMove walks the keys' row and extends the selection with it.
func (a *App) shiftMove(by int) {
	tb := &a.oh.tbl
	if tb.anchor == "" {
		tb.anchor = a.oh.focus
	}
	a.moveFocus(by)
	if tb.anchor == "" {
		tb.anchor = a.oh.focus
	}
	a.tableExtend(a.oh.focus)
}

// boardStep: ⌘2 on the board (already 任务 / Tasks) goes on to 列表, ⌘1 in
// the list comes back to 概览; ⌘1 on Overview stays the app's (the
// conversation). So each key is one step, and ⌘1 / ⌘2 keep their meaning.
// It says whether it took the key.
func (a *App) boardStep(toList bool) bool {
	if a.Route != RouteOnHand || a.oh.keep.open != "" {
		return false
	}
	groups := a.lensGroups(a.S.Board())
	b := lensBoard(a.S.Board(), a.currentLens(groups))
	if !a.listOffered(b) || a.Local.BoardList() == toList {
		return false
	}
	a.setBoardList(toList)
	return true
}
