package views

import (
	"fmt"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// D511: 照看 / Looking after (design/standing-work.md §6), as the web's
// keep.tsx. A Keep on On hand is one sheet under 看守中: its mark, its
// title, its facts each its own element (D291), its last change, when it
// wakes next at the right, and the tasks at work on it set in under it. What
// waits for the person stands in 等你 once; the sheet says how many. A tap
// opens the Keep's own page in the board's place (never Settings): its life,
// 你说的, 等你, 手上的, 每一轮 (silent rounds folded), a talk box, and 怎么做
// with 暂停 and 停下.

// keepTwoColMin is the board width under which a Keep's rules go under its
// body (the board beside the rail in a window just under 1000 wide).
const keepTwoColMin = 600

// keepState is the Keep whose page is open ("" the list) and the page's own
// state.
type keepState struct {
	open    string
	stop    bool
	said    string
	askedAt time.Time
	sig     string
	// D519: the talk box's words in flight (their clientId and when), the
	// Keep last told, and the round whose 看细节 is open.
	sending string
	sentAt  time.Time
	told    string
	round   string
	release string          // D602: the held item whose 不用跟了 asks in place (its PR, else its task)
	quiet   map[string]bool // D550: the quiet runs opened by a click
	// D620: the doorbell's URL once the home has revealed it (never in the sheet), and the
	// action in flight while the row waits.
	bellURL     string
	bellSending string
	// D533: a rule or the person's words being changed in place.
	edit  keepEdit
	sideW float32 // D533: the rules column's width this frame
	focus bool    // the talk box takes the focus once
}

// openKeep opens a Keep's page in On hand's place and asks the home for it.
func (a *App) openKeep(id string) {
	a.oh.keep = keepState{open: id, askedAt: time.Now()}
	// D620: a URL the home showed once is not shown again when the page is opened anew; the
	// fresh keep_result carries one only if the home still had a reveal for it.
	if p := a.S.KeepPages[id]; p != nil && p.Bell != nil {
		p.Bell.URL = ""
	}
	// D533: answers to edits made before this page opened are not this page's.
	a.oh.keep.edit.seen, a.oh.keep.edit.seenProp = a.S.KeepChanged[id], a.S.KeepProposals[id]
	a.send(protocol.KeepReq{T: "keep", ID: id})
	a.Route = RouteOnHand
}

// openKeepEdit opens a Keep's page with one rule's editor already open (D650:
// the stall ask's 改结束条件 / Change the end goes straight to Until).
func (a *App) openKeepEdit(id, field string) {
	a.openKeep(id)
	a.oh.keep.edit.open = field
}

func (a *App) closeKeep() { a.oh.keep = keepState{} }

// keepOfTask is the Keep whose own work a task is (a Keep in rounds: its
// rounds' task), so a row of it opens the Keep's page (D542); a Keep's item
// (one PR it babysits) is a task of its own.
func (a *App) keepOfTask(id string) string {
	if a.S.OnHand == nil {
		return ""
	}
	for _, k := range a.S.OnHand.Keeps {
		if k.Run == "perItem" {
			continue
		}
		for _, x := range k.TaskIDs {
			if x == id {
				return k.ID
			}
		}
	}
	return ""
}

// keepMark is the mark (§8): a lantern, lit while on, dim when paused, out
// with a tick when done, out when stopped. A flat placeholder until the clay
// art is rated: the one place a Keep's mark is drawn, so the art (or the
// track) takes its place here alone.
func (a *App) keepMark(c *ui.Context, key, life string, size float32) {
	t := a.T
	out := life == "done" || life == "stopped"
	glow := float32(0)
	switch life {
	case "on":
		glow = 1
	case "paused":
		glow = 0.32
	}
	ui.Box(c.Key("kmark:"+key)).Size(size, size).Shrink(0).AccessHidden(true).Draw(func(p *ui.Painter, r ui.Rect) {
		s := size / 40
		x := func(v float32) float32 { return r.X + v*s }
		y := func(v float32) float32 { return r.Y + v*s }
		var h ui.Path
		h.MoveTo(x(15), y(7.5)).CubeTo(x(15), y(4.7), x(17.2), y(2.5), x(20), y(2.5)).CubeTo(x(22.8), y(2.5), x(25), y(4.7), x(25), y(7.5))
		p.StrokePath(&h, 2*s, t.InkMuted)
		var cp ui.Path
		cp.MoveTo(x(12.5), y(12)).LineTo(x(27.5), y(12)).LineTo(x(25.5), y(8)).LineTo(x(14.5), y(8)).Close()
		p.FillPath(&cp, t.InkSoft)
		body := ui.Rect{X: x(11), Y: y(12), W: 18 * s, H: 21 * s}
		fill := t.Waiting.Surface
		if out {
			fill = t.SurfaceSunken
		}
		p.Fill(body, fill, 5*s)
		p.Stroke(body, t.InkSoft, 5*s, 2*s)
		if glow > 0 {
			p.FillPath(oval(x(20), y(23), 8*s, 8*s), t.Waiting.Dot.Alpha(glow*0.55))
		}
		var fl ui.Path
		fl.MoveTo(x(17.5), y(25.5)).CubeTo(x(17.5), y(22.5), x(20), y(21.5), x(20), y(18.5)).CubeTo(x(21.6), y(20.5), x(22.5), y(22.1), x(22.5), y(24.5)).
			CubeTo(x(22.5), y(26), x(21.4), y(27), x(20), y(27)).CubeTo(x(18.6), y(27), x(17.5), y(26.6), x(17.5), y(25.5)).Close()
		switch {
		case out:
			p.FillPath(&fl, t.Faint.Alpha(0.5))
		case glow > 0:
			p.FillPath(&fl, t.Accent.Alpha(glow))
		}
		p.Fill(ui.Rect{X: x(10), Y: y(31.5), W: 20 * s, H: 3 * s}, t.InkSoft, 1.5*s)
		if life == "done" {
			p.FillPath(oval(x(31), y(31), 7*s, 7*s), t.Done.Dot)
			var tk ui.Path
			tk.MoveTo(x(27.8), y(31.2)).LineTo(x(30), y(33.3)).LineTo(x(34), y(29))
			p.StrokePath(&tk, 2*s, t.Done.Ink)
		}
	})
}

type keepFact struct {
	text  string
	needs bool
}

// keepFactParts keeps two facts apart whether the source joined them with a dot
// or a comma (D291): the clock and its zone are two elements, never one line.
func keepFactParts(s string) []string {
	var out []string
	for _, p := range strings.Split(strings.ReplaceAll(s, ", ", " \u00b7 "), " \u00b7 ") {
		if t := strings.TrimSpace(p); t != "" {
			out = append(out, t)
		}
	}
	return out
}

// keepFacts are a Keep's facts, each its own element: what it holds, what
// waits, its rhythm, a short goal.
func (a *App) keepFacts(k *protocol.KeepSheet) []keepFact {
	var out []keepFact
	work := 0
	allPR := len(k.Items) > 0
	for _, x := range k.Items {
		if x.At != "you" && x.At != "ready" {
			work++
		}
		if x.PR == "" {
			allPR = false
		}
	}
	switch {
	case k.Run == "perItem" && len(k.Items) > 0 && allPR:
		out = append(out, keepFact{text: a.L.T("keep.holds.pr", len(k.Items))})
	case k.Run == "perItem" && len(k.Items) > 0:
		out = append(out, keepFact{text: a.L.T("keep.holds", len(k.Items))})
	case k.Run == "fresh" && work > 1:
		out = append(out, keepFact{text: a.L.T("keep.holds", work)})
	}
	if k.Asks > 0 {
		out = append(out, keepFact{text: a.L.T("keep.asks", k.Asks), needs: true})
	}
	if k.EveryMs > 0 {
		out = append(out, keepFact{text: a.L.T("keep.every", a.rhythm(time.Duration(k.EveryMs)*time.Millisecond))})
	} else if k.Cadence != "" {
		// D650 (D291): the clock and the zone are two facts, never one dot-joined line.
		for _, part := range keepFactParts(k.Cadence) {
			out = append(out, keepFact{text: part})
		}
	}
	if k.Reviews != nil && k.Reviews.Waiting > 0 {
		out = append(out, keepFact{text: a.L.T("keep.reviews", k.Reviews.Waiting)})
	}
	return out
}

// keepEndWords is a Keep's end as its head says it (D650): a testable sentence
// or that their words gave none. Never a rule, never an older round's words.
func (a *App) keepEndWords(k *protocol.KeepSheet) string {
	if k.End != nil && k.End.Sentence != "" {
		return k.End.Sentence
	}
	if k.NoEnd {
		return a.L.T("keep.end.none")
	}
	return ""
}

// keepAge is how long it has run, in the person's words ("40 分钟" / "40 min").
func (a *App) keepAge(since string) string {
	d := a.Now().Sub(store.ParseTime(since))
	if d < 0 {
		d = 0
	}
	switch {
	case d >= 36*time.Hour:
		return a.L.T("keep.age.day", int(d.Hours()/24+0.5))
	case d >= time.Hour:
		return a.L.T("keep.age.hour", int(d.Hours()))
	}
	return a.L.T("keep.age.min", int(d.Minutes()))
}

// keepTally is the head's three facts (D650): when it ends, how many rounds,
// how long it has run; each its own element, never a " · " join.
func (a *App) keepTally(k *protocol.KeepSheet) []string {
	var out []string
	if s := a.keepEndWords(k); s != "" {
		out = append(out, s)
	}
	if k.RoundsRun > 0 {
		out = append(out, a.L.T("keep.rounds.n", k.RoundsRun))
	}
	if s := a.keepAge(k.Since); s != "" {
		out = append(out, a.L.T("keep.age", s))
	}
	return out
}

// keepLine is how it keeps time when it doesn't; else its last change (a
// Keep with an address says its items instead).
func (a *App) keepLine(k *protocol.KeepSheet) string {
	if k.Health != nil {
		return strings.Join(a.ongoingHealthLine(k.Health), "")
	}
	if k.PausedWhy != "" {
		return k.PausedWhy
	}
	if k.Run == "perItem" || k.Line == nil {
		return ""
	}
	return a.L.T("keep.line", i18n.Clock(store.ParseTime(k.Line.At)), k.Line.Text)
}

// keepBeat is a Keep at its right edge: when it wakes next, or why it doesn't.
func (a *App) keepBeat(k *protocol.KeepSheet) string {
	switch {
	case k.Life == "done" || k.Life == "stopped":
		return a.L.T("keep.life." + k.Life)
	case k.Life == "paused" && k.PausedUntil != "":
		return a.L.T("keep.beat.pausedUntil", a.soon(store.ParseTime(k.PausedUntil)))
	case k.Life == "paused":
		return a.L.T("keep.beat.paused")
	case k.Running:
		return a.L.T("keep.beat.running")
	case k.NextAt != "":
		return a.L.T("keep.beat.next", a.soon(store.ParseTime(k.NextAt)))
	}
	for _, w := range k.Wakes {
		if w.Kind == "arrives" {
			return a.L.T("keep.beat.arrives")
		}
	}
	return ""
}

// keepHidden are the tasks On hand stands under their Keep (never in 在做 or
// 在等); one that waits for the person stays in 等你, its row naming the Keep.
func (a *App) keepHidden() map[string]bool {
	out := map[string]bool{}
	if a.S.OnHand == nil {
		return out
	}
	for _, k := range a.S.OnHand.Keeps {
		for _, id := range k.TaskIDs {
			task := a.S.Task(id)
			if task != nil && a.waitsForYou(task) {
				continue
			}
			out[id] = true
		}
	}
	return out
}

// waitsForYou is a task that stands in 等你: it asks, it failed, its wait
// stopped, or its PR can merge (the merge is the person's, D508).
func (a *App) waitsForYou(task *store.Task) bool {
	att := task.Attention()
	if att == protocol.NeedsYou {
		return true
	}
	// D517: a stop, a failure or a PR to merge, until the person has looked at it.
	if _, _, mending := mendingOf(task); mending || a.looked(task) {
		return false
	}
	if att == protocol.Failed || a.stoppedWait(task) {
		return true
	}
	if pr, _, stands := prRow(task); pr != nil && stands == "needs" {
		return true
	}
	return false
}

// keepSheet is one Keep under 看守中: its head opens its page; its tasks at
// work nest under it (up to three).
func (a *App) keepSheet(c *ui.Context, k *protocol.KeepSheet, w float32) {
	t := a.T
	stacked := w < 560
	ui.Column(c.Key("keep:"+k.ID)).Width(w).Radius(16).Background(t.Surface).Clip().
		Shadow(0, 2, 0, 0, t.Line).Shadow(0, 6, 14, -10, t.Ink.Alpha(0.16)).Margin(2, 0, 6, 0).Children(func() {
		facts := a.keepFacts(k)
		beat := a.keepBeat(k)
		line := a.keepLine(k)
		// D677 (research/249): the task card's one row grid: the mark in the same 32 column on the
		// title's first line, the title, then the reason, then the quiet facts; the time on the
		// title's line.
		lineH := t.MD * 1.4
		row := ui.Row(c.Key("head")).Width(w).Gap(14).Padding(12, 12, 12, 16).MinHeight(60).AlignItems(ui.Start).
			Cursor(ui.CursorPointer).Role(ui.RoleLink).Label(a.L.T("keep.open", k.Title)).Focusable()
		a.rowHover(c, row, groundNeutral(), false) // D529
		row.Children(func() {
			ui.Box(c.Key("markline")).Height(lineH).AlignItems(ui.Center).Justify(ui.Center).Shrink(0).Children(func() { a.keepMark(c, k.ID, k.Life, 32) })
			ui.Column(c.Key("tx")).Gap(3).Grow(1).Shrink(1).MinWidth(0).Children(func() {
				ink := t.Ink
				if k.Life == "paused" {
					ink = t.InkMuted
				}
				ui.Row(c.Key("l1")).Gap(t.S2).AlignItems(ui.Start).MinWidth(0).Children(func() {
					if a.manyPartners() {
						ui.Box(c.Key("face")).Height(lineH).AlignItems(ui.Center).Shrink(0).Children(func() { a.partnerMark(c, "keep-"+k.ID, k.Persona) }) // D546: whose Keep, as a task row says whose task
					}
					uiText(c.Key("title"), noOrphan(k.Title)).FontSize(t.MD).FontWeight(600).LineHeight(1.4).TextColor(ink).MaxLines(2).Grow(1).Shrink(1).MinWidth(0)
				})
				if line != "" {
					ink := t.InkSoft
					if k.Health != nil {
						ink = t.NeedsYou.Ink
					}
					uiText(c.Key("line"), keepWords(autospace(line))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(ink).MaxLines(2)
				}
				if len(facts) > 0 {
					ui.Row(c.Key("facts")).Gap(t.S3).Wrap().Children(func() {
						for i, f := range facts {
							e := uiText(c.Key(fmt.Sprint("f", i)), f.text).FontSize(t.SM).LineHeight(1.45).TextColor(t.InkMuted)
							if f.needs {
								e.TextColor(t.NeedsYou.Ink).FontWeight(600)
							}
						}
					})
				}
				if tally := a.keepTally(k); len(tally) > 0 {
					ui.Row(c.Key("tally")).Gap(t.S3).Wrap().Children(func() {
						for i, x := range tally {
							ink := t.InkMuted
							if i == 0 && k.End != nil {
								ink = t.InkSoft // the end reads as a fact about it, not as another label
							}
							uiText(c.Key(fmt.Sprint("t", i)), x).FontSize(t.SM).LineHeight(1.45).TextColor(ink)
						}
					})
				}
				if stacked && beat != "" {
					uiText(c.Key("beat"), beat).FontSize(t.SM).TextColor(t.InkMuted)
				}
			})
			if !stacked && beat != "" {
				ui.Box(c.Key("beatline")).Height(lineH).AlignItems(ui.Center).Shrink(0).Children(func() {
					uiText(c.Key("beat"), beat).FontSize(t.SM).TextColor(t.InkMuted).SingleLine().Shrink(0)
				})
			}
		})
		if row.Clicked() {
			a.openKeep(k.ID)
		}
		if k.Run != "perItem" {
			return
		}
		var nested []protocol.KeepItem
		for _, x := range k.Items {
			if x.At != "you" && x.At != "ready" {
				nested = append(nested, x)
			}
		}
		if len(nested) == 0 {
			return
		}
		ui.Column(c.Key("held")).Width(w).Padding(0, 16, 8, 62).Children(func() {
			for i, x := range nested {
				if i == 3 {
					ui.Row(c.Key("more")).Padding(4, 0).Children(func() {
						if a.quietButton(c, "more", a.L.T("keep.more", len(nested)-3), k.Title, false, 1) {
							a.openKeep(k.ID)
						}
					})
					break
				}
				x := x
				h := ui.Row(c.Key("h:"+x.TaskID)).Gap(10).Padding(8, 0).BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft).AlignItems(ui.Center).
					Cursor(ui.CursorPointer).Role(ui.RoleLink).Label(x.Title).Focusable()
				h.Children(func() {
					a.keepDot(c, x.At, 8)
					ui.Row(c.Key("n")).Gap(6).Grow(1).Shrink(1).MinWidth(0).Children(func() {
						if n := keepPRNum(x.PR); n != "" && !strings.Contains(x.Title, n) {
							uiText(c.Key("pr"), n).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).SingleLine().Shrink(0)
						}
						uiText(c.Key("t"), x.Title).FontSize(t.SM).TextColor(t.InkSoft).SingleLine().Shrink(1)
					})
					text, ink := a.keepItemWords(x)
					uiText(c.Key("s"), text).FontSize(t.SM).TextColor(ink).SingleLine().Shrink(0)
					a.keepItemMore(c, k.ID, x)
				})
				// D602: a right click says the same as its ⋯.
				a.contextMenu(c, h, func(m *ui.Menu) { a.keepItemItems(m, k.ID, x) })
				if h.Clicked() {
					a.OpenTask(x.TaskID)
				}
			}
		})
	})
}

