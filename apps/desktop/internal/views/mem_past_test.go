package views

// D710: a corrected memory's past. A memory that was corrected says so quietly, with the day
// Nowledge Mem recorded the correction (改过了 · {day}), on the 想起了 card, in 这周记下的 and on
// Settings › 记忆's row; opening it shows the pair behind the fact: what it said before, who wrote
// the original and when. The past is Mem's own EVOLVES link (what `m supersede` writes), read back
// with `graph evolves`; a memory Mem has no correction link for shows nothing (after a fix the card
// keeps its plain 你改过). Fixtures only: nothing reaches Mem here.

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

const (
	pastOldZH   = "周报每周五下午发，发给 Nowledge 全组"
	pastFixedZH = "周报每周四下午发，发给 Nowledge 全组"
	pastOldEN   = "The weekly report goes out Friday afternoons, to the whole Nowledge team"
	pastFixedEN = "The weekly report goes out Thursday afternoons, to the whole Nowledge team"
)

// pastFixture is one correction, as Mem answers it: the original's words, who wrote it and when,
// and the day the correction happened (all before recallNow, 2026-11-17).
func pastFixture(lang i18n.Lang) *protocol.MemItemPast {
	if lang == i18n.EN {
		return &protocol.MemItemPast{Title: pastOldEN, By: "said", At: "2026-11-09T08:00:00Z", FixedAt: "2026-11-16T09:00:00Z"}
	}
	return &protocol.MemItemPast{Title: pastOldZH, By: "said", At: "2026-11-09T08:00:00Z", FixedAt: "2026-11-16T09:00:00Z"}
}

func fixedTitle(lang i18n.Lang) string {
	if lang == i18n.EN {
		return pastFixedEN
	}
	return pastFixedZH
}

// recallAppWithPast is recallApp with the recalled line corrected (D708) and, when past is set,
// Mem's answer about what it replaced (D710).
func recallAppWithPast(t *testing.T, lang i18n.Lang, past *protocol.MemItemPast) *App {
	t.Helper()
	app, _ := recallApp(t, lang)
	m := *app.S.Mem
	m.RecallFixed = []protocol.RecallFixed{{Seq: 4, Title: fixedTitle(lang), MemoryID: "m_w2", Past: past}}
	app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "Ducter", Language: "auto", Memory: true, Notify: true, DefaultAfterMin: 30}, Mem: &m})
	return app
}

func TestRecallCardPast(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := recallAppWithPast(t, lang, pastFixture(lang))
		tt := ui.NewTesterWith(app.View, 1180, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		line := recallLineText(app.L, protocol.MemoryRecalled{By: "said", Date: "2026-11-10"}, recallNow)
		if err := tt.Click(line); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		// The quiet fact carries the day Mem recorded the correction; the pair is not shown yet.
		fact := app.L.T("mem.past.fixed", recallDate(lang, "2026-11-16", recallNow))
		if !hasText(tt, fact) {
			t.Fatalf("%s: no %q on the card: %q", lang, fact, tt.Texts())
		}
		if hasText(tt, app.L.T("mem.past.was", pastFixture(lang).Title)) {
			t.Errorf("%s: the pair shows before it is asked for", lang)
		}
		// Asked: what it said before, who wrote the original and when.
		if err := tt.Click(fact); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		if !app.recall.pastOpen {
			t.Fatalf("%s: the fact didn't open the past: %#v", lang, app.recall)
		}
		for _, want := range []string{app.L.T("mem.past.was", pastFixture(lang).Title), pastOldByLine(app, "said"), recallDate(lang, "2026-11-09", recallNow)} {
			if !hasText(tt, want) {
				t.Errorf("%s: the pair misses %q: %q", lang, want, tt.Texts())
			}
		}
		// Esc closes the pair first, then the card (D304's one step at a time).
		tt.Key(0, ui.KeyEscape)
		tt.Frame()
		if app.recall.pastOpen || app.recall.open != 4 {
			t.Fatalf("%s: Esc didn't close the pair first: %#v", lang, app.recall)
		}
		tt.Key(0, ui.KeyEscape)
		tt.Frame()
		if app.recall.open != 0 {
			t.Fatalf("%s: the second Esc didn't close the card: %#v", lang, app.recall)
		}
	}
}

