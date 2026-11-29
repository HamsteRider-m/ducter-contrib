package views

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D202 (design/new-task.md "Model and effort", "An agent on another
// computer"): 谁来做 / Who does it lists every agent on every computer, one
// row each. An agent on another computer than the folder's is "在 {computer}
// 上"; picking it switches to that repo's copy there (found by its origin,
// else by the folder's exact name when neither knows one), or opens the
// folder list on that computer's places with the agent waiting for one.
// Under the chosen agent, its 模型 / Model row (its own live list, Ducter's
// suggestion tagged 推荐) and 思考深度 / Effort row (that model's levels, its
// own default tagged 默认; none when it takes none). Picks are remembered per
// agent on this Mac.

// asAgentKey is an agent key from what was remembered (before D202 a
// candidate key, with the model after a "/").
func asAgentKey(k string) string {
	if i := strings.Index(k, "/"); i >= 0 {
		return k[:i]
	}
	return k
}

// firstPerAgent keeps the best row of each agent on each computer.
func firstPerAgent(cands []protocol.Candidate) []protocol.Candidate {
	seen := map[string]bool{}
	var out []protocol.Candidate
	for _, cd := range cands {
		k := ntKey(cd)
		if seen[k] {
			continue
		}
		seen[k] = true
		out = append(out, cd)
	}
	return out
}

// placeComputer is the computer a folder place is on (a device id); ""
// for no folder.
func (a *App) placeComputer(p protocol.Place) string {
	if p.Kind != "repo" && p.Kind != "folder" {
		return ""
	}
	if d := a.computerOf(p.Device); d != nil {
		return d.ID
	}
	if p.Device == "" {
		return "local"
	}
	return p.Device
}

// sameRepo: two places are one repo on two computers: by origin when
// either knows one (both must, and match), else by the folder's exact name.
func sameRepo(x, y protocol.PlaceChoice) bool {
	if x.Place.Kind != "repo" || y.Place.Kind != "repo" {
		return false
	}
	if x.Remote != "" || y.Remote != "" {
		return x.Remote != "" && x.Remote == y.Remote
	}
	b := lastPath(strings.TrimRight(x.Place.RepoPath, "/"))
	return b != "" && b == lastPath(strings.TrimRight(y.Place.RepoPath, "/"))
}

// ntCopyOn is the chosen repo's copy on that computer, among the places.
func (a *App) ntCopyOn(device string, chosen protocol.PlaceChoice) *protocol.PlaceChoice {
	for _, p := range a.newTaskPlaces() {
		if a.placeComputer(p.Place) == device && sameRepo(p, chosen) {
			p := p
			return &p
		}
	}
	return nil
}

// tune is one agent's Model and Effort rows as the card shows them.
type tune struct {
	models    []protocol.ModelChoice
	model     *protocol.ModelChoice
	suggested *protocol.ModelChoice
	efforts   []string
	effort    string // "" = the model's own default (sent as nothing)
	// live: the agent's own list was read; false = Ducter's tier table
	// stood in (no effort levels, a quiet line says so, #289).
	live bool
}

func hasString(xs []string, x string) bool {
	for _, v := range xs {
		if v == x {
			return true
		}
	}
	return false
}

// ntTune is the chosen model and effort of an agent: the one picked on
// this card, else the one remembered for it, else Ducter's suggestion and
// the model's own default effort.
func (a *App) ntTune(cd *protocol.Candidate) tune {
	if cd == nil || a.S.NewTaskOptions == nil {
		return tune{}
	}
	var row *protocol.AgentModels
	for i := range a.S.NewTaskOptions.Models {
		m := &a.S.NewTaskOptions.Models[i]
		if m.Harness == cd.Harness && m.Device == cd.Device {
			row = m
		}
	}
	if row == nil || len(row.Models) == 0 {
		return tune{}
	}
	kept := a.Local.NewTaskTune(cd.Harness)
	by := func(id string) *protocol.ModelChoice {
		for i := range row.Models {
			if id != "" && row.Models[i].ID == id {
				return &row.Models[i]
			}
		}
		return nil
	}
	tu := tune{models: row.Models, live: row.From == "live"}
	for i := range row.Models {
		if row.Models[i].Suggested {
			tu.suggested = &row.Models[i]
		}
	}
	tu.model = by(a.nt.model)
	if tu.model == nil {
		tu.model = by(kept.Model)
	}
	if tu.model == nil {
		tu.model = tu.suggested
	}
	if tu.model == nil {
		for i := range row.Models {
			if row.Models[i].Default {
				tu.model = &row.Models[i]
			}
		}
	}
	if tu.model == nil {
		return tu
	}
	tu.efforts = tu.model.Efforts
	dflt := ""
	if hasString(tu.efforts, tu.model.DefaultEffort) {
		dflt = tu.model.DefaultEffort
	}
	switch {
	case a.nt.effort == "default":
		tu.effort = dflt
	case a.nt.effort != "" && hasString(tu.efforts, a.nt.effort):
		tu.effort = a.nt.effort
	case kept.Effort != "" && hasString(tu.efforts, kept.Effort):
		tu.effort = kept.Effort
	default:
		tu.effort = dflt
	}
	return tu
}

// pickTune makes v the model (part "model") or the effort ("default": the
// model's own) and remembers both for this agent.
func (a *App) pickTune(cd protocol.Candidate, part, v string) {
	if part == "model" {
		a.nt.model, a.nt.effort = v, ""
	} else {
		a.nt.effort = v
	}
	tu := a.ntTune(&cd)
	k := hints.Tune{}
	if tu.model != nil {
		k.Model = tu.model.ID
		if tu.effort != tu.model.DefaultEffort {
			k.Effort = tu.effort
		}
	}
	a.Local.SetNewTaskTune(cd.Harness, k)
}

// effortWord is an effort level in the user's words (低 / Low …); one
// Ducter has no word for, as the agent says it.
func (a *App) effortWord(e string) string {
	k := "effort." + e
	if w := a.L.T(k); w != k {
		return w
	}
	return e
}

// whoParts is who does it as the pill shows it: the agent, its model and
// its effort, each its own word (Claude Code  Opus 5.5  高; D291); the
// agent and the model it would use without a model list.
func (a *App) whoParts(cd protocol.Candidate) []string {
	tu := a.ntTune(&cd)
	parts := []string{harnessName(cd.Harness)}
	if len(tu.models) == 0 {
		if cd.Model != "" {
			parts = append(parts, a.modelWord(cd.Harness, cd.Device, cd.Model))
		}
		return parts
	}
	if tu.model != nil {
		parts = append(parts, tu.model.Label)
	}
	if tu.effort != "" {
		parts = append(parts, a.effortWord(tu.effort))
	}
	return parts
}

// whoLabel is the pill's facts read aloud, for its accessible name and its
// hover (Claude Code，Opus 5.5，高).
func (a *App) whoLabel(cd protocol.Candidate) string {
	return spoken(a.L, a.whoParts(cd)...)
}

// tuneIsDefault: the agent's model and effort are Ducter's suggestion and
// the model's own default (the pill's 推荐 then holds for all of it).
func (a *App) tuneIsDefault(cd protocol.Candidate) bool {
	model, effort, _ := a.ntSendTune(&cd)
	return model == "" && effort == ""
}

// ntSendTune is what the frame carries: the model and effort only when they
// differ from the suggestion and the model's own default.
func (a *App) ntSendTune(cd *protocol.Candidate) (model, effort string, has bool) {
	tu := a.ntTune(cd)
	if tu.model != nil && (tu.suggested == nil || tu.model.ID != tu.suggested.ID) {
		model = tu.model.ID
	}
	if tu.effort != "" && (tu.model == nil || tu.effort != tu.model.DefaultEffort) {
		effort = tu.effort
	}
	return model, effort, len(tu.models) > 0
}

// pickAgent is an agent picked in Who. One on another computer brings its
// computer along: No folder moves there; a repo switches to its copy there
// (with the same branch when that copy has it); else the folder list opens
// on that computer's places, the agent waiting for one.
func (a *App) pickAgent(cd protocol.Candidate, top *protocol.Candidate, away bool) {
	nt := &a.nt
	nt.whoOpen = false
	nt.model, nt.effort = "", ""
	k := ntKey(cd)
	remember := func(key string) {
		nt.pick = key
		a.Local.SetNewTaskWho(key)
	}
	if !away || cd.Device == "" {
		if top != nil && ntKey(*top) == k {
			remember("")
		} else {
			remember(k)
		}
		return
	}
	chosen := a.chosenPlace(a.newTaskPlaces())
	if chosen.Place.Kind == "none" {
		nt.computer = cd.Device
		remember(k)
		return
	}
	if cp := a.ntCopyOn(cd.Device, chosen); cp != nil {
		branch := firstNonEmpty(nt.branch, chosen.DefaultBranch)
		remember(k)
		a.pickPlace(*cp)
		if branch != "" && branch != cp.DefaultBranch && hasString(cp.Branches, branch) {
			nt.branch = branch
		} else if branch != "" && cp.Branches == nil {
			// D203: a repo that computer reported says its branches once asked: keep it then.
			nt.wantBranch = branch
		}
		return
	}
	nt.pending, nt.placeOnly = k, cd.Device
	nt.shut("place")
	nt.placeOpen = true
}

// tuneStep is the model step (D698 #289): with who chosen and its
// list closed, the chosen agent's 模型 / Model and 思考深度 / Effort stand
// right under the pill row, each a pill opening its list in place. The
// person's own pick is tagged 你选的 / You picked (the agent's own default
// 默认 / Default, Ducter's suggestion 推荐 / Suggested), one quiet line says
// when the list couldn't be read (the tier table then stands in, no effort),
// and one says the pick is remembered for next time.
func (a *App) tuneStep(c *ui.Context) {
	t := a.T
	nt := &a.nt
	if nt.whoOpen {
		return
	}
	o := a.S.NewTaskOptions
	if o == nil {
		return
	}
	cd, _ := a.chosenCandidate(o.Candidates)
	if cd == nil {
		return
	}
	tu := a.ntTune(cd)
	if len(tu.models) == 0 || tu.model == nil {
		return
	}
	model, effort, _ := a.ntSendTune(cd)
	explicit := model != "" || effort != ""
	pick := func(part, v string) {
		a.pickTune(*cd, part, v)
		nt.shut(part)
	}
	effortValue := ""
	if tu.effort != "" {
		effortValue = a.effortWord(tu.effort)
	} else {
		effortValue = a.L.T("newtask.effort.default")
	}
	var eM, eE ui.Element
	var clickM, clickE bool
	hasEffort := len(tu.efforts) > 0
	ui.Column(c.Key("nt-tune-step")).Gap(t.S2).Children(func() {
		ui.Row(c).Gap(t.S2).Wrap().AlignItems(ui.Center).Children(func() {
			eM, clickM = a.pill(c, "nt-tune-model", spoken(a.L, a.L.T("newtask.model"), tu.model.Label), nt.modelOpen, func() {
				uiText(c, a.L.T("newtask.model")).FontSize(t.XS).TextColor(t.InkSoft).SingleLine().AccessHidden(true)
				uiText(c, tu.model.Label).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).SingleLine().AccessHidden(true)
				// D698 (#289): 推荐 appears once, here; an explicit pick says 你选的.
				if model != "" && (tu.suggested == nil || tu.model.ID != tu.suggested.ID) {
					a.pickTag(c)
				} else if model == "" && tu.suggested != nil && tu.model.ID == tu.suggested.ID {
					a.suggestedTag(c)
				}
			})
			if clickM {
				nt.shut("model")
			}
			if hasEffort {
				eE, clickE = a.pill(c, "nt-tune-effort", spoken(a.L, a.L.T("newtask.effort"), effortValue), nt.effortOpen, func() {
					uiText(c, a.L.T("newtask.effort")).FontSize(t.XS).TextColor(t.InkSoft).SingleLine().AccessHidden(true)
					uiText(c, effortValue).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).SingleLine().AccessHidden(true)
					if effort != "" && tu.model.DefaultEffort != effort {
						a.pickTag(c)
					} else if effort != "" && tu.model.DefaultEffort == effort {
						uiText(c, a.L.T("newtask.effort.default")).FontSize(t.XS).TextColor(t.InkMuted).SingleLine()
					}
				})
				if clickE {
					nt.shut("effort")
				}
			}
			if explicit {
				uiText(c, a.L.T("newtask.tune.kept")).FontSize(t.XS).TextColor(t.InkMuted).SingleLine()
			}
		})
		if !tu.live {
			uiText(c, a.L.T("newtask.model.unread")).FontSize(t.XS).TextColor(t.InkMuted).MaxLines(2)
		}
		if nt.modelOpen {
			a.listPanel(c, eM, &nt.modelOpen, a.L.T("newtask.model"), 360, func() {
				for i := range tu.models {
					m := &tu.models[i]
					on := m.ID == tu.model.ID
					if a.menuRow(c, "nt-tune-model:"+m.ID, m.Label, on, false, func() {
						ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
							uiText(c, m.Label).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).SingleLine().Shrink(1).MinWidth(0)
							// D698 (#289): 推荐 appears once — on the model pill while it is the
							// suggestion; a list row marks it only when another model is picked.
							if m.ID == tu.model.ID && model != "" && tu.suggested != nil && m.ID != tu.suggested.ID {
								a.pickTag(c)
							} else if m.Suggested && m.ID != tu.model.ID {
								a.suggestedTag(c)
							} else if m.Default && m.ID != tu.model.ID {
								uiText(c, a.L.T("newtask.model.default")).FontSize(t.XS).TextColor(t.InkMuted).SingleLine()
							}
						})
					}) {
						pick("model", m.ID)
					}
				}
			})
		}
		if nt.effortOpen && hasEffort {
			a.listPanel(c, eE, &nt.effortOpen, a.L.T("newtask.effort"), 300, func() {
				if tu.model.DefaultEffort == "" {
					if a.menuRow(c, "nt-tune-effort:default", a.L.T("newtask.effort.default"), tu.effort == "", false, func() {
						uiText(c, a.L.T("newtask.effort.default")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).SingleLine()
					}) {
						pick("effort", "default")
					}
				}
				for _, e := range tu.efforts {
					tag, v := "", e
					if e == tu.model.DefaultEffort {
						tag, v = "default", "default"
					}
					if a.menuRow(c, "nt-tune-effort:"+e, a.effortWord(e), e == tu.effort, false, func() {
						ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
							uiText(c, a.effortWord(e)).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).SingleLine()
							if tag == "default" {
								uiText(c, a.L.T("newtask.effort.default")).FontSize(t.XS).TextColor(t.InkMuted).SingleLine()
							}
						})
					}) {
						pick("effort", v)
					}
				}
			})
		}
	})
}
