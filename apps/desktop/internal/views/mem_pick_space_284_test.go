package views

// issue 284: several "Only me" places, none marked, with Mem itself saying the choice is the person's
// (`nmem --json bridge setup` exits 0 with `state: "selection_needed"`). Before D705 the link read
// that as no_space ("make a place in Mem"), which was false however many places the person made.
// Now the state is pick_space: the setup's place step shows the places as a short choice, the
// person picks one (the home remembers it), and 接上 is still the go; a picked place gone from the
// list asks again. The web's twin test is apps/web/test/mem-pick-space-284.test.ts.

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestMemPickSpaceRow(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		v := memStateOf(nil, &protocol.BridgeView{State: "pick_space", Identity: "ducter", Home: "hel", Candidates: []protocol.BridgeSpace{{ID: "p1", Label: "Only me", Fact: &protocol.BridgeSpaceFact{Kind: "memories", N: 1284}}, {ID: "p2", Label: "Only me", Fact: &protocol.BridgeSpaceFact{Kind: "memories", N: 37}}}}, "hel", "")
		if v == nil {
			t.Fatalf("%s: no row for pick_space", lang)
		}
		if v.State != "pick_space" {
			t.Fatalf("%s: state %q", lang, v.State)
		}
		word := func(w memWord) string { return L.T(w.Key, w.Args...) }
		for _, c := range []struct{ what, got, want string }{
			{"title", word(v.Title), L.T("bridge.pick_space.title")},
			{"line", word(v.Line), L.T("bridge.pick_space")},
			{"overview", word(v.Overview), L.T("home.mem.pick_space")},
			{"need", word(v.Need), L.T("need.mem.pick_space")},
		} {
			if c.got != c.want || c.got == "" {
				t.Fatalf("%s: %s is %q, want %q", lang, c.what, c.got, c.want)
			}
		}
		// The choice itself lives in the setup's place step: the table has no single action.
		if v.NeedPage != "peers" || v.Action != "none" || v.Act != "" || v.Tone != "bad" {
			t.Fatalf("%s: page/action/act/tone = %q/%q/%q/%q", lang, v.NeedPage, v.Action, v.Act, v.Tone)
		}
		// D755 (D705 (4)): Bridge is optional and nothing is lost while the place waits:
		// the pane row and setup step stay, but Overview asks nothing.
		if !v.Quiet {
			t.Fatalf("%s: the place pick is still an Overview need", lang)
		}
		// Raw state names and place ids never reach a line (the labels do, in the choice).
		for _, got := range []string{word(v.Title), word(v.Line), word(v.Overview), word(v.Need)} {
			for _, raw := range []string{"selection_needed", "%!", "candidate", "pick_space"} {
				if strings.Contains(strings.ToLower(got), raw) {
					t.Fatalf("%s: a line leaks %q in %q", lang, raw, got)
				}
			}
		}
	}
}

func TestMemPickSpaceStep(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		b := &protocol.BridgeView{State: "pick_space", Identity: "ducter", Home: "hel",
			Candidates: []protocol.BridgeSpace{{ID: "p1", Label: "Only me", Fact: &protocol.BridgeSpaceFact{Kind: "memories", N: 1284}}, {ID: "p2", Label: "Only me", Fact: &protocol.BridgeSpaceFact{Kind: "memories", N: 37}}, {ID: "p3", Label: "Notes", Fact: &protocol.BridgeSpaceFact{Kind: "lastWritten", At: "2026-11-26T18:00:00Z"}}}}
		v := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, b, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: true})
		// The place step is the next one (not a failure: Mem is healthy), with the choice; the mailbox comes after it.
		next := -1
		for i, s := range v.Steps {
			if s.Look != "done" {
				next = i
				break
			}
		}
		if next < 0 {
			t.Fatalf("%s: no next step", lang)
		}
		s := v.Steps[next]
		if s.ID != "space" || s.Look != "now" || s.Act != "pick" {
			t.Fatalf("%s: next step %q %q act %q, want space/now/pick", lang, s.ID, s.Look, s.Act)
		}
		if s.Title.Key != "bridge.pick_space.title" || s.Line == nil || s.Line.Key != "bridge.pick_space" {
			t.Fatalf("%s: step words %#v %#v", lang, s.Title, s.Line)
		}
		if len(s.Choices) != 3 || s.Choices[0].ID != "p1" || s.Choices[2].Label != "Notes" || s.Choices[2].Fact == nil || s.Choices[2].Fact.Kind != "lastWritten" {
			t.Fatalf("%s: choices %#v", lang, s.Choices)
		}
		// The line is the honest one: never the "make one" no_space words.
		if L.T(s.Line.Key, s.Line.Args...) == L.T("bridge.no_space") {
			t.Fatalf("%s: the step says no place exists while three do", lang)
		}
		after := false
		for _, st := range v.Steps[next:] {
			if st.ID == "mailbox" {
				after = st.Look == "later"
			}
		}
		if !after {
			t.Fatalf("%s: the mailbox step is not after the choice: %#v", lang, v.Steps)
		}

		// On Memory (no mailbox step) the place step is not shown: memory itself works.
		mem := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, b, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: false})
		for _, st := range mem.Steps {
			if st.ID == "space" {
				t.Fatalf("%s: Memory shows the place step", lang)
			}
		}
	}
}

