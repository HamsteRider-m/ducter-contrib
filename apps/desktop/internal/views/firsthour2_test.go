package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// research/264 finding 5: the hello said with nothing to think drops its blind sentence once the
// first screen says the home can think, and only then; the Log's text itself is never changed.
func TestHelloTextOnceTheHomeCanThink(t *testing.T) {
	blind := "One thing first: I have nothing to think with yet."
	text := "Good afternoon, I'm Ducter. " + blind
	fw := &protocol.FirstWords{BlindLine: blind}
	a := &App{S: &store.Store{}}
	if got := a.helloText(text, fw); got != text {
		t.Fatalf("nothing known yet: %q", got)
	}
	a.S.First = &protocol.FirstScreen{NoBrain: true}
	if got := a.helloText(text, fw); got != text {
		t.Fatalf("still blind: %q", got)
	}
	a.S.First = &protocol.FirstScreen{}
	if got := a.helloText(text, fw); got != "Good afternoon, I'm Ducter." {
		t.Fatalf("able: %q", got)
	}
	if got := a.helloText(text, &protocol.FirstWords{}); got != text {
		t.Fatalf("an older hello: %q", got)
	}
}

// research/264 finding 9: Your devices' home row says nothing there can think yet, by the home's
// own word (its first screen), in the needs ink; a home that can think keeps "I run here".
func TestHomeRowSaysNoAgentYet(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		a := New(&store.Store{}, theme.Pebble(), i18n.New(lang))
		home := &protocol.DeviceView{ID: "local", Name: "Mac", Home: true, State: protocol.DeviceAwake}
		a.S.First = &protocol.FirstScreen{NoBrain: true}
		if w, ink := a.listWord(home); w != a.L.T("list.state.home.blind") || ink != a.T.NeedsYou.Ink {
			t.Fatalf("%s blind: %q", lang, w)
		}
		a.S.First = &protocol.FirstScreen{}
		if w, _ := a.listWord(home); w == a.L.T("list.state.home.blind") {
			t.Fatalf("%s able: %q", lang, w)
		}
	}
}
