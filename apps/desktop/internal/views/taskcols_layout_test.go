package views

import (
	"fmt"
	"os"
	"sort"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// sideBySideBugApp sets up three working tasks side by side with real-world
// composer density (attach button, Antigravity live model + effort level,
// context meter, Stop + Send, and scrolled transcript steps), covering both
// non-repo and repo tasks.
func sideBySideBugApp(t *testing.T, lang i18n.Lang) (*App, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Local = hints.Open(t.TempDir())
	app.Status = 2
	app.S.Welcomed = true
	app.Media = newFakeHome(t)
	now := time.Now().UTC().Format(time.RFC3339)
	remote := true
	repoPlace := func(branch string) protocol.Place {
		return protocol.Place{
			Kind:       "repo",
			Device:     "local",
			RepoPath:   "~/dev/foo",
			Worktree:   "~/ducter/worktrees/foo/" + branch,
			Branch:     branch,
			BaseBranch: "main",
			HasRemote:  &remote,
		}
	}
	generalPlace := protocol.Place{Kind: "general", Device: "local"}
	zh := lang == i18n.ZH
	w := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	p2 := repoPlace("ducter/demo-b")
	p3 := repoPlace("ducter/demo-c")
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
		{
			TaskID:    "t1",
			Title:     w("示例任务 A", "Sample task A"),
			Persona:   "default",
			Place:     generalPlace,
			Harness:   "antigravity",
			Model:     "gemini-4-neon",
			Effort:    "high",
			Attention: protocol.Working,
			OpenedAt:  now,
			UpdatedAt: now,
		},
		{
			TaskID:    "t2",
			Title:     w("示例任务 B", "Sample task B"),
			Persona:   "default",
			Project:   "foo",
			Place:     p2,
			Harness:   "antigravity",
			Model:     "gemini-4-neon",
			Effort:    "high",
			Attention: protocol.Working,
			OpenedAt:  now,
			UpdatedAt: now,
		},
		{
			TaskID:    "t3",
			Title:     w("示例任务 C", "Sample task C"),
			Persona:   "default",
			Project:   "foo",
			Place:     p3,
			Harness:   "claude-code",
			Model:     "opus",
			Effort:    "high",
			Attention: protocol.Working,
			OpenedAt:  now,
			UpdatedAt: now,
		},
	}}})
	// Provide live model lists so composerTune renders the full chip
	// (agent + model + level mark + effort word + caret).
	app.Receive(protocol.ServerFrame{T: "task_new_options", Models: []protocol.AgentModels{
		{
			Harness: "antigravity",
			From:    "live",
			Models: []protocol.ModelChoice{
				{
					ID:            "gemini-4-neon",
					Label:         "Gemini 4 Neon",
					Efforts:       []string{"low", "medium", "high"},
					DefaultEffort: "medium",
				},
			},
		},
		{
			Harness: "claude-code",
			From:    "live",
			Models: []protocol.ModelChoice{
				{
					ID:            "opus",
					Label:         "Opus",
					Efforts:       []string{"low", "medium", "high", "max"},
					DefaultEffort: "high",
				},
			},
		},
	}})

	makeEvents := func(id, harness, model string, place protocol.Place, tokens, window int64) []protocol.LogEvent {
		evs := []protocol.LogEvent{
			protocol.NewEvent(1, now, "default", "task:"+id, protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{
				TaskID:  id,
				Harness: harness,
				Model:   model,
				Place:   place,
				Brief:   w("示例任务说明。", "Sample task brief."),
			}),
		}
		var seq int64 = 2
		// Interleave varied tool calls so the step list stays expanded and tall enough
		// to scroll past the top of the transcript viewport.
		tools := []struct{ name, input string }{
			{"read_file", `{"path":"a.go"}`},
			{"run_command", `{"command":"go test ./..."}`},
			{"edit_file", `{"path":"b.go"}`},
			{"search", `{"pattern":"demo"}`},
		}
		for k := 0; k < 20; k++ {
			tc := tools[k%len(tools)]
			evs = append(evs, protocol.NewEvent(seq, now, "default", "task:"+id, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{
				TaskID: id,
				Role:   "tool",
				Tool:   &protocol.ToolCall{Name: tc.name, Input: []byte(tc.input)},
			}))
			seq++
		}
		evs = append(evs, protocol.NewEvent(seq, now, "default", "task:"+id, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{
			TaskID: id,
			Role:   "assistant",
			Usage:  &protocol.Usage{ContextTokens: tokens, ContextWindow: window, InputTokens: tokens, OutputTokens: 1200},
			Text:   w("处理中…", "Working…"),
		}))
		return evs
	}

	app.Receive(protocol.ServerFrame{T: "task_history", TaskID: "t1", Events: makeEvents("t1", "antigravity", "gemini-4-neon", generalPlace, 20_000, 200_000)})
	app.Receive(protocol.ServerFrame{T: "task_history", TaskID: "t2", Events: makeEvents("t2", "antigravity", "gemini-4-neon", p2, 56_000, 200_000)})
	app.Receive(protocol.ServerFrame{T: "task_history", TaskID: "t3", Events: makeEvents("t3", "claude-code", "opus", p3, 150_000, 200_000)})

	// Open t1 solo first so a.tpage.colW starts at the wide solo width.
	app.OpenTask("t1")
	return app, sent
}

