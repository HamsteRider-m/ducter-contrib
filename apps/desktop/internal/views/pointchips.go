package views

import (
	"fmt"

	"github.com/egoist/mygo/ui"
)

// D704, D706 (#294) and D737 (#307): numbered chips in a composer, one shared
// control (design/ui.md "Shared controls", the web's PointChips in
// point-chips.tsx). Each chip is its number bead in the accent, what it
// points at (a pin's name, or a quote in the language's own marks, a code
// quote in mono), the person's note in muted ink, and × to drop it; 清空 /
// Clear (the shared text button) beside them. A chip whose label opens
// something (a quote's note; a sent quote's message) has the label as the
// button and stands pressed in while open. Read-only in a sent bubble.

// chipItem is one numbered chip: its label, its note, its whole words (the
// tooltip and what a screen reader says), and whether it is code.
type chipItem struct {
	label, note, tip string
	mono             bool
}

// chipWords are the keys a strip speaks: the list's name, the ×, Clear and
// what Clear does.
type chipWords struct{ list, remove, clear, clearAbout string }

// pinChipWords are Point's; quoteChipWords are 引用's.
var (
	pinChipWords   = chipWords{list: "app.point.chips", remove: "app.point.remove", clear: "app.point.clear", clearAbout: "app.point.clear.about"}
	quoteChipWords = chipWords{list: "quote.chips", remove: "quote.remove", clear: "quote.clear", clearAbout: "quote.clear.about"}
)

// chipStrip is one row of numbered chips and what each may do.
type chipStrip struct {
	key   string
	items []chipItem
	words chipWords
	// sent: in the person's sent bubble (its ink, no ×, no Clear).
	sent bool
	// open is the chip whose label is open (pressed in); -1 none.
	open int
	// remove drops chip i (nil: no ×); clear drops them all (nil: no Clear);
	// opened is a click on chip i's label (nil: the label is words only).
	remove func(i int)
	clear  func()
	opened func(i int)
	// ground is what the strip stands on (Clear's ground).
	ground ui.Color
}

// pointBead is a chip's number: the saturated accent with the on-accent ink,
// the same as the web's .point-n (not a needs-you count, which has its own
// pale pebble).
func (a *App) pointBead(c *ui.Context, key string, n int) {
	t := a.T
	ui.Box(c.Key(key)).MinWidth(18).Height(18).Padding(0, 5).Radius(999).Background(t.NeedsYou.Dot).
		AlignItems(ui.Center).Justify(ui.Center).Shrink(0).AccessHidden(true).Children(func() {
		uiText(c, itoa(int64(n))).FontSize(11).FontWeight(800).TextColor(t.OnAccent)
	})
}

// pointChips draws a strip of numbered chips; it wraps, and every chip is
// one line, its label and note cut to fit.
func (a *App) pointChips(c *ui.Context, s chipStrip) {
	t := a.T
	if len(s.items) == 0 {
		return
	}
	ink, noteInk := t.Ink, t.InkMuted
	if s.sent {
		ink, noteInk = t.OnUserBubble, t.OnUserBubble.Alpha(0.85)
	}
	ui.Row(c.Key(s.key)).Wrap().Gap(6).Shrink(0).AlignItems(ui.Center).MinWidth(0).Role(ui.RoleList).Label(a.L.T(s.words.list)).Children(func() {
		for i := range s.items {
			i := i
			it := s.items[i]
			ground := ink.Alpha(0.13)
			if s.sent {
				ground = ink.Alpha(0.14)
			}
			right := float32(2)
			if s.remove == nil {
				right = 10
			}
			chip := ui.Row(c.Key(fmt.Sprintf("p%d", i))).Gap(6).Padding(2, right, 2, 2).Radius(999).AlignItems(ui.Center).Shrink(1).MinWidth(0).Role(ui.RoleListItem)
			chip.Children(func() {
				a.pointBead(c, fmt.Sprintf("n%d", i), i+1)
				if s.opened == nil {
					ui.Row(c.Key("w")).Gap(6).AlignItems(ui.Center).Shrink(1).MinWidth(0).Tooltip(it.tip).Children(func() {
						a.chipLabel(c, it, ink, noteInk)
					})
				} else {
					// The label is the button: its note opens, or the message it came from comes back.
					lb := ui.Row(c.Key("w")).Gap(6).AlignItems(ui.Center).Shrink(1).MinWidth(0).Radius(999).
						Role(ui.RoleButton).Focusable().Cursor(ui.CursorPointer).Label(it.tip).Tooltip(it.tip).AccessSelected(s.open == i)
					lb.Children(func() { a.chipLabel(c, it, ink, noteInk) })
					if lb.Hovered() || lb.FocusVisible() {
						ground = ink.Alpha(0.20)
					}
					if lb.Clicked() {
						s.opened(i)
					}
				}
				if s.remove != nil && a.iconButtonTip(c, fmt.Sprintf("px%d", i), a.L.T(s.words.remove), a.L.T(s.words.remove), 22, btnText, drawCrossSmall) {
					s.remove(i)
				}
			})
			if s.open == i {
				ground = t.Accent.Alpha(0.18) // the open one stands pressed in
			}
			chip.Background(ground)
		}
		if s.clear != nil && !s.sent {
			// Clear the whole strip: the shared text button, beside the chips (the web's point-clear).
			if a.buttonFor(c, a.L.T(s.words.clear), a.L.T(s.words.clearAbout), btnText, t.ControlSM, s.ground) {
				s.clear()
			}
		}
	})
}

// chipLabel is a chip's words: its label (mono for code), then its note.
func (a *App) chipLabel(c *ui.Context, it chipItem, ink, noteInk ui.Color) {
	t := a.T
	words := keepWords(autospace(it.label))
	if it.mono {
		words = it.label // code keeps its own spacing
	}
	l := uiText(c, words).FontSize(t.SM).FontWeight(650).TextColor(ink).SingleLine().Shrink(1).MinWidth(0).MaxWidth(240)
	if it.mono {
		l.Font(t.Mono).FontSize(t.XS)
	}
	if it.note != "" {
		uiText(c, keepWords(autospace(it.note))).FontSize(t.XS).FontWeight(600).TextColor(noteInk).SingleLine().Shrink(1).MinWidth(0).MaxWidth(220)
	}
}
