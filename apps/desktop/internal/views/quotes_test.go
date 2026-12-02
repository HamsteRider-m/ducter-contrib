package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D737 (#307, phase 1b): 引用 / Quote on the Mac. Words selected in a message
// and right-click: 引用 first; the chip in the composer with its note open;
// the send carries send.quotes as the web's does; the sent bubble shows the
// chips, and a click finds the message. DUCTER_MAC_QUOTE_SHOTS=1 writes the
// shots to .shots/mac-quote/ (or $DUCTER_SHOTS_DIR).

func quoteShot(t *testing.T, tt *ui.Tester, name string, crops ...image.Rectangle) {
	t.Helper()
	if os.Getenv("DUCTER_MAC_QUOTE_SHOTS") == "" {
		return
	}
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		dir = filepath.Join("..", "..", "..", "..", ".shots", "mac-quote")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	img := tt.Image()
	write := func(n string, im image.Image) {
		f, err := os.Create(filepath.Join(dir, n+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, im); err != nil {
			t.Fatal(err)
		}
	}
	write(name, img)
	for i, r := range crops {
		write(fmt.Sprintf("%s-crop%d", name, i+1), img.SubImage(r.Intersect(img.Bounds())))
	}
}

// dragSelect selects a bubble's words from near its start to near its end.
func dragSelect(tt *ui.Tester, r ui.Rect) {
	y := r.Y + 14
	tt.Press(r.X+16, y)
	tt.Frame()
	for i := 1; i <= 6; i++ {
		tt.Move(r.X+16+(r.W-40)*float32(i)/6, y+(r.H-24)*float32(i)/6)
		tt.Frame()
	}
	tt.Release(r.X+r.W-24, r.Y+r.H-14)
	tt.Frame()
}

func TestQuoteFromSelection(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, sent := replyApp(t, lang)
		w := replyRun[lang]
		r, ok := tt.Find(autospace(w.fixed))
		if !ok {
			t.Fatalf("%s: no result bubble: %q", lang, texts(tt))
		}
		// No selection: the menu has no 引用.
		if err := tt.RightClick(autospace(w.fixed)); err != nil {
			t.Fatal(err)
		}
		if strings.Contains(strings.Join(tt.Menu(), "|"), app.L.T("quote.action")) {
			t.Fatalf("%s: Quote without a selection: %q", lang, tt.Menu())
		}
		tt.CloseMenu()
		tt.Frame()
		dragSelect(tt, r)
		tt.RightClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		menu := tt.Menu()
		if len(menu) == 0 || menu[0] != app.L.T("quote.action") {
			t.Fatalf("%s: Quote is not the first item: %q", lang, menu)
		}
		if err := tt.ChooseMenuItem(app.L.T("quote.action")); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		tt.Frame()
		if len(app.qs.list) != 1 {
			t.Fatalf("%s: quotes %+v", lang, app.qs.list)
		}
		q := app.qs.list[0]
		if q.seq != 3 || q.from != "partner" || q.part == "" || !strings.Contains(w.fixed, strings.TrimSuffix(q.part, "…")) {
			t.Fatalf("%s: the quote isn't the message's own words: %+v", lang, q)
		}
		if strings.ContainsRune(q.part, autospaceGap) {
			t.Errorf("%s: autospace's gap is in the quote: %q", lang, q.part)
		}
		if !tt.Focused(app.L.T("quote.note.place")) {
			t.Errorf("%s: the note doesn't take the keyboard", lang)
		}
		tt.Type(pick(lang, "改成假时钟以后再跑一百遍", "run it a hundred times on the fake clock"))
		tt.Frame()
		quoteShot(t, tt, "mac-"+string(lang)+"-light-1100-note-open")
		tt.Key(0, ui.KeyEnter) // keeps the note, closes it
		tt.Frame()
		if app.qs.open != "" || app.qs.list[0].note == "" {
			t.Fatalf("%s: Enter didn't keep the note: %+v", lang, app.qs)
		}
		quoteShot(t, tt, "mac-"+string(lang)+"-light-1100-chip-1")
		// The chip's label opens the note again; Esc closes it, the chip stays.
		if err := tt.Click(q.part); err != nil {
			t.Fatalf("%s: %v %q", lang, err, texts(tt))
		}
		tt.Frame()
		tt.Frame()
		if app.qs.open == "" {
			t.Fatalf("%s: the chip didn't open its note", lang)
		}
		if !tt.Focused(app.L.T("quote.note.place")) {
			t.Errorf("%s: the reopened note doesn't take the keyboard", lang)
		}
		tt.Key(0, ui.KeyEscape)
		tt.Frame()
		if app.qs.open != "" || len(app.qs.list) != 1 {
			t.Fatalf("%s: Esc: %+v", lang, app.qs)
		}
		// Quotes alone may go: the send carries them, as the web's.
		*sent = nil
		if !app.SendMessage("") {
			t.Fatalf("%s: quotes alone didn't send", lang)
		}
		tt.Frame()
		s, ok := lastSent[protocol.Send](*sent)
		if !ok || len(s.Quotes) != 1 || s.Quotes[0].Seq != 3 || s.Quotes[0].Note == "" || s.Quotes[0].Part != q.part {
			t.Fatalf("%s: send %+v", lang, s)
		}
		if len(app.qs.list) != 0 {
			t.Errorf("%s: the composer kept its quotes after the send", lang)
		}
		// The pending bubble shows the chip, read-only.
		if !hasText(tt, app.quoteLabelOf(q.part)) {
			t.Errorf("%s: the pending bubble shows no quote: %q", lang, texts(tt))
		}
	}
}

// #377: the selection stays drawn while the right-click menu on it is open,
// and after it closes, in light and dark. MyGo v0.10.0 (and v0.11.1) drew a
// selection only while its own text held the focus, and the drawn menu takes
// the focus as it opens; MyGo fixed it upstream (egoist/mygo#2706, after
// v0.11.1). DUCTER_MAC_QUOTE_SHOTS=1 with DUCTER_SHOTS_DIR writes the open
// menu at 2x.
func TestSelectionStaysDrawnUnderItsMenu(t *testing.T) {
	for _, run := range []struct {
		lang i18n.Lang
		dark bool
	}{{i18n.ZH, false}, {i18n.EN, false}, {i18n.ZH, true}, {i18n.EN, true}} {
		lang, paper := run.lang, "light"
		if run.dark {
			paper = "dark"
		}
		app, tt, _ := replyApp(t, lang)
		tt.SetScale(2)
		if run.dark {
			tt.SetDark(true)
			tt.Advance(time.Second) // the appearance, settled
		}
		tt.Frame()
		r, ok := tt.Find(autospace(replyRun[lang].fixed))
		if !ok {
			t.Fatalf("%s: no result bubble: %q", lang, texts(tt))
		}
		s := float32(tt.Image().Bounds().Dx()) / 1100
		box := image.Rect(int(r.X*s), int(r.Y*s), int((r.X+r.W)*s), int((r.Y+r.H)*s))
		plain := cloneRGBA(tt.Image())
		dragSelect(tt, r)
		selected := cloneRGBA(tt.Image())
		drawn := changedPixels(plain, selected, box, image.Rectangle{})
		if drawn < 200 {
			t.Fatalf("%s: the selection isn't drawn before the menu (%d px)", lang, drawn)
		}
		tt.RightClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if len(tt.Menu()) == 0 || tt.Menu()[0] != app.L.T("quote.action") {
			t.Fatalf("%s: no Quote menu: %q", lang, tt.Menu())
		}
		var menu image.Rectangle
		if m, ok := tt.AccessByRole(ui.RoleMenu, ""); ok {
			b := m.Bounds
			menu = image.Rect(int(b.X*s), int(b.Y*s), int((b.X+b.W)*s), int((b.Y+b.H)*s)).Inset(-int(24 * s))
		}
		open := cloneRGBA(tt.Image())
		quoteShot(t, tt, "mac-"+string(lang)+"-"+paper+"-1100-selection-menu", box.Union(menu).Inset(-int(16*s)))
		// The menu's own card covers part of the bubble; the rest keeps its highlight.
		before := changedPixels(plain, selected, box, menu)
		under := changedPixels(plain, open, box, menu)
		if under < before/2 {
			t.Errorf("%s: the selection went pale under its menu: %d px drawn, %d before", lang, under, before)
		}
		tt.Key(0, ui.KeyEscape)
		tt.Frame()
		tt.Frame()
		if len(tt.Menu()) != 0 {
			t.Fatalf("%s: Esc left the menu open", lang)
		}
		if after := changedPixels(plain, cloneRGBA(tt.Image()), box, image.Rectangle{}); after < drawn/2 {
			t.Errorf("%s: the selection didn't come back after the menu: %d px, %d before", lang, after, drawn)
		}
	}
}

// #377: MyGo's own items in a message's right-click menu speak Ducter's
// language: 拷贝 and 全选 in Chinese (the glossary's Copy, D254, as macOS's
// Edit menu says it), Copy and Select All in English.
func TestMessageMenuSpeaksDuctersLanguage(t *testing.T) {
	want := map[i18n.Lang][]string{i18n.ZH: {"拷贝", "全选"}, i18n.EN: {"Copy", "Select All"}}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := replyApp(t, lang)
		r, ok := tt.Find(autospace(replyRun[lang].fixed))
		if !ok {
			t.Fatalf("%s: no result bubble: %q", lang, texts(tt))
		}
		dragSelect(tt, r)
		tt.RightClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		menu := tt.Menu()
		if len(menu) == 0 || menu[0] != app.L.T("quote.action") {
			t.Fatalf("%s: no Quote menu: %q", lang, menu)
		}
		for _, w := range want[lang] {
			if !slices.Contains(menu, w) {
				t.Errorf("%s: the menu has no %q: %q", lang, w, menu)
			}
		}
		if lang == i18n.ZH {
			for _, en := range []string{"Copy", "Select All", "复制"} {
				if slices.Contains(menu, en) {
					t.Errorf("zh: the menu still says %q: %q", en, menu)
				}
			}
		}
	}
}

