package views

import (
	"slices"
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Issue #340: 我用的语言 / Languages I write in, under Replies in: the
// inferred ones shown as chosen with a line that says they were guessed; a
// tick sends the list, and the partner says one line after it.
func TestLanguagesIWriteIn(t *testing.T) {
	for _, l := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent := iaApp(t, l)
		f := settingsFrame()
		f.Settings.Languages = &protocol.YourLanguages{Tags: []string{"pt", "en"}, By: "inferred", Heard: []string{"pt"}}
		app.Receive(f)
		app.OpenPartner()
		tt := ui.NewTesterWith(app.View, 1280, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		row, guess, sep := "你用的语言", "按你写过的话猜的", "、"
		if l == i18n.EN {
			row, guess, sep = "Languages you write in", "Guessed from what you've written", ", "
		}
		shown := "Português" + sep + "English"
		for _, want := range []string{row, guess, shown} {
			if !hasText(tt, want) {
				t.Fatalf("%s: no %q in %q", l, want, tt.Texts())
			}
		}
		if err := tt.Click(shown); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		tt.Frame()
		*sent = nil
		if err := tt.Click("Português (Brasil)"); err != nil {
			t.Fatalf("%s: no Português (Brasil) in the open list: %v", l, err)
		}
		tt.Frame()
		var got []string
		for _, x := range *sent {
			if s, ok := x.(protocol.SettingsSet); ok && s.Patch.Languages != nil {
				got = *s.Patch.Languages
			}
		}
		if !slices.Equal(got, []string{"pt", "en", "pt-BR"}) {
			t.Errorf("%s: a tick sent %v", l, got)
		}
		// The list stays open for the next tick; the guessed line goes.
		if !hasText(tt, "Русский") {
			t.Errorf("%s: the list closed after a tick: %q", l, tt.Texts())
		}
		if hasText(tt, guess) {
			t.Errorf("%s: still says guessed after a choice", l)
		}
		said := "好，以后认你写的语言，只在 Português、English、Português (Brasil) 里挑。"
		if l == i18n.EN {
			said = "Got it: when I read what you write, I'll pick from Português, English, Português (Brasil)."
		}
		for i := 0; i < 3; i++ {
			tt.Frame()
		}
		if !hasText(tt, said) {
			t.Errorf("%s: no word after the change: %q", l, tt.Texts())
		}
	}
}

func TestLangsOrder(t *testing.T) {
	order, more := langsOrder([]string{"pt-BR", "en"})
	if order[0] != "pt-BR" || order[1] != "en" {
		t.Fatalf("the person's own first: %v", order)
	}
	if len(slices.DeleteFunc(slices.Clone(order), func(x string) bool { return x != "en" })) != 1 {
		t.Errorf("English twice: %v", order)
	}
	if more < 0 || order[more] != "nl" {
		t.Errorf("More languages opens at %d (%v)", more, order)
	}
}
