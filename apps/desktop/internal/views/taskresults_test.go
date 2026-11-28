package views

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D677: the web's results.ts and this port say the same of the same events
// (packages/protocol/fixtures/results.json).
func TestResultsFixtures(t *testing.T) {
	data, err := os.ReadFile("../../../../packages/protocol/fixtures/results.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name   string              `json:"name"`
		Events []protocol.LogEvent `json:"events"`
		Want   struct {
			Facts [][2]json.RawMessage `json:"facts"`
			Again []int64              `json:"again"`
			Runs  []againRun           `json:"runs"`
			News  [][2]json.RawMessage `json:"news"`
		} `json:"want"`
	}
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	for _, c := range cases {
		r := resultsOf(c.Events)
		var facts [][2]any
		for _, seq := range r.order {
			facts = append(facts, [2]any{seq, r.facts[seq]})
		}
		got, _ := json.Marshal(facts)
		want, _ := json.Marshal(c.Want.Facts)
		if !jsonEqual(got, want) {
			t.Errorf("%s: facts\n got %s\nwant %s", c.Name, got, want)
		}
		var again []int64
		for _, seq := range r.order {
			if r.again[seq] {
				again = append(again, seq)
			}
		}
		if !reflect.DeepEqual(again, c.Want.Again) {
			t.Errorf("%s: again %v, want %v", c.Name, again, c.Want.Again)
		}
		gr, _ := json.Marshal(r.runs)
		wr, _ := json.Marshal(c.Want.Runs)
		if !jsonEqual(gr, wr) {
			t.Errorf("%s: runs\n got %s\nwant %s", c.Name, gr, wr)
		}
		news := [][2]any{}
		for _, tu := range turnsOf(blocksOf("claude-code", c.Events, false)) {
			if tu.Prompt != nil && tu.Prompt.K == "partner" && tu.Prompt.News != nil {
				news = append(news, [2]any{tu.Prompt.Seq, tu.Prompt.News})
			}
		}
		gn, _ := json.Marshal(news)
		wn, _ := json.Marshal(c.Want.News)
		if !jsonEqual(gn, wn) {
			t.Errorf("%s: news\n got %s\nwant %s", c.Name, gn, wn)
		}
	}
}

func jsonEqual(a, b []byte) bool {
	var x, y any
	_ = json.Unmarshal(a, &x)
	_ = json.Unmarshal(b, &y)
	return reflect.DeepEqual(x, y)
}

// D680 (after D677's lead review): a result is said once. (a) The agent's
// message whose words its report says again is the card only (an identity,
// never a likeness). (b) The turn's last message, when a report follows
// directly (no step, no other message between), is the card only too, its
// own words one tap away on the card. The web: said-once.test.ts.
func TestSaidOnce(t *testing.T) {
	seqs := func(bs []Block) []int64 {
		var out []int64
		for _, b := range bs {
			out = append(out, b.Seq)
		}
		return out
	}
	same := func(t *testing.T, b Block, want ...any) {
		t.Helper()
		if want == nil {
			if b.Said != nil {
				t.Errorf("seq %d kept said %+v", b.Seq, *b.Said)
			}
			return
		}
		if b.Said == nil {
			t.Fatalf("seq %d has no said", b.Seq)
		}
		if b.Said.Seq != want[0].(int64) || b.Said.Text != want[1].(string) {
			t.Errorf("seq %d said %+v, want %v %q", b.Seq, *b.Said, want[0], want[1])
		}
	}
	t.Run("identical words are the card only, with no second tap", func(t *testing.T) {
		body := []Block{
			{K: "voice", Seq: 1, Text: "#11230 is open:  all 64 tests pass."},
			{K: "steps", Seq: 2},
			{K: "report", Seq: 3, Text: "#11230 is open: all 64 tests pass."},
		}
		got := saidOnce(body)
		if !reflect.DeepEqual(seqs(got), []int64{2, 3}) {
			t.Errorf("saidOnce kept %v", seqs(got))
		}
		same(t, got[1])
	})
	t.Run("the last message directly before the report, its words one tap away", func(t *testing.T) {
		body := []Block{
			{K: "voice", Seq: 1, Text: "独立复审通过，两条评审意见均已解决。", Full: 42000},
			{K: "report", Seq: 2, Text: "独立复审完成，两条行内意见均已解决。"},
		}
		got := saidOnce(body)
		if !reflect.DeepEqual(seqs(got), []int64{2}) {
			t.Errorf("saidOnce kept %v", seqs(got))
		}
		same(t, got[0], int64(1), "独立复审通过，两条评审意见均已解决。")
		if got[0].Said.Full != 42000 {
			t.Errorf("said full %d, want 42000", got[0].Said.Full)
		}
	})
	t.Run("a step or another message between them keeps both", func(t *testing.T) {
		stepped := []Block{
			{K: "voice", Seq: 1, Text: "Independent review passed."},
			{K: "steps", Seq: 2},
			{K: "report", Seq: 3, Text: "Independent review is done."},
		}
		if got := saidOnce(stepped); !reflect.DeepEqual(seqs(got), []int64{1, 2, 3}) {
			t.Errorf("saidOnce kept %v", seqs(got))
		} else {
			same(t, got[2])
		}
		two := []Block{
			{K: "voice", Seq: 1, Text: "Reading the review."},
			{K: "steps", Seq: 2},
			{K: "voice", Seq: 3, Text: "Independent review passed."},
			{K: "report", Seq: 4, Text: "Independent review is done."},
		}
		got := saidOnce(two)
		// Only the last message is the one directly before the report; the earlier one stays.
		if !reflect.DeepEqual(seqs(got), []int64{1, 2, 4}) {
			t.Errorf("saidOnce kept %v", seqs(got))
		}
		same(t, got[2], int64(3), "Independent review passed.")
	})
	t.Run("identical text anywhere keeps the old rule", func(t *testing.T) {
		body := []Block{
			{K: "voice", Seq: 1, Text: "  Independent review passed. "},
			{K: "report", Seq: 2, Text: "A different summary."},
			{K: "report", Seq: 3, Text: "Independent review passed."},
		}
		got := saidOnce(body)
		if !reflect.DeepEqual(seqs(got), []int64{2, 3}) {
			t.Errorf("saidOnce kept %v", seqs(got))
		}
		same(t, got[0])
	})
	t.Run("a provider's error is a failure, not the agent's own words: it stays", func(t *testing.T) {
		body := []Block{
			{K: "voice", Seq: 1, Text: "⚠️ Error: RESOURCE_EXHAUSTED (code 429): rate limited"},
			{K: "report", Seq: 2, Text: "Waiting on the limit."},
		}
		got := saidOnce(body)
		if !reflect.DeepEqual(seqs(got), []int64{1, 2}) {
			t.Errorf("saidOnce kept %v", seqs(got))
		}
		same(t, got[1])
	})
	t.Run("a report with no message before it is untouched", func(t *testing.T) {
		got := saidOnce([]Block{{K: "report", Seq: 1, Text: "Done."}})
		if !reflect.DeepEqual(seqs(got), []int64{1}) {
			t.Errorf("saidOnce kept %v", seqs(got))
		}
		same(t, got[0])
	})
}