func keepPRNum(pr string) string {
	if i := strings.LastIndex(pr, "#"); i >= 0 {
		return pr[i:]
	}
	return ""
}

func (a *App) keepDot(c *ui.Context, at string, size float32) {
	t := a.T
	col := t.Line2
	switch at {
	case "work":
		col = t.Working.Dot
	case "you":
		col = t.NeedsYou.Dot
	case "ready":
		col = t.Done.Dot
	}
	ui.Box(c.Key("dot")).Size(size, size).Radius(size / 2).Background(col).Shrink(0).AccessHidden(true)
}

// keepItemWords is where an item stands, in words, and its ink.
func (a *App) keepItemWords(x protocol.KeepItem) (string, ui.Color) {
	t := a.T
	switch {
	case x.At == "ready":
		return a.L.T("keep.item.ready"), t.Done.Ink
	case x.At == "you" && x.Yours != "":
		return x.Yours, t.NeedsYou.Ink
	case x.At == "you":
		return a.L.T("keep.item.you"), t.NeedsYou.Ink
	case x.Said != nil:
		return a.prPhaseWords(*x.Said, ""), t.Working.Ink
	case x.At == "work":
		return a.L.T("keep.item.work"), t.Working.Ink
	}
	return a.L.T("keep.item.rest"), t.InkMuted
}

