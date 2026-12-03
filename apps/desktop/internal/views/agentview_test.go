package views

import (
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING: a subagent's own conversation, opened from the tray (no core):
// the author's LoCoMo eval task with its agent's two subagents, the frames
// a home sends (the card's background list, the `wb` op `agent`'s answer in
// the runner's event shape, packages/runner/src/subagent.ts).

const (
	doneJob   = "a3f9c2e17b04d58e1"
	liveJob   = "a7d20b9c4e1f36a85"
	doneTitle = "S1: re-judge the 1,986 answers with the strict rubric and keep a per-category diff against the baseline run"
	liveTitle = "S2: check every session id in the ledger and re-run the 12 that timed out"
)

// agentEvents is a subagent's conversation as the runner says it: the
// prompt from the task's agent, its words, its steps with their results,
// a failure, its thinking's heading, an edit, and its result.
func agentEvents(job string, upTo int) []protocol.LogEvent {
	t0 := time.Now().Add(-40 * time.Minute)
	type ev struct {
		sec  int
		body protocol.TaskEvent
	}
	tool := func(name string, input map[string]any, out string, ok bool) protocol.TaskEvent {
		raw, _ := json.Marshal(input)
		return protocol.TaskEvent{TaskID: job, Role: "tool", Tool: &protocol.ToolCall{Name: name, Input: raw, Output: out, OK: &ok}}
	}
	evs := []ev{
		{0, protocol.TaskEvent{TaskID: job, Role: "user", From: "agent", Text: "Re-judge the 1,986 LoCoMo answers in out/r-1124 with the strict rubric (eval/rubrics/strict.yaml), keep the per-question ledger format in eval/ledger.py, and write a per-category diff against the 2026-11-20 baseline (out/r-1120)."}},
		{3, protocol.TaskEvent{TaskID: job, Role: "assistant", Text: "I'll read the judge and the ledger format first, then run the strict pass."}},
		{6, tool("Read", map[string]any{"file_path": "/Users/weyl/dev/mem/eval/judge.py"}, "     1\timport yaml", true)},
		{8, tool("Read", map[string]any{"file_path": "/Users/weyl/dev/mem/eval/ledger.py"}, "     1\tclass Ledger:", true)},
		{11, tool("Grep", map[string]any{"pattern": "strict_rubric", "path": "eval"}, "eval/judge.py:88:    strict_rubric = load_rubric(\"strict\")", true)},
		{14, protocol.TaskEvent{TaskID: job, Role: "assistant", Text: "The strict rubric loads by name; the ledger keeps the category. Running the strict pass now."}},
		{430, tool("Bash", map[string]any{"command": "uv run python -m eval.judge --run r-1124 --rubric strict --out out/r-1124-strict", "description": "Re-judge r-1124 with the strict rubric"}, "[judge] 1,986/1,986 judged (strict)", true)},
		{440, tool("Bash", map[string]any{"command": "uv run python -m eval.report --flips out/r-1120 out/r-1124-strict -n 5"}, "KeyError: 'category'", false)},
		{442, protocol.TaskEvent{TaskID: job, Role: "assistant", Thinking: []string{"Finding where the category is dropped"}}},
		{446, tool("Edit", map[string]any{"file_path": "/Users/weyl/dev/mem/eval/report.py", "old_string": "    cat = row[\"category\"]", "new_string": "    cat = row.get(\"category\") or category_of(row[\"qid\"])"}, "updated", true)},
		{452, tool("Bash", map[string]any{"command": "uv run python -m eval.report --flips out/r-1120 out/r-1124-strict -n 5"}, "conv7-q31  temporal  1  0", true)},
		{460, protocol.TaskEvent{TaskID: job, Role: "assistant", Text: "Done. single_hop +2.1 and open_domain +1.2 moved by more than a point against the 2026-11-20 baseline; temporal went down 0.8."}},
	}
	if upTo > len(evs) {
		upTo = len(evs)
	}
	var out []protocol.LogEvent
	for i, e := range evs[:upTo] {
		out = append(out, protocol.NewEvent(int64(i+1), t0.Add(time.Duration(e.sec)*time.Second).UTC().Format(time.RFC3339Nano), "", "agent:"+job, protocol.OriginTask, protocol.KindTaskEvent, e.body))
	}
	return out
}

func agentTask(t *testing.T, lang i18n.Lang, w int) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	at := func(ago time.Duration) string { return time.Now().Add(-ago).UTC().Format(time.RFC3339Nano) }
	title := "跑一遍 LoCoMo 评测，按题记账"
	if lang == i18n.EN {
		title = "Run the LoCoMo eval with a per-question ledger"
	}
	evs := []protocol.LogEvent{
		protocol.NewEvent(1, at(90*time.Minute), "default", "task:e1", protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "e1", Title: title, Harness: "claude-code", Brief: title}),
		protocol.NewEvent(2, at(90*time.Minute), "default", "task:e1", protocol.OriginSystem, protocol.KindTaskState, protocol.TaskState{TaskID: "e1", Attention: protocol.Working, Residency: "hot"}),
		protocol.NewEvent(3, at(time.Minute), "default", "task:e1", protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "e1", Role: "assistant", Text: "S1 is done; S2 is checking the ledger's sessions."}),
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	zero := 0
	bg := &protocol.TaskBackground{Done: 2, Jobs: []protocol.BgJob{
		{ID: liveJob, Kind: "agent", Title: liveTitle, At: at(4 * time.Minute), State: "running", Stop: true},
		{ID: "b1", Kind: "shell", Title: "cargo bench --bench wal -- --save-baseline main", At: at(4 * time.Minute), State: "running"},
		{ID: "b0", Kind: "shell", Title: "uv run python scripts/build_store.py --dataset locomo10", At: at(60 * time.Minute), EndedAt: at(52 * time.Minute), State: "done", Exit: &zero, Tail: "built 10 conversations"},
		{ID: doneJob, Kind: "agent", Title: doneTitle, At: at(41 * time.Minute), EndedAt: at(33 * time.Minute), State: "done", Tail: "single_hop +2.1"},
	}}
	card := protocol.TaskCard{TaskID: "e1", Persona: "default", Title: title, Harness: "claude-code", Attention: protocol.Working, Residency: "hot", OpenedAt: at(90 * time.Minute), UpdatedAt: at(time.Minute), Background: bg}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{card}}})
	tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	app.OpenTask("e1")
	app.Receive(protocol.ServerFrame{T: "task_history", TaskID: "e1", Events: evs})
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	return app, tt, sent
}