func TestSideBySideComposerGeometry(t *testing.T) {
	widths := []int{1040, 1150, 1280, 1400, 1500, 1700}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range widths {
			app, _ := sideBySideBugApp(t, lang)
			tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			// Step 1: render solo first so tpage.colW holds the wide solo width.
			tt.Frame()
			tt.Frame()
			// Step 2: open t2 beside t1 (and t3 at 1500+ to test 3-column widths).
			app.OpenBeside("t2")
			if w >= 1500 {
				app.OpenBeside("t3")
			}
			tt.Frame()
			tt.Frame()

			if os.Getenv("DUCTER_SHOTS") != "" {
				tag := os.Getenv("DUCTER_SHOTS_NAME")
				if tag == "" {
					tag = "shot"
				}
				d677Shot(t, tt, fmt.Sprintf("split-%s-%d-%s", tag, w, lang))
			}

			// 1. a.tpage.colW must reflect the actual split column width, not solo width.
			wantCols := 2
			if w >= 1500 {
				wantCols = 3
			}
			rw := float32(0)
			if float32(w) >= railFrom {
				rw = railWidth(float32(w))
			}
			wantColW := (float32(w) - rw - float32(wantCols-1)) / float32(wantCols)
			if diff := app.tpage.colW - wantColW; diff < -1 || diff > 1 {
				t.Errorf("%s %d: tpage.colW=%.1f, want %.1f", lang, w, app.tpage.colW, wantColW)
			}

			// 2. Collect composer row buttons from accessibility tree and verify
			//    strict left-to-right ordering, zero overlap, and in-column bounds.
			type btn struct {
				kind string
				r    ui.Rect
			}
			sendLabel := app.L.T("composer.send")
			stopLabel := app.L.T("task.action.pause")
			attachLabel := app.L.T("media.attach")
			compactLabel := app.L.T("ctx.warm.compact")
			chipName := spoken(app.L, "Antigravity", app.L.T("newtask.model"), "Gemini 4 Neon", app.L.T("newtask.effort"), app.L.T("effort.high"))
			claudeChipName := spoken(app.L, "Claude Code", app.L.T("newtask.model"), "Opus", app.L.T("newtask.effort"), app.L.T("effort.high"))
			var btns []btn
			var sends []ui.Rect
			sawWarmCompact := false
			for _, a := range tt.AccessAll() {
				if a.Role != ui.RoleButton || a.Bounds.W <= 0 || a.Bounds.Y < 760 {
					continue
				}
				switch a.Name {
				case attachLabel:
					btns = append(btns, btn{"attach", a.Bounds})
				case chipName, claudeChipName:
					btns = append(btns, btn{"tune", a.Bounds})
				case app.L.T("ctx.ring", "10%"), app.L.T("ctx.ring", "28%"), app.L.T("ctx.ring", "75%"), app.L.T("ctx.full"):
					btns = append(btns, btn{"ctx", a.Bounds})
				case compactLabel:
					btns = append(btns, btn{"compact", a.Bounds})
					sawWarmCompact = true
				case stopLabel:
					btns = append(btns, btn{"stop", a.Bounds})
				case sendLabel:
					btns = append(btns, btn{"send", a.Bounds})
					sends = append(sends, a.Bounds)
				}
			}
			if w >= 1500 && !sawWarmCompact {
				t.Errorf("%s %d: warm 75%% Claude Code column should keep inline %q button in narrow composer", lang, w, compactLabel)
			}

			if len(sends) != wantCols {
				t.Errorf("%s %d: got %d send buttons, want %d", lang, w, len(sends), wantCols)
			}
			// Every column's Send button must stay strictly inside its own column
			// (with at least t.S4 = 16pt horizontal margin from the column right edge).
			sort.Slice(sends, func(i, j int) bool { return sends[i].X < sends[j].X })
			for i, sr := range sends {
				colRight := rw + float32(i+1)*wantColW + float32(i)
				if sr.X+sr.W > colRight-12 {
					t.Errorf("%s %d: send button #%d overflows column %d right edge (%.1f..%.1f > %.1f)", lang, w, i, i, sr.X, sr.X+sr.W, colRight-12)
				}
				if sr.X+sr.W > float32(w)-12 {
					t.Errorf("%s %d: send button #%d overflows window right edge (%.1f..%.1f > %d)", lang, w, i, sr.X, sr.X+sr.W, w)
				}
			}
			// No two composer controls may overlap each other.
			for i := 0; i < len(btns); i++ {
				for j := i + 1; j < len(btns); j++ {
					if rectsOverlap(btns[i].r, btns[j].r) {
						t.Errorf("%s %d: composer controls overlap: %s (%.1f..%.1f) vs %s (%.1f..%.1f)",
							lang, w, btns[i].kind, btns[i].r.X, btns[i].r.X+btns[i].r.W,
							btns[j].kind, btns[j].r.X, btns[j].r.X+btns[j].r.W)
					}
				}
			}
			// In narrow columns, composerHints ("/ 能做的", "⌘L 输入") must step out.
			if wantColW < 640 {
				if hasText(tt, app.L.T("composer.hint.slash")) || hasText(tt, app.L.T("composer.hint.focus")) {
					t.Errorf("%s %d (colW=%.0f): composerHints still rendered in narrow split column", lang, w, wantColW)
				}
			}
		}
	}
}

