package store

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #304: an older Log's card for an early open that never started is withdrawn from the message.
func TestD304WithdrawnSubjectCard(t *testing.T) {
	s := New()
	card := protocol.SubjectCard{Key: "task:early", MsgSeq: 1, Title: "Fix the test", State: protocol.SubjectFailed, Line: "not started", TaskID: "early", At: "2026-11-30T09:00:00Z"}
	s.Apply(events(
		ev(1, "channel", protocol.KindUserMsg, protocol.UserMsg{Text: "先修一下下载页。"}),
		ev(2, "channel", protocol.KindSubjectCard, protocol.SubjectCardBody{Card: card}),
		ev(3, "channel", protocol.KindSubjectCard, protocol.SubjectCardBody{Card: card, Removed: true}),
	))
	for _, e := range s.Channel {
		if e.FirstSeq == 1 {
			if len(e.Cards) != 0 {
				t.Fatalf("withdrawn card still drawn: %+v", e.Cards)
			}
			return
		}
	}
	t.Fatal("the message row is missing")
}
