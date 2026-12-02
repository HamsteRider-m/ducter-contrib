package views

import (
	"encoding/json"
	"os"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// D534: the web (packages/protocol/test/mentions.test.ts) passes the same cases.
func TestMentionsFixture(t *testing.T) {
	data, err := os.ReadFile("../../../../packages/protocol/fixtures/mentions.json")
	if err != nil {
		t.Fatal(err)
	}
	var f struct {
		MentionAt []struct {
			Text  string `json:"text"`
			Caret int    `json:"caret"`
			Start *int   `json:"start"`
			Q     string `json:"q"`
		} `json:"mentionAt"`
		SlashAt []struct {
			Text  string `json:"text"`
			Caret int    `json:"caret"`
			Task  bool   `json:"task"`
			Start *int   `json:"start"`
			Q     string `json:"q"`
		} `json:"slashAt"`
		PlaceToken []struct {
			Text, Token, Want string
			Start, Caret      int
			WantCaret         int `json:"wantCaret"`
		} `json:"placeToken"`
		LabelOf  []struct{ Name, Want string } `json:"labelOf"`
		RefSpans []struct {
			Text string
			Refs []protocol.Ref
			Want [][]any
		} `json:"refSpans"`
		Match []struct {
			Q, Name string
			Hit     bool
		} `json:"match"`
	}
	if err := json.Unmarshal(data, &f); err != nil {
		t.Fatal(err)
	}
	if len(f.MentionAt) == 0 || len(f.SlashAt) == 0 || len(f.RefSpans) == 0 {
		t.Fatal("no cases")
	}
	for _, c := range f.MentionAt {
		s, q, ok := mentionAt(c.Text, c.Caret)
		if (c.Start == nil) == ok || (ok && (s != *c.Start || q != c.Q)) {
			t.Errorf("mentionAt(%q, %d) = %d %q %v", c.Text, c.Caret, s, q, ok)
		}
	}
	for _, c := range f.SlashAt {
		s, q, ok := slashAt(c.Text, c.Caret, c.Task)
		if (c.Start == nil) == ok || (ok && (s != *c.Start || q != c.Q)) {
			t.Errorf("slashAt(%q, %d, %v) = %d %q %v", c.Text, c.Caret, c.Task, s, q, ok)
		}
	}
	for _, c := range f.PlaceToken {
		got, at := placeToken(c.Text, c.Start, c.Caret, c.Token)
		if got != c.Want || at != c.WantCaret {
			t.Errorf("placeToken(%q) = %q %d, want %q %d", c.Text, got, at, c.Want, c.WantCaret)
		}
	}
	for _, c := range f.LabelOf {
		if got := labelOf(c.Name); got != c.Want {
			t.Errorf("labelOf(%q) = %q, want %q", c.Name, got, c.Want)
		}
	}
	for _, c := range f.RefSpans {
		got := refSpans(c.Text, c.Refs)
		if len(got) != len(c.Want) {
			t.Fatalf("refSpans(%q) = %v", c.Text, got)
		}
		for i, w := range c.Want {
			if got[i].start != int(w[0].(float64)) || got[i].end != int(w[1].(float64)) || got[i].ref.ID != w[2].(string) {
				t.Errorf("refSpans(%q)[%d] = %v, want %v", c.Text, i, got[i], w)
			}
		}
	}
	for _, c := range f.Match {
		if got := matchScore(c.Q, c.Name, "") > 0; got != c.Hit {
			t.Errorf("matchScore(%q, %q) hit %v, want %v", c.Q, c.Name, got, c.Hit)
		}
	}
	text, refs := splitRefs("@修复登录 的改动也带上\n\n<ducter-refs>\nWhat…\n- @修复登录 [task t1]: task \"修复登录\" (t1, done)\n  Its latest report: fixed\n</ducter-refs>")
	if text != "@修复登录 的改动也带上" || len(refs) != 1 || refs[0] != (protocol.Ref{Kind: "task", ID: "t1", Label: "修复登录"}) {
		t.Errorf("splitRefs = %q %v", text, refs)
	}
	// #295: a skill reference's token is its bare name (not a command), and it round-trips.
	text, refs = splitRefs("use kill-ai-slop\n\n<ducter-refs>\nWhat…\n- kill-ai-slop [skill kill-ai-slop]: their skill \"kill-ai-slop\" (kill-ai-slop)\n  Its SKILL.md is at /w/SKILL.md\n</ducter-refs>")
	if text != "use kill-ai-slop" || len(refs) != 1 || refs[0] != (protocol.Ref{Kind: "skill", ID: "kill-ai-slop", Label: "kill-ai-slop"}) {
		t.Errorf("splitRefs skill = %q %v", text, refs)
	}
}

// #295: the / list's key is the place + agent + computer + folder, so a
// switch to another Who or Where is a new list (never the old catalog), and
// an answer older than five minutes is stale (asked again).
func TestSlashKeyAndFreshness(t *testing.T) {
	if store.SlashKey("t1", "codex", "m1", "") == store.SlashKey("t1", "claude-code", "m1", "") {
		t.Error("changing the agent keeps the old key")
	}
	if store.SlashKey("new", "codex", "", "/repo") == store.SlashKey("new", "codex", "", "/other") {
		t.Error("changing the folder keeps the old key")
	}
	base := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	at := base.UnixMilli()
	if slashStale(base.Add(4*time.Minute), at) {
		t.Error("a 4-minute-old answer is stale")
	}
	if !slashStale(base.Add(6*time.Minute), at) {
		t.Error("a 6-minute-old answer is fresh")
	}
	if !slashStale(base, 0) {
		t.Error("an answer never stamped is fresh")
	}
}

// #295: a fresh answer is read without asking; the same key older than five
// minutes asks again; a New task asks without a task id (its Who + Where
// instead), and its answer, keyed by the store from the answer's own fields,
// is read back as the same key.
func TestSlashListKeyedAndStale(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	base := time.Date(2026, 12, 2, 10, 0, 0, 0, time.UTC)
	app.Now = func() time.Time { return base }
	place := &mentionPlace{where: "t1", task: true, harness: "codex", device: "m1"}
	key := store.SlashKey("t1", "codex", "m1", "")
	answer := &protocol.SlashList{ID: "s1", TaskID: "t1", Harness: "codex", Device: "m1", Entries: []protocol.SlashEntry{{Name: "review", Group: "skills"}}}
	app.S.Mentions.Slash[key] = answer
	app.S.Mentions.SlashAt[key] = base.UnixMilli()
	app.mn().slashAsked[key] = "s1" // the ask whose answer landed
	*sent = nil                     // the welcome's own ask is not the composer's
	if l := app.slashList(place); l != answer {
		t.Fatal("a fresh answer is not read")
	}
	if len(*sent) != 0 {
		t.Fatalf("a fresh answer asked again: %v", *sent)
	}
	if _, in := app.mn().slashAsked[key]; in {
		t.Error("the landed ask is still in flight")
	}
	// The same key, older than five minutes: asked again, with the task named.
	app.Now = func() time.Time { return base.Add(6 * time.Minute) }
	app.slashList(place)
	last, ok := (*sent)[len(*sent)-1].(protocol.SlashFind)
	if !ok || last.TaskID != "t1" || last.Harness != "codex" || last.Device != "m1" || last.Cwd != "" {
		t.Errorf("the re-ask is %+v", last)
	}
	// A New task's place asks without a task, with its folder as the cwd.
	*sent = nil
	nt := &mentionPlace{where: "new", harness: "codex", cwd: "/repo"}
	app.slashList(nt)
	last, ok = (*sent)[len(*sent)-1].(protocol.SlashFind)
	if !ok || last.TaskID != "" || last.Harness != "codex" || last.Device != "" || last.Cwd != "/repo" {
		t.Errorf("a New task's ask is %+v", last)
	}
	// Its answer lands under the same key, and is read back.
	app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{ID: last.ID, Harness: "codex", Cwd: "/repo", Entries: []protocol.SlashEntry{{Name: "ship", Group: "skills"}}}})
	app.Now = time.Now
	if l := app.slashList(nt); l == nil || len(l.Entries) != 1 || l.Entries[0].Name != "ship" {
		t.Errorf("a New task's answer isn't read back: %+v", app.S.Mentions.Slash)
	}
}

