package views

// D304: the conversation side of Nowledge Mem. Under a reply a recall
// changed, one quiet line says where it came from (想起了你 11 月 10 日 说的 /
// Remembered from what you said on Nov 10); tapped, a small card shows the
// memory (title, who it is from, the date: each its own element, D291),
// with Forget (asking in place) and Open in Nowledge Mem. The week's first
// morning note offers 这周记下的 / What it learned this week: the week's noted
// lines, each confirmed, corrected (written back to Mem) or forgotten.
// Kept apart from conversation.go, which only calls recalledUnder.

import (
	"strconv"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// recallState is the open 想起了 card and 这周记下的.
type recallState struct {
	open      int64 // the recalled line whose card is open (its event's seq)
	asking    bool  // its Forget is asking in place
	learned   string
	forgetAsk int64 // a learned row's Forget is asking
	fixing    int64 // a learned row being corrected
	fixText   string
	// D708: the 想起了 card's own 改 and its answer.
	fixRecall int64 // the recalled line being corrected (its seq)
	busySeq   int64 // its fix is waiting for Nowledge Mem
	busyTitle string
	failedSeq int64
	failedOp  string
	failedWhy string
	confirmed map[int64]bool
	fixed     map[int64]string
	said      string // how the last correction went, shown in the card
	// D710: a corrected memory's past, opened behind its quiet fact (the card's, and one learned row's).
	pastOpen    bool
	learnedPast int64
}

// recallFixed is the corrected words kept against a 想起了 line (D708), when the
// person fixed it in the conversation rather than in Settings › 记忆.
func (a *App) recallFixed(seq int64) *protocol.RecallFixed {
	if a.S.Mem == nil {
		return nil
	}
	for i := range a.S.Mem.RecallFixed {
		if a.S.Mem.RecallFixed[i].Seq == seq {
			return &a.S.Mem.RecallFixed[i]
		}
	}
	return nil
}

// recallDate is a memory's day as a sentence carries it: "11 月 10 日" /
// "Nov 10", the year only when it isn't this one.
func recallDate(l i18n.Lang, date string, now time.Time) string {
	at, err := time.ParseInLocation("2006-01-02", date, now.Location())
	if err != nil {
		return ""
	}
	if at.Year() == now.Year() {
		return i18n.CalMD(l, at)
	}
	return i18n.Day(l, at, now)
}

// recallLineText is the quiet line's words for one recalled memory.
func recallLineText(L *i18n.Strings, r protocol.MemoryRecalled, now time.Time) string {
	d := recallDate(L.Lang, r.Date, now)
	if r.Thread && r.From != "" { // D433: a past conversation with another AI tool
		if d != "" {
			return L.T("recall.thread", r.From, d)
		}
		return L.T("recall.thread.any", r.From)
	}
	by := r.By
	if by != "said" && by != "tool" {
		by = "you"
	}
	if by == "tool" && r.From == "" {
		by = "you"
	}
	switch {
	case by == "tool" && d != "":
		return L.T("recall.tool", r.From, d)
	case by == "tool":
		return L.T("recall.tool.any", r.From)
	case d != "":
		return L.T("recall."+by, d)
	default:
		return L.T("recall." + by + ".any")
	}
}

// recallFrom is who the memory is from, as its own fact on the card.
func recallFrom(L *i18n.Strings, r protocol.MemoryRecalled) string {
	if r.Thread && r.From != "" {
		return L.T("recall.from.thread", r.From)
	}
	if r.By == "tool" && r.From != "" {
		return L.T("recall.from.tool", r.From)
	}
	if r.By == "said" {
		return L.T("recall.from.said")
	}
	return L.T("recall.from.you")
}

// memoryListedUnder is D689's one quiet line under the answer about
// what it remembers: it opens Settings › 记忆 / Memory, the whole list.
func (a *App) memoryListedUnder(c *ui.Context, seq int64) {
	l := a.S.ListedFor(seq)
	if l == nil {
		return
	}
	key := "memlist:" + strconv.FormatInt(l.Seq, 10)
	a.underBubble(c, func() {
		if a.quietButton(c, key, a.L.T("memory.list.line"), "", false, 1) {
			a.openTab(TabMemory)
		}
	})
}

// recalledUnder is the 想起了 line under the message at seq, and its card
// when open. Nothing when no recall changed that message.
func (a *App) recalledUnder(c *ui.Context, seq int64) {
	r := a.S.RecalledFor(seq)
	if r == nil || a.forgotten[r.Seq] {
		return
	}
	t := a.T
	key := "recall:" + strconv.FormatInt(r.Seq, 10)
	a.underBubble(c, func() {
		open := a.recall.open == r.Seq
		chev := 1
		if open {
			chev = 2
		}
		if a.quietButton(c, key, recallLineText(a.L, r.MemoryRecalled, a.Now()), "", false, chev) {
			if open {
				a.recall.open, a.recall.pastOpen = 0, false
			} else {
				a.recall.open, a.recall.asking, a.recall.fixRecall, a.recall.pastOpen = r.Seq, false, 0, false
			}
		}
		// D-PENDING: the one offer waits under this line (under the card when it is open).
		defer a.memTalkOffer(c, r)
		if !open {
			return
		}
		card := ui.Column(c.Key(key+":card")).Gap(t.S2).Padding(t.S4, t.S5).Radius(t.RadiusLG).Background(t.Surface).
			Shadow(0, t.Raised.Y, 0, 0, t.Raised.Color).Role(ui.RoleDialog).Label(a.L.T("recall.title"))
		card.Children(func() { a.recallCard(c, key, r) })
	})
}

func (a *App) recallCard(c *ui.Context, key string, r *store.Recalled) {
	t := a.T
	rs := &a.recall
	// D708: a correction made here changes what the card shows, and 忘掉 / Forget afterwards names
	// the memory that now holds the words (a fix supersedes the old id, whoever wrote it; D652).
	fx := a.recallFixed(r.Seq)
	title := r.Title
	if fx != nil {
		title = fx.Title
	}
	uiText(c, a.L.T("recall.title")).FontSize(t.XS).FontWeight(800).TextColor(t.InkMuted)
	if rs.fixRecall == r.Seq {
		// D708: the shared multi-line field, wrapping at the card's content width, 2–6
		// lines as the memory grows, the caret at its end.
		ui.TextArea(c.Key(key+":fix"), &rs.fixText).Lines(2, 6).Label(a.L.T("learned.fix")).AutoFocus().
			FontSize(t.MD).Padding(t.S2, t.S3).Radius(t.RadiusSM).
			Background(t.SurfaceSunken).Border(1, t.LineSoft).TextColor(t.Ink).
			OnTextKey(func(k ui.TextKey) bool {
				switch {
				case k.Key == ui.KeyEnter && k.Mods == 0:
					a.saveRecallFix(r, title)
					return true
				case k.Key == ui.KeyEscape:
					rs.fixRecall = 0
					return true
				}
				return false
			})
	} else {
		uiText(c, autospace(title)).FontSize(t.MD).FontWeight(700).LineHeight(a.leading(1.4)).TextColor(t.Ink)
	}
	// Who it is from and when: two facts, two elements (D291); D708: the fix itself is a third fact.
	// D710: a corrected memory says so with the day Mem recorded it, and the pair behind it opens on request.
	past := (*protocol.MemItemPast)(nil)
	if fx != nil {
		past = fx.Past
	}
	ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Wrap().Children(func() {
		uiText(c, recallFrom(a.L, r.MemoryRecalled)).FontSize(t.SM).TextColor(t.InkSoft)
		if d := recallDate(a.L.Lang, r.Date, a.Now()); d != "" {
			uiText(c, d).FontSize(t.SM).TextColor(t.InkMuted)
		}
		if past != nil && rs.fixRecall != r.Seq {
			fact := a.L.T("mem.past.fixed", recallDate(a.L.Lang, dayOfISO(past.FixedAt), a.Now()))
			chev := 1
			if rs.pastOpen {
				chev = 2
			}
			if a.quietButton(c, key+":past", fact, title, false, chev) {
				rs.pastOpen = !rs.pastOpen
			}
		} else if fx != nil && rs.fixRecall != r.Seq {
			uiText(c, a.L.T("learned.fixed")).FontSize(t.SM).TextColor(t.InkMuted)
		}
	})
	if past != nil && rs.pastOpen && rs.fixRecall != r.Seq {
		a.pastPair(c, key, past)
	}
	if r.Thread && r.From != "" {
		// D433: the conversation is the tool's: nothing to fix or forget here. D799: which part
		// it was (the lines Mem returned to that turn's search), the line can be hidden (nothing is
		// written to Mem), and Open still leads to where to read it.
		said := threadLines(r.MemoryRecalled)
		if len(said) > 0 {
			a.threadSaid(c, key, said)
			a.note(c, a.L.T("recall.thread.said"))
		} else {
			a.note(c, a.L.T("recall.thread.why"))
		}
		ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Wrap().Children(func() {
			if a.quietButton(c, key+":hide", a.L.T("recall.thread.hide"), title, false, 0) {
				rs.open = 0
				a.forgetNoted(r.Seq, title)
			}
			if a.quietLink(c, key+":open", a.L.T("recall.open"), a.L.T("recall.open")) {
				c.OpenURL(memSite)
			}
		})
		return
	}
	a.note(c, a.L.T("recall.why"))
	if rs.fixRecall == r.Seq {
		// D533/D708: the editor's one row, primary first on the left (disabled until the
		// words changed), the quiet Cancel after it.
		words := strings.Join(strings.Fields(rs.fixText), " ")
		changed := words != "" && words != title
		ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			if a.buttonForState(c, a.L.T("recall.fix.save"), title, btnPrimary, t.ControlSM, t.Surface, !changed) && changed {
				a.saveRecallFix(r, title)
			}
			if a.quietButton(c, key+":fixcancel", a.L.T("learned.cancel"), title, false, 0) {
				rs.fixRecall = 0
			}
		})
		return
	}
	if rs.busySeq == r.Seq {
		// D708/D652: the card waits; the partner's word comes only after Nowledge Mem answered.
		ui.Row(c).Gap(t.S1 + 2).AlignItems(ui.Center).Children(func() {
			ui.Box(c.Key(key+":wait")).Size(14, 14).Shrink(0).Center().AccessHidden(true).Children(func() { ui.Spinner(c).Size(13, 13) })
			uiText(c, a.L.T("mem.done.wait")).FontSize(t.SM).TextColor(t.InkMuted)
		})
		return
	}
	if rs.asking {
		ask := a.L.T("mem.forget.ask", title)
		if r.By == "tool" && r.From != "" {
			ask = a.L.T("recall.forget.tool", title, r.From)
		}
		uiText(c, ask).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
		ui.Row(c).Gap(t.S1).AlignItems(ui.Center).Children(func() {
			if a.quietButton(c, key+":keep", a.L.T("mem.forget.keep"), title, false, 0) {
				rs.asking = false
			}
			if a.dangerText(c, key+":go", a.L.T("partner.memory.forget"), title) {
				rs.open, rs.asking = 0, false
				a.forgetNoted(r.Seq, title)
			}
		})
		return
	}
	// D708/D652: a refusal leaves the card as it was, one line in the failed ink with why and the
	// one way through; the actions stay so it can be tried again.
	if rs.failedSeq == r.Seq {
		why := rs.failedWhy
		if why == "" {
			why = "refused"
		}
		uiText(c, memFailLine(a, rs.failedOp, why)).FontSize(t.SM).TextColor(t.Failed.Ink).LineHeight(a.leading(1.5))
	}
	ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Wrap().Children(func() {
		if a.quietButton(c, key+":fix", a.L.T("learned.fix"), title, false, 0) {
			rs.fixRecall, rs.asking = r.Seq, false
			rs.fixText = title
		}
		if a.dangerText(c, key+":forget", a.L.T("partner.memory.forget"), title) {
			rs.asking, rs.fixRecall = true, 0
		}
		if a.quietLink(c, key+":open", a.L.T("recall.open"), a.L.T("recall.open")) {
			c.OpenURL(memSite)
		}
	})
}