func TestMemSpaceFact(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := memApp(t, lang, "on")
		L := app.L
		cases := []struct {
			f    *protocol.BridgeSpaceFact
			want string
		}{
			{&protocol.BridgeSpaceFact{Kind: "memories", N: 1284}, L.T("bridge.pick_space.fact.memories", "1,284")},
			{&protocol.BridgeSpaceFact{Kind: "lastWritten", At: "2026-11-26T18:00:00Z"}, L.T("bridge.pick_space.fact.written", app.agoLong("2026-11-26T18:00:00Z"))},
			{&protocol.BridgeSpaceFact{Kind: "readers", N: 1}, L.T("bridge.pick_space.fact.only_you")},
			{&protocol.BridgeSpaceFact{Kind: "readers", N: 7}, L.T("bridge.pick_space.fact.readers", "7")},
			{&protocol.BridgeSpaceFact{Kind: "id", Text: "4e742092"}, L.T("bridge.pick_space.fact.id", "4e742092")},
			{&protocol.BridgeSpaceFact{Kind: "description", Text: "Work notes"}, "Work notes"},
			{nil, ""},
		}
		for i, c := range cases {
			if got := app.memSpaceFact(c.f); got != c.want {
				t.Fatalf("%s case %d: %q, want %q", lang, i, got, c.want)
			}
		}
	}
}

// D755 (D705 (4)): Mem's own answer is the place, without asking. The setup's place step
// says one line (「你的 agent 在「X」里找我」) with 换个地方 behind it; the other places are drawn only
// after 换个地方. On Memory the step stays the file fact. The web's twin is
// apps/web/test/mem-pick-space-284.test.ts.
func TestMemSpaceOneLineAndChange(t *testing.T) {
	space := &protocol.BridgeSpace{ID: "p3", Label: "Notes"}
	cands := []protocol.BridgeSpace{
		{ID: "p1", Label: "Only me", Fact: &protocol.BridgeSpaceFact{Kind: "memories", N: 1284}},
		{ID: "p2", Label: "Journal", Fact: &protocol.BridgeSpaceFact{Kind: "memories", N: 37}},
		{ID: "p3", Label: "Notes", Fact: &protocol.BridgeSpaceFact{Kind: "lastWritten", At: "2026-11-26T18:00:00Z"}},
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, why := range []string{"mem_target", "mem_default", "recommended", "picked"} {
			b := &protocol.BridgeView{State: "ready", Identity: "ducter", Home: "hel", Where: "cloud", Space: space, PlaceWhy: why, Candidates: cands}
			v := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, b, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: true})
			var s *setupStepView
			for i := range v.Steps {
				if v.Steps[i].ID == "space" {
					s = &v.Steps[i]
				}
			}
			if s == nil || s.Look != "done" || s.Act != "none" {
				t.Fatalf("%s %s: the place step is %#v", lang, why, s)
			}
			// One line: the place by Mem's own name, no second line, the rows behind 换个地方.
			if s.Title.Key != "memsetup.space.found" || len(s.Title.Args) != 1 || s.Title.Args[0] != "Notes" {
				t.Fatalf("%s %s: title %#v", lang, why, s.Title)
			}
			if s.Line != nil || !s.Change || len(s.Choices) != 3 || s.Current != "p3" {
				t.Fatalf("%s %s: line/change/choices/current = %#v/%v/%d/%q", lang, why, s.Line, s.Change, len(s.Choices), s.Current)
			}
			for _, c := range s.Choices {
				if c.Label == "p1" || c.Label == "p2" || c.Label == "p3" {
					t.Fatalf("%s %s: a row names a bare id: %q", lang, why, c.Label)
				}
			}
			// On Memory (no mailbox step) the place is the file fact, with no agent words and no 换个地方.
			mv := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, b, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: false})
			for _, st := range mv.Steps {
				if st.ID == "space" && (st.Title.Key != "memsetup.space.done" || st.Line == nil || st.Line.Key != "memsetup.space.line" || st.Change || len(st.Choices) != 0) {
					t.Fatalf("%s %s: Memory's place step %#v", lang, why, st)
				}
			}
			// With one place only there is nothing to 换个地方 to.
			one := &protocol.BridgeView{State: "ready", Identity: "ducter", Home: "hel", Space: space, PlaceWhy: why}
			ov := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, one, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: true})
			for _, st := range ov.Steps {
				if st.ID == "space" && (st.Change || len(st.Choices) != 0) {
					t.Fatalf("%s %s: one place offers 换个地方: %#v", lang, why, st)
				}
			}
		}
	}
}

