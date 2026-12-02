package views

import (
	"strconv"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (D575 (c)): Settings › 记忆 › 文件存到哪 / Where files are kept:
// where the files Ducter keeps in Nowledge Mem go from now on, by Mem's own
// name, shown once a file is in play (one kept, the default on, or D575's
// question met). 换个地方 / Switch place opens D575's own question under the
// row (the same sentence and answers as under a file, the current one
// strong); a change counts for future saves only and the partner's one line
// says files already kept stay where they are. Mem's Spaces not read: the
// real state with 再试一次 (a read-only read again), never a dead control.
// The web's mem-place.ts holds the same rules.

// memPlaceLook is the row's line and what it offers: "change" (换个地方, then
// the question), "ask" (the question itself, open), "retry", or "".
func (a *App) memPlaceLook(p *protocol.MemFilesPlace) (line, act string) {
	L := a.L
	switch p.State {
	case "reading":
		return L.T("memfile.place.reading"), ""
	case "default":
		return L.T("memfile.place.default"), ""
	case "none":
		return L.T("memfile.place.none"), "retry"
	case "unread":
		why := p.Why
		if why == "" {
			why = "unreachable"
		}
		return L.T("memfile.place.unread", L.T("memfile.why."+why)), "retry"
	case "ask":
		if p.Choice == nil {
			return L.T("memfile.place.none"), "retry"
		}
		return a.sharedWords(&p.Choice.MemFileShared), "ask"
	}
	switch {
	case p.Bound && p.Label != "":
		line = L.T("memfile.place.bound", p.Label)
	case p.Mine && p.Label != "":
		line = L.T("memfile.place.mine", p.Label)
	case p.Mine:
		line = L.T("memfile.place.mine.nameless")
	case p.Readers > 0:
		line = L.T("memfile.place.shared", p.Label, strconv.Itoa(p.Readers))
	default:
		line = L.T("memfile.place.shared.some", p.Label)
	}
	// Another place to switch to only when Mem's target is shared and the person has their own Space.
	if p.Choice != nil && p.Choice.Personal {
		return line, "change"
	}
	return line, ""
}

// memFilesPlaceRow draws the row, the question under it when open, and the
// partner's word after a change.
func (a *App) memFilesPlaceRow(c *ui.Context) {
	m := a.S.Mem
	if m == nil || m.FilesPlace == nil {
		return
	}
	p := m.FilesPlace
	line, act := a.memPlaceLook(p)
	title := a.L.T("memfile.place.row")
	open := a.open["memplace"]
	if act == "ask" && p.Choice != nil {
		// Not yet answered: the row is the question itself, its title, its sentence and the
		// answers under it, on the rows' text edge (textBlock's column is tileRow's).
		t := a.T
		ch := p.Choice
		a.textBlock(c, "memplace-ask", func() {
			ui.Column(c.Key("memplace-head")).Gap(0).MinWidth(0).Children(func() {
				uiText(c, keepClauses(title)).FontSize(t.MD).FontWeight(700).LineHeight(a.leading(1.4))
				a.memPlaceAsk(c, ch)
			})
		})
		a.saidLineIn(c, "memplace")
		return
	}
	// The row's action in the ink its group's other actions (查看) and the web's Btn text use;
	// its chevron points on while closed and turns down while open (D213, as the web's Btn chev).
	a.tileRow(c, "memplace", nil, title, line, func() {
		switch act {
		case "change":
			if a.quietButton(c, "memplace-change", a.L.T("memfile.place.change"), "", true, map[bool]int{false: 1, true: 2}[open]) {
				a.open["memplace"] = !open
			}
		case "retry":
			if a.quietButton(c, "memplace-retry", a.L.T("memfile.retry"), title, true, 0) {
				a.send(protocol.MemFilesPlaceReq{T: "mem_files_place"})
			}
		}
	})
	if ch := p.Choice; ch != nil && act == "change" && open {
		a.textBlock(c, "memplace-ask", func() {
			a.memPlaceAsk(c, ch)
		})
	}
	a.saidLineIn(c, "memplace")
}

// memPlaceAsk is D575's question in Settings: its sentence, then 只给我看 /
// Only me (first, when they have a personal Space) and 放进「{Space}」/ Put
// it in “{Space}”, as small text buttons, the current answer pressed in
// (the shared quiet toggle, the web's aria-pressed).
func (a *App) memPlaceAsk(c *ui.Context, ch *protocol.MemPlaceChoice) {
	t := a.T
	kind := func(v string) btnKind {
		if v == ch.Pick {
			return btnTextPressed
		}
		return btnText
	}
	title := a.L.T("memfile.place.row")
	pick := func(v string) {
		a.open["memplace"] = false
		if v == ch.Pick {
			return
		}
		a.send(protocol.MemFilesPlaceReq{T: "mem_files_place", Pick: v})
		if v == "personal" {
			a.say("memplace", a.L.T("said.memplace.mine"))
		} else {
			a.say("memplace", a.L.T("said.memplace.shared", ch.Label))
		}
	}
	ui.Column(c.Key("memplace-q")).Gap(t.S1).MinWidth(0).Children(func() {
		uiText(c, a.sharedWords(&ch.MemFileShared)).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5)).MinWidth(0)
		// The first answer's words on the sentence's text edge: back by a text button's own padding.
		ui.Row(c.Key("memplace-acts")).Gap(t.S1).Wrap().AlignItems(ui.Center).Margin(0, 0, 0, -a.textPad(t.ControlSM)).Children(func() {
			if ch.Personal && a.buttonFor(c, a.L.T("memfile.pick.personal"), title, kind("personal"), t.ControlSM, t.Surface) {
				pick("personal")
			}
			if a.buttonFor(c, a.L.T("memfile.pick.shared", ch.Label), title, kind("shared"), t.ControlSM, t.Surface) {
				pick("shared")
			}
		})
	})
}