// threadLine is one line of a past conversation on its card (D799): Who is "you" or the
// tool's own name.
type threadLine struct{ Who, Text string }

// threadLines is a past conversation's lines for its card (D799): only for a thread line
// whose tool Mem named, at most two, never a blank one. An older line without lines gives none.
// The web's twin is threadLines in apps/web/src/mem-view.ts.
func threadLines(r protocol.MemoryRecalled) []threadLine {
	if !r.Thread || r.From == "" {
		return nil
	}
	var out []threadLine
	for _, l := range r.Lines {
		text := strings.TrimSpace(l.Text)
		if text == "" {
			continue
		}
		who := r.From
		if l.Who == "user" {
			who = "you"
		}
		out = append(out, threadLine{who, text})
		if len(out) == 2 {
			break
		}
	}
	return out
}

// threadSaid draws a past conversation's lines (D799): under a hairline, each speaker in a
// column as wide as the longer one, the words beside it at three lines at most.
func (a *App) threadSaid(c *ui.Context, key string, said []threadLine) {
	t := a.T
	name := func(l threadLine) string {
		if l.Who == "you" {
			return a.L.T("recall.thread.you")
		}
		return l.Who
	}
	var col float32
	for _, l := range said {
		if w, _ := c.MeasureText(0, ui.Span{Text: name(l), Size: t.SM, Weight: 700}); w > col {
			col = w
		}
	}
	ui.Column(c.Key(key+":said")).Gap(t.S1).Padding(t.S2, 0, 0, 0).MinWidth(0).Children(func() {
		ui.Box(c).Height(1).Background(t.LineSoft)
		for i, l := range said {
			ui.Row(c.Key(key + ":said:" + strconv.Itoa(i))).Gap(t.S3).AlignItems(ui.Start).MinWidth(0).Children(func() {
				uiText(c, name(l)).FontSize(t.SM).FontWeight(700).LineHeight(a.leading(1.5)).TextColor(t.InkMuted).Width(col + 1).Shrink(0)
				uiText(c, autospace(l.Text)).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkSoft).MaxLines(3).Grow(1).MinWidth(0)
			})
		}
	})
}

