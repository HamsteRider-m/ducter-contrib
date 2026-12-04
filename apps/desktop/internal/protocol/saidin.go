package protocol

import "github.com/wey-gu/ducter/apps/desktop/internal/lang"

// D-PENDING (the hello in the viewer's language; packages/protocol
// src/said-in.ts): words the home's own code writes into the Log (the
// partner's first words, the answer to a look, the line the first time the
// home can think) carry a rendering in every language with a table. Each
// app shows the one for its own interface, so the hello is in the person's
// language whichever app opened the home first, and it follows a switch of
// the interface's language. Text stays the words as said; the Log is never
// rewritten for it.

// SaidIn is one language's rendering of a code-written message.
type SaidIn struct {
	Text      string       `json:"text"`
	Starts    []FirstStart `json:"starts,omitempty"`
	BlindLine string       `json:"blindLine,omitempty"`
}

// ShownIn is the message as an interface in locale reads it: the
// rendering on the locale's fallback chain, else the message unchanged.
func (m *AIMsg) ShownIn(locale string) *AIMsg {
	if m == nil || len(m.InLang) == 0 {
		return m
	}
	for _, c := range lang.FallbackChain(locale) {
		v, ok := m.InLang[c]
		if !ok {
			continue
		}
		out := *m
		out.Text = v.Text
		if m.First != nil {
			fw := *m.First
			if v.Starts != nil {
				fw.Starts = v.Starts
			}
			if v.BlindLine != "" {
				fw.BlindLine = v.BlindLine
			}
			out.First = &fw
		}
		return &out
	}
	return m
}