// keepsSection is 看守中 / Looking after on On hand.
func (a *App) keepsSection(c *ui.Context, ks []protocol.KeepSheet) {
	w := a.oh.listW
	if w <= 0 {
		w = onHandMeasure
	}
	a.listSection(c, "keeps", a.L.T("keep.section"), len(ks), func() {
		for i := range ks {
			a.keepSheet(c, &ks[i], w)
		}
	})
}

// keepRailW is the rail beside an opened Keep: two lines of a title at the
// small type beside its mark.
const keepRailW = 264

// keepRailCols is a title in the rail: two lines at its width (Han count
// two), cut at a word's end past them.
const keepRailCols = 38

// keepRail lists the other Keeps beside an opened one (the rail beside an
// opened task, D244), from railFrom: each its mark, its title in two lines
// cut at a word's end, and one line; every row the same height, the open one
// raised as the knob (D270).
func (a *App) keepRail(c *ui.Context) {
	t := a.T
	ui.Column(c.Key("keep-rail")).Width(keepRailW).Shrink(0).Gap(2).Padding(t.S5, t.S3, t.S5, t.S5).Children(func() {
		// D535: the way back is the header's breadcrumb (对话 / 任务 / the
		// Keep), never a link here: the column is one list under its head.
		a.secHead(c, "rail", a.L.T("keep.section"))
		if a.S.OnHand == nil {
			return
		}
		for i := range a.S.OnHand.Keeps {
			k := &a.S.OnHand.Keeps[i]
			on := k.ID == a.oh.keep.open
			r := ui.Row(c.Key("k:"+k.ID)).Gap(10).Padding(10, 12).MinHeight(72).Radius(t.RadiusMD).AlignItems(ui.Center).
				Cursor(ui.CursorPointer).Role(ui.RoleLink).Label(k.Title).Focusable()
			switch {
			case on:
				a.knob(r)
			case r.Hovered():
				r.Background(t.Ink.Alpha(0.04))
			}
			r.Children(func() {
				a.keepMark(c, k.ID, k.Life, 32)
				ui.Column(c.Key("tx")).Gap(1).Grow(1).Shrink(1).MinWidth(0).Children(func() {
					uiText(c.Key("t"), noOrphan(sayWords(k.Title, keepRailCols))).FontSize(t.SM).FontWeight(600).TextColor(t.Ink).LineHeight(1.35).MaxLines(2)
					sub, ink := a.keepBeat(k), t.InkMuted
					if k.Asks > 0 {
						sub, ink = a.L.T("keep.asks", k.Asks), t.NeedsYou.Ink
					}
					uiText(c.Key("l"), sub).FontSize(t.XS).TextColor(ink).SingleLine()
				})
			})
			if r.Clicked() {
				a.openKeep(k.ID)
			}
		}
	})
}