// D755 (D705 (4)): the drawn place step says one line and draws no other place until 换个地方 is
// tapped; the rows then name every place by its label, a private one in words.
func TestMemSpaceChangeDrawsListBehind(t *testing.T) {
	space := &protocol.BridgeSpace{ID: "p3", Label: "Notes"}
	cands := []protocol.BridgeSpace{
		{ID: "p1", Label: "Only me", Fact: &protocol.BridgeSpaceFact{Kind: "readers", N: 1}},
		{ID: "p2", Label: "Journal", Fact: &protocol.BridgeSpaceFact{Kind: "memories", N: 37}},
		{ID: "p3", Label: "Notes", Fact: &protocol.BridgeSpaceFact{Kind: "lastWritten", At: "2026-11-26T18:00:00Z"}},
	}
	frames := func(tt *ui.Tester) {
		for i := 0; i < 3; i++ {
			tt.Advance(120 * time.Millisecond)
			tt.Frame()
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, _ := memApp(t, lang, "on")
		app.S.Bridge = &protocol.BridgeView{State: "ready", Identity: "ducter", Home: "hel", Where: "cloud", Version: "0.10.126", Space: space, PlaceWhy: "mem_target", Candidates: cands}
		app.openTab(TabPeers)
		tt := ui.NewTesterWith(app.View, 1180, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		frames(tt)
		if _, ok := tt.Find(L.T("memsetup.space.found", "Notes")); !ok {
			t.Fatalf("%s: the one line is missing: %q", lang, tt.Texts())
		}
		// The list is behind the control: the other places are not on the step at rest.
		for _, other := range []string{"Only me", "Journal"} {
			if _, ok := tt.Find(other); ok {
				t.Fatalf("%s: %q is drawn before 换个地方: %q", lang, other, tt.Texts())
			}
		}
		if err := tt.Click(L.T("memsetup.space.change")); err != nil {
			t.Fatalf("%s: no 换个地方: %v", lang, err)
		}
		frames(tt)
		for _, want := range []string{"Only me", "Journal", "Notes", L.T("bridge.pick_space.fact.only_you")} {
			if _, ok := tt.Find(want); !ok {
				t.Fatalf("%s: %q is not drawn after 换个地方: %q", lang, want, tt.Texts())
			}
		}
	}
}

// D755 (D705 (4)): the place pick is not an Overview need. Bridge is optional, and nothing is
// lost while it waits; the one line lives on the setup's place step. The pane row and its step stay.
func TestMemPickSpaceNoOverviewNeed(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, _ := memApp(t, lang, "on")
		app.S.Bridge = &protocol.BridgeView{State: "pick_space", Identity: "ducter", Home: "hel", Candidates: []protocol.BridgeSpace{{ID: "p1", Label: "Only me"}, {ID: "p2", Label: "Notes"}}}
		for _, n := range app.setNeeds() {
			if n.key == "need.mem.pick_space" {
				t.Fatalf("%s: Overview still asks for the place pick", lang)
			}
		}
		if got := app.homeMem(); got == L.T("home.mem.pick_space") {
			t.Fatalf("%s: the 记得 line still says the place is unpicked: %q", lang, got)
		}
		// The state itself is still known: its pane row and setup step are where the person acts.
		v := memStateOf(app.S.Mem, app.S.Bridge, "hel", "")
		if v == nil || v.State != "pick_space" || v.Title.Key != "bridge.pick_space.title" {
			t.Fatalf("%s: the pane row is gone: %#v", lang, v)
		}
	}
}
