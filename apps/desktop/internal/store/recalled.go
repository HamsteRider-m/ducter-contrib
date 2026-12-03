package store

import "github.com/wey-gu/ducter/apps/desktop/internal/protocol"

// Recalled is one 想起了 / Remembered line (D304): the memory a reply leaned
// on, and the seq of its own event (what Forget names).
type Recalled struct {
	Seq int64
	protocol.MemoryRecalled
}

// RecalledFor is the 想起了 line under the message at seq, unless the person
// had it forgotten on any client (MemView.Forgotten).
// Listed is the whole-list line under a message (D689): the seq of
// its own event.
type Listed struct {
	Seq int64
	protocol.MemoryListed
}

// ListedFor is the whole-list line under the message at seq, if any.
func (s *Store) ListedFor(seq int64) *Listed {
	return s.Listed[seq]
}

func (s *Store) RecalledFor(seq int64) *Recalled {
	r := s.Recalled[seq]
	if r == nil {
		return nil
	}
	if s.Mem != nil {
		for _, f := range s.Mem.Forgotten {
			if f == r.Seq {
				return nil
			}
		}
	}
	return r
}

// SetLine is one setting line (D-PENDING, 说一声就改) with its own seq.
type SetLine struct {
	Seq int64
	protocol.SettingSaid
}