// pastOldByLine is who wrote the original, as the pair says it (bySource's words).
func pastOldByLine(app *App, by string) string {
	if by == "tool" {
		return app.L.T("mem.by.tool", "Claude Code")
	}
	return app.L.T("mem.by." + by)
}

func TestRecallCardWithoutPastKeepsThePlainMark(t *testing.T) {
	// D708's confirmation stays when Mem hasn't answered the past (yet): 你改过, no day, no pair.
	app := recallAppWithPast(t, i18n.ZH, nil)
	tt := ui.NewTesterWith(app.View, 1180, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if err := tt.Click(recallLineText(app.L, protocol.MemoryRecalled{By: "said", Date: "2026-11-10"}, recallNow)); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if !hasText(tt, "你改过") {
		t.Fatalf("no plain mark without a past: %q", tt.Texts())
	}
	if hasText(tt, "改过了") {
		t.Errorf("a day-carrying fact without Mem's answer: %q", tt.Texts())
	}
}

func TestWeekSheetPast(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := recallApp(t, lang)
		// The week's line, corrected (the words now) and bound to the memory Mem says it replaced.
		m := *app.S.Mem
		m.Noted = append([]protocol.Noted{}, m.Noted...)
		m.Noted[0] = protocol.Noted{Seq: 101, Title: fixedTitle(lang), At: m.Noted[0].At, MemoryID: "m_w2", Corrected: true, Past: pastFixture(lang)}
		app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "Ducter", Language: "auto", Memory: true, Notify: true, DefaultAfterMin: 30}, Mem: &m})
		app.openTab(TabMemory)
		app.recall.learned = memLearnedKey
		tt := ui.NewTesterWith(app.View, 1180, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		fact := app.L.T("mem.past.fixed", recallDate(lang, "2026-11-16", recallNow))
		if !hasText(tt, fact) {
			t.Fatalf("%s: the week's line has no %q: %q", lang, fact, tt.Texts())
		}
		if hasText(tt, app.L.T("mem.past.was", pastFixture(lang).Title)) {
			t.Errorf("%s: the week's pair shows before it is asked for", lang)
		}
		if err := tt.Click(fact); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		if !hasText(tt, app.L.T("mem.past.was", pastFixture(lang).Title)) {
			t.Errorf("%s: the week's pair didn't open: %q", lang, tt.Texts())
		}
	}
}

func TestMemoryRowPast(t *testing.T) {
	app, _ := recallApp(t, i18n.ZH)
	g := &protocol.MemGlance{Total: 12, About: []protocol.MemItem{
		{ID: "m_w2", Title: pastFixedZH, Kind: "preference", By: "said", At: "2026-11-16T09:00:00Z", Past: pastFixture(i18n.ZH)},
		{ID: "m_x", Title: "喜欢先看结论，细节放后面", Kind: "preference", By: "said", At: "2026-11-16T08:00:00Z"},
	}, Tools: []protocol.MemTool{}}
	m := *app.S.Mem
	m.Glance = g
	app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "Ducter", Language: "auto", Memory: true, Notify: true, DefaultAfterMin: 30}, Mem: &m})
	app.openTab(TabMemory)
	tt := ui.NewTesterWith(app.View, 1180, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	tt.Frame()
	fact := app.L.T("mem.past.fixed", recallDate(i18n.ZH, "2026-11-16", recallNow))
	// The fact is on the row before it is opened ("says so quietly").
	if !hasText(tt, fact) {
		t.Fatalf("the corrected row has no %q: %q", fact, tt.Texts())
	}
	if hasText(tt, app.L.T("mem.past.was", pastOldZH)) {
		t.Errorf("the row's pair shows closed: %q", tt.Texts())
	}
	if err := tt.Click(pastFixedZH); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if app.memPage.open != "m_w2" {
		t.Fatalf("the row didn't open: %#v", app.memPage)
	}
	for _, want := range []string{app.L.T("mem.past.was", pastOldZH), "你跟我说的", recallDate(i18n.ZH, "2026-11-09", recallNow)} {
		if !hasText(tt, want) {
			t.Errorf("the opened row misses %q: %q", want, tt.Texts())
		}
	}
	// A row with no past says nothing about one (the fact is Mem's answer, never invented).
	if strings.Count(strings.Join(tt.Texts(), "\n"), "改过了") != 1 {
		t.Errorf("more than the one corrected row carries the fact: %q", tt.Texts())
	}
}

