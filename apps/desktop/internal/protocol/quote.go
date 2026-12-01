package protocol

import (
	"regexp"
	"strings"
	"unicode/utf8"
)

// D737 (#307): 引用 / Quote, the Go mirror of packages/protocol/src/quote.ts.
// Words selected in a message become a numbered chip in the conversation's
// composer with an optional note; the next send carries them as Send.Quotes;
// the home checks each against its message and logs a QuoteRef inside the
// user_msg.

// QuotesMax is how many quotes ride with one send (QUOTES_MAX).
const QuotesMax = 8

// QuoteMax is a quote's words, in code points (QUOTE_MAX).
const QuoteMax = 600

// QuoteNoteMax is the person's note on a quote, in code points (QUOTE_NOTE_MAX).
const QuoteNoteMax = 280

// QuoteLabelMax is a chip's label, quotation marks included (QUOTE_LABEL_MAX).
const QuoteLabelMax = 42

// QuoteWant is a client's half of one quote: the message (and a find in it),
// the words picked, the note.
type QuoteWant struct {
	ID     string `json:"id"`
	Seq    int64  `json:"seq"`
	FindID string `json:"findId,omitempty"`
	Part   string `json:"part"`
	Note   string `json:"note,omitempty"`
}

// QuoteRef is one quote as the home logged it: ReplyRef's anchor, never an
// answer.
type QuoteRef struct {
	N          int        `json:"n"`
	ID         string     `json:"id"`
	Seq        int64      `json:"seq"`
	From       string     `json:"from"`
	Kind       string     `json:"kind"`
	Quote      string     `json:"quote"`
	Clipped    bool       `json:"clipped,omitempty"`
	TS         string     `json:"ts"`
	TaskIDs    []string   `json:"taskIds,omitempty"`
	DecisionID string     `json:"decisionId,omitempty"`
	FindID     string     `json:"findId,omitempty"`
	Media      []MediaRef `json:"media,omitempty"`
	Note       string     `json:"note,omitempty"`
	Found      bool       `json:"found"`
	Code       bool       `json:"code,omitempty"`
	Open       bool       `json:"open,omitempty"`
}

var (
	quoteSpace = regexp.MustCompile(`\s+`)
	quoteTail  = regexp.MustCompile(`[\s,.;:，。；：、]+$`)
	quoteLead  = regexp.MustCompile(`^\s*\n`)
	quoteEnd   = regexp.MustCompile(`\s+$`)
)

// ClipPart is at most n code points, cut at a word (anywhere in CJK), with an
// ellipsis when cut. Prose comes out on one line; a code quote (keepLines)
// keeps its lines and indentation, only its ends trimmed. As clipPart.
func ClipPart(s string, n int, keepLines bool) (string, bool) {
	var t string
	if keepLines {
		t = strings.ReplaceAll(strings.ReplaceAll(s, "\r\n", "\n"), "\r", "\n")
		t = quoteEnd.ReplaceAllString(quoteLead.ReplaceAllString(t, ""), "")
	} else {
		t = strings.TrimSpace(quoteSpace.ReplaceAllString(s, " "))
	}
	if utf8.RuneCountInString(t) <= n {
		return t, false
	}
	cs := []rune(t)
	cut := cs[:n-1]
	sp := -1
	for i := len(cut) - 1; i >= 0; i-- {
		if cut[i] == ' ' || cut[i] == '\n' {
			sp = i
			break
		}
	}
	if sp > 0 && float64(sp) > float64(len(cut))*0.6 && !quoteCJKAround(cut, sp) {
		cut = cut[:sp]
	}
	return quoteTail.ReplaceAllString(string(cut), "") + "…", true
}

// quoteCJKAround is clipPart's CJK test on the runes around a space.
func quoteCJKAround(rs []rune, i int) bool {
	for j := max(0, i-1); j < min(len(rs), i+2); j++ {
		if quoteCJK(rs[j]) {
			return true
		}
	}
	return false
}

func quoteCJK(r rune) bool {
	return (r >= 0x3040 && r <= 0x30FF) || (r >= 0x3400 && r <= 0x9FFF) || (r >= 0xAC00 && r <= 0xD7AF)
}

// QuoteLabel is a chip's label: the quote in the language's own marks
// (「…」 in zh, “…” in en), one line, cut. As quoteLabel.
func QuoteLabel(s, lang string) string {
	words, _ := ClipPart(strings.TrimSpace(quoteSpace.ReplaceAllString(s, " ")), QuoteLabelMax-2, false)
	if strings.HasPrefix(lang, "zh") {
		return "「" + words + "」"
	}
	return "“" + words + "”"
}
