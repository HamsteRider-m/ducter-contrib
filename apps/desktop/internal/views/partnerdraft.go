package views

// D-PENDING (#374, D800 (6)): a partner drawn by another, on its one card
// (design/personas.md "A partner makes a partner"; the web's
// partner-draft.tsx). The question, the figure in its six states on a paper
// tray (a pose the draft has no frame for stands as it will: its idle
// wearing that state's mark, or faded resting), what it looks after and how
// it talks, then 加进来 / Add it (the person's own Go) and 先不要 / Not now.
// At PartnersMax it says so and offers no Add. Added here, the new partner
// walks into its own conversation (D565). The draft's frames come from the
// home like a figure folder's (customfigs.go), under its draft- slug, and it
// is never offered among the person's own figures.

import (
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// draftStage is the order the six states stand in on the card: resting,
// at work, needs you, waiting, done, asleep.
var draftStage = []theme.Presence{theme.Idle, theme.Working, theme.NeedsYou, theme.Waiting, theme.Done, theme.Napping}

// draftFace is a face's size on the card's tray.
const draftFace = 52

// draftFull reports whether the home is full and this draft would be a new
// partner (one with its name is the one it already added).
func (a *App) draftFull(name string) bool {
	if len(a.S.Partners) < protocol.PartnersMax {
		return false
	}
	for _, p := range a.S.Partners {
		if p.Name == name {
			return false
		}
	}
	return true
}

// noteDraftFigure asks for a draft's frames once (customfigs.go fetches them
// as it fetches a figure folder's).
func (a *App) noteDraftFigure(f protocol.CustomFigureInfo) {
	fs := &a.figFolders
	if fs.drafts == nil {
		fs.drafts = map[string]protocol.CustomFigureInfo{}
	}
	if _, ok := fs.drafts[f.Slug]; ok {
		return
	}
	fs.drafts[f.Slug] = f
	a.syncFigures()
}

// addDrawn is Add it: the person's own Go; the new partner walks into its
// conversation when the home lists it (drawnArrived).
func (a *App) addDrawn(d *store.DecisionState) {
	a.partners.drawnName, a.partners.drawnAt = d.PartnerDraft.Name, a.Now()
	a.Decide(d.DecisionID, "go", "")
}

// drawnArrived walks a partner added from its card here into its own
// conversation, once the home lists it (D565: no toast over it).
func (a *App) drawnArrived() {
	ps := &a.partners
	if ps.drawnName == "" {
		return
	}
	if a.Now().Sub(ps.drawnAt) > time.Minute {
		ps.drawnName = ""
		return
	}
	for _, p := range a.S.Partners {
		if p.ID != protocol.DefaultPartner && p.Name == ps.drawnName {
			ps.drawnName = ""
			ps.meetID, ps.meetAt = p.ID, a.Now()
			a.SwitchPartner(p.ID)
			return
		}
	}
}

// partnerDraftCard is the card in the conversation: the needs-you clay card
// at the bubble's measure.
func (a *App) partnerDraftCard(c *ui.Context, d *store.DecisionState) {
	t := a.T
	card := ui.Column(c.Key("pdraft:"+d.DecisionID)).Gap(t.S3).Padding(t.S5).Radius(t.RadiusLG).
		Background(t.NeedsYou.Surface).Shadow(0, t.Raised.Y, 0, 0, t.NeedsYou.Ledge).
		MaxWidth(t.BubbleMeasure).Role(ui.RoleGroup).Label(a.L.T("pdraft.q", d.PartnerDraft.Name))
	a.enter(c, card)
	card.Children(func() { a.partnerDraftBody(c, d) })
}

// partnerDraftBody is the card's inside, wherever the card stands (the
// conversation, Tasks).
func (a *App) partnerDraftBody(c *ui.Context, d *store.DecisionState) {
	t := a.T
	pd := d.PartnerDraft
	a.noteDraftFigure(pd.Figure)
	open := d.Resolved == nil && d.Pending == ""
	full := a.draftFull(pd.Name)
	uiText(c.Key("q"), autospace(a.L.T("pdraft.q", pd.Name))).FontSize(t.AskSize).FontWeight(t.AskWeight).TextColor(t.Ink).LineHeight(a.leading(1.4))
	a.draftStage(c, d, open)
	if pd.About != "" || pd.Style != "" {
		ui.Column(c.Key("facts")).Gap(2).Children(func() {
			if pd.About != "" {
				uiText(c.Key("about"), autospace(a.L.T("partners.about.shown", pd.About))).FontSize(t.SM).FontWeight(600).TextColor(t.Ink).LineHeight(a.leading(1.45))
			}
			if pd.Style != "" {
				uiText(c.Key("talk"), autospace(a.L.T("pdraft.talk", pd.Style))).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.45))
			}
		})
	}
	if !open {
		a.draftSettled(c, d)
		return
	}
	if full {
		uiText(c.Key("full"), autospace(a.L.T("pdraft.full", protocol.PartnersMax))).FontSize(t.SM).TextColor(t.NeedsYou.Ink).LineHeight(a.leading(1.45))
	}
	// D482: the one action first, declining as quiet text after it.
	acts := ui.Row(c.Key("acts")).Gap(t.S2).AlignItems(ui.Center).Padding(t.S1, 0, 0, 0)
	if full {
		// Not now leads alone: its words keep the card's one left edge (its own padding given back).
		acts.Margin(0, 0, 0, -a.textPad(t.ControlMD))
	}
	acts.Children(func() {
		if !full && a.buttonFor(c, a.L.T("pdraft.go"), pd.Name, btnPrimary, t.ControlMD, t.NeedsYou.Surface) {
			a.addDrawn(d)
		}
		if a.buttonFor(c, a.L.T("pdraft.hold"), pd.Name, btnText, t.ControlMD, t.NeedsYou.Surface) {
			a.Decide(d.DecisionID, "hold", "")
		}
	})
}