func (a *App) keepSheetByID(id string) *protocol.KeepSheet {
	if a.S.OnHand == nil {
		return nil
	}
	for i := range a.S.OnHand.Keeps {
		if a.S.OnHand.Keeps[i].ID == id {
			return &a.S.OnHand.Keeps[i]
		}
	}
	return nil
}

// keepPage is a Keep's own page, in the board's place: a reading column and,
// from 1120, a side column of 320.
func (a *App) keepPage(c *ui.Context, w float32) {
	t := a.T
	ks := &a.oh.keep
	sheet := a.keepSheetByID(ks.open)
	k := a.S.KeepPages[ks.open]
	// The page follows On hand: asked again when its sheet changed.
	sig := ks.open
	if sheet != nil {
		line := ""
		if sheet.Line != nil {
			line = sheet.Line.At + sheet.Line.Text
		}
		sig = fmt.Sprintf("%s|%d|%d|%s|%s|%d|%s", ks.open, len(sheet.Items), sheet.Asks, sheet.Life, line, sheet.Lines, sheet.NextAt)
	}
	if sig != ks.sig || (k == nil && time.Since(ks.askedAt) > 1500*time.Millisecond) {
		ks.sig, ks.askedAt = sig, time.Now()
		a.send(protocol.KeepReq{T: "keep", ID: ks.open})
	}
	a.keepEditSync(ks.open)
	if k == nil {
		msg := a.L.T("keep.loading")
		if sheet == nil {
			msg = a.L.T("keep.gone")
		}
		uiText(c.Key("keep-loading"), msg).FontSize(t.MD).TextColor(t.InkMuted).Margin(t.S6, 0)
		return
	}
	// D620: a URL the home revealed to this page (a partner turned it on, or the page was
	// asked for again); it is shown once, in the doorbell row.
	if k.Bell != nil && k.Bell.URL != "" {
		ks.bellURL = a.bellURL(k.Bell.URL)
	}
	// D533: two columns hold down to the 1000-wide window (the rules card narrows to 256); only
	// below that the rules go under the body. 1150 is the common laptop window.
	wide := w >= keepTwoColMin
	mainW, sideW := w, min(w, 320)
	if wide {
		sideW = max(256, min(320, w*0.34))
		mainW = w - sideW - t.S6
	}
	a.oh.keep.sideW = sideW
	body := func() {
		ui.Column(c.Key("keep-main")).Width(mainW).Shrink(1).MinWidth(0).Gap(4).Children(func() { a.keepMain(c, k, mainW) })
		ui.Column(c.Key("keep-side")).Width(sideW).Shrink(0).Gap(4).Children(func() {
			a.keepH2(c, "how", a.L.T("keep.how"))
			a.keepRules(c, k)
		})
	}
	if !wide {
		// D535: narrow, the way back is the header's breadcrumb too.
		ui.Column(c.Key("keep-page")).Width(w).Gap(4).Children(body)
		return
	}
	ui.Row(c.Key("keep-page")).Width(w).Gap(t.S6).AlignItems(ui.Start).Children(body)
}

func (a *App) keepH2(c *ui.Context, key, s string) { a.secHead(c, key, s) }

func (a *App) keepCard(c *ui.Context, key string, w float32, body func()) {
	t := a.T
	ui.Column(c.Key("kcard:"+key)).Width(w).Radius(16).Background(t.Surface).Clip().
		Shadow(0, 2, 0, 0, t.Line).Shadow(0, 6, 14, -10, t.Ink.Alpha(0.16)).Children(body)
}