// agentReqs are the `agent` ops sent since the last call.
func agentReqs(sent *[]any) []protocol.WbReq {
	var out []protocol.WbReq
	rest := (*sent)[:0]
	for _, s := range *sent {
		if r, ok := s.(protocol.WbReq); ok && r.Req.Op == "agent" {
			out = append(out, r)
			continue
		}
		rest = append(rest, s)
	}
	*sent = rest
	return out
}

func answerAgent(app *App, r protocol.WbReq, ans protocol.WbAnswer) {
	app.Receive(protocol.ServerFrame{T: "wb", ID: r.ID, TaskID: r.TaskID, OK: true, Answer: &ans})
}

func clickRow(t *testing.T, app *App, tt *ui.Tester, title string) {
	t.Helper()
	want := spoken(app.L, app.L.T("agent.open"), title)
	for _, x := range tt.AccessAll() {
		if x.Role == ui.RoleButton && strings.HasPrefix(x.Name, want) {
			tt.ClickAt(x.Bounds.X+x.Bounds.W/2, x.Bounds.Y+x.Bounds.H/2)
			tt.Frame()
			return
		}
	}
	t.Fatalf("no row going to %q", title)
}

// TestAgentOpen: a finished subagent's row opens its conversation in the
// task's place: one `agent` op for its job, then its prompt under what
// Claude Code asked, its words and result, its steps folded, the crumb back
// to the task, no composer; Esc goes back to the task.
func TestAgentOpen(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			app, tt, sent := agentTask(t, lang, w)
			L := app.L
			_ = tt.Click(L.T("bg.done", 2))
			tt.Frame()
			// The shell's row still opens to its last output; the subagent's goes on.
			for _, x := range tt.AccessAll() {
				if strings.HasPrefix(x.Name, spoken(L, L.T("agent.open"), "uv run python")) {
					t.Errorf("%s %d: a shell's row goes to a conversation", lang, w)
				}
			}
			*sent = nil
			clickRow(t, app, tt, doneTitle)
			reqs := agentReqs(sent)
			if len(reqs) != 1 || reqs[0].Req.Job != doneJob || reqs[0].Req.Running == nil || *reqs[0].Req.Running || reqs[0].Req.Size != nil {
				t.Fatalf("%s %d: asked %+v", lang, w, reqs)
			}
			if !hasText(tt, L.T("agent.loading")) {
				t.Errorf("%s %d: no loading line while it reads: %q", lang, w, tt.Texts())
			}
			answerAgent(app, reqs[0], protocol.WbAnswer{Op: "agent", Job: doneJob, Size: 17464, Events: agentEvents(doneJob, 99)})
			for i := 0; i < 3; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
			for _, s := range []string{L.T("agent.asked", "Claude Code"), L.T("agent.readonly"), shortTitle(doneTitle)} {
				if !hasText(tt, s) {
					t.Errorf("%s %d: no %q in %q", lang, w, s, tt.Texts())
				}
			}
			if !hasTextLike(tt.Texts(), "single_hop +2.1") || !hasTextLike(tt.Texts(), "Re-judge the 1,986 LoCoMo answers") {
				t.Errorf("%s %d: its prompt or result missing: %q", lang, w, tt.Texts())
			}
			// (On hand's rail beside it says the task's latest words in its row; the page must not.)
			if r, ok := tt.Find("S1 is done; S2 is checking the ledger's sessions."); ok && r.X > railWidth(float32(w)) {
				t.Errorf("%s %d: the task's own transcript still drawn", lang, w)
			}
			// The open row is marked; a finished one is not asked again.
			tt.Advance(2 * time.Second)
			tt.Frame()
			if r := agentReqs(sent); len(r) != 0 {
				t.Errorf("%s %d: a finished one asked again: %+v", lang, w, r)
			}
			for _, b := range paneGeometry(tt, float32(w)) {
				if strings.Contains(b, "S1: re-judge") || strings.Contains(b, "S2: check") || strings.Contains(b, "Re-judge the 1,986") {
					continue // a title cut by design, its whole in the tooltip
				}
				t.Errorf("%s %d: %s", lang, w, b)
			}
			// Esc: back to the task.
			tt.Key(0, ui.KeyEscape)
			tt.Frame()
			if !hasText(tt, "S1 is done; S2 is checking the ledger's sessions.") || hasText(tt, L.T("agent.readonly")) {
				t.Errorf("%s %d: Esc did not go back: %q", lang, w, tt.Texts())
			}
		}
	}
}