func cloneRGBA(m *image.RGBA) *image.RGBA {
	out := image.NewRGBA(m.Bounds())
	copy(out.Pix, m.Pix)
	return out
}

// changedPixels counts the pixels inside box, outside skip, that differ
// between a and b by more than a faint anti-aliasing step.
func changedPixels(a, b *image.RGBA, box, skip image.Rectangle) int {
	n := 0
	box = box.Intersect(a.Bounds()).Intersect(b.Bounds())
	for y := box.Min.Y; y < box.Max.Y; y++ {
		for x := box.Min.X; x < box.Max.X; x++ {
			if (image.Point{x, y}).In(skip) {
				continue
			}
			i, j := a.PixOffset(x, y), b.PixOffset(x, y)
			d := 0
			for k := 0; k < 3; k++ {
				v := int(a.Pix[i+k]) - int(b.Pix[j+k])
				if v < 0 {
					v = -v
				}
				d += v
			}
			if d > 24 {
				n++
			}
		}
	}
	return n
}

func pick(lang i18n.Lang, zh, en string) string {
	if lang == i18n.ZH {
		return zh
	}
	return en
}

// A selection whose message holds a code block: its words with their lines,
// marked code; prose on one line; autospace's gaps never in the quote.
func TestSelectionPart(t *testing.T) {
	md := "Run this:\n\n```go\nif x {\n    y()\n}\n```\n"
	code := []ui.SelectedText{{Text: "if x {\n    y()\n}", Start: 0, End: 16}}
	if part, isCode := selectionPart(code, md); !isCode || part != "if x {\n    y()\n}" {
		t.Errorf("code: %v %q", isCode, part)
	}
	prose := []ui.SelectedText{{Text: autospace("改成假时钟 fake clock 以后"), Start: 0, End: len([]rune(autospace("改成假时钟 fake clock 以后")))}}
	if part, isCode := selectionPart(prose, md); isCode || strings.ContainsRune(part, autospaceGap) || part != "改成假时钟 fake clock 以后" {
		t.Errorf("prose: %v %q", isCode, part)
	}
	two := []ui.SelectedText{{Text: "first line", Start: 6, End: 10}, {Text: "second", Start: 0, End: 6}}
	if part, _ := selectionPart(two, "first line\n\nsecond"); part != "line second" {
		t.Errorf("two paragraphs: %q", part)
	}
}

