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

// D677 (lead review): the agent's message whose words its report says again
// is drawn once, as the card; words that differ stay (an identity, not a likeness).
func TestSaidOnce(t *testing.T) {
	body := []Block{
		{K: "voice", Seq: 1, Text: "#11230 is open:  all 64 tests pass."},
		{K: "steps", Seq: 2},
		{K: "report", Seq: 3, Text: "#11230 is open: all 64 tests pass."},
		{K: "voice", Seq: 4, Text: "Merged by Tide."},
		{K: "report", Seq: 5, Text: "#11230 merged by Tide."},
	}
	got := saidOnce(body)
	var seqs []int64
	for _, b := range got {
		seqs = append(seqs, b.Seq)
	}
	if !reflect.DeepEqual(seqs, []int64{2, 3, 4, 5}) {
		t.Errorf("saidOnce kept %v", seqs)
	}
}
