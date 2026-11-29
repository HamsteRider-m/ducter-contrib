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
