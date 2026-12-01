package views

import (
	"fmt"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #294 Phase 3 on the Mac (D735): 点选 / Point in a watch of a task's tab
// (the workbench's Browser page opens it), at parity with the web's
// live.tsx. The same quiet toggle as the app window's, in the live view's
// bar: on, a click on the frame is a question to the home (live_point),
// never input; the home reads the element under it in an isolated world the
// page can't touch and answers with the pin, which joins the task's point
// chips in its composer (D706: the shared numbered chips) and goes with the
// task's next words as task_send.points. Each pin dropped is outlined on the
// frame with its number for a moment; nothing there says so in a toast. Esc
// or the toggle lets Point go; the chips stay.

// pointRingFor is how long a dropped pin's outline stays on the frame.
const pointRingFor = 2400 * time.Millisecond

// liveRing is one pin just dropped, outlined on the frame for a moment.
type liveRing struct {
	pin string
	n   int
	box protocol.LiveBox
	at  time.Time
}

// taskPointsOf is the pins waiting in a task's composer.
func (a *App) taskPointsOf(id string) []protocol.AppPoint { return a.taskPoints[id] }

// addTaskPoint keeps one pin by its id, in the order dropped, at most
// appPointsMax (the oldest gives way), as the web's addPreviewPoint.
func (a *App) addTaskPoint(id string, p protocol.AppPoint) {
	if a.taskPoints == nil {
		a.taskPoints = map[string][]protocol.AppPoint{}
	}
	list := a.taskPoints[id]
	for i := range list {
		if list[i].ID == p.ID {
			list[i] = p
			a.taskPoints[id] = list
			return
		}
	}
	list = append(list, p)
	for len(list) > appPointsMax {
		list = list[1:]
	}
	a.taskPoints[id] = list
}

// removeTaskPoint drops pin i (its ×), or all of them (i < 0: Clear).
func (a *App) removeTaskPoint(id string, i int) {
	list := a.taskPoints[id]
	if i < 0 || i >= len(list) {
		delete(a.taskPoints, id)
		return
	}
	list = append(list[:i:i], list[i+1:]...)
	if len(list) == 0 {
		delete(a.taskPoints, id)
		return
	}
	a.taskPoints[id] = list
}

// takeTaskPoints empties a task's pins into the message being sent.
func (a *App) takeTaskPoints(id string) []protocol.AppPoint {
	list := a.taskPoints[id]
	delete(a.taskPoints, id)
	return list
}

// taskPointChips is a task's pins in its composer, above the words.
func (a *App) taskPointChips(c *ui.Context, id string) {
	list := a.taskPointsOf(id)
	if len(list) == 0 {
		return
	}
	items := make([]chipItem, len(list))
	for i, p := range list {
		items[i] = chipItem{label: appPointLabel(p), note: p.Note, tip: firstNonEmpty(p.Name, p.Text, p.Selector)}
	}
	var clear func()
	if len(list) > 1 {
		clear = func() { a.removeTaskPoint(id, -1) }
	}
	ui.Column(c.Key("task-points")).Padding(a.T.S2, 0, 0, 0).MinWidth(0).Children(func() {
		a.pointChips(c, chipStrip{key: "points", items: items, words: pinChipWords, open: -1, ground: a.T.Surface,
			remove: func(i int) { a.removeTaskPoint(id, i) },
			clear:  clear,
		})
	})
}

// canPointLive: Point works only in a watch of a task's tab.
func canPointLive(watch bool, taskID string) bool { return watch && taskID != "" }

// setLivePointing turns Point on or off in the live view.
func (a *App) setLivePointing(on bool) {
	a.live.pointing = on
	if !on {
		a.live.rings = nil
	}
}

// livePoint asks the home what is at x/y (fractions of the frame); nothing goes in.
func (a *App) livePoint(x, y float64) {
	lv := a.S.Live
	if lv == nil || lv.ID == "" || !a.live.pointing {
		return
	}
	a.nextClient++
	pin := fmt.Sprintf("b%d-%d", a.Now().UnixMilli(), a.nextClient)
	a.send(protocol.LivePointReq{T: "live_point", ID: lv.ID, X: x, Y: y, Pin: pin})
}

// livePointCame is the home's answer: the pin joins the task's chips, and
// its outline stands on the frame for a moment; nothing there says so.
func (a *App) livePointCame(f *protocol.LivePoint) {
	lv := a.S.Live
	if f == nil || lv == nil || lv.ID != f.ID || lv.TaskID == "" {
		return
	}
	if f.Point == nil {
		a.liveNote = a.L.T("live.point.none")
		return
	}
	a.addTaskPoint(lv.TaskID, *f.Point)
	n := 0
	for i, p := range a.taskPoints[lv.TaskID] {
		if p.ID == f.Point.ID {
			n = i + 1
		}
	}
	if f.Box != nil && n > 0 {
		rings := a.live.rings[:0:0]
		for _, r := range a.live.rings {
			if r.pin != f.Pin {
				rings = append(rings, r)
			}
		}
		a.live.rings = append(rings, liveRing{pin: f.Pin, n: n, box: *f.Box, at: a.Now()})
	}
}

// liveRings draws the pins just dropped over the frame (r is the frame's
// bounds), each the element's outline in the accent with its number beside
// it, fading; the chip in the composer is what stays.
func (a *App) liveRings(c *ui.Context, pw, ph float32) {
	t := a.T
	now := a.Now()
	kept := a.live.rings[:0]
	for _, r := range a.live.rings {
		if now.Sub(r.at) < pointRingFor {
			kept = append(kept, r)
		}
	}
	a.live.rings = kept
	if len(kept) == 0 {
		return
	}
	c.After(80 * time.Millisecond)
	for _, r := range kept {
		k := float32(1)
		if el := now.Sub(r.at); el > pointRingFor*2/3 {
			k = 1 - float32(el-pointRingFor*2/3)/float32(pointRingFor/3)
		}
		x, y, w, h := float32(r.box.X)*pw, float32(r.box.Y)*ph, float32(r.box.W)*pw, float32(r.box.H)*ph
		ui.Box(c.Key("ring:"+r.pin)).Absolute().Left(x).Top(y).Size(w, h).Radius(6).Border(2, t.Accent).
			Shadow(0, 0, 0, 5, t.Accent.Alpha(0.22)).Opacity(k).AccessHidden(true)
		bx := x - 28
		if bx < 0 {
			bx = x + w + 6
		}
		ui.Box(c.Key("ringn:" + r.pin)).Absolute().Left(bx).Top(y + h/2 - 11).Opacity(k).AccessHidden(true).Children(func() {
			a.pointBead(c, "b", r.n)
		})
	}
}