// D-PENDING: a / answers at once with what the home knows and says pending; the full answer
// follows under the same id. The selection stays on its row when the list fills in under it, and
// a pending answer whose follow-up was lost is asked again after a while.
func TestSlashPendingFillsInUnderTheSelection(t *testing.T) {
	app, sent := iaApp(t, i18n.EN)
	base := time.Now() // the store stamps an answer with the wall clock
	app.Now = func() time.Time { return base }
	place := &mentionPlace{where: "t1", task: true, harness: "claude-code"}
	*sent = nil
	app.slashList(place)
	ask, ok := (*sent)[len(*sent)-1].(protocol.SlashFind)
	if !ok {
		t.Fatalf("no ask: %v", *sent)
	}
	first := []protocol.SlashEntry{{Name: "pause", Group: "task"}, {Name: "model", Group: "native"}, {Name: "effort", Group: "native"}}
	var decoded protocol.SlashList
	if err := json.Unmarshal([]byte(`{"id":"s1","pending":true,"entries":[]}`), &decoded); err != nil || !decoded.Pending {
		t.Fatalf("pending isn't decoded: %v %+v", err, decoded)
	}
	app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{ID: ask.ID, TaskID: "t1", Harness: "claude-code", Pending: true, Entries: first}})
	l := app.slashList(place)
	if l == nil || !l.Pending || len(l.Entries) != 3 {
		t.Fatalf("the pending answer isn't read: %+v", l)
	}
	*sent = nil
	app.slashList(place)
	if len(*sent) != 0 {
		t.Fatalf("a pending answer asked again at once: %v", *sent)
	}
	// The person walks to /effort.
	p := &popState{kind: '/'}
	rows := func(es []protocol.SlashEntry) []popRow {
		out := make([]popRow, len(es))
		for i := range es {
			out[i] = popRow{entry: &es[i]}
		}
		return out
	}
	p.selectRow(rows(first), 2)
	// The full answer lands: more rows before /effort; the selection stays on it.
	full := []protocol.SlashEntry{{Name: "pause", Group: "task"}, {Name: "model", Group: "native"}, {Name: "compact", Group: "native"}, {Name: "kill-ai-slop", Group: "native"}, {Name: "effort", Group: "native"}}
	app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{ID: ask.ID, TaskID: "t1", Harness: "claude-code", Entries: full}})
	if l := app.slashList(place); l == nil || l.Pending || len(l.Entries) != 5 {
		t.Fatalf("the full answer didn't replace it: %+v", l)
	}
	p.followSel(rows(full))
	if p.sel != 4 {
		t.Errorf("the selection moved off /effort: %d", p.sel)
	}
	// A pending answer whose follow-up never came is asked again after 90 s.
	app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{ID: ask.ID, TaskID: "t1", Harness: "claude-code", Pending: true, Entries: first}})
	app.Now = func() time.Time { return base.Add(2 * time.Minute) }
	*sent = nil
	app.slashList(place)
	if len(*sent) != 1 {
		t.Errorf("a lost follow-up wasn't asked again: %v", *sent)
	}
}