func (a *App) keepMain(c *ui.Context, k *protocol.KeepPage, w float32) {
	t := a.T
	ui.Row(c.Key("ph")).Gap(18).AlignItems(ui.Start).Margin(0, 0, 12, 0).Children(func() {
		a.keepMark(c, "page", k.Life, 64)
		ui.Column(c.Key("tx")).Gap(2).Grow(1).Shrink(1).MinWidth(0).Children(func() {
			uiText(c.Key("kick"), a.L.T("keep.kicker", a.ownerName(k.Persona))).FontSize(t.SM).FontWeight(600).TextColor(t.InkMuted)
			uiText(c.Key("title"), noOrphan(k.Title)).FontSize(t.XXL).FontWeight(800).TextColor(t.Ink).LineHeight(1.2).Margin(2, 0, 8, 0)
			ui.Row(c.Key("life")).Gap(8).Wrap().Children(func() {
				life := tagPlain
				if k.Life == "on" {
					life = tagOn
				}
				a.tag(c, "life", a.L.T("keep.life."+k.Life), life)
				if k.Asks > 0 {
					a.tag(c, "asks", a.L.T("keep.asks", k.Asks), tagNeeds)
				}
				// D650: the head says its end and its rounds beside since.
				if e := a.keepEndWords(&k.KeepSheet); e != "" {
					a.tag(c, "end", e, tagPlain)
				}
				if k.RoundsRun > 0 {
					a.tag(c, "rounds", a.L.T("keep.rounds.n", k.RoundsRun), tagPlain)
				}
				a.tag(c, "since", a.L.T("keep.since", a.when(store.ParseTime(k.Since))), tagPlain)
				if k.Run == "perItem" && k.Week > 0 {
					a.tag(c, "week", a.L.T("keep.week", k.Week), tagPlain)
				}
			})
		})
	})
	a.keepSaid(c, k, w)
	// 在等你: its tasks' questions, answered in place (the same card as in 等你).
	// Its tasks' questions: its items', and its own loop's (D519), each once.
	var asking []*store.Task
	seen := map[string]bool{}
	ids := append([]string{}, k.TaskIDs...)
	for _, x := range k.Items {
		ids = append(ids, x.TaskID)
	}
	for _, id := range ids {
		if task := a.S.Task(id); task != nil && !seen[id] && a.S.PendingDecision(task.ID) != nil {
			seen[id] = true
			asking = append(asking, task)
		}
	}
	if len(asking) > 0 {
		a.keepH2(c, "waiting", a.L.T("keep.waiting"))
		prev := a.oh.listW
		a.oh.listW = w
		// The asks share the board's card gap: S5, the air a card's ledge needs.
		ui.Column(c.Key("keep-asking")).Gap(t.S5).Children(func() {
			for _, task := range asking {
				a.needsCard(c.Key("ask:"+task.ID), task)
			}
		})
		a.oh.listW = prev
	}
	// A Keep in rounds is its one task, never an item: it holds something
	// only when that task keeps a PR open (D519). A helper's page groups its
	// hand-offs by state (D609).
	if k.Run != "same" || len(k.Items) > 0 || k.Handoffs != nil {
		a.keepH2(c, "holding", a.L.T("keep.holding"))
		a.keepHandoffGroups(c, k, w)
	}
	a.keepH2(c, "rounds", a.L.T("keep.rounds"))
	if len(k.Rounds) == 0 {
		uiText(c.Key("rounds-none"), a.L.T("keep.rounds.none")).FontSize(t.SM).TextColor(t.InkMuted).Padding(14, 16).Radius(16).Background(t.SurfaceSunken).Width(w)
	} else {
		a.keepCard(c, "rounds", w, func() { a.keepRounds(c, k, w) })
	}
	if k.Life == "on" || k.Life == "paused" {
		a.keepTalk(c, k, w)
	}
}

// keepActLine is the one-line why under a held row of 手上的事: on the row's body text edge
// (52 from the card's left, its own padding), so a failure or a timeout reads as the row's line,
// never as text outside the card.
func (a *App) keepActLine(c *ui.Context, key string, w float32) {
	if a.actBusy(key) || a.actErr(key) == "" {
		return
	}
	ui.Box(c.Key("actwhybox:"+key)).Width(w).Padding(0, 16, 10, 52).Children(func() { a.actLine(c, key) })
}

func (a *App) keepItemRow(c *ui.Context, x protocol.KeepItem, w float32, first bool) {
	t := a.T
	key := x.TaskID
	if x.PR != "" {
		key = x.PR
	}
	r := ui.Row(c.Key("it:"+key)).Width(w).Gap(12).Padding(14, 16).AlignItems(ui.Start)
	if !first {
		r.BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft)
	}
	r.Children(func() {
		ui.Box(c.Key("dw")).Size(24, 20).Shrink(0).Padding(5, 0, 0, 6).Children(func() { a.keepDot(c, x.At, 12) })
		ui.Column(c.Key("b")).Gap(3).Grow(1).Shrink(1).MinWidth(0).Children(func() {
			ui.Row(c.Key("t")).Gap(6).Wrap().Children(func() {
				if n := keepPRNum(x.PR); n != "" && !strings.Contains(x.Title, n) {
					uiText(c.Key("pr"), n).FontSize(t.MD).FontWeight(700).TextColor(t.Ink)
				}
				uiText(c.Key("title"), noOrphan(x.Title)).FontSize(t.MD).FontWeight(600).TextColor(t.Ink).LineHeight(a.leading(1.4)).Shrink(1)
			})
			text, ink := a.keepItemWords(x)
			uiText(c.Key("st"), keepWords(autospace(text))).FontSize(t.SM).TextColor(ink).LineHeight(a.leading(1.5))
			// D624: the facts a board used to show (CI, draft, a conflict or changes, the head)
			// stand on the row through the same words On hand uses, each its own element.
			fs := []string{}
			if x.Said != nil {
				fs = append(fs, a.prFacts(*x.Said)...)
			}
			// D661: another holder of the same PR (作者… / 复审… / 交给…) is a fact on the
			// row too, never a row of its own.
			if task := a.S.Task(x.TaskID); task != nil && task.Card != nil {
				for _, h := range task.Card.Holders {
					if f := a.holderFact(h); f != "" {
						fs = append(fs, f)
					}
				}
			}
			if len(fs) > 0 {
				ui.Row(c.Key("facts")).Gap(t.S3).Wrap().MinWidth(0).Children(func() {
					for i, f := range fs {
						uiText(c.Key(fmt.Sprint("fact", i)), f).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5)).Shrink(1).MinWidth(0)
					}
				})
			}
		})
		// D715 (tapnow): while the row's tap is in flight its siblings cannot be tapped;
		// the pressed control stands for it, and the outcome (or the timeout) shows under the row.
		if !a.actBusy("release:"+key) && a.oh.keep.release != key {
			ui.Column(c.Key("acts")).Gap(2).Shrink(0).AlignItems(ui.End).Children(func() {
				if a.buttonFor(c, a.L.T("keep.item.task"), x.Title, btnText, t.ControlSM, t.Surface) {
					a.OpenTask(x.TaskID)
				}
				// D602: 不用跟了 / Stop following, asked in place under the row.
				if a.buttonFor(c, a.L.T("keep.item.release"), x.Title, btnText, t.ControlSM, t.Surface) {
					a.oh.keep.release = key
				}
			})
		}
	})
	if a.oh.keep.release == key || a.actBusy("release:"+key) {
		a.keepRelease(c, x, key, w)
	}
	a.keepActLine(c, "release:"+key, w)
}

func (a *App) keepItems(c *ui.Context, k *protocol.KeepPage, w float32) {
	for i, x := range k.Items {
		a.keepItemRow(c, x, w, i == 0)
	}
}

