package views

// D-PENDING: 打开子 agent 的对话 / a subagent's own conversation, standing
// in its task's place when its tray row is opened: what the task's agent
// asked it, its steps folded as the task's own are, its words and its
// result. Read only, from the record its harness keeps on the task's
// computer (the `wb` op `agent`, never the Log), asked again every 1.5 s
// while it runs. Drawn with the task's own transcript (a pseudo task of its
// events through memoOf and turn): no new look. The bar's crumb (the task's
// title), Esc or the head's back line return to the task. The web's
// apps/web/src/agent-view.tsx.

import (
	"fmt"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/redact"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// agentPoll is how often an open conversation of a running subagent is
// asked again (the web's AGENT_POLL_MS).
const agentPoll = 1500 * time.Millisecond

// agentConv is one subagent's conversation as read so far.
type agentConv struct {
	size    int64
	events  []protocol.LogEvent
	cut     int64
	err     string
	loaded  bool
	asking  bool
	ran     bool
	askedAt time.Time
	gen     int
	task    *store.Task
	taskGen int
	taskAtt protocol.Attention
}

// agentRecordHarnesses keep a record of their subagents Ducter can read
// (the protocol's AGENT_RECORD_HARNESSES).
var agentRecordHarnesses = map[string]bool{"claude-code": true, "codex": true}

// agentOpenable: a tray row opens to its subagent's own conversation (the
// protocol's agentOpenable): a subagent, of a harness that keeps its
// record, with an id that is the harness's own.
func agentOpenable(harness string, j protocol.BgJob) bool {
	if j.Kind != "agent" || !agentRecordHarnesses[harness] || j.ID == "" || len(j.ID) > 128 {
		return false
	}
	for i, r := range j.ID {
		ok := r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '_' || (r == '-' && i > 0)
		if !ok {
			return false
		}
	}
	return true
}

// OpenAgent stands a subagent's conversation in its task's place.
func (a *App) OpenAgent(taskID, job string) {
	if a.agentOpen == nil {
		a.agentOpen = map[string]string{}
	}
	a.agentOpen[taskID] = job
}

// toggleAgent is a tray row's tap: open its conversation, or (the open one) go back.
func (a *App) toggleAgent(taskID, job string) {
	if a.agentOpen[taskID] == job {
		a.CloseAgent(taskID)
		return
	}
	a.OpenAgent(taskID, job)
}

// CloseAgent goes back to the task.
func (a *App) CloseAgent(taskID string) {
	delete(a.agentOpen, taskID)
}

// agentJobFor is the subagent open in the task, if any: its row from the
// tray's list, or a bare one when the list no longer holds it.
func (a *App) agentJobFor(task *store.Task) (protocol.BgJob, bool) {
	job, ok := a.agentOpen[task.ID]
	if !ok {
		return protocol.BgJob{}, false
	}
	if task.Card != nil && task.Card.Background != nil {
		for _, j := range task.Card.Background.Jobs {
			if j.ID == job {
				return j, true
			}
		}
	}
	at := ""
	if task.Card != nil {
		at = task.Card.OpenedAt
	}
	return protocol.BgJob{ID: job, Kind: "agent", At: at, State: "unknown"}, true
}

func (a *App) convOf(taskID, job string) *agentConv {
	if a.agentConvs == nil {
		a.agentConvs = map[string]*agentConv{}
	}
	k := taskID + "~agent~" + job
	cv := a.agentConvs[k]
	if cv == nil {
		cv = &agentConv{}
		a.agentConvs[k] = cv
	}
	return cv
}

// readConv asks once: the whole record, or (while it runs) only whether it grew.
func (a *App) readConv(taskID string, j protocol.BgJob, now time.Time) {
	cv := a.convOf(taskID, j.ID)
	if cv.asking {
		return
	}
	running := j.State == "running"
	fresh := !cv.loaded || (cv.ran && !running)
	req := protocol.WbRequest{Op: "agent", Job: j.ID, Running: &running}
	if !fresh {
		size := cv.size
		req.Size = &size
	}
	cv.asking, cv.askedAt = true, now
	a.wbAsk(taskID, req, func(ans *protocol.WbAnswer, code, _ string) {
		cv.asking, cv.loaded = false, true
		if ans == nil {
			cv.err = code
			if cv.err == "" {
				cv.err = "failed"
			}
			return
		}
		cv.err, cv.ran, cv.size = "", running, ans.Size
		if !ans.Same {
			cv.events, cv.cut = ans.Events, ans.Cut
			cv.gen++
		}
	})
}

// convTask is the pseudo task its transcript is drawn from: the parent's
// card (who, where, whose face), its own events and state.
func (a *App) convTask(parent *store.Task, j protocol.BgJob, cv *agentConv) *store.Task {
	att := protocol.Done
	switch j.State {
	case "running":
		att = protocol.Working
	case "failed":
		att = protocol.Failed
	}
	if cv.task != nil && cv.taskGen == cv.gen && cv.taskAtt == att {
		return cv.task
	}
	id := parent.ID + "~agent~" + j.ID
	sub := &store.Task{ID: id, Events: cv.events, HistoryLoaded: true, Version: cv.gen}
	if parent.Card != nil {
		card := *parent.Card
		card.TaskID, card.Attention, card.Background, card.Truth, card.Handoff = id, att, nil, nil, nil
		sub.Card = &card
	}
	sub.State = &protocol.TaskState{TaskID: id, Attention: att}
	cv.task, cv.taskGen, cv.taskAtt = sub, cv.gen, att
	return sub
}

// agentStateWords is the subagent's state in a few words: 在做，3 分 /
// 做完了，用了 4 分 / 已停止，用了 2 分.
func (a *App) agentStateWords(j protocol.BgJob) string {
	at := store.ParseTime(j.At)
	if j.State == "running" {
		return a.L.T("agent.running", a.bgSpan(a.Now().Sub(at)))
	}
	span := ""
	if end := store.ParseTime(j.EndedAt); !end.IsZero() && !at.IsZero() {
		span = a.bgSpan(end.Sub(at))
	}
	if j.State == "done" {
		if span == "" {
			return a.L.T("bg.st.done")
		}
		return a.L.T("agent.done", span)
	}
	if span == "" {
		return a.bgState(j)
	}
	return a.L.T("agent.ended", a.bgState(j), span)
}

// agentTone is its state's Tag tint, as the task's.
func agentTone(j protocol.BgJob) tagTone {
	switch j.State {
	case "running":
		return stateTone(protocol.Working)
	case "done":
		return stateTone(protocol.Done)
	case "failed":
		return stateTone(protocol.Failed)
	}
	return tagPlain
}

// mbWords is a size a person reads (2.4 MB).
func mbWords(n int64) string {
	if n >= 1<<20 {
		return fmt.Sprintf("%.1f MB", float64(n)/(1<<20))
	}
	return fmt.Sprintf("%d KB", max(1, n/1024))
}

// agentBody is the conversation in the task body's place: its rows in one
// list (its head, then each turn, then its end line), the tray, and where
// the composer stands one read-only line.
func (a *App) agentBody(c *ui.Context, task *store.Task, j protocol.BgJob) {
	t := a.T
	cv := a.convOf(task.ID, j.ID)
	running := j.State == "running"
	// Asked when opened, again every 1.5 s while it runs, and once whole when it ends.
	if now := c.Now(); !cv.asking && (!cv.loaded || (running && now.Sub(cv.askedAt) >= agentPoll) || (cv.ran && !running)) {
		a.readConv(task.ID, j, now)
	}
	if running || !cv.loaded {
		c.After(agentPoll)
	}
	sub := a.convTask(task, j, cv)
	m := a.memoOf(sub)
	ls := a.taskList(sub.ID)
	ls.FollowEnd = true
	if c.Preferences().ReduceMotion {
		ls.FollowAnimation = nil
	} else {
		ls.FollowAnimation = &ui.Smooth
	}
	turns := m.rowTurns
	n := len(turns) + 2
	ls.Key = func(i int) any {
		switch {
		case i == 0:
			return "head"
		case i <= len(turns):
			return turns[i-1].Seq
		}
		return "tail"
	}
	working := running && m.inTurn
	ui.Column(c.Key("agentpane:" + j.ID)).Grow(1).MinHeight(0).Children(func() {
		ui.List(c, ls, n, func(i int) {
			if i >= 1 && i <= len(turns) && m.slots[i-1].Turn() == nil {
				ui.Box(c).Height(0)
				return
			}
			top, bottom := t.S5, float32(0)
			if i == 1 {
				top = t.S6
			}
			if i == n-1 {
				bottom = t.S6
			}
			padX := t.S5
			if a.columnsOn {
				padX = t.S4
			}
			ui.Row(c).Justify(ui.Center).Padding(top, padX, bottom, padX).Children(func() {
				ui.Column(c).Grow(1).MaxWidth(readMeasure).MinWidth(0).Children(func() {
					switch {
					case i == 0:
						a.agentHead(c, task, j, cv)
					case i <= len(turns):
						tu := m.slots[i-1].Turn()
						ui.Column(c.Key(fmt.Sprintf("aturn:%d", m.slots[i-1].It.Seq))).Gap(t.S3).MinWidth(0).Children(func() {
							a.turn(c, sub, tu, false, working && i == len(turns))
						})
					default:
						a.endLine(c, sub, m)
					}
				})
			})
		}).Grow(1)
		if n > 2 && !ls.AtEnd() {
			a.jumpToLatest(c, ls)
		}
	})
	foot := ui.Column(c.Key("agent-foot")).Shrink(0)
	foot.Children(func() {
		if task.Card != nil && task.Card.Background != nil && len(task.Card.Background.Jobs) > 0 {
			a.aboveComposerAt(c, readMeasure, func() { a.bgTray(c, task) })
		}
		// Read only: where the composer stands, what this is and where to speak.
		a.aboveComposerAt(c, readMeasure, func() {
			ui.Row(c.Key("agent-ro")).Padding(t.S2, t.S3, t.S3, t.S3).MinWidth(0).Children(func() {
				uiText(c, a.L.T("agent.readonly")).FontSize(t.SM).TextColor(t.InkMuted).MinWidth(0).Shrink(1)
			})
		})
	})
}

// agentHead is its head on the task head's edges (D542): with several
// columns, a back line first (the bar's crumb says it when alone); the
// hand-off mark at the title's size where the partner's face stands, its
// title, then its state's Tag and its kind; a note when its record is cut,
// missing, or still being read.
func (a *App) agentHead(c *ui.Context, task *store.Task, j protocol.BgJob, cv *agentConv) {
	t := a.T
	ui.Column(c.Key("agenthead")).Gap(t.S2).MinWidth(0).Children(func() {
		if a.columnsOn {
			if a.button(c, a.L.T("agent.back", shortTitle(task.Title())), btnText, t.ControlSM, t.Bg) {
				a.CloseAgent(task.ID)
			}
		}
		title := strings.TrimSpace(j.Title)
		if title == "" {
			title = a.L.T("bg.untitled.agent")
		}
		ui.Row(c.Key("head")).Gap(t.S3).AlignItems(ui.Start).MinWidth(0).Children(func() {
			ui.Box(c.Key("mark")).Size(taskMarkW, taskMarkW).Shrink(0).AlignItems(ui.Center).Justify(ui.Center).Label(a.L.T("bg.kind.agent")).Children(func() {
				ui.Box(c).Size(20, 20).Draw(drawArrow(t.InkSoft))
			})
			ui.Row(c.Key("titleline")).MinHeight(taskMarkW).AlignItems(ui.Center).Grow(1).MinWidth(0).Children(func() {
				// Cut at a word end, as a task's title is (its whole on hover).
				a.heading(c, autospace(redact.Text(wordCut(shortTitle(title), 72))), t.XXL).LineHeight(1.25).Balance().MaxWidth(headMeasure).Selectable().Tooltip(redact.Text(title))
			})
		})
		ui.Row(c.Key("standing")).Gap(t.S3).AlignItems(ui.Center).Wrap().MinWidth(0).Children(func() {
			a.tag(c, "state", a.agentStateWords(j), agentTone(j))
			uiText(c, a.L.T("bg.kind.agent")).FontSize(t.SM).TextColor(t.InkMuted).SingleLine()
		})
		note := ""
		switch {
		case !cv.loaded:
			note = a.L.T("agent.loading")
		case cv.err == "missing" && len(cv.events) == 0:
			note = a.L.T("agent.missing", harnessName(task.Harness()))
		case cv.err != "" && len(cv.events) == 0:
			note = a.wbRefusal(cv.err, "")
		case len(cv.events) == 0:
			note = a.L.T("agent.empty")
		case cv.cut > 0:
			note = a.L.T("agent.cut", mbWords(cv.cut))
		}
		if note != "" {
			ui.Row(c.Key("note")).Gap(t.S2).AlignItems(ui.Center).Padding(t.S2, 0, 0, 0).Role(ui.RoleStatus).Children(func() {
				if !cv.loaded {
					ui.Box(c).Size(14, 14).Shrink(0).Center().AccessHidden(true).Children(func() { ui.Spinner(c).Size(12, 12) })
				}
				uiText(c, note).FontSize(t.SM).TextColor(t.InkMuted).MinWidth(0).Shrink(1)
			})
		}
	})
}