// saveRecallFix is the editor's 改好: the words the person left, or no change.
func (a *App) saveRecallFix(r *store.Recalled, title string) {
	words := strings.Join(strings.Fields(a.recall.fixText), " ")
	if words == "" || words == title {
		a.recall.fixRecall = 0
		return
	}
	id := r.MemoryID
	if fx := a.recallFixed(r.Seq); fx != nil && fx.MemoryID != "" {
		id = fx.MemoryID
	}
	a.recallFix(r, id, words, r.Kind)
}

// recallFix sends the 想起了 card's 改 to the home (D708): the corrected words
// go back to Nowledge Mem and the old memory is retired, whoever wrote it.
func (a *App) recallFix(r *store.Recalled, id, words, kind string) {
	rs := &a.recall
	rs.fixRecall = 0
	rs.busySeq, rs.busyTitle = r.Seq, words
	rs.failedSeq = 0
	a.send(protocol.MemFix{T: "mem_fix", ID: id, Title: words, Kind: kind, Seq: r.Seq})
}

// ---------- 这周记下的 / What it learned this week ----------

// learnedRows are the week's noted lines (the last 7 days), newest first,
// without the ones forgotten here.
func (a *App) learnedRows() []protocol.Noted {
	if a.S.Mem == nil {
		return nil
	}
	var out []protocol.Noted
	for _, g := range groupNoted(a.S.Mem.Noted, a.Now()) {
		if g.When == "earlier" {
			continue
		}
		for _, n := range g.Items {
			if !a.forgotten[n.Seq] {
				out = append(out, n)
			}
		}
	}
	return out
}

