package zhbreak

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type fixture struct {
	Lines []struct {
		Key  string   `json:"key"`
		Text string   `json:"text"`
		Keep []string `json:"keep"`
	} `json:"lines"`
}

// The web's real zh lines and the words in each that must never break (apps/web/test/fixtures).
func readFixture(t *testing.T) fixture {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("..", "..", "..", "web", "test", "fixtures", "zh-words.json"))
	if err != nil {
		t.Fatal(err)
	}
	var f fixture
	if err := json.Unmarshal(b, &f); err != nil {
		t.Fatal(err)
	}
	if len(f.Lines) < 24 {
		t.Fatalf("only %d lines", len(f.Lines))
	}
	return f
}

// The Mac and the web score with one model: phrase_zh.json is the web's phrase-zh.json byte for byte.
func TestModelIsTheWebs(t *testing.T) {
	web, err := os.ReadFile(filepath.Join("..", "..", "..", "web", "src", "phrase-zh.json"))
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(web, modelJSON) {
		t.Fatal("phrase_zh.json differs from apps/web/src/phrase-zh.json")
	}
}

// D-PENDING: no break inside a word each line names, none at a run's edge, none in a clause's last four.
func TestBreaksNeverInsideAWord(t *testing.T) {
	for _, l := range readFixture(t).Lines {
		rs := []rune(l.Text)
		b := Breaks(rs)
		for _, w := range l.Keep {
			wr := []rune(w)
			for i := 0; i+len(wr) <= len(rs); i++ {
				if string(rs[i:i+len(wr)]) != w {
					continue
				}
				for k := i + 1; k < i+len(wr); k++ {
					if b[k] {
						t.Errorf("%s broken as %s / %s in %s", w, string(rs[i:k]), string(rs[k:i+len(wr)]), l.Text)
					}
				}
			}
		}
		for k := range b {
			if !isHan(rs[k-1]) || !isHan(rs[k]) || k < 2 || !isHan(rs[k-2]) || k+1 >= len(rs) || !isHan(rs[k+1]) {
				t.Errorf("a break at a run's edge (%d) in %s", k, l.Text)
			}
			j := k
			for j < len(rs) && isHan(rs[j]) {
				j++
			}
			if (j == len(rs) || strings.ContainsRune(ClauseEnd, rs[j])) && j-k < Tail {
				t.Errorf("a break in a clause's last four (%d) in %s", k, l.Text)
			}
		}
	}
}

// Core Foundation's tokenizer, like ICU's segmenter on the web, splits common words alone (why it is
// never trusted alone); with BudouX they agree on where words start.
func TestPlatformSegmenterAlone(t *testing.T) {
	ws := wordStarts([]rune("CI 有两种修法，先试改动小的那个？"))
	if ws == nil {
		t.Skip("no platform segmenter on this OS")
	}
	set := map[int]bool{}
	for _, k := range ws {
		set[k] = true
	}
	// 修|法 (the 7th rune starts 法).
	if !set[7] {
		t.Errorf("expected the tokenizer to split 修法: %v", ws)
	}
	if got := Breaks([]rune("CI 有两种修法，先试改动小的那个？")); got[7] {
		t.Error("修法 broken")
	}
}

// Fast: a long reply is laid out in well under a frame.
func TestBreaksFast(t *testing.T) {
	var sb strings.Builder
	for _, l := range readFixture(t).Lines {
		sb.WriteString(l.Text)
	}
	long := []rune(strings.Repeat(sb.String(), 3) + "。")
	start := time.Now()
	Breaks(long)
	if d := time.Since(start); d > 100*time.Millisecond {
		t.Errorf("a %d-character text took %s", len(long), d)
	}
}
