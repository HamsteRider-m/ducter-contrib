package views

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// #379 (D-PENDING): a Keep's own stall ask in the conversation and in Tasks
// is never answered blind. The Keep's title above the question opens its
// page (the same link Tasks shows); one plain line under the question says
// what the round it asks about did (这一轮：… / 最近一轮：…); Details holds
// that round's report, its evidence and its task, as the web's Ask does.

// keepAsker is the Keep a Keep's own ask is from, as the way to its page:
// the card's head in Tasks (strong), a quiet line over the question in the
// conversation, where the question already names it.
func (a *App) keepAsker(c *ui.Context, d *store.DecisionState, strong bool) {
	if d.Keep == nil || d.Keep.Title == "" {
		return
	}
	if a.quietButton(c, "keepask:"+d.Keep.ID, d.Keep.Title, a.L.T("keep.open", d.Keep.Title), strong, 1) {
		a.openKeep(d.Keep.ID)
	}
}

// keepRoundLineText is the one line under a Keep's ask: what the round did.
func (a *App) keepRoundLineText(d *store.DecisionState) string {
	if d.Keep == nil || d.Keep.Round == nil {
		return ""
	}
	line := strings.TrimSpace(d.Keep.Round.Line)
	if line == "" {
		return ""
	}
	if d.Keep.Round.Done {
		return a.L.T("keep.ask.round.done", line)
	}
	return a.L.T("keep.ask.round.stall", line)
}

// keepRoundLine draws that line in the soft ink of the lines under a bubble.
func (a *App) keepRoundLine(c *ui.Context, d *store.DecisionState) {
	t := a.T
	uiText(c.Key("keepround"), a.keepRoundLineText(d)).Selectable().FontSize(t.SM).TextColor(t.InkSoft).LineHeight(1.45)
}

// keepRoundTask is the round's task when this computer knows it.
func (a *App) keepRoundTask(d *store.DecisionState) *store.Task {
	if d.Keep == nil || d.Keep.Round == nil || d.Keep.Round.TaskID == "" {
		return nil
	}
	return a.S.Task(d.Keep.Round.TaskID)
}

// keepRoundDetails says the round has more than its line: its report, its
// evidence, or its task to open.
func (a *App) keepRoundDetails(d *store.DecisionState) bool {
	if d.Keep == nil || d.Keep.Round == nil {
		return false
	}
	r := d.Keep.Round
	task := a.keepRoundTask(d)
	return r.Report != "" || (task != nil && (len(r.Evidence) > 0 || task.Title() != ""))
}

// keepRoundDetailsBody is what Details holds: the report as written, its
// evidence as the proof line, and the round's task as the way in.
func (a *App) keepRoundDetailsBody(c *ui.Context, d *store.DecisionState) {
	t := a.T
	r := d.Keep.Round
	if r.Report != "" {
		uiText(c.Key("keepreport"), r.Report).Selectable().FontSize(t.SM).TextColor(t.InkMuted).LineHeight(1.5)
	}
	task := a.keepRoundTask(d)
	if task == nil {
		return
	}
	if len(r.Evidence) > 0 {
		a.proofLine(c, task, r.Evidence, false)
	}
	if task.Title() != "" {
		a.taskLine(c, task, "")
	}
}