// D609: a hand-off's row in 手上的事: the task's own row once one has it; before that the item and
// who gave it; a returned or declined one carries why it came back. D602's actions stay on every
// row that has a task.
func (a *App) keepHandoffRow(c *ui.Context, k *protocol.KeepPage, h protocol.HandoffLine, w float32, first bool) {
	t := a.T
	title := strings.TrimSpace(h.Item.Title)
	if title == "" {
		title = h.Item.Ref
	}
	waiting := h.State == "given" || h.State == "unclaimed"
	key := h.TaskID
	if key == "" {
		key = h.Item.Ref
	}
	r := ui.Row(c.Key("ho:"+h.ID)).Width(w).Gap(12).Padding(14, 16).AlignItems(ui.Start)
	if !first {
		r.BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft)
	}
	inTake := a.actBusy("take:" + h.ID)
	inRel := a.actBusy("release:"+key) || a.actBusy("withdraw:"+h.ID)
	r.Children(func() {
		at := "work"
		if waiting {
			at = "rest"
		}
		ui.Box(c.Key("dw")).Size(24, 20).Shrink(0).Padding(5, 0, 0, 6).Children(func() { a.keepDot(c, at, 12) })
		ui.Column(c.Key("b")).Gap(3).Grow(1).Shrink(1).MinWidth(0).Children(func() {
			ui.Row(c.Key("t")).Gap(6).Wrap().Children(func() {
				if n := keepPRNum(h.Item.Ref); n != "" && !strings.Contains(title, n) {
					uiText(c.Key("pr"), n).FontSize(t.MD).FontWeight(700).TextColor(t.Ink)
				}
				uiText(c.Key("title"), noOrphan(title)).FontSize(t.MD).FontWeight(600).TextColor(t.Ink).LineHeight(a.leading(1.4)).Shrink(1)
			})
			if waiting {
				a.facts(c, t.SM, t.InkMuted, h.Sender, a.when(store.ParseTime(h.GivenAt)))
			} else {
				why := strings.TrimSpace(h.Why)
				if why == "" {
					why = strings.TrimSpace(h.Outcome)
				}
				if why != "" {
					words, _ := clipText(autospace(why), 240)
					uiText(c.Key("st"), keepWords(words)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.5))
				}
			}
		})
		// D715 (tapnow): while the row's tap is in flight its siblings cannot be tapped
		// and the pressed control stands busy at the row's end; the ask, when open, is the one
		// place to answer.
		if inTake {
			ui.Column(c.Key("acts")).Gap(2).Shrink(0).AlignItems(ui.End).Children(func() {
				a.actBusyControl(c, "take:"+h.ID, a.L.T("keep.handoff.taking"), title, t.ControlSM, t.Surface)
			})
		} else if !inRel && a.oh.keep.release != key {
			ui.Column(c.Key("acts")).Gap(2).Shrink(0).AlignItems(ui.End).Children(func() {
				if waiting {
					a.actHandoffButton(c, "take:"+h.ID, a.L.T("keep.handoff.take"), a.L.T("keep.handoff.taking"), title, t.ControlSM, t.Surface, "handoff_take", h.ID)
					if a.buttonFor(c, a.L.T("keep.item.release"), title, btnText, t.ControlSM, t.Surface) {
						a.oh.keep.release = key
					}
					return
				}
				if h.TaskID != "" && a.buttonFor(c, a.L.T("keep.item.task"), title, btnText, t.ControlSM, t.Surface) {
					a.OpenTask(h.TaskID)
				}
				if h.TaskID != "" && a.buttonFor(c, a.L.T("keep.item.release"), title, btnText, t.ControlSM, t.Surface) {
					a.oh.keep.release = key
				}
			})
		}
	})
	if waiting && (a.oh.keep.release == key || inRel) {
		a.keepHandoffRelease(c, h, key, title, w)
	} else if h.TaskID != "" && (a.oh.keep.release == key || inRel) {
		x := protocol.KeepItem{TaskID: h.TaskID, Title: title, At: "work"}
		if h.Item.Kind == "pr" {
			x.PR = h.Item.Ref
		}
		a.keepRelease(c, x, key, w)
	}
	a.keepActLine(c, "take:"+h.ID, w)
	which := "release:" + key
	if waiting {
		which = "withdraw:" + h.ID
	}
	a.keepActLine(c, which, w)
}

// keepHandoffRelease is 不用跟了's confirm on a hand-off nobody took: the same line as D602, with
// the record withdrawn and said back to its sender once (D616).
func (a *App) keepHandoffRelease(c *ui.Context, h protocol.HandoffLine, key, title string, w float32) {
	t := a.T
	ask := a.L.T("keep.handoff.release", h.To, shortTitle(title))
	ui.Box(c.Key("hrel:"+key)).Width(w).Padding(0, 16, 14, 52).Children(func() {
		if a.actBusy("withdraw:" + h.ID) {
			// D715 (tapnow): the tap landed; the busy control answers the frame.
			ui.Row(c.Key("releasing")).Gap(t.S3).MinHeight(t.ControlSM).AlignItems(ui.Center).Children(func() {
				uiText(c, ask).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink).Grow(1).Basis(0).MinWidth(0)
				a.busyButton(c, a.L.T("keep.item.releasing"), title, t.ControlSM, t.Surface)
			})
			return
		}
		keep, goOn := a.confirmLine(c, "hrelease:"+key, ask, a.L.T("task.end.keep"), a.L.T("keep.item.release"), title)
		if keep {
			a.oh.keep.release = ""
			a.actDone("withdraw:" + h.ID)
		}
		if goOn {
			a.oh.keep.release = ""
			a.actHandoff("withdraw:"+h.ID, "handoff_withdraw", h.ID)
		}
	})
}

// D609: 手上的事 grouped by state: 等接手 first (who gave it and when), then 在做, then 退回了
// and 没接. Nothing is drawn for an empty group.
func (a *App) keepHandoffGroups(c *ui.Context, k *protocol.KeepPage, w float32) {
	t := a.T
	hs := k.Handoffs
	if hs == nil {
		if len(k.Items) == 0 {
			uiText(c.Key("holding-none"), a.L.T("keep.holding.none")).FontSize(t.SM).TextColor(t.InkMuted).Padding(14, 16).Radius(16).Background(t.SurfaceSunken).Width(w)
			return
		}
		a.keepCard(c, "items", w, func() { a.keepItems(c, k, w) })
		return
	}
	seen := map[string]bool{}
	for _, h := range hs {
		// A done record's task may still carry an open PR (D508/D602): it stays in 在做 as that item.
		if h.TaskID != "" && h.State != "done" {
			seen[h.TaskID] = true
		}
	}
	var legacy []protocol.KeepItem
	for _, x := range k.Items {
		if !seen[x.TaskID] {
			legacy = append(legacy, x)
		}
	}
	groups := []struct {
		key  string
		rows []protocol.HandoffLine
	}{
		{"waiting", nil}, {"working", nil}, {"returned", nil}, {"declined", nil},
	}
	for _, h := range hs {
		switch h.State {
		case "given", "unclaimed":
			groups[0].rows = append(groups[0].rows, h)
		case "taken":
			groups[1].rows = append(groups[1].rows, h)
		case "returned":
			groups[2].rows = append(groups[2].rows, h)
		case "declined":
			groups[3].rows = append(groups[3].rows, h)
		}
	}
	any := len(legacy) > 0
	for _, g := range groups {
		if len(g.rows) > 0 {
			any = true
		}
	}
	if !any {
		uiText(c.Key("holding-none"), a.L.T("keep.holding.none")).FontSize(t.SM).TextColor(t.InkMuted).Padding(14, 16).Radius(16).Background(t.SurfaceSunken).Width(w)
		return
	}
	// D616: one card for 手上的事, its group heads inside it and the rows on the card's hairline.
	a.keepCard(c, "handoffs", w, func() {
		firstGroup := true
		for _, g := range groups {
			rows := g.rows
			if len(rows) == 0 && !(g.key == "working" && len(legacy) > 0) {
				continue
			}
			a.secHeadIn(c, g.key, a.L.T("keep.holding."+g.key), firstGroup)
			firstGroup = false
			for i, h := range rows {
				a.keepHandoffRow(c, k, h, w, i == 0)
			}
			if g.key == "working" {
				for i, x := range legacy {
					a.keepItemRow(c, x, w, len(rows) == 0 && i == 0)
				}
			}
		}
	})
}