func TestSideBySideTuneOptionsNoLoopAndScopedPopover(t *testing.T) {
	app, sent := sideBySideBugApp(t, i18n.ZH)
	tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	app.OpenBeside("t2")
	tt.Frame()
	before := len(*sent)
	for range 5 {
		tt.Frame()
	}
	extra := 0
	for _, f := range (*sent)[before:] {
		if _, ok := f.(protocol.TaskNewOptions); ok {
			extra++
		}
	}
	if extra > 0 {
		t.Errorf("side-by-side mode sent %d redundant task_new_options frames across 5 frames", extra)
	}

	// Clicking column 2's tune chip must open its popover and stay open across frames
	// (column 1 must not clobber ct.open in the same frame).
	chipName := spoken(app.L, "Antigravity", app.L.T("newtask.model"), "Gemini 4 Neon", app.L.T("newtask.effort"), app.L.T("effort.high"))
	var target ui.Rect
	for _, a := range tt.AccessAll() {
		if a.Role == ui.RoleButton && a.Name == chipName && a.Bounds.X > 700 {
			target = a.Bounds
			break
		}
	}
	if target.W <= 0 {
		t.Fatalf("could not find right column tune chip %q", chipName)
	}
	tt.ClickAt(target.X+target.W/2, target.Y+target.H/2)
	tt.Frame()
	tt.Frame()
	if !app.ctune.open || app.ctune.openFor != "t2" {
		t.Errorf("right column tune popover did not stay open: open=%v openFor=%q", app.ctune.open, app.ctune.openFor)
	}
	if _, ok := tt.AccessByRole(ui.RoleSlider, app.L.T("newtask.effort")); !ok {
		t.Errorf("effort slider not visible after opening right column tune popover")
	}
	tt.Key(0, ui.KeyEscape)
	tt.Frame()

	// Clicking column 2's branch chip must open ONLY column 2's working-copy popover,
	// not column 3's when 3 columns are visible.
	app.OpenBeside("t3")
	tt.SetSize(1500, 900)
	tt.Frame()
	tt.Frame()
	infoName := spoken(app.L, app.L.T("info.about"), "ducter/demo-b")
	var infoBtn ui.Rect
	for _, a := range tt.AccessAll() {
		if a.Role == ui.RoleButton && a.Name == infoName {
			infoBtn = a.Bounds
			break
		}
	}
	if infoBtn.W <= 0 {
		t.Fatalf("could not find column 2 branch chip %q", infoName)
	}
	tt.ClickAt(infoBtn.X+infoBtn.W/2, infoBtn.Y+infoBtn.H/2)
	tt.Frame()
	tt.Frame()
	if !app.infoOpen || app.infoTask != "t2" {
		t.Errorf("branch popover not scoped to t2: infoOpen=%v infoTask=%q", app.infoOpen, app.infoTask)
	}
	// Only one working-copy popover should appear (exactly 1 Copy path control).
	copyCount := 0
	for _, a := range tt.AccessAll() {
		if a.Name == app.L.T("info.copy") {
			copyCount++
		}
	}
	if copyCount != 1 {
		t.Errorf("expected 1 working-copy popover (1 Copy control), got %d", copyCount)
	}

	// Reconnecting (a new welcome frame) must re-ask task_new_options once.
	beforeReconn := len(*sent)
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "default", PersonaName: "Ducter", HeadSeq: 1})
	tt.Frame()
	tt.Frame()
	reasked := 0
	for _, f := range (*sent)[beforeReconn:] {
		if _, ok := f.(protocol.TaskNewOptions); ok {
			reasked++
		}
	}
	if reasked != 1 {
		t.Errorf("expected 1 task_new_options after reconnect in columns mode, got %d", reasked)
	}
}

