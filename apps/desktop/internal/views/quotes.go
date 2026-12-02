package views

import (
	"fmt"
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D737 (#307, phase 1b): 引用 / Quote on the Mac (design/remarks.md), at
// parity with the web's quotes.tsx. Words selected in a message, then
// right-click: 引用 / Quote is the menu's first item. The part becomes a
// numbered chip in the conversation's composer (the shared pointChips) with
// its one-line note open under the chips: Return keeps the note, ⌘Return
// keeps it and sends, Esc closes it (the chip stays); an input method's keys
// are its own. Up to 8, × removes one, Clear all. The next send carries them
// as send.quotes, exactly as the web does; the sent bubble shows the same
// chips without ×, and a click brings the message each came from back.
//
// MyGo keeps a selection's bounds inside its engine, so nothing floats
// beside the selection here (the web's pill): the right-click menu is the
// way in.

// quoteDraft is one part quoted into the composer, until the send carries it.
type quoteDraft struct {
	id     string
	seq    int64
	findID string
	part   string
	note   string
	from   string // "you" | "partner"
	code   bool
}

func (q quoteDraft) want() protocol.QuoteWant {
	return protocol.QuoteWant{ID: q.id, Seq: q.seq, FindID: q.findID, Part: q.part, Note: strings.TrimSpace(q.note)}
}

// quoteState is the conversation composer's quotes and the one whose note is open.
type quoteState struct {
	list  []quoteDraft
	open  string // the chip whose note is open
	focus bool   // the open note takes the keyboard this frame
	next  int
}

func quoteWants(qs []quoteDraft) []protocol.QuoteWant {
	if len(qs) == 0 {
		return nil
	}
	out := make([]protocol.QuoteWant, len(qs))
	for i, q := range qs {
		out[i] = q.want()
	}
	return out
}

// quoteRefs is how a pending message's quotes are drawn before the home logs them.
func quoteRefs(qs []quoteDraft) []protocol.QuoteRef {
	out := make([]protocol.QuoteRef, len(qs))
	for i, q := range qs {
		out[i] = protocol.QuoteRef{N: i + 1, ID: q.id, Seq: q.seq, FindID: q.findID, From: q.from, Kind: "message", Quote: q.part, Note: strings.TrimSpace(q.note), Found: true, Code: q.code}
	}
	return out
}

// selectionPart is what a selection in one message quotes: its words as
// they were written (autospace's gaps taken out, so the home can match
// them), a code block's with their lines kept, else on one line.
func selectionPart(parts []ui.SelectedText, md string) (string, bool) {
	var fences []string
	for _, f := range mdFence.FindAllString(md, -1) {
		body := strings.TrimSuffix(strings.TrimSpace(f), "```")
		if i := strings.Index(body, "\n"); i >= 0 {
			body = body[i+1:]
		} else {
			body = ""
		}
		if strings.TrimSpace(body) != "" {
			fences = append(fences, body)
		}
	}
	var out []string
	code := len(fences) > 0
	for _, p := range parts {
		r := []rune(p.Text)
		start, end := max(0, min(p.Start, len(r))), max(0, min(p.End, len(r)))
		words := unautospace(string(r[start:end]))
		if strings.TrimSpace(words) == "" {
			continue
		}
		whole := strings.TrimSpace(unautospace(p.Text))
		in := false
		for _, f := range fences {
			if whole != "" && strings.Contains(f, whole) {
				in = true
				break
			}
		}
		code = code && in
		out = append(out, words)
	}
	if len(out) == 0 {
		return "", false
	}
	part, _ := protocol.ClipPart(strings.Join(out, "\n"), protocol.QuoteMax, code)
	return part, code
}

// quoteSelection quotes what is selected in one message into the composer.
func (a *App) quoteSelection(c *ui.Context, r *replyTo, parts []ui.SelectedText, md string) {
	part, code := selectionPart(parts, md)
	if r == nil || part == "" {
		return
	}
	a.AddQuote(c, quoteDraft{seq: r.seq, findID: r.findID, part: part, from: r.from, code: code})
}

// AddQuote puts one part in the composer, its note open; past QuotesMax it
// is left and the composer says so.
func (a *App) AddQuote(c *ui.Context, q quoteDraft) bool {
	if len(a.qs.list) >= protocol.QuotesMax {
		if c != nil {
			c.Toast(a.L.T("quote.max"))
		}
		return false
	}
	a.qs.next++
	q.id = fmt.Sprintf("q%d-%d", a.Now().UnixMilli(), a.qs.next)
	a.qs.list = append(a.qs.list, q)
	a.qs.open, a.qs.focus = q.id, true
	return true
}

// removeQuote drops one quote (its ×), or all of them (i < 0: Clear).
func (a *App) removeQuote(i int) {
	if i < 0 || i >= len(a.qs.list) {
		a.qs.list, a.qs.open = nil, ""
		return
	}
	if a.qs.list[i].id == a.qs.open {
		a.qs.open = ""
	}
	a.qs.list = append(a.qs.list[:i:i], a.qs.list[i+1:]...)
}

// openQuote is the place of the quote whose note is open, or -1.
func (a *App) openQuote() int {
	if a.qs.open == "" {
		return -1
	}
	for i := range a.qs.list {
		if a.qs.list[i].id == a.qs.open {
			return i
		}
	}
	return -1
}

// takeQuotes empties the composer's quotes into the message being sent.
func (a *App) takeQuotes() []quoteDraft {
	qs := a.qs.list
	a.qs.list, a.qs.open = nil, ""
	return qs
}

// quoteLabelOf is a chip's label in this app's language.
func (a *App) quoteLabelOf(s string) string { return protocol.QuoteLabel(s, string(a.L.Lang)) }

// composerQuotes is the quotes in the conversation's composer, under a
// reply's imprint: the numbered chips, then the open one's note.
func (a *App) composerQuotes(c *ui.Context) {
	t := a.T
	qs := a.qs.list
	if len(qs) == 0 {
		return
	}
	items := make([]chipItem, len(qs))
	for i, q := range qs {
		items[i] = chipItem{label: a.quoteLabelOf(q.part), note: strings.TrimSpace(q.note), tip: q.part, mono: q.code}
	}
	open := a.openQuote()
	col := ui.Column(c.Key("quotes")).Gap(t.S2).Padding(t.S2, 0, 0, 0).MinWidth(0)
	col.Children(func() {
		var clear func()
		if len(qs) > 1 {
			clear = func() { a.removeQuote(-1) }
		}
		a.pointChips(c, chipStrip{key: "quote-chips", items: items, words: quoteChipWords, open: open, ground: t.Surface,
			remove: func(i int) { a.removeQuote(i) },
			clear:  clear,
			opened: func(i int) {
				if a.qs.open == qs[i].id {
					a.qs.open = ""
					return
				}
				a.qs.open, a.qs.focus = qs[i].id, true
			},
		})
		// The strip's ×, Clear and labels act as they are clicked, inside this
		// frame: the list may be shorter now, or another note open (#375). The
		// note goes by the open quote's id again, never by the place read above.
		if open = a.openQuote(); open < 0 {
			return
		}
		q := &a.qs.list[open]
		row := ui.Row(c.Key("quote-note:" + q.id)).Gap(t.S2).AlignItems(ui.Center).MinWidth(0)
		if !c.Preferences().ReduceMotion {
			in := ui.Local(row, "in", func() bool { return false })
			p := ui.Pose{}
			if !*in {
				p, *in = ui.Pose{Y: -4, Fade: 1}, true
				c.Invalidate()
			}
			row.AnimatePose(p, t.Snappy)
		}
		row.Children(func() {
			a.pointBead(c, "quote-note-n", open+1)
			done := func() { a.qs.open = "" }
			f := a.lineFieldW(c, "quote-note", a.L.T("quote.note.place"), &q.note, a.L.T("quote.note.place"), false, 0, done).MaxLength(protocol.QuoteNoteMax)
			f.OnTextKey(func(k ui.TextKey) bool {
				switch {
				case k.Key == ui.KeyEnter && k.Mods == ui.Cmd:
					// Keep the note and send: the composer's words go with the quotes.
					q.note = k.Text()
					a.qs.open = ""
					if a.SendMessage(a.draft) {
						a.draft = ""
					}
					return true
				case k.Key == ui.KeyEscape && k.Mods == 0:
					a.qs.open = "" // the chip stays
					return true
				}
				return false
			})
			if a.qs.focus {
				// The note takes the keyboard (asked again until it has it: the
				// menu that chose 引用 gives the focus back as it closes).
				if f.Focused() {
					a.qs.focus = false
				} else {
					f.Focus()
					c.Invalidate()
				}
			}
		})
	})
}

// userWords is the person's words inside a bubble that holds more (its
// quotes): selectable, with their own menu, the references as chips.
func (a *App) userWords(c *ui.Context, b ui.Element, rt *replyTo, text string, refs []protocol.Ref) {
	t := a.T
	if strings.TrimSpace(text) == "" {
		a.replyMenu(c, b, rt, text)
		return
	}
	if len(refs) > 0 {
		a.wordsWithRefs(c, "w", text, refs, t.OnUserBubble, t.Bubble)
		a.replyMenu(c, b, rt, text)
		return
	}
	w := uiText(c, autospace(text)).Selectable().CopyData(autospaceCopy).SelectionColor(t.Highlight).FontSize(t.Bubble).LineHeight(leadingFor(text, 1.5)).TextColor(t.OnUserBubble)
	a.replyMenu(c, w, rt, text)
}

// sentQuotes is a sent message's quotes, under its words: the same chips
// without ×; a click brings the message each came from back into view.
func (a *App) sentQuotes(c *ui.Context, key string, quotes []protocol.QuoteRef) {
	if len(quotes) == 0 {
		return
	}
	items := make([]chipItem, len(quotes))
	for i, q := range quotes {
		items[i] = chipItem{label: a.quoteLabelOf(q.Quote), note: q.Note, tip: q.Quote, mono: q.Code}
	}
	a.pointChips(c, chipStrip{key: key, items: items, words: quoteChipWords, open: -1, sent: true,
		opened: func(i int) { a.jumpTo(c, quotes[i].Seq, quotes[i].FindID) },
	})
}