// TestAgentLive: a running subagent is asked again every 1.5 s with the
// size held; an unchanged record changes nothing; a grown one draws its new
// steps; the crumb (the task's title in the bar) goes back.
func TestAgentLive(t *testing.T) {
	app, tt, sent := agentTask(t, i18n.EN, 1400)
	clickRow(t, app, tt, liveTitle)
	r := agentReqs(sent)
	if len(r) != 1 || r[0].Req.Running == nil || !*r[0].Req.Running {
		t.Fatalf("asked %+v", r)
	}
	answerAgent(app, r[0], protocol.WbAnswer{Op: "agent", Job: liveJob, Size: 4000, Events: agentEvents(liveJob, 6)})
	tt.Frame()
	if hasTextLike(tt.Texts(), "KeyError") {
		t.Fatalf("drawn past what was read")
	}
	tt.Advance(1600 * time.Millisecond)
	tt.Frame()
	r = agentReqs(sent)
	if len(r) != 1 || r[0].Req.Size == nil || *r[0].Req.Size != 4000 {
		t.Fatalf("live ask %+v", r)
	}
	answerAgent(app, r[0], protocol.WbAnswer{Op: "agent", Job: liveJob, Size: 4000, Same: true})
	tt.Frame()
	if !hasTextLike(tt.Texts(), "Running the strict pass now.") {
		t.Fatalf("an unchanged answer emptied it: %q", tt.Texts())
	}
	tt.Advance(1600 * time.Millisecond)
	tt.Frame()
	r = agentReqs(sent)
	if len(r) != 1 {
		t.Fatalf("no third ask")
	}
	answerAgent(app, r[0], protocol.WbAnswer{Op: "agent", Job: liveJob, Size: 9000, Events: agentEvents(liveJob, 9)})
	tt.Frame()
	// Its new steps are in the live stretch (open while it works): the failure is said.
	if !hasTextLike(tt.Texts(), "category") {
		t.Errorf("grown record not drawn: %q", tt.Texts())
	}
	// The bar: 任务 / the task's title (a crumb back) / the subagent.
	if err := tt.Click("Run the LoCoMo eval with a per-question ledger"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if hasText(tt, app.L.T("agent.readonly")) {
		t.Errorf("the crumb did not go back")
	}
}

// TestAgentMissing: a record its harness didn't keep says so, in words.
func TestAgentMissing(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, sent := agentTask(t, lang, 1400)
		clickRow(t, app, tt, liveTitle)
		r := agentReqs(sent)
		app.Receive(protocol.ServerFrame{T: "wb", ID: r[0].ID, TaskID: r[0].TaskID, WbError: "missing"})
		tt.Frame()
		if !hasText(tt, app.L.T("agent.missing", "Claude Code")) {
			t.Errorf("%s: %q", lang, tt.Texts())
		}
	}
}