// quoteFixture fills the composer with n quotes from the reply run, long notes included.
func quoteFixture(app *App, lang i18n.Lang, n int) {
	w := replyRun[lang]
	parts := []string{w.fixed, w.look, w.ask, w.values, w.more, w.valuesAck, w.doAck, w.moreAck}
	notes := []string{
		pick(lang, "这一步改成两段，先上假时钟，跑稳了再删掉真实等待", "split this in two: the fake clock first, then drop the real wait once it holds"),
		"", pick(lang, "先别换卡", "hold the card"), pick(lang, "只要没过期的", "only live ones"),
		"", pick(lang, "顺便把 keys() 也加上", "add keys() while you're there"), "", pick(lang, "就这个", "this one"),
	}
	for i := 0; i < n; i++ {
		app.AddQuote(nil, quoteDraft{seq: int64(i%8 + 1), from: "partner", part: parts[i%len(parts)], note: notes[i%len(notes)], code: i == 3})
	}
	app.qs.open, app.qs.focus = "", false
}

// One and eight chips, at three widths, light and dark, zh and en, with 2x
// crops of the composer's edges; the ninth says the cap.
func TestQuoteChipsShots(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, n := range []int{1, 8} {
				app, tt, _ := replyApp(t, lang)
				tt.SetScale(2) // the shots are 2x, as the author reads them
				if dark {
					tt.SetDark(true)
					for i := 0; i < 8; i++ {
						tt.Advance(100 * time.Millisecond)
					}
				}
				quoteFixture(app, lang, n)
				if n == 8 {
					app.qs.open = app.qs.list[0].id // the open note with the longest words
				}
				tt.Frame()
				tt.Frame()
				if got := count(tt, app.L.T("quote.clear")); (n > 1) != (got > 0) {
					t.Errorf("%s n=%d: Clear shows %d times", lang, n, got)
				}
				for _, width := range []int{1000, 1150, 1400} {
					tt.SetSize(width, 1180)
					tt.Frame()
					tt.Frame()
					paper := "light"
					if dark {
						paper = "dark"
					}
					// The composer's left edge, right edge and the chips' wrap, at 2x.
					crops := []image.Rectangle{}
					if r, ok := tt.Find(app.quoteLabelOf(app.qs.list[0].part)); ok {
						s := float32(tt.Image().Bounds().Dx()) / float32(width)
						x, y := int((r.X-40)*s), int((r.Y-40)*s)
						crops = append(crops, image.Rect(x, y, x+int(520*s), y+int(260*s)))
						rx := int(float32(width)*s) - int(560*s)
						crops = append(crops, image.Rect(rx, y, rx+int(520*s), y+int(320*s)))
					}
					quoteShot(t, tt, fmt.Sprintf("mac-%s-%s-%d-chips-%d", lang, paper, width, n), crops...)
				}
				if n == 8 {
					if app.AddQuote(nil, quoteDraft{seq: 1, part: "x"}) || len(app.qs.list) != 8 {
						t.Errorf("%s: a ninth quote went in", lang)
					}
				}
			}
		}
	}
}