// noteFoot is the morning note's ways on, one quiet row under it (D482):
// D304's week of what it noted (the week's first note) and D300's Done for
// you (the morning's), each a quiet link with its chevron; the noted list
// opens under them.
func (a *App) noteFoot(c *ui.Context, key string, n *protocol.Finds) {
	learned := n.Learned != nil && n.Learned.Count > 0
	did := n.Rung == "morning" && !n.Quiet
	shadow := a.shadowOffered(n)
	if !learned && !did && !shadow {
		return
	}
	t := a.T
	open := a.recall.learned == key
	a.underBubble(c, func() {
		ui.Row(c.Key(key + ":foot")).Gap(t.S4).AlignItems(ui.Center).Wrap().Children(func() {
			if shadow {
				a.shadowLink(c, key, n)
			}
			if learned {
				label := a.L.T("learned.link.one")
				if n.Learned.Count > 1 {
					label = a.L.T("learned.link", strconv.Itoa(n.Learned.Count))
				}
				chev := 1
				if open {
					chev = 2
				}
				if a.quietButton(c, key+":learned-open", label, "", false, chev) {
					if open {
						a.recall.learned = ""
					} else {
						a.openLearned(key)
					}
				}
			}
			if did {
				a.didLink(c, "did-morning:"+key)
			}
		})
		if open {
			a.learnedCard(c, key)
		}
		if shadow && a.shadow.open == key {
			a.shadowCard(c, key)
		}
	})
}