// TestAgentOpenable: only a subagent of an agent that keeps its record opens.
func TestAgentOpenable(t *testing.T) {
	for _, c := range []struct {
		h  string
		j  protocol.BgJob
		ok bool
	}{
		{"claude-code", protocol.BgJob{ID: doneJob, Kind: "agent"}, true},
		{"codex", protocol.BgJob{ID: "019a7c2e-4b1d-7f3a-9c2e-5d8b1a0f3e72", Kind: "agent"}, true},
		{"claude-code", protocol.BgJob{ID: "b1", Kind: "shell"}, false},
		{"pi", protocol.BgJob{ID: "x1", Kind: "agent"}, false},
		{"claude-code", protocol.BgJob{ID: "at:2026-12-03T09:00:00Z", Kind: "agent"}, false},
		{"claude-code", protocol.BgJob{ID: "../x", Kind: "agent"}, false},
	} {
		if got := agentOpenable(c.h, c.j); got != c.ok {
			t.Errorf("%s %+v: %v", c.h, c.j, got)
		}
	}
}

// D-PENDING shots: the tray before (its subagent rows go somewhere now) and
// the opened conversation (head, steps open, end), finished and live, at
// 1400 and 1000, zh and en, light and dark, with 2x crops of the bar and
// the head:
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/subagent-open/mac go test ./internal/views -run AgentShots
func TestAgentShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	dir := shotsDir(t)
	write := func(img image.Image, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		if err := png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
		f.Close()
	}
	settle := func(tt *ui.Tester) {
		for i := 0; i < 4; i++ {
			tt.Frame()
			tt.Advance(200 * time.Millisecond)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1400, 1000} {
			for _, mode := range []string{"light", "dark"} {
				name := fmt.Sprintf("mac-%d-%s-%s", w, mode, lang)
				app, tt, sent := agentTask(t, lang, w)
				app.Local.SetAppearance(mode)
				tt.SetScale(2)
				_ = tt.Click(app.L.T("bg.done", 2))
				settle(tt)
				write(tt.Image(), name+"-tray")
				clickRow(t, app, tt, doneTitle)
				r := agentReqs(sent)
				answerAgent(app, r[0], protocol.WbAnswer{Op: "agent", Job: doneJob, Size: 17464, Events: agentEvents(doneJob, 99)})
				settle(tt)
				write(tt.Image(), name+"-done")
				img := tt.Image()
				write(img.SubImage(image.Rect(0, 0, w*2, 260*2)), name+"-crop-head")
				// Its steps opened.
				for _, s := range tt.Texts() {
					if strings.Contains(s, "steps, ") || strings.Contains(s, "步，") {
						_ = tt.Click(s)
						break
					}
				}
				settle(tt)
				write(tt.Image(), name+"-done-steps")
				// The live one.
				clickRow(t, app, tt, liveTitle)
				r = agentReqs(sent)
				if len(r) > 0 {
					answerAgent(app, r[len(r)-1], protocol.WbAnswer{Op: "agent", Job: liveJob, Size: 4000, Events: agentEvents(liveJob, 6)})
				}
				settle(tt)
				write(tt.Image(), name+"-live")
				app.Local.SetAppearance("system")
			}
		}
	}
}