// keepRelease is 不用跟了's one line under a held item (D602): a finished
// task lets its PR go (it stays open on GitHub); one still at work is put
// down with it. Core's end does either.
func (a *App) keepRelease(c *ui.Context, x protocol.KeepItem, key string, w float32) {
	t := a.T
	ask := a.L.T("keep.item.release.open", shortTitle(x.Title))
	if task := a.S.Task(x.TaskID); task != nil && finished(task) {
		n := keepPRNum(x.PR)
		if n == "" {
			n = x.Title
		}
		ask = a.L.T("keep.item.release.done", n)
	}
	ui.Box(c.Key("rel:"+key)).Width(w).Padding(0, 16, 14, 52).Children(func() {
		if a.actBusy("release:" + key) {
			// D715 (tapnow): the tap landed; the ask left at once (a dismiss), the busy
			// control answers the frame, until the outcome that carries its id arrives.
			ui.Row(c.Key("releasing")).Gap(t.S3).MinHeight(t.ControlSM).AlignItems(ui.Center).Children(func() {
				uiText(c, ask).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink).Grow(1).Basis(0).MinWidth(0)
				a.busyButton(c, a.L.T("keep.item.releasing"), x.Title, t.ControlSM, t.Surface)
			})
			return
		}
		keep, goOn := a.confirmLine(c, "release:"+key, ask, a.L.T("task.end.keep"), a.L.T("keep.item.release"), x.Title)
		if keep {
			a.oh.keep.release = ""
			a.actDone("release:" + key)
		}
		if goOn {
			a.oh.keep.release = ""
			a.actTask("release:"+key, x.TaskID, "end", nil)
		}
	})

}

func (a *App) keepRoundWoke(r protocol.KeepRound, k *protocol.KeepPage) string {
	switch r.Woke {
	case "arrival":
		if r.WokeWhat != "" {
			return a.L.T("keep.woke.arrival", r.WokeWhat)
		}
		return a.L.T("keep.woke.arrival.bare")
	case "change":
		// D560: what changed, as a sentence: a pull request's own change (from its wait's command), a
		// condition that came true in its own words, or new activity on what it watches.
		if r.WokePr != nil && r.WokePr.PR != "" {
			return a.L.T("keep.woke.pr."+r.WokePr.What, r.WokePr.PR)
		}
		if r.WokeWhat != "" && r.WokeMet {
			return a.L.T("keep.woke.met", r.WokeWhat)
		}
		if r.WokeWhat != "" {
			return a.L.T("keep.woke.change", r.WokeWhat)
		}
		return a.L.T("keep.woke.change.bare")
	case "now":
		return a.L.T("keep.woke.now")
	case "ring":
		// D620: the caller's label, as their words, never as an instruction.
		if r.WokeWhat != "" {
			return a.L.T("keep.woke.ring.about", r.WokeWhat)
		}
		return a.L.T("keep.woke.ring")
	case "first":
		return a.L.T("keep.woke.first")
	}
	if k.EveryMs > 0 {
		return a.L.T("keep.woke.every", a.rhythm(time.Duration(k.EveryMs)*time.Millisecond))
	}
	return a.L.T("keep.woke.time")
}