// #375: × on the chip whose note is open, × on a chip before it, and Clear
// while a note is open act inside the frame that drew the note; the note
// follows its quote by id, and nothing panics.
func TestQuoteRemoveWithNoteOpen(t *testing.T) {
	removes := func(tt *ui.Tester, name string) []ui.Rect {
		var out []ui.Rect
		for _, n := range tt.AccessAll() {
			if n.Role == ui.RoleButton && n.Name == name {
				out = append(out, n.Bounds)
			}
		}
		return out
	}
	clickX := func(t *testing.T, app *App, tt *ui.Tester, i int) {
		t.Helper()
		xs := removes(tt, app.L.T("quote.remove"))
		if i >= len(xs) {
			t.Fatalf("no × %d among %d", i+1, len(xs))
		}
		r := xs[i]
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
	}
	frames := func(tt *ui.Tester) {
		for i := 0; i < 3; i++ {
			tt.Frame()
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		// The only chip, its note open: × takes it.
		app, tt, _ := replyApp(t, lang)
		quoteFixture(app, lang, 1)
		app.qs.open = app.qs.list[0].id
		frames(tt)
		clickX(t, app, tt, 0)
		frames(tt)
		if len(app.qs.list) != 0 || app.qs.open != "" || hasText(tt, app.L.T("quote.note.place")) {
			t.Fatalf("%s: × on the only open chip: %+v", lang, app.qs)
		}

		// The last of five, its note open: × takes it, no note stays.
		app, tt, _ = replyApp(t, lang)
		quoteFixture(app, lang, 5)
		app.qs.open = app.qs.list[4].id
		frames(tt)
		clickX(t, app, tt, 4)
		frames(tt)
		if len(app.qs.list) != 4 || app.qs.open != "" {
			t.Fatalf("%s: × on the last open chip: %d left, open %q", lang, len(app.qs.list), app.qs.open)
		}

		// × on the first while the last is open: the note stays its own quote's.
		app, tt, _ = replyApp(t, lang)
		quoteFixture(app, lang, 5)
		last := app.qs.list[4].id
		app.qs.open, app.qs.focus = last, true
		app.qs.list[4].note = "the last one's note"
		frames(tt)
		clickX(t, app, tt, 0)
		frames(tt)
		if len(app.qs.list) != 4 || app.qs.open != last || app.openQuote() != 3 {
			t.Fatalf("%s: × before the open chip: open %q at %d", lang, app.qs.open, app.openQuote())
		}
		app.qs.focus = true // the × took the keyboard; give it back to the note
		frames(tt)
		tt.Type(" more")
		tt.Frame()
		if got := app.qs.list[3].note; !strings.Contains(got, "the last one's note") || !strings.Contains(got, "more") {
			t.Errorf("%s: the note field moved to another quote: %q", lang, got)
		}

		// Clear with a note open: everything goes.
		app, tt, _ = replyApp(t, lang)
		quoteFixture(app, lang, 3)
		app.qs.open = app.qs.list[1].id
		frames(tt)
		if err := tt.Click(app.L.T("quote.clear")); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		frames(tt)
		if len(app.qs.list) != 0 || app.qs.open != "" || hasText(tt, app.L.T("quote.clear")) {
			t.Fatalf("%s: Clear with a note open: %+v", lang, app.qs)
		}
	}
}

// ⌘Return in a quote's note keeps it and sends the composer's words with the quotes.
func TestQuoteNoteCmdEnterSends(t *testing.T) {
	app, tt, sent := replyApp(t, i18n.EN)
	app.draft = "Both of these"
	app.AddQuote(nil, quoteDraft{seq: 3, from: "partner", part: replyRun[i18n.EN].fixed})
	tt.Frame()
	tt.Frame()
	tt.Frame()
	tt.Type("fake clock first")
	tt.Key(ui.Cmd, ui.KeyEnter)
	tt.Frame()
	s, ok := lastSent[protocol.Send](*sent)
	if !ok || s.Text != "Both of these" || len(s.Quotes) != 1 || s.Quotes[0].Note != "fake clock first" {
		t.Fatalf("send %+v", s)
	}
	tt.Frame()
	tt.Frame()
	if app.draft != "" || len(app.qs.list) != 0 {
		t.Errorf("after the send: draft %q, quotes %d", app.draft, len(app.qs.list))
	}
}

// The sent bubble: the person's words, then the chips without ×; a click
// brings back the message the quote came from.
func TestQuoteSentBubble(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := replyApp(t, lang)
		w := replyRun[lang]
		ts := time.Now().UTC().Format(time.RFC3339Nano)
		words := pick(lang, "这两处一起改一下", "Change these two together")
		ev := protocol.NewEvent(20, ts, "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: words, ClientID: "c-q",
			Quotes: []protocol.QuoteRef{
				{N: 1, ID: "q1", Seq: 3, From: "partner", Kind: "message", Quote: w.fixed, TS: ts, Found: true, Note: pick(lang, "先上假时钟", "fake clock first")},
				{N: 2, ID: "q2", Seq: 4, From: "you", Kind: "message", Quote: w.values, TS: ts, Found: true},
			}})
		app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{ev}})
		tt.Frame()
		tt.Frame()
		for _, want := range []string{autospace(words), app.quoteLabelOf(w.fixed), app.quoteLabelOf(w.values)} {
			if !hasText(tt, want) {
				t.Fatalf("%s: no %q in %q", lang, want, texts(tt))
			}
		}
		if hasText(tt, app.L.T("quote.remove")) {
			t.Errorf("%s: a sent quote has ×", lang)
		}
		quoteShot(t, tt, "mac-"+string(lang)+"-light-1100-sent")
		if err := tt.Click(app.quoteLabelOf(w.fixed)); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		if app.rp.found.seq != 3 {
			t.Errorf("%s: the chip didn't find its message: %+v", lang, app.rp.found)
		}
	}
}
