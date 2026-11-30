package views

// D715 (tapnow): the one path a tap that sends an action takes, so every caller gets the
// same response. The tap responds in the frame it lands in: the pressed control turns busy (the
// shared D552 busy control: the spinner and soft ink), the item's siblings cannot be tapped, and
// a second tap is ignored. It stays busy until the outcome that carries its own id arrives (the
// request carries a ClientID; action_result echoes it), the item leaves, or core says no. A
// failure puts its one-line why under the row and makes the control tappable again; a tap with
// no answer within 15 s is released the same way, with a gentle line, never a stuck spinner.
//
// Every action frame is built here — a view that sends one without this path fails the guard
// (TestActionsGoThroughTheSharedPath), the way the shared-controls guards work. The web's
// src/acts.ts is the same book.

import (
	"fmt"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// actWait is how long a tap may stay busy without any word from core before it is released
// with a gentle line.
const actWait = 15 * time.Second

// actState is one tap in flight: when it went out, its own id, and the last line it came back
// with ("" while it waits).
type actState struct {
	at  time.Time
	id  string
	err string
}

// acts is the book of taps in flight, by key (one per control on one item).
func (a *App) acts() map[string]*actState {
	if a.actBook == nil {
		a.actBook = map[string]*actState{}
	}
	return a.actBook
}

// actBusy says whether the control at key is in flight now.
func (a *App) actBusy(key string) bool {
	st, ok := a.acts()[key]
	return ok && st.err == ""
}

// actErr is the line under a control that came back with no: core's why, or the timeout's
// gentle line. "" while it waits, after an outcome, and before the first tap.
func (a *App) actErr(key string) string {
	if st, ok := a.acts()[key]; ok {
		return st.err
	}
	return ""
}

// actStart marks a tap in flight with a fresh id. ok is false when it already is: a second tap
// on the same control sends nothing (a tap that came back with no starts a fresh try).
func (a *App) actStart(key string) (id string, ok bool) {
	book := a.acts()
	if st, there := book[key]; there && st.err == "" {
		return "", false
	}
	id = fmt.Sprintf("act-%d", a.Now().UnixNano())
	book[key] = &actState{at: a.Now(), id: id}
	return id, true
}

// actDone ends a tap with its outcome (or because its item is gone).
func (a *App) actDone(key string) { delete(a.acts(), key) }

// actFail ends a tap with core's no: its why in one line, the control tappable again.
func (a *App) actFail(key, why string) {
	if st, ok := a.acts()[key]; ok {
		if strings.TrimSpace(why) == "" {
			why = a.L.T("act.refused")
		}
		st.err = why
	}
}

// actResolve matches an answer to the tap that made it, by the id it echoes. An older home
// that answers without one is matched by the task it names when the key ends with it.
func (a *App) actResolve(f protocol.ServerFrame) {
	for key, st := range a.acts() {
		if st.id != f.ClientID && (f.ClientID != "" || !strings.HasSuffix(key, ":"+f.TaskID)) {
			continue
		}
		if f.OK {
			a.actDone(key)
		} else {
			a.actFail(key, f.Message)
		}
	}
}

// actSweep releases a tap core never answered: the control is tappable again under a gentle
// line. It asks for the frame that does so, so a spinner can never stay stuck past actWait.
func (a *App) actSweep(c *ui.Context) {
	left := actWait
	for _, st := range a.acts() {
		if st.err != "" {
			continue
		}
		wait := actWait - a.Now().Sub(st.at)
		if wait <= 0 {
			st.err = a.L.T("act.timeout")
			continue
		}
		if wait < left {
			left = wait
		}
	}
	if left < actWait {
		c.After(left + 10*time.Millisecond)
	}
}

// ---------- the frames: built here, sent here, each carrying the tap's id ----------

// actTask sends one task_action for the item at key.
func (a *App) actTask(key, taskID, action string, extra func(*protocol.TaskAction)) {
	if id, ok := a.actStart(key); ok {
		f := &protocol.TaskAction{T: "task_action", TaskID: taskID, Action: action, ClientID: id}
		if extra != nil {
			extra(f)
		}
		a.send(*f)
	}
}

// actTaskFrame books one tap and returns its task_action ready for a caller's own queue (a
// can't-start action through cantSend). ok is false for a second tap while it is in flight.
func (a *App) actTaskFrame(key, taskID, action string, extra func(*protocol.TaskAction)) (*protocol.TaskAction, bool) {
	id, ok := a.actStart(key)
	if !ok {
		return nil, false
	}
	f := &protocol.TaskAction{T: "task_action", TaskID: taskID, Action: action, ClientID: id}
	if extra != nil {
		extra(f)
	}
	return f, true
}

// actKeep sends one keep_action for the Keep at key.
func (a *App) actKeep(key, keepID, action, until string) {
	if id, ok := a.actStart(key); ok {
		f := &protocol.KeepAct{T: "keep_action", ID: keepID, Action: action, ClientID: id}
		if until != "" {
			f.Until = until
		}
		a.send(*f)
	}
}

// actHandoff sends a hand-off's take or withdraw (t) for the record at key.
func (a *App) actHandoff(key, t, id string) {
	if aid, ok := a.actStart(key); ok {
		a.send(protocol.HandoffReq{T: t, ID: id, ClientID: aid})
	}
}

// actOngoing sends one ongoing_action for the routine or task at key.
func (a *App) actOngoing(key, kind, id, action string, extra func(*protocol.OngoingAct)) {
	if aid, ok := a.actStart(key); ok {
		f := &protocol.OngoingAct{T: "ongoing_action", Kind: kind, ID: id, Action: action, ClientID: aid}
		if extra != nil {
			extra(f)
		}
		a.send(*f)
	}
}

// actWaiter sends one waiter_action for the wait at key.
func (a *App) actWaiter(key, waiterID, action string) {
	if id, ok := a.actStart(key); ok {
		a.send(protocol.WaiterAction{T: "waiter_action", WaiterID: waiterID, Action: action, ClientID: id})
	}
}

// actUntil sends one until_action for the task at key.
func (a *App) actUntil(key, taskID, action string) {
	if id, ok := a.actStart(key); ok {
		a.send(protocol.UntilAction{T: "until_action", TaskID: taskID, Action: action, ClientID: id})
	}
}

// actRoutine sends one routine_action for the routine at key.
func (a *App) actRoutine(key, routineID, action string) {
	if id, ok := a.actStart(key); ok {
		a.send(protocol.RoutineAction{T: "routine_action", RoutineID: routineID, Action: action, ClientID: id})
	}
}

// ---------- the controls ----------

// busy line: the shared busy control (D552): the spinner and the soft ink, no tap.
func (a *App) actBusyControl(c *ui.Context, key, busyLabel, about string, height float32, onSurface ui.Color) {
	a.busyButton(c, busyLabel, about, height, onSurface)
}

// actTaskButton draws one action's control, and on a tap that started sends its task_action.
func (a *App) actTaskButton(c *ui.Context, key, label, busyLabel, about string, kind btnKind, height float32, onSurface ui.Color, taskID, action string, extra func(*protocol.TaskAction)) bool {
	if a.actBusy(key) {
		a.actBusyControl(c, key, busyLabel, about, height, onSurface)
		return false
	}
	if !a.buttonFor(c, label, about, kind, height, onSurface) {
		return false
	}
	a.actTask(key, taskID, action, extra)
	return true
}

// actKeepButton draws one action's control, and on a tap that started sends its keep_action.
func (a *App) actKeepButton(c *ui.Context, key, label, busyLabel, about string, kind btnKind, height float32, onSurface ui.Color, keepID, action, until string) bool {
	if a.actBusy(key) {
		a.actBusyControl(c, key, busyLabel, about, height, onSurface)
		return false
	}
	if !a.buttonFor(c, label, about, kind, height, onSurface) {
		return false
	}
	a.actKeep(key, keepID, action, until)
	return true
}

// actHandoffButton draws one action's control, and on a tap that started sends its hand-off.
func (a *App) actHandoffButton(c *ui.Context, key, label, busyLabel, about string, height float32, onSurface ui.Color, t, id string) bool {
	if a.actBusy(key) {
		a.actBusyControl(c, key, busyLabel, about, height, onSurface)
		return false
	}
	if !a.buttonFor(c, label, about, btnText, height, onSurface) {
		return false
	}
	a.actHandoff(key, t, id)
	return true
}

// actTaskDanger is actTaskButton for a destructive text control (不用跟了's Go, 结束任务): quiet
// at rest, the shared busy control in flight.
func (a *App) actTaskDanger(c *ui.Context, key, label, busyLabel, about string, height float32, onSurface ui.Color, taskID, action string) bool {
	if a.actBusy(key) {
		a.actBusyControl(c, key, busyLabel, about, height, onSurface)
		return false
	}
	if !a.dangerText(c, "confirm-go:"+key, label, about) {
		return false
	}
	a.actTask(key, taskID, action, nil)
	return true
}

// actKeepDanger is actKeepButton for a destructive text control (结束看守's Go).
func (a *App) actKeepDanger(c *ui.Context, key, label, busyLabel, about string, height float32, onSurface ui.Color, keepID, action string) bool {
	if a.actBusy(key) {
		a.actBusyControl(c, key, busyLabel, about, height, onSurface)
		return false
	}
	if !a.dangerText(c, "confirm-go:"+key, label, about) {
		return false
	}
	a.actKeep(key, keepID, action, "")
	return true
}

// actLine is the one line under a row after a tap came back with no: core's why in the failed
// ink, or the timeout's gentle line in the muted ink. It draws nothing while the tap waits.
func (a *App) actLine(c *ui.Context, key string) {
	if a.actBusy(key) {
		return
	}
	why := a.actErr(key)
	if why == "" {
		return
	}
	t := a.T
	ink := t.Failed.Ink
	if why == a.L.T("act.timeout") {
		ink = t.InkMuted
	}
	uiText(c.Key("actwhy:"+key), why).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(ink).Role(ui.RoleStatus)
}
