package store

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D712 (the author's home, 0.1.117, 2026-11-30 09:55): after the person answered a task's question
// with 好 (Go), the Mac's header kept 「1 个待你处理」 until the task had actually posted the
// comments. An answered ask leaves the count the moment the home's answer snapshot lands: the
// question is closed (openAsks no longer holds it, D481) and the task's one truth lists it working
// (D712: it is acting on the Go), so it leaves 等你 and stands in 在做 at once.
func TestAnsweredAskLeavesNeedsYou(t *testing.T) {
	s := New()
	const question = "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？"
	// Before the answer: the question is open, the card says 等你 with what it waits for.
	needs := protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "question", WaitsFor: question}
	s.Apply(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{
		Tasks: []protocol.TaskCard{{TaskID: "t1", Title: "接手 100gle 的三个 PR", Attention: protocol.NeedsYou, Residency: protocol.Parked, Truth: &needs,
			LastReport: &protocol.Report{TaskID: "t1", State: "needs_input", Summary: "接手留言还没确认发出。"}}},
		Truth: &protocol.OnHandTruth{
			NeedsYou: []protocol.TruthItem{{TaskTruth: needs, TaskID: "t1"}},
			AsOf:     42,
		},
		OpenAsks: &protocol.OpenAsks{IDs: []string{"d1"}, AsOf: 42},
		Waiters:  []protocol.Waiter{},
	}})
	if b := s.Board(); b.Counts.NeedsYou != 1 || len(b.Lanes[LaneNeedsYou]) != 1 || b.Counts.Working != 0 {
		t.Fatalf("before the answer: counts %+v, needs lane %d", b.Counts, len(b.Lanes[LaneNeedsYou]))
	}

	// The person answers on the card: the home's answer snapshot lists it working and holds no
	// question (openAsks says the decision is closed, D481).
	working := protocol.TaskTruth{State: protocol.TruthWorking}
	s.Apply(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{
		Tasks: []protocol.TaskCard{{TaskID: "t1", Title: "接手 100gle 的三个 PR", Attention: protocol.Working, Residency: protocol.Parked, Truth: &working}},
		Truth: &protocol.OnHandTruth{
			NeedsYou: []protocol.TruthItem{},
			Working:  []protocol.TruthItem{{TaskTruth: working, TaskID: "t1"}},
			AsOf:     43,
		},
		OpenAsks: &protocol.OpenAsks{IDs: []string{}, AsOf: 43},
		Waiters:  []protocol.Waiter{},
	}})
	b := s.Board()
	if b.Counts.NeedsYou != 0 || len(b.Lanes[LaneNeedsYou]) != 0 {
		t.Fatalf("the answered ask still needs you: counts %+v, needs lane %d", b.Counts, len(b.Lanes[LaneNeedsYou]))
	}
	if b.Counts.Working != 1 || len(b.Lanes[LaneWorking]) != 1 {
		t.Fatalf("the task is not working on the Go: counts %+v, working lane %d", b.Counts, len(b.Lanes[LaneWorking]))
	}
	// The question is closed on this client too (D481): no open decision, no pending card.
	if open := s.OpenDecisions(); len(open) != 0 {
		t.Fatalf("an answered decision is still open: %+v", open)
	}
	if s.PendingDecision("t1") != nil {
		t.Fatal("an answered decision is still pending on the task")
	}
}