// keepRounds are its rounds, newest first. D519: each round is its time in
// the column, what woke it, what happened in one line to the person (the
// model's, once it read the report), how it ended, and 看细节 with the
// report as the task wrote it to Ducter and the way to its task. D550: every
// run of quiet rounds is one row, the work head (D530) the opened task folds
// them with; a click opens it in place, its rounds under it.
func (a *App) keepRounds(c *ui.Context, k *protocol.KeepPage, w float32) {
	t := a.T
	first := true
	line := func(key string) ui.Element {
		r := ui.Row(c.Key(key)).Width(w).Gap(12).Padding(11, 10, 11, 16).AlignItems(ui.Start)
		if !first {
			r.BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft)
		}
		first = false
		return r
	}
	ks := &a.oh.keep
	draw := func(i int, r protocol.KeepRound) {
		if r.Woke == "edit" && r.Edit != nil {
			line(fmt.Sprint("rd", i)).Children(func() { a.keepEditRound(c, r) })
			return
		}
		at := store.ParseTime(r.At)
		id := r.At + "|" + r.TaskID
		open := ks.round == id
		// D711: an ask the page already shows in 待你处理 is said there; this row only says
		// 问了你, and its 详情 (or a tap) finds that card above (the door's own scroll and deepen).
		askShown := false
		if r.Waiting != nil && r.Waiting.DecisionID != "" {
			for _, d := range k.Decisions {
				if d == r.Waiting.DecisionID {
					askShown = true
				}
			}
		}
		row := line(fmt.Sprint("rd", i))
		if askShown {
			row.Cursor(ui.CursorPointer)
		}
		row.Children(func() {
			a.timeCol(c, "t", at)
			ui.Column(c.Key("b")).Gap(2).Grow(1).Shrink(1).MinWidth(0).Children(func() {
				uiText(c.Key("why"), a.keepRoundWoke(r, k)).FontSize(t.XS).TextColor(t.InkMuted)
				// D711: a run waiting for the person says 等你 and what it asks, once — unless
				// that ask stands in 待你处理 on this page already.
				if r.Waiting != nil && !askShown {
					waiting := a.L.T("keep.round.waiting.bare")
					if r.Waiting.Question != "" {
						waiting = a.L.T("keep.round.waiting", r.Waiting.Question)
					}
					e := uiText(c.Key("waiting"), keepWords(autospace(waiting))).FontSize(t.SM).TextColor(t.NeedsYou.Ink).LineHeight(a.leading(1.5))
					e.FontWeight(600)
				}
				if r.Did != "" {
					uiText(c.Key("did"), keepWords(autospace(r.Did))).FontSize(t.SM).TextColor(t.Ink).LineHeight(a.leading(1.5))
				}
				if open {
					ui.Column(c.Key("detail")).Gap(4).Margin(6, 0, 0, 0).AlignItems(ui.Start).Children(func() {
						if r.Report != "" {
							uiText(c.Key("rep"), keepWords(autospace(r.Report))).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.55)).
								Padding(10, 12).Radius(t.RadiusSM).Background(t.SurfaceSunken)
						}
						if r.TaskID != "" {
							a.textRow(c, t.ControlSM).Children(func() {
								if a.buttonFor(c, a.L.T("keep.item.task"), k.Title, btnText, t.ControlSM, t.Surface) {
									a.OpenTask(r.TaskID)
								}
							})
						}
					})
				}
			})
			ui.Column(c.Key("end")).Gap(2).AlignItems(ui.End).Shrink(0).Children(func() {
				out, ink, bold := a.L.T("keep.round."+r.Spoke), t.InkMuted, false
				switch {
				case r.State == "running":
					out = a.L.T("keep.round.running")
				case r.State == "failed":
					out, ink = a.L.T("keep.round.failed"), t.Failed.Ink
				case r.State == "skipped":
					out = a.L.T("keep.round.skipped")
				case r.Spoke == "asked":
					ink, bold = t.NeedsYou.Ink, true
				case r.Spoke == "told":
					ink, bold = t.InkSoft, true
				}
				e := uiText(c.Key("out"), out).FontSize(t.XS).TextColor(ink).SingleLine()
				if bold {
					e.FontWeight(700)
				}
				// D619: a round whose task answered a sender over Bridge says who has read it.
				if rc := a.receiptText(a.S.TaskReceipt(r.TaskID)); rc != "" {
					uiText(c.Key("rc"), rc).FontSize(t.XS).TextColor(t.InkMuted).SingleLine()
				}
				if askShown {
					if a.quietButton(c, "detask", a.L.T("keep.round.details"), "", false, 1) {
						a.askDoor(r.TaskID)
					}
				} else if r.Report != "" {
					chev := 1
					if open {
						chev = 2
					}
					if a.quietButton(c, "det", a.L.T("keep.round.details"), "", false, chev) {
						if open {
							ks.round = ""
						} else {
							ks.round = id
						}
					}
				}
			})
		})
		if askShown && row.Clicked() {
			a.askDoor(r.TaskID)
		}
	}
	for _, f := range foldKeepRounds(k.Rounds) {
		if f.round != nil {
			draw(f.idx, *f.round)
			continue
		}
		id := "q" + f.to
		if f.kind == "skipped" {
			id = "k" + f.to
		}
		open := ks.quiet[id]
		from, to := keepSpan(a.L.Lang, f.from, f.to, a.Now())
		// D711: a run of skipped rounds is one row with its reason (上一轮还
		// 在跑，这次没跑), never one row an hour; D550: a quiet run keeps its words.
		var words string
		if f.kind == "skipped" {
			reason := ""
			if len(f.fold) > 0 {
				reason = f.fold[0].Did
			}
			words = a.L.T("keep.fold.skipped", len(f.fold), reason, from, to)
		} else {
			words = a.L.T("loop.quiet", len(f.fold), from, to)
		}
		row := ui.Row(c.Key(id)).Width(w).MinHeight(44).Padding(0, 10, 0, 16).AlignItems(ui.Center)
		if !first {
			row.BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft)
		}
		first = false
		row.Children(func() {
			ui.Column(c.Key("h")).Grow(1).MinWidth(0).Children(func() {
				if a.workHead(c, id, words, 0, false, open) {
					if ks.quiet == nil {
						ks.quiet = map[string]bool{}
					}
					ks.quiet[id] = !open
				}
			})
		})
		if open {
			for j, q := range f.fold {
				draw(f.idxs[j], q)
			}
		}
	}
}

// askDoor (D711): a round's 详情 for an ask this page already shows in 待你处理 — the
// card above is scrolled to and deepens once (the door's own find), never said twice here.
func (a *App) askDoor(taskID string) {
	a.door = doorState{last: a.door.last, target: "t:" + taskID, at: a.Now(), scroll: true}
}

// keepSendWait is how long the talk box waits for the home to have the
// words before it gives them back.
const keepSendWait = 10 * time.Second

// keepTalk is the talk box under the rounds (D519): the conversation's
// composer, the same card and round send. What is typed goes to the partner
// with the Keep attached (keep_change changes it). Sending: the words wait
// greyed, the send pressed in, until the home has them; then the box
// empties and one line says the partner has it.
func (a *App) keepTalk(c *ui.Context, k *protocol.KeepPage, w float32) {
	t := a.T
	ks := &a.oh.keep
	example := a.L.T("keep.talk.at")
	switch {
	case k.Run == "perItem":
		example = a.L.T("keep.talk.helper")
	case k.EveryMs > 0:
		example = a.L.T("keep.talk.every")
	}
	if ks.sending != "" {
		got := false
		for _, e := range a.S.Channel {
			if e.User != nil && e.User.ClientID == ks.sending {
				got = true
				break
			}
		}
		if got || time.Since(ks.sentAt) > keepSendWait {
			ks.sending = ""
			if got {
				ks.said, ks.told = "", k.ID
			}
		}
	}
	ph := a.L.T("keep.talk", example)
	ui.Column(c.Key("talk")).Width(w).Gap(t.S2).Margin(22, 0, 0, 0).Children(func() {
		ui.Row(c).Width(w).Children(func() {
			a.composerBox(c, composerOpts{
				key: "keep-talk", draft: &ks.said, placeholder: ph, label: ph, lines: 4, sending: ks.sending != "", focus: ks.focus,
				onSend: func(text string) bool {
					text = strings.TrimSpace(text)
					if text == "" {
						return false
					}
					ks.sending, ks.sentAt, ks.told = fmt.Sprintf("m%dkeep", time.Now().UnixNano()), time.Now(), ""
					a.send(protocol.KeepSay{T: "send", Text: text, ClientID: ks.sending, Keep: k.ID})
					return false // the words stay, greyed, until the home has them
				},
			})
		})
		ks.focus = false
		if ks.told == k.ID && ks.said == "" {
			uiText(c.Key("told"), a.L.T("keep.talk.sent", a.ownerName(k.Persona))).FontSize(t.SM).TextColor(t.InkMuted).Padding(0, t.S5).Role(ui.RoleStatus)
		}
	})
}

// keepItemMore is a held item's quiet ⋯ on On hand's sheet (D602): 不用跟了
// / Stop following asks in place on the Keep's page, and 打开任务.
func (a *App) keepItemMore(c *ui.Context, keepID string, x protocol.KeepItem) {
	a.rowMore(c, a.L.T("away.more", x.Title), func(m *ui.Menu) { a.keepItemItems(m, keepID, x) })
}

// keepItemItems fills a held item's menu (D602).
func (a *App) keepItemItems(m *ui.Menu, keepID string, x protocol.KeepItem) {
	if m.Item(a.L.T("keep.item.release")).Chosen() {
		key := x.TaskID
		if x.PR != "" {
			key = x.PR
		}
		a.openKeep(keepID)
		a.oh.keep.release = key
	}
	if m.Item(a.L.T("keep.item.task")).Chosen() {
		a.OpenTask(x.TaskID)
	}
}