// openLearned opens the list under the note, asking for the noted lines
// when this app has none yet.
func (a *App) openLearned(key string) {
	a.recall.learned, a.recall.fixing, a.recall.forgetAsk, a.recall.said, a.recall.learnedPast = key, 0, 0, "", 0
	if a.S.Mem == nil {
		a.send(protocol.SettingsReq{T: "settings"})
	}
}

// drainCorrected turns the server's word on a correction into the card's line.
func (a *App) drainCorrected() {
	f := a.S.Corrected
	if f == nil {
		return
	}
	a.S.Corrected = nil
	if f.How == "mem" {
		a.recall.said = a.L.T("learned.fixed.mem")
	} else {
		a.recall.said = a.L.T("learned.fixed.here")
	}
}

func (a *App) learnedCard(c *ui.Context, key string) {
	t := a.T
	a.drainCorrected()
	card := ui.Column(c.Key(key+":learned-card")).Gap(t.S3).Padding(t.S4, t.S5).Radius(t.RadiusLG).Background(t.Surface).
		Shadow(0, t.Raised.Y, 0, 0, t.Raised.Color).Role(ui.RoleDialog).Label(a.L.T("learned.title"))
	card.Children(func() {
		a.heading(c, a.L.T("learned.title"), t.LG).TextColor(t.Ink)
		a.note(c, a.L.T("learned.lede"))
		if a.recall.said != "" {
			ui.Row(c).Gap(t.S1 + 2).AlignItems(ui.Center).Children(func() {
				a.glyph(c, 16, drawCheck(t.Done.Ink))
				uiText(c, a.recall.said).FontSize(t.SM).TextColor(t.InkSoft)
			})
		}
		rows := a.learnedRows()
		if len(rows) == 0 {
			a.note(c, a.L.T("learned.none"))
			return
		}
		for i, n := range rows {
			if i > 0 {
				ui.Box(c).Height(1).Background(t.LineSoft)
			}
			a.learnedRow(c, n)
		}
	})
}

