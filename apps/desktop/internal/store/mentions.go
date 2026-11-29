package store

import (
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// SlashKey is a / list's key (#295): the place it belongs to (the partner's
// "", a task's id, or a New task's "new"), the agent it was read with, the
// computer and the folder. A different Who or Where is a different list, so
// a /switch never reads the old catalog as the new one's.
func SlashKey(taskID, harness, device, cwd string) string {
	return taskID + "\x00" + harness + "\x00" + device + "\x00" + cwd
}

// slashPlace is an answer's place component: the task it names, "new" for a
// New task's (an agent with no task), or "" for the partner's.
func slashPlace(f *protocol.SlashList) string {
	switch {
	case f.TaskID != "":
		return f.TaskID
	case f.Harness != "":
		return "new"
	}
	return ""
}

// MentionsState is what the composers' @ and / lists hold (D534): the newest
// @ answer and each place's / list, by SlashKey (#295), with when it came.
type MentionsState struct {
	List  *protocol.MentionList
	Slash map[string]*protocol.SlashList
	// SlashAt is when each / answer landed, unix milliseconds, by SlashKey.
	SlashAt map[string]int64
	// Version bumps on every answer.
	Version int
}

func (s *Store) applyMentions(f protocol.ServerFrame) {
	if f.Mentions != nil {
		s.Mentions.List = f.Mentions
	}
	if f.Slash != nil {
		if s.Mentions.Slash == nil {
			s.Mentions.Slash = map[string]*protocol.SlashList{}
		}
		if s.Mentions.SlashAt == nil {
			s.Mentions.SlashAt = map[string]int64{}
		}
		key := SlashKey(slashPlace(f.Slash), f.Slash.Harness, f.Slash.Device, f.Slash.Cwd)
		s.Mentions.Slash[key] = f.Slash
		s.Mentions.SlashAt[key] = time.Now().UnixMilli()
	}
	s.Mentions.Version++
}
