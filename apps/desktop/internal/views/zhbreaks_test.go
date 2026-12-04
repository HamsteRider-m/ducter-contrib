package views

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// D-PENDING: on the Mac a Chinese line breaks between words, never inside one. Core Text breaks
// between any two Chinese characters, so keepClauses and keepWords hold every word whole with word
// joiners: each word the web's real zh lines name (apps/web/test/fixtures/zh-words.json) is joined,
// and what is copied or read is the line as written.
func TestKeepClausesKeepsWordsWhole(t *testing.T) {
	b, err := os.ReadFile(filepath.Join("..", "..", "..", "web", "test", "fixtures", "zh-words.json"))
	if err != nil {
		t.Fatal(err)
	}
	var f struct {
		Lines []struct {
			Text string   `json:"text"`
			Keep []string `json:"keep"`
		} `json:"lines"`
	}
	if err := json.Unmarshal(b, &f); err != nil {
		t.Fatal(err)
	}
	j := string(wordJoiner)
	for _, l := range f.Lines {
		for name, kept := range map[string]string{"keepClauses": keepClauses(l.Text), "keepWords": keepWords(l.Text)} {
			for _, w := range l.Keep {
				joined := strings.Join(strings.Split(w, ""), j)
				if !strings.Contains(kept, joined) {
					t.Errorf("%s: %s not kept whole in %q", name, w, kept)
				}
			}
			if asSaid(kept) != l.Text {
				t.Errorf("%s changed the words: %q", name, kept)
			}
		}
		if got := unautospace(keepClauses(l.Text)); strings.ReplaceAll(got, string(noBreakSpace), " ") != l.Text {
			t.Errorf("copied text changed: %q", got)
		}
		// Words, not clauses alone: a long line still has places to break between its words.
		if r := []rune(l.Text); len(r) > 30 {
			n := 0
			for _, x := range r {
				if isHan(x) {
					n++
				}
			}
			if strings.Count(keepClauses(l.Text), j) >= n-1 {
				t.Errorf("no break left in %q", l.Text)
			}
		}
	}
}
