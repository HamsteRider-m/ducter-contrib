package store

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #388: a write card whose write failed on Go and was asked again,
// corrected, folds away in the conversation; the retry card says the last
// try didn't go through (its question, set by the home). The same as
// apps/web/test/write-retry-388.test.tsx.
func TestRetriedWriteCardFolds388(t *testing.T) {
	for _, retry := range []bool{true, false} {
		s := New()
		seq := int64(0)
		ev := func(kind string, body any) protocol.LogEvent {
			seq++
			ts := time.Date(2026, 12, 3, 1, 0, int(seq), 0, time.UTC).Format(time.RFC3339)
			return protocol.NewEvent(seq, ts, "default", "channel", protocol.OriginSystem, kind, body)
		}
		second := &protocol.Decision{DecisionID: "d2", Question: "记一笔午饭 12.5？", GoLabel: "记上", DefaultOption: "hold"}
		if retry {
			second.Retries = "d1"
			second.Question = "上一次没成，这次改过了。" + second.Question
		}
		s.Apply(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
			ev(protocol.KindDecision, &protocol.Decision{DecisionID: "d1", Question: "记一笔午饭 12.5？", GoLabel: "记上", DefaultOption: "hold"}),
			ev(protocol.KindDecisionResolved, &protocol.DecisionResolved{DecisionID: "d1", Option: "go", By: "user"}),
			ev(protocol.KindDecision, second),
		}})
		if got := s.Retried("d1"); got != retry {
			t.Errorf("retry=%v: d1 folded = %v", retry, got)
		}
		if s.Retried("d2") {
			t.Errorf("retry=%v: the open retry card must stand", retry)
		}
	}
}
