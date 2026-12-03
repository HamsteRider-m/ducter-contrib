package views

import (
	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// D-PENDING: 说一声就改 / a setting changed by saying it. The quiet line under the partner's reply
// after a setting said in the chat (core setting-talk.ts), in the Noted line's look (notedLine:
// SM muted words, one quietButton), shown while the person hasn't spoken since:
//
//	set     改好了「免打扰」, its value apart, 撤销 (back through Settings' own write)
//	undone  改回去了「免打扰」
//	device  「浅色和深色」每台设备各自设, 这台换成深色 (this Mac's own choice, on the tap)
//	where   「Telegram」要你自己在设置里弄, 在设置里打开 (D663's jump, landed on its row)
//
// The words name the setting as its pane draws it (setIndex), never words from the home.
// The web's twin is set-said.tsx.

// setLinesFor are the fresh setting lines answering the same message as e,
// under the last partner message that answers it.
func (a *App) setLinesFor(e *store.Entry) []store.SetLine {
	reply := replyOf(e)
	if reply == 0 {
		return nil
	}
	var last *store.Entry
	for _, x := range a.S.Channel {
		if replyOf(x) == reply {
			last = x
		}
	}
	if last != e {
		return nil
	}
	var out []store.SetLine
	for _, n := range a.S.SetLines {
		if n.ReplyTo == reply && n.Did != "undone" && a.S.LastUserSeq < n.Seq {
			if _, ok := setEntryOf(n.ID); ok {
				out = append(out, n)
			}
		}
	}
	return out
}

func setEntryOf(id string) (setEntry, bool) {
	for _, e := range setIndex {
		if e.id == id {
			return e, true
		}
	}
	return setEntry{}, false
}

func (a *App) setLineUndone(seq int64) bool {
	for _, n := range a.S.SetLines {
		if n.Did == "undone" && n.Of == seq {
			return true
		}
	}
	return false
}

// setSaidUnder draws the fresh setting lines under one reply.
func (a *App) setSaidUnder(c *ui.Context, e *store.Entry) {
	ls := a.setLinesFor(e)
	if len(ls) == 0 {
		return
	}
	a.underBubble(c, func() {
		for _, n := range ls {
			a.setLine(c, n)
		}
	})
}

func (a *App) setLine(c *ui.Context, n store.SetLine) {
	t := a.T
	e, _ := setEntryOf(n.ID)
	title := a.setTitle(e)
	words := func(key, s string) {
		uiText(c.Key(key), s).FontSize(t.SM).TextColor(t.InkMuted).MinWidth(0)
	}
	ui.Row(c.Key("set:" + itoa(n.Seq))).Gap(t.S3).Wrap().AlignItems(ui.Center).Children(func() {
		switch n.Did {
		case "set":
			if a.setLineUndone(n.Seq) {
				words("undone", a.L.T("setsaid.undone", title))
				return
			}
			words("set", a.L.T("setsaid.set", title))
			if e.value != nil {
				if v := e.value(a); v != "" {
					words("value", v)
				}
			}
			if a.quietButton(c, "undo", a.L.T("setsaid.undo"), title, false, 0) {
				a.send(protocol.SettingUndo{T: "setting_undo", Seq: n.Seq})
			}
		case "device":
			to := n.To
			if to != "light" && to != "dark" {
				to = "system"
			}
			words("device", a.L.T("setsaid.device", title))
			if a.Local.Appearance() == to {
				words("now", a.L.T("setsaid.device.now", a.L.T("settings.look.mode."+to)))
			} else if a.quietButton(c, "device-go", a.L.T("setsaid.device.go."+to), title, false, 0) {
				a.SetAppearance(to)
			}
		default:
			words("where", a.L.T("setsaid.where", title))
			if a.quietButton(c, "where-go", a.L.T("setsaid.where.go"), title, false, 0) {
				a.setJump(e)
			}
		}
	})
}