// TestComposerTuneExternalModelSwitchClearsPendingEffort verifies that after an
// effort pick (leaving pendSet true), an external model change (web, partner,
// or Switch who does it) resets the pending effort while the card is closed
// rather than re-sending the old level index against the new model's levels.
func TestComposerTuneExternalModelSwitchClearsPendingEffort(t *testing.T) {
	app, sent := sideBySideBugApp(t, i18n.EN)
	app.Receive(protocol.ServerFrame{T: "task_new_options", Models: []protocol.AgentModels{
		{
			Harness: "claude-code",
			From:    "live",
			Models: []protocol.ModelChoice{
				{ID: "opus", Label: "Opus", Efforts: []string{"low", "medium", "high", "max"}, DefaultEffort: "high"},
			},
		},
		{
			Harness: "codex",
			From:    "live",
			Models: []protocol.ModelChoice{
				{ID: "gpt-5.5", Label: "GPT-5.5", Efforts: []string{"low", "medium", "high", "xhigh"}, DefaultEffort: "medium"},
			},
		},
	}})
	tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	app.Now = tt.Now
	app.OpenTask("t3") // Claude Code / Opus at high
	tt.Frame()
	tt.Frame()

	// Open the tune card and pick "max" (index 3), wait for settle so it commits.
	chipName := spoken(app.L, "Claude Code", app.L.T("newtask.model"), "Opus", app.L.T("newtask.effort"), app.L.T("effort.high"))
	click(t, tt, chipName)
	sl, ok := tt.AccessByRole(ui.RoleSlider, app.L.T("newtask.effort"))
	if !ok {
		t.Fatalf("no effort slider in tune card")
	}
	b := sl.Bounds
	tt.ClickAt(b.X+b.W-12, b.Y+b.H/2)
	tt.Frame()
	tt.Advance(tuneSettle + 100*time.Millisecond)
	tt.Frame()
	tt.Frame()
	if sw, ok := lastFrame[protocol.TaskSwitch](sent); !ok || sw.Model != "opus" || sw.Effort != "max" {
		t.Fatalf("expected initial switch to opus/max, got %+v (%v)", sw, ok)
	}
	// Close the tune card while pendSet is still true.
	tt.Key(0, ui.KeyEscape)
	tt.Frame()
	if app.ctune.open {
		t.Fatalf("expected tune card closed after Escape")
	}

	// Simulate an external switch to Codex / GPT-5.5 (e.g., from web, partner, or Switch who does it).
	beforeSwitch := len(*sent)
	now := time.Now().UTC().Format(time.RFC3339)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(200, now, "default", "task:t3", protocol.OriginSystem, protocol.KindBodySelected, protocol.BodySelected{
			TaskID:  "t3",
			Harness: "codex",
			Model:   "gpt-5.5",
			Effort:  "medium",
		}),
	}})
	tt.Frame()
	tt.Frame()

	for _, f := range (*sent)[beforeSwitch:] {
		if sw, ok := f.(protocol.TaskSwitch); ok {
			t.Fatalf("external model switch triggered unexpected task_switch: %+v", sw)
		}
	}
	if app.ctune.pendSet {
		t.Errorf("pendSet was not cleared after external model switch")
	}
}

func rectsOverlap(a, b ui.Rect) bool {
	return a.X < b.X+b.W-1 && b.X < a.X+a.W-1 && a.Y < b.Y+b.H-1 && b.Y < a.Y+a.H-1
}

// TestSideBySideInfoPanelNeverFollows: the working-copy panel opened in one column closes with
// that column, and never reopens on another task shown alone.
func TestSideBySideInfoPanelNeverFollows(t *testing.T) {
	app, _ := sideBySideBugApp(t, i18n.EN)
	tt := ui.NewTesterWith(app.View, 1500, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	app.OpenBeside("t2")
	app.OpenBeside("t3")
	tt.Frame()
	app.infoOpen, app.infoTask = true, "t2"
	tt.Frame()
	if !app.infoOpen {
		t.Fatalf("panel for a shown column closed by itself")
	}
	app.CloseColumn("t2")
	tt.Frame()
	if app.infoOpen || app.infoTask != "" {
		t.Errorf("panel outlived its column: infoOpen=%v infoTask=%q", app.infoOpen, app.infoTask)
	}

	// Alone on the page: a panel left for another task does not open here.
	app.beside = nil
	app.OpenTask("t3")
	app.infoOpen, app.infoTask = true, "t2"
	tt.Frame()
	tt.Frame()
	if app.infoOpen {
		t.Errorf("panel for t2 followed to t3 shown alone")
	}
	n := 0
	for _, a := range tt.AccessAll() {
		if a.Name == app.L.T("info.copy") {
			n++
		}
	}
	if n != 0 {
		t.Errorf("a working-copy panel is drawn for t3: %d Copy controls", n)
	}
}
