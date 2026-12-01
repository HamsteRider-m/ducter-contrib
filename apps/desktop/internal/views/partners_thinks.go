package views

// D536: what each partner thinks with, in Settings › 伙伴's 伙伴们, the same
// as the web (apps/web/src/partners.tsx): a line under its name (its agent's
// coin, the agent, its model and effort as separate facts; or one quiet line,
// the same as the default partner's), and in 改一下 the pickers: the same as
// the default's or an agent the home has, its model and its effort. A pick
// applies at once, as a colour does.

import (
	"slices"
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// brainModelsFor is the models the home offers an agent to think with
// (settings.brainOptions, else brainNow's own).
func (a *App) brainModelsFor(harness string) []protocol.BrainModel {
	for _, o := range a.S.BrainOptions {
		if o.Harness == harness {
			return o.Models
		}
	}
	if bn := a.S.BrainNow; bn != nil && bn.Harness == harness {
		return bn.Models
	}
	return nil
}

// thinksOf is what a partner thinks with as set: its own, the default's
// for the default partner, nil when it follows the default's.
func (a *App) thinksOf(p protocol.PartnerInfo) *protocol.Brain {
	if p.ID == protocol.DefaultPartner {
		b := a.brain()
		return &b
	}
	return p.Brain
}

// brainModelLabel is a model's name as the home's list says it.
func (a *App) brainModelLabel(harness, id string) string {
	for _, m := range a.brainModelsFor(harness) {
		if m.ID == id && m.Label != "" {
			return m.Label
		}
	}
	return prettyModel(id)
}

// thinksLine is the line under a partner's name. 默认 is not a fact here
// (Batch B): the default partner's row has its own quiet line, 新伙伴默认的样子.
func (a *App) thinksLine(c *ui.Context, p protocol.PartnerInfo, extra ...string) {
	t := a.T
	b := a.thinksOf(p)
	// D697: with no agent signed in the row cannot claim one; it says the agent set and that it
	// can't think yet (the head above already says the pane has no usable agent).
	if a.noBrain() {
		if b == nil || b.Harness == "" {
			uiText(c, a.L.T("partners.thinks.none")).FontSize(t.SM).TextColor(t.InkMuted).MaxLines(2)
			return
		}
		ui.Row(c.Key("thinks:" + p.ID)).Gap(t.S2).AlignItems(ui.Start).MinWidth(0).Children(func() {
			if bmp := theme.Clay(coinArt(b.Harness, true)); bmp != nil {
				ui.Image(c, bmp).Size(18, 18).Shrink(0).AccessHidden(true)
			}
			a.facts(c, t.SM, t.InkSoft, append([]string{a.L.T("partners.thinks.with", harnessName(b.Harness)), a.L.T("partners.thinks.notsigned")}, extra...)...)
		})
		return
	}
	if b == nil {
		// One quiet line, as the default's: 默认 folds into the same facts.
		a.facts(c, t.SM, t.InkMuted, append([]string{a.L.T("partners.thinks.same", a.defaultName())}, extra...)...)
		return
	}
	model, effort := "", ""
	if b.Model != "" {
		model = a.brainModelLabel(b.Harness, b.Model)
	}
	if b.Effort != "" {
		effort = a.L.T("partners.thinks.effort", a.effortWord(b.Effort))
	}
	ui.Row(c.Key("thinks:" + p.ID)).Gap(t.S2).AlignItems(ui.Start).MinWidth(0).Children(func() {
		if bmp := theme.Clay(coinArt(b.Harness, false)); bmp != nil {
			ui.Image(c, bmp).Size(18, 18).Shrink(0).AccessHidden(true)
		}
		a.facts(c, t.SM, t.InkSoft, append([]string{a.L.T("partners.thinks.with", harnessName(b.Harness)), model, effort}, extra...)...)
	})
}

// thinksPick is 改一下's 想事情用 for another partner.
func (a *App) thinksPick(c *ui.Context, p protocol.PartnerInfo) {
	if p.ID == protocol.DefaultPartner || len(a.S.BrainOptions) == 0 {
		return
	}
	t := a.T
	own := p.Brain
	set := func(b any) {
		a.send(protocol.PartnerSet{T: "partner_set", ID: p.ID, Brain: b})
	}
	agents := []string{a.L.T("partners.thinks.same.pick", a.defaultName())}
	sel := 0
	for i, o := range a.S.BrainOptions {
		agents = append(agents, harnessName(o.Harness))
		if own != nil && own.Harness == o.Harness {
			sel = i + 1
		}
	}
	var models []protocol.BrainModel
	var model *protocol.BrainModel
	if own != nil {
		models = a.brainModelsFor(own.Harness)
		for i := range models {
			if models[i].ID == own.Model {
				model = &models[i]
			}
		}
		if model == nil {
			for i := range models {
				if models[i].Default {
					model = &models[i]
				}
			}
		}
		if model == nil && len(models) > 0 {
			model = &models[0]
		}
	}
	pick := func(key, title string, labels []string, sel int, apply func(i int)) {
		ui.Column(c.Key("thinks-pick:" + key)).Gap(t.S1).MinWidth(0).Children(func() {
			uiText(c, title).FontSize(t.SM).TextColor(t.InkMuted)
			if i := a.pickPill(c, "thinks-"+key+":"+p.ID, title, labels, sel, true); i >= 0 {
				apply(i)
			}
		})
	}
	ui.Row(c.Key("thinks-picks:"+p.ID)).Gap(t.S4).Wrap().AlignItems(ui.Start).Padding(0, 0, 0, 52).Children(func() {
		title := a.L.T("partners.thinks.title")
		pick("agent", title, agents, sel, func(i int) {
			if i == sel {
				return
			}
			if i == 0 {
				set(protocol.SameBrain{})
				return
			}
			o := a.S.BrainOptions[i-1]
			nb := protocol.Brain{Harness: o.Harness}
			for _, m := range o.Models {
				if m.Default {
					nb.Model = m.ID
				}
			}
			if nb.Model == "" && len(o.Models) > 0 {
				nb.Model = o.Models[0].ID
			}
			set(nb)
		})
		if own == nil || model == nil {
			return
		}
		if len(models) > 1 {
			labels := make([]string, len(models))
			at := 0
			for i, m := range models {
				labels[i] = m.Label
				if m.ID == model.ID {
					at = i
				}
			}
			pick("model", a.L.T("loadout.brain.model"), labels, at, func(i int) {
				if models[i].ID != own.Model {
					set(protocol.Brain{Harness: own.Harness, Model: models[i].ID})
				}
			})
		}
		if len(model.Efforts) > 0 {
			labels := []string{a.L.T("newtask.effort.default")}
			at := 0
			for i, e := range model.Efforts {
				labels = append(labels, a.effortWord(e))
				if strings.EqualFold(e, own.Effort) {
					at = i + 1
				}
			}
			pick("effort", a.L.T("newtask.effort"), labels, at, func(i int) {
				nb := protocol.Brain{Harness: own.Harness, Model: model.ID}
				if i > 0 {
					nb.Effort = model.Efforts[i-1]
				}
				set(nb)
			})
		}
	})
}

// partnersOnAgent is the other partners that think with this agent of their
// own, for 做事的's line (D536).
func (a *App) partnersOnAgent(harness string) string {
	var names []string
	for _, p := range a.S.Partners {
		if p.Brain != nil && p.Brain.Harness == harness {
			names = append(names, p.Name)
		}
	}
	if len(names) == 0 {
		return ""
	}
	return a.L.T("partners.thinks.acct", strings.Join(names, a.L.T("partners.thinks.and")))
}

// directOnlyAgents mirrors HARNESSES[*].directOnly (packages/protocol/src/harnesses.ts,
// D600): agents that work only when the person asks. Antigravity left it (D-PENDING, research/260).
var directOnlyAgents = map[string]bool{"kimi": true, "opencode": true}

// tasksPick is 改一下's 任务交给 / Tasks go to for another partner (D-PENDING,
// #361), the same as the web's TasksPick: the same as New tasks start, or an
// agent that does tasks here. Only with a choice (two agents, or one already
// set); the first partner's tasks are New tasks start itself. A pick applies
// at once and the partner says what will now happen (D296); an agent that
// works only when asked (D594) gets its one clause.
func (a *App) tasksPick(c *ui.Context, p protocol.PartnerInfo) {
	if p.ID == protocol.DefaultPartner {
		return
	}
	agents := a.taskAgents()
	own := p.TaskAgent
	if own != "" && !slices.Contains(agents, own) {
		agents = append(agents, own)
	}
	if len(agents) < 2 && own == "" {
		return
	}
	t := a.T
	labels := []string{a.L.T("partners.tasks.same.pick")}
	sel := 0
	for i, h := range agents {
		labels = append(labels, harnessName(h))
		if h == own {
			sel = i + 1
		}
	}
	title := a.L.T("partners.tasks.title")
	ui.Row(c.Key("tasks-picks:"+p.ID)).Gap(t.S4).Wrap().AlignItems(ui.Start).Padding(0, 0, 0, 52).Children(func() {
		ui.Column(c.Key("tasks-pick:" + p.ID)).Gap(t.S1).MinWidth(0).Children(func() {
			uiText(c, title).FontSize(t.SM).TextColor(t.InkMuted)
			i := a.pickPill(c, "tasks-agent:"+p.ID, title, labels, sel, true)
			if i < 0 || i == sel {
				return
			}
			if i == 0 {
				a.send(protocol.PartnerSet{T: "partner_set", ID: p.ID, TaskAgent: protocol.SameBrain{}})
				a.say("tasks:"+p.ID, a.L.T("said.partner.tasks.same", p.Name))
				return
			}
			h := agents[i-1]
			a.send(protocol.PartnerSet{T: "partner_set", ID: p.ID, TaskAgent: h})
			key := "said.partner.tasks"
			if directOnlyAgents[h] {
				key = "said.partner.tasks.direct"
			}
			a.say("tasks:"+p.ID, a.L.T(key, p.Name, harnessName(h)))
		})
	})
}

// partnersTaskingAgent is the other partners whose tasks go to this agent by
// their own default, for 做事的's line (D-PENDING, #361).
func (a *App) partnersTaskingAgent(harness string) string {
	var names []string
	for _, p := range a.S.Partners {
		if p.TaskAgent == harness {
			names = append(names, p.Name)
		}
	}
	if len(names) == 0 {
		return ""
	}
	return a.L.T("partners.tasks.acct", strings.Join(names, a.L.T("partners.thinks.and")))
}
