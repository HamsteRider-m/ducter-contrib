package store

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func slashFrame(l *protocol.SlashList) protocol.ServerFrame {
	return protocol.ServerFrame{T: "slash_list", Slash: l}
}

// #295: every / answer lands under its own (task, agent, computer, folder)
// key, stamped when it came, so a /switch to another Who or Where is a new
// list at once and an old answer is never read as the new one's.
func TestSlashAnswersKeyedAndStamped(t *testing.T) {
	s := New()
	now := time.Now().UnixMilli()
	task := &protocol.SlashList{ID: "s1", TaskID: "t1", Harness: "codex", Device: "m1", Entries: []protocol.SlashEntry{{Name: "review", Group: "skills"}}}
	s.Apply(slashFrame(task))
	key := SlashKey("t1", "codex", "m1", "")
	if got := s.Mentions.Slash[key]; got != task {
		t.Fatalf("the task's answer is not under %q: %+v", key, s.Mentions.Slash)
	}
	if at := s.Mentions.SlashAt[key]; at < now || at > time.Now().UnixMilli() {
		t.Errorf("SlashAt = %d, want about %d", at, now)
	}
	// A second answer under another key (an agent switched) doesn't touch the first.
	other := &protocol.SlashList{ID: "s2", TaskID: "t1", Harness: "claude-code", Device: "m1"}
	s.Apply(slashFrame(other))
	if s.Mentions.Slash[SlashKey("t1", "claude-code", "m1", "")] != other {
		t.Error("the switched answer didn't land under its own key")
	}
	if s.Mentions.Slash[key] != task {
		t.Error("the first answer was overwritten by another key's")
	}
	// A New task's answer (no task; the agent, computer and folder) reads as "new".
	nt := &protocol.SlashList{ID: "s3", Harness: "codex", Device: "m2", Cwd: "/repo", Entries: []protocol.SlashEntry{{Name: "ship", Group: "skills", Ref: &protocol.Ref{Kind: "skill", ID: "ship", Label: "ship"}}}}
	s.Apply(slashFrame(nt))
	if s.Mentions.Slash[SlashKey("new", "codex", "m2", "/repo")] != nt {
		t.Errorf("a New task's answer is not under %q", SlashKey("new", "codex", "m2", "/repo"))
	}
	// The partner's answer is its own key.
	ph := &protocol.SlashList{ID: "s4"}
	s.Apply(slashFrame(ph))
	if s.Mentions.Slash[SlashKey("", "", "", "")] != ph {
		t.Error("the partner's answer is not under its own key")
	}
	if len(s.Mentions.Slash) != 4 || len(s.Mentions.SlashAt) != 4 || s.Mentions.Version != 4 {
		t.Errorf("maps: %d / %d answers, version %d", len(s.Mentions.Slash), len(s.Mentions.SlashAt), s.Mentions.Version)
	}
}

func TestSlashKeyDistinct(t *testing.T) {
	a := SlashKey("t1", "codex", "", "")
	for _, b := range []string{
		SlashKey("t1", "claude-code", "", ""),
		SlashKey("t1", "codex", "m1", ""),
		SlashKey("t1", "codex", "", "/repo"),
		SlashKey("t2", "codex", "", ""),
		SlashKey("", "codex", "", ""),
	} {
		if a == b {
			t.Errorf("keys collide: %q", a)
		}
	}
	if SlashKey("", "", "", "") == SlashKey("new", "", "", "") {
		t.Error("the partner's and a New task's keys collide")
	}
}
