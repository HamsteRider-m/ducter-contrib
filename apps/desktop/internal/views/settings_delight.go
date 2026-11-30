package views

import (
	"fmt"
	"sort"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/lang"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D445: Settings, the second round: show what a setting does for the
// person, live, instead of saying it (D43). Notifications shows the
// notification itself; Replies in shows the partner's voice in the language
// picked; a choice of many (Codex's six models, a time of day) is one pill
// at the row's right edge opening its list, like the reply language.

// notifyPreview is Notifications' stage: the notification the partner would
// send now, drawn as one, with this pane's choices in it. The default wait
// is its last line (the person's own 30 分钟), quiet hours the line under
// it; with notifications off the card sinks into the paper and says where
// the ask waits instead. The partner on it smiles for a moment after a
// change here, as Look's preview does.
//
// D475: find is 发现了就说's choice ("" while the pane doesn't offer it): what the partner sends
// when it notices something follows the pick, a second, smaller card under the ask (the urgent
// one now; the morning's one note), or with 不用主动找我 a line that it keeps it until asked.
func (a *App) notifyPreview(c *ui.Context, st *protocol.Settings, wait, find string) {
	t := a.T
	face := theme.Idle
	if since := a.Now().UnixNano() - a.settings.cheer; a.settings.cheer != 0 && since < int64(cheerFor) {
		face = theme.Done
		c.After(time.Duration(int64(cheerFor) - since))
	}
	on := st.Notify
	under := a.L.T("notify.pv.anytime")
	switch {
	case !on:
		under = a.L.T("notify.pv.off")
	case st.Quiet != nil:
		under = a.L.T("notify.pv.quiet", st.Quiet.Start, st.Quiet.End)
	}
	ui.Column(c.Key("notify-preview")).Gap(t.S3).AlignItems(ui.Center).Padding(t.S5, t.S6).Radius(t.RadiusXL).Background(t.Bg).Border(1, t.Line).
		Role(ui.RoleGroup).Label(a.L.T("notify.pv")).Children(func() {
		card := ui.Row(c.Key("notify-pv-card")).Gap(t.S3).Padding(t.S3, t.S4).Radius(t.RadiusLG).WidthPercent(100).MaxWidth(460).AlignItems(ui.Center)
		ink, soft := t.Ink, t.InkMuted
		if on {
			card.Background(t.Surface).Shadow(0, t.Raised.Y, t.Raised.Blur, 0, t.Raised.Color)
		} else {
			card.Background(t.SurfaceSunken)
			ink = t.InkSoft
		}
		card.Children(func() {
			a.avatar(c, face, 52)
			ui.Column(c).Grow(1).Basis(0).MinWidth(0).Gap(2).Children(func() {
				ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
					uiText(c, a.personaName()).FontSize(t.SM).FontWeight(800).TextColor(ink).SingleLine().Grow(1).MinWidth(0)
					uiText(c, a.L.T("notify.pv.now")).FontSize(t.XS).TextColor(soft).Shrink(0)
				})
				uiText(c, keepClauses(a.L.T("notify.pv.ask"))).FontSize(t.MD).LineHeight(a.leading(1.45)).TextColor(ink)
				if wait != "" {
					uiText(c, keepClauses(a.L.T("notify.pv.default", wait))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(soft)
				}
			})
		})
		if find != "" && find != "off" {
			when := a.L.T("notify.pv.now")
			if find != "urgent" {
				when = a.L.T("notify.pv.morning")
			}
			an := t.Nav.Across
			fc := ui.Row(c.Key("notify-pv-find:"+find)).Gap(t.S3).Padding(t.S2+2, t.S4).Radius(t.RadiusLG).WidthPercent(100).MaxWidth(420).AlignItems(ui.Center).
				Transition(ui.ElementTransition{Animation: &an, Enter: &ui.Motion{Y: 4}}).Role(ui.RoleGroup).Label(a.L.T("notify.pv.find"))
			if on {
				fc.Background(t.Surface).Shadow(0, t.Raised.Y, t.Raised.Blur, 0, t.Raised.Color)
			} else {
				fc.Background(t.SurfaceSunken)
			}
			fc.Children(func() {
				a.avatar(c, theme.Idle, 36)
				ui.Column(c).Grow(1).Basis(0).MinWidth(0).Gap(2).Children(func() {
					ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
						uiText(c, a.personaName()).FontSize(t.XS).FontWeight(800).TextColor(ink).SingleLine().Grow(1).MinWidth(0)
						uiText(c, when).FontSize(t.XS).TextColor(soft).Shrink(0)
					})
					uiText(c, keepClauses(a.L.T("notify.pv.find."+find))).FontSize(t.SM).LineHeight(a.leading(1.45)).TextColor(ink)
				})
			})
		}
		if find == "off" {
			under = under + a.L.T("notify.pv.join") + a.L.T("notify.pv.find.off")
		}
		an := t.Nav.Across
		ui.Row(c.Key("notify-pv-under:"+under)).Gap(t.S2).AlignItems(ui.Center).Padding(0, t.S1).
			Transition(ui.ElementTransition{Animation: &an, Enter: &ui.Motion{Y: 4}}).Children(func() {
			uiText(c, keepClauses(under)).FontSize(t.SM).FontWeight(600).LineHeight(a.leading(1.5)).TextColor(t.InkSoft)
		})
	})
}