func (a *App) learnedRow(c *ui.Context, n protocol.Noted) {
	t := a.T
	rs := &a.recall
	key := "learned:" + strconv.FormatInt(n.Seq, 10)
	title := n.Title
	if f, ok := rs.fixed[n.Seq]; ok {
		title = f
	}
	ui.Column(c.Key(key)).Gap(t.S2).Padding(t.S1, 0).Children(func() {
		switch {
		case rs.fixing == n.Seq:
			ui.TextInput(c.Key(key+":input"), &rs.fixText).Label(a.L.T("learned.fix")).
				FontSize(t.MD).Padding(t.S2, t.S3).Radius(t.RadiusSM).
				Background(t.SurfaceSunken).Border(1, t.LineSoft).
				OnSubmit(func() { a.saveFix(n.Seq) })
			ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				if a.buttonFor(c, a.L.T("learned.save"), title, btnSecondary, t.ControlSM, t.Surface) {
					a.saveFix(n.Seq)
				}
				if a.quietButton(c, key+":cancel", a.L.T("learned.cancel"), title, false, 0) {
					rs.fixing = 0
				}
			})
		case rs.forgetAsk == n.Seq:
			uiText(c, a.L.T("mem.forget.ask", title)).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
			ui.Row(c).Gap(t.S1).AlignItems(ui.Center).Children(func() {
				if a.quietButton(c, key+":keep", a.L.T("mem.forget.keep"), title, false, 0) {
					rs.forgetAsk = 0
				}
				if a.dangerText(c, key+":go", a.L.T("partner.memory.forget"), title) {
					rs.forgetAsk = 0
					a.forgetNoted(n.Seq, title)
				}
			})
		default:
			uiText(c, autospace(title)).FontSize(t.MD).LineHeight(a.leading(1.45)).TextColor(t.Ink)
			ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Wrap().Children(func() {
				checked := n.Confirmed || rs.confirmed[n.Seq]
				fixed := n.Corrected || rs.fixed[n.Seq] != ""
				if n.Past != nil {
					// D710: the corrected line says so with the day Mem recorded it; tapped, its past opens.
					chev := 1
					if rs.learnedPast == n.Seq {
						chev = 2
					}
					fact := a.L.T("mem.past.fixed", recallDate(a.L.Lang, dayOfISO(n.Past.FixedAt), a.Now()))
					if a.quietButton(c, key+":past", fact, title, false, chev) {
						if rs.learnedPast == n.Seq {
							rs.learnedPast = 0
						} else {
							rs.learnedPast = n.Seq
						}
					}
				} else if fixed {
					uiText(c, a.L.T("learned.fixed")).FontSize(t.SM).TextColor(t.InkMuted)
				} else if checked {
					a.markIn(c, drawCheck, t.Done.Ink, a.L.T("learned.checked"), t.InkMuted)
				}
				ui.Box(c).Grow(1)
				if !checked && !fixed && a.quietButton(c, key+":right", a.L.T("learned.right"), title, true, 0) {
					a.confirmNoted(n.Seq)
				}
				if a.quietButton(c, key+":fix", a.L.T("learned.fix"), title, false, 0) {
					rs.fixing, rs.fixText, rs.forgetAsk = n.Seq, title, 0
				}
				if a.dangerText(c, key+":forget", a.L.T("partner.memory.forget"), title) {
					rs.forgetAsk, rs.fixing = n.Seq, 0
				}
			})
			if n.Past != nil && rs.learnedPast == n.Seq {
				a.pastPair(c, key, n.Past)
			}
		}
	})
}

// recallEsc is Esc on the conversation: a question asking in place, then
// an edit, then the open card or list, one step at a time (it holds the
// keys whatever is focused, so a button that went away doesn't strand it).
func (a *App) recallEsc() bool {
	rs := &a.recall
	switch {
	case rs.asking:
		rs.asking = false
	case rs.forgetAsk != 0:
		rs.forgetAsk = 0
	case rs.fixing != 0:
		rs.fixing = 0
	case rs.fixRecall != 0: // D708: Esc takes the card's Fix editor away first
		rs.fixRecall = 0
	case rs.pastOpen: // D710: then a corrected memory's past closes before the card does
		rs.pastOpen = false
	case rs.learnedPast != 0:
		rs.learnedPast = 0
	case rs.open != 0:
		rs.open = 0
	case rs.learned != "":
		rs.learned, rs.said = "", ""
	default:
		return false
	}
	return true
}

// confirmNoted says a noted line is right.
func (a *App) confirmNoted(seq int64) {
	if a.recall.confirmed == nil {
		a.recall.confirmed = map[int64]bool{}
	}
	a.recall.confirmed[seq] = true
	a.send(protocol.MemoryConfirm{T: "memory_confirm", Seq: seq})
}

// saveFix sends the person's words for a noted line; they read so here at once.
func (a *App) saveFix(seq int64) {
	words := strings.Join(strings.Fields(a.recall.fixText), " ")
	a.recall.fixing = 0
	if words == "" {
		return
	}
	if a.recall.fixed == nil {
		a.recall.fixed = map[int64]string{}
	}
	a.recall.fixed[seq] = words
	a.send(protocol.MemoryCorrect{T: "memory_correct", Seq: seq, Title: words})
}