// draftStage is the figure in its six states on a paper tray.
func (a *App) draftStage(c *ui.Context, d *store.DecisionState, open bool) {
	t := a.T
	pd := d.PartnerDraft
	look := firstNonEmpty(pd.Look, "sand")
	wear := theme.Wear(look, pd.Figure.Slug)
	tray := ui.Column(c.Key("stage")).Gap(t.S2).Padding(t.S3, t.S2, t.S2, t.S2).Radius(t.RadiusMD).Background(t.Surface).
		Role(ui.RoleGroup).Label(a.L.T("pdraft.stage", pd.Name))
	if !open {
		tray.Opacity(0.72)
	}
	// The Mac's narrowest card (a 1000-point window) still holds the six in a row.
	cols := len(draftStage)
	tray.Children(func() {
		for row := 0; row*cols < len(draftStage); row++ {
			ui.Row(c.Key("r" + string(rune('0'+row)))).Gap(t.S1).Children(func() {
				for _, pose := range draftStage[row*cols : min(len(draftStage), row*cols+cols)] {
					pose := pose
					label := a.L.T(faceLabelKey(pose), pd.Name)
					ui.Box(c.Key("p:" + string(pose))).Grow(1).Height(draftFace + 8).AlignItems(ui.Center).Justify(ui.End).
						Role(ui.RoleImage).Label(label).Children(func() {
						ui.Box(c.Key("f")).Size(draftFace, draftFace).Shrink(0).AccessHidden(true).Draw(func(pt *ui.Painter, r ui.Rect) {
							bmp := theme.FaceAs(wear, pose, draftFace*2)
							if bmp == nil {
								return
							}
							pt.Image(bmp, figureIn(bmp, r, wear, fitIn(bmp, r)), ui.Contain)
							drawStandMark(pt, a.T, r, wear, pose, a.T.Surface)
						})
					})
				}
			})
		}
	})
}

// faceLabelKey is how a screen reader hears a face in a state (the web's FACE_KEY).
func faceLabelKey(p theme.Presence) string {
	switch p {
	case theme.NeedsYou:
		return "face.needs_you"
	default:
		return "face." + string(p)
	}
}

// draftSettled is the card once answered: Add it says it came, Not now that
// the draft stays with its task, a newer drawing that it is below.
func (a *App) draftSettled(c *ui.Context, d *store.DecisionState) {
	t := a.T
	pd := d.PartnerDraft
	var words string
	switch {
	case d.Resolved != nil && d.Resolved.By == "ended":
		words = a.L.T("pdraft.replaced")
	case d.Resolved != nil && d.Resolved.Option == "go":
		words = a.L.T("partners.added", pd.Name)
	case d.Resolved != nil:
		words = a.L.T("pdraft.kept")
	case d.Pending == "go":
		words = a.L.T("pdraft.adding")
	default:
		words = a.L.T("pdraft.kept")
	}
	ui.Row(c.Key("settled")).Gap(t.S2).AlignItems(ui.Center).Role(ui.RoleStatus).Children(func() {
		a.glyph(c, 16, drawCheck(t.InkSoft))
		uiText(c.Key("w"), autospace(strings.TrimSpace(words))).FontSize(t.SM).FontWeight(700).TextColor(t.InkSoft)
	})
}