// defaultWaitLabel is the default wait as the choice says it (30 分钟, 1 小时).
func (a *App) defaultWaitLabel(m int) string {
	if m <= 0 {
		return ""
	}
	if m >= 60 {
		return a.L.T("partner.default.hour", m/60)
	}
	return a.L.T("partner.default.min", m)
}

// quietTimes are the times a quiet hour starts or ends on: every half hour.
var quietTimes = func() []string {
	out := make([]string, 0, 48)
	for h := 0; h < 24; h++ {
		out = append(out, fmt.Sprintf("%02d:00", h), fmt.Sprintf("%02d:30", h))
	}
	return out
}()

// timePill is a time of day as a pill opening the half hours, 24-hour in
// every language and region (Ducter's own words say 23:00 to 08:00 too),
// the chosen one in sight when the list opens. It reports a new pick.
func (a *App) timePill(c *ui.Context, key, about, cur string, open *bool, just *bool) (string, bool) {
	t := a.T
	picked, ok := "", false
	e, click := a.pill(c, key, spoken(a.L, about, cur), *open, func() {
		uiText(c, cur).FontSize(t.MD).TextColor(t.Ink).FontFeatures("tnum").SingleLine().AccessHidden(true)
	})
	if click {
		*open = !*open
		*just = *open
	}
	if !*open {
		return "", false
	}
	list := append([]string(nil), quietTimes...)
	if !contains(list, cur) {
		list = append(list, cur) // a saved 22:15 stays in sight
		sort.Strings(list)
	}
	a.listPanel(c, e, open, about, 140, func() {
		for _, v := range list {
			v := v
			row, hit := a.menuRowEl(c, key+":"+v, v, v == cur, false, func() {
				uiText(c, v).FontSize(t.MD).TextColor(t.Ink).FontFeatures("tnum").SingleLine().Grow(1).MinWidth(0)
			})
			if v == cur && *just {
				row.ScrollIntoView(ui.ScrollIntoViewOptions{Block: ui.ScrollCenter})
			}
			if hit && v != cur {
				picked, ok = v, true
				*open = false
			}
		}
	})
	*just = false
	return picked, ok
}

// talkSample is the partner's reply in the language it answers in, as a
// small partner bubble under Replies in: picking 日本語 shows its voice in
// Japanese at once. Follow me shows it in this window's language. A
// language without a sample shows nothing.
func (a *App) talkSample(c *ui.Context, tag string) {
	t := a.T
	if tag == "" {
		tag = string(a.L.Lang)
	}
	text, ok := lang.Samples[tag]
	if !ok {
		return
	}
	r := t.BubbleRadius
	an := t.Nav.Across
	ui.Row(c.Key("talk-sample:" + tag)).Transition(ui.ElementTransition{Animation: &an, Enter: &ui.Motion{Y: 4}}).Children(func() {
		uiText(c, text).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.OnPartnerBubble).Lang(tag).
			Padding(t.S1+2, t.S3).Radius(r[1], r[0], r[3], r[2]).Background(t.PartnerBubble).Border(1, t.LineSoft).Shadow(0, 2, 0, 0, t.Line)
	})
}

// modelPill is the model choice as one pill at the row's right edge, the
// models in its list (D445: Codex's six no longer wrap onto two lines under
// the row). It reports the index picked.
func (a *App) modelPill(c *ui.Context, labels []string, sel int) int {
	return a.pickPill(c, "brain-model", a.L.T("loadout.brain.model"), labels, sel, false)
}

// pickPill is one choice among labels as a pill opening the one clay menu
// (D421), anchored to the pill and opening above it, over its own group
// (menuAbove; below only where the window has no room above), so it never
// lies over the next group's heading. D445's model pill and D536's 想事情用
// pickers. start: the menu lines up with the pill's start
// (a pill on the text column), else its end (a pill at a row's right edge).
func (a *App) pickPill(c *ui.Context, key, title string, labels []string, sel int, start bool) int {
	t := a.T
	hit := -1
	// Nothing chosen yet (Batch D: Notifications before the person picks): the pill says the
	// setting's name, as the web's Select's placeholder; the menu opens with nothing ticked.
	label := title
	if sel >= 0 {
		label = labels[sel]
	}
	e, _ := a.pill(c, key+"-pill", spoken(a.L, title, label), false, func() {
		uiText(c, label).FontSize(t.MD).TextColor(t.Ink).SingleLine().AccessHidden(true)
	})
	a.menuAbove(c, e, func(m *ui.Menu) {
		for i, l := range labels {
			if m.Item(l).Radio(i == sel).Chosen() && i != sel {
				hit = i
			}
		}
	}, start)
	return hit
}

// rowUnder is a.row with something shown under its title in place of the
// muted line (Replies in's sample bubble).
func (a *App) rowUnder(c *ui.Context, key, label string, under func(), control func()) {
	t := a.T
	a.sep(c)
	ui.Row(c.Key("row:"+key)).Padding(t.S4, t.S5).MinHeight(64).AlignItems(ui.Center).Children(func() {
		a.wordsThenControl(c, func() {
			uiText(c, label).FontSize(t.MD).FontWeight(700).LineHeight(1.4)
			ui.Box(c).Height(t.S1).Shrink(0)
			under()
		}, control)
	})
}