func TestPastWordsBothLanguages(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := recallAppWithPast(t, lang, nil)
		for _, k := range []string{"mem.past.fixed", "mem.past.was"} {
			if app.L.T(k, "x") == k || app.L.T(k, "x") == "" {
				t.Errorf("%s: %s is missing", lang, k)
			}
		}
	}
	_ = time.Now
}

// TestMemoryPastGeometry: on the Mac too, a corrected memory's fact and pair keep the card's one
// left edge — the week's line's fact on the line's edge, the pair on the card's, at 2x as at 1x.
func TestMemoryPastGeometry(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := recallAppWithPast(t, lang, pastFixture(lang))
		g := &protocol.MemGlance{Total: 12, About: []protocol.MemItem{
			{ID: "m_w2", Title: fixedTitle(lang), Kind: "preference", By: "said", At: "2026-11-16T09:00:00Z", Past: pastFixture(lang)},
		}, Tools: []protocol.MemTool{}}
		m := *app.S.Mem
		m.Glance = g
		if n := len(m.Noted); n > 0 {
			m.Noted = append([]protocol.Noted{}, m.Noted...)
			m.Noted[0] = protocol.Noted{Seq: 101, Title: fixedTitle(lang), At: m.Noted[0].At, MemoryID: "m_w2", Corrected: true, Past: pastFixture(lang)}
		}
		app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "Ducter", Language: "auto", Memory: true, Notify: true, DefaultAfterMin: 30}, Mem: &m})
		tt := ui.NewTesterWith(app.View, 1180, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetScale(2)
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle := func() {
			for i := 0; i < 4; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
		}
		fact := app.L.T("mem.past.fixed", recallDate(lang, "2026-11-16", recallNow))
		was := app.L.T("mem.past.was", pastFixture(lang).Title)

		// The 想起了 card: the fact sits inline after the source and the day (one line); the pair
		// starts on the card's title edge.
		app.recall.open, app.recall.pastOpen = 4, true
		settle()
		title, okT := tt.Find(fixedTitle(lang))
		from, okF := tt.Find(recallFrom(app.L, protocol.MemoryRecalled{By: "said"}))
		faith, okFact := tt.Find(fact)
		pair, okP := tt.Find(was)
		if !okT || !okF || !okFact || !okP {
			t.Fatalf("%s: a rect is missing: title %v from %v fact %v pair %v", lang, okT, okF, okFact, okP)
		}
		if faith.X <= from.X {
			t.Errorf("%s: the fact isn't inline after the source: fact %+v, source %+v", lang, faith, from)
		}
		if pair.X != title.X {
			t.Errorf("%s: the pair starts off the card's left edge: pair %+v, title %+v", lang, pair, title)
		}
		app.recall.open, app.recall.pastOpen = 0, false

		// The week's line: its fact starts the line, on the same edge as the title.
		app.openTab(TabMemory)
		app.recall.learned, app.recall.learnedPast = memLearnedKey, 101
		settle()
		line, okL := tt.Find(fixedTitle(lang))
		weekFact, okW := tt.Find(fact)
		weekPair, okWP := tt.Find(was)
		if !okL || !okW || !okWP {
			t.Fatalf("%s: a week rect is missing: line %v fact %v pair %v", lang, okL, okW, okWP)
		}
		if weekFact.X != line.X {
			t.Errorf("%s: the week's fact off the line's left edge: fact %+v, line %+v", lang, weekFact, line)
		}
		if weekPair.X != line.X {
			t.Errorf("%s: the week's pair off the line's left edge: pair %+v, line %+v", lang, weekPair, line)
		}
	}
}
