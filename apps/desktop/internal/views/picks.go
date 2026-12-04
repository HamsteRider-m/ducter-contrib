package views

import (
	"fmt"
	"strconv"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING: the places worth the person's own visit a task picked, under
// the partner's words about its report, on the rich blocks' clay card (the
// web's PicksBlock, apps/web/src/picks.tsx). Each pick: its number, what
// is asked there as the link (opened in the browser), why it fits in one
// line, and its facts each their own text (where, heat, replies, age;
// D291). A draft waits behind 看草稿 / Draft with one act, Copy: nothing
// here sends it, and the card says so once.
func (a *App) picksRows(c *ui.Context, seq int64, p *protocol.PicksView) {
	if p == nil || len(p.Items) == 0 {
		return
	}
	t := a.T
	key := fmt.Sprintf("picks:%d", seq)
	card := a.richCard(c, key, a.L.T("picks.label", len(p.Items))).Gap(0)
	drafts := false
	card.Children(func() {
		for i, it := range p.Items {
			if it.Draft != "" {
				drafts = true
			}
			a.pickedRow(c, fmt.Sprintf("%s:%d", key, i), i, it)
		}
		if drafts {
			uiText(c.Key("note"), a.L.T("picks.draft.note")).FontSize(t.SM).TextColor(t.InkSoft).Margin(t.S3, 0, 0, 0)
		}
	})
}

// pointsKey is the heat word for a place (points, likes, upvotes), a table by place.
func pointsKey(place string) string {
	switch place {
	case "hn", "x", "reddit":
		return "picks.points." + place
	}
	return "picks.points.other"
}

func (a *App) pickedRow(c *ui.Context, key string, i int, it protocol.Pick) {
	t := a.T
	where := protocol.PlaceName(it.Place)
	row := ui.Row(c.Key(key)).Gap(t.S2).AlignItems(ui.Start).MinWidth(0).Padding(t.S3, 0)
	if i > 0 {
		row.BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft)
	} else {
		row.Padding(0, 0, t.S3, 0)
	}
	row.Children(func() {
		uiText(c.Key("n"), strconv.Itoa(i+1)).Font(t.Display).FontSize(t.SM).FontWeight(800).TextColor(t.InkMuted).Width(22).Shrink(0).AccessHidden(true)
		ui.Column(c.Key("b")).Gap(3).Shrink(1).MinWidth(0).Children(func() {
			if a.pickLink(c, "asked", it.Asked, where) {
				a.openLink(it.URL)
			}
			uiText(c.Key("why"), autospace(it.Why)).FontSize(t.SM).TextColor(t.InkSoft).MinWidth(0)
			heat, replies := "", ""
			if it.Points != nil {
				if *it.Points == 1 {
					heat = a.L.T(pointsKey(it.Place) + ".one")
				} else {
					heat = a.L.T(pointsKey(it.Place), *it.Points)
				}
			}
			if it.Replies != nil {
				if *it.Replies == 1 {
					replies = a.L.T("picks.replies.one")
				} else {
					replies = a.L.T("picks.replies", *it.Replies)
				}
			}
			a.facts(c, t.XS, t.InkMuted, where, heat, replies, a.ago(it.At))
			if it.Draft == "" {
				return
			}
			open := a.open[key]
			label := a.L.T("picks.draft")
			if open {
				label = a.L.T("picks.draft.hide")
			}
			chev := 1 // D211: a disclosure: the chevron turns down while the draft is open
			if open {
				chev = 2
			}
			if a.quietButton(c, key+":d", label, it.Asked, true, chev) {
				a.open[key] = !open
			}
			if !open {
				return
			}
			uiText(c.Key("draft"), it.Draft).FontSize(t.SM).TextColor(t.Ink).MinWidth(0).Padding(t.S2, t.S3).Radius(t.RadiusSM).Background(t.Bg).Selectable()
			ui.Row(c.Key("acts")).Gap(t.S2).AlignItems(ui.Center).Wrap().Children(func() {
				copied := a.justCopied(c, key)
				label := a.L.T("picks.copy")
				if copied {
					label = a.L.T("picks.copied")
				}
				if a.buttonFor(c, label, it.Asked, btnSecondary, t.ControlSM, t.Surface) {
					a.copyMessage(c, key, it.Draft)
				}
				if copied {
					uiText(c.Key("paste"), a.L.T("picks.paste", where)).FontSize(t.XS).TextColor(t.InkSoft).MinWidth(0)
				}
			})
		})
	})
}

// pickLink is a pick's question as its link: the words in ink, bold, free
// to wrap, then the drawn chevron (D213); underlined on hover.
func (a *App) pickLink(c *ui.Context, key, text, about string) bool {
	t := a.T
	row := ui.Row(c.Key("link:" + key)).Gap(2).AlignItems(ui.Center).Cursor(ui.CursorPointer).Role(ui.RoleLink).
		Label(text + ", " + about).Focusable().MinWidth(0).Shrink(1)
	hover := row.Hovered() || row.Pressed()
	row.Children(func() {
		l := uiText(c, autospace(text)).FontSize(t.MD).FontWeight(700).TextColor(t.Ink).MinWidth(0).Shrink(1).AccessHidden(true)
		if hover {
			l.Underline()
		}
		a.glyph(c, 12, drawChevron(t.InkSoft, false))
	})
	return row.Clicked()
}
