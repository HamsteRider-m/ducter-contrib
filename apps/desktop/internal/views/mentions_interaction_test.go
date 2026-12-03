package views

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func slashTestConvApp(t *testing.T) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, sent := iaApp(t, i18n.ZH)
	app.Status = client.Connected
	app.S.Welcomed = true
	tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	tt.Frame()
	return app, tt, sent
}

func partnerSlashEntries(extraSkills int) []protocol.SlashEntry {
	entries := []protocol.SlashEntry{
		{Name: "new", Group: "ducter", Run: "new_task"},
		{Name: "keep", Group: "ducter", Ref: &protocol.Ref{Kind: "action", ID: "keep", Label: "keep"}},
		{Name: "remind", Group: "ducter", Ref: &protocol.Ref{Kind: "action", ID: "remind", Label: "remind"}},
		{Name: "send-file", Group: "skills", About: "Send a file", Ref: &protocol.Ref{Kind: "skill", ID: "send-file", Label: "send-file"}},
		{Name: "code-review", Group: "skills", About: "Review changes", Ref: &protocol.Ref{Kind: "skill", ID: "code-review", Label: "code-review"}},
	}
	for i := 0; i < extraSkills; i++ {
		name := fmt.Sprintf("skill-%02d", i)
		entries = append(entries, protocol.SlashEntry{
			Name: name, Group: "skills", About: "Demo skill " + name,
			Ref: &protocol.Ref{Kind: "skill", ID: name, Label: name},
		})
	}
	return entries
}

func feedPartnerSlashList(app *App, sent *[]any, extraSkills int) {
	sf, ok := lastFrame[protocol.SlashFind](sent)
	if !ok {
		return
	}
	app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{ID: sf.ID, Entries: partnerSlashEntries(extraSkills)}})
}

func taskSlashEntries() []protocol.SlashEntry {
	return []protocol.SlashEntry{
		{Name: "pause", Group: "task", Run: "pause"},
		{Name: "switch", Group: "task", Run: "switch"},
		{Name: "compact", Group: "native", Insert: "/compact "},
		{Name: "model", Group: "native", Insert: "/model "},
		{Name: "review-pr", Group: "skills", About: "Review a PR", Ref: &protocol.Ref{Kind: "skill", ID: "review-pr", Label: "review-pr"}},
	}
}

func feedTaskSlashList(app *App, sent *[]any, taskID, harness string) {
	sf, ok := lastFrame[protocol.SlashFind](sent)
	if !ok {
		return
	}
	app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{
		ID: sf.ID, TaskID: taskID, Harness: harness, Entries: taskSlashEntries(),
	}})
}

func slashIndex(entries []protocol.SlashEntry, name string) int {
	for i, e := range entries {
		if e.Name == name {
			return i
		}
	}
	return -1
}

func TestSlashPartnerInteractions(t *testing.T) {
	openPartnerSlash := func(t *testing.T, extraSkills int) (*App, *ui.Tester) {
		t.Helper()
		app, tt, sent := slashTestConvApp(t)
		*sent = nil
		app.focusComposer = true
		tt.Frame()
		tt.Type("/")
		tt.Frame()
		tt.Frame()
		feedPartnerSlashList(app, sent, extraSkills)
		tt.Frame()
		tt.Frame()
		return app, tt
	}

	t.Run("mouse_click_skill", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 0)
		r, ok := tt.Find("code-review")
		if !ok {
			t.Fatalf("expected 'code-review' in popover: %q", tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if app.draft != "code-review " {
			t.Fatalf("draft after mouse click = %q, want %q", app.draft, "code-review ")
		}
		tt.Type("hi")
		tt.Frame()
		if app.draft != "code-review hi" {
			t.Fatalf("draft after continuing to type = %q, want %q", app.draft, "code-review hi")
		}
	})

	t.Run("mouse_click_action_chip", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 0)
		keepLabel := app.L.T("slash.keep")
		r, ok := tt.Find(keepLabel)
		if !ok {
			t.Fatalf("expected %q in popover: %q", keepLabel, tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		want := "/" + app.L.T("slash.keep.chip") + " "
		if app.draft != want {
			t.Fatalf("draft after clicking keep = %q, want %q", app.draft, want)
		}
	})

	t.Run("mouse_click_run_action_transfers_focus_to_sheet", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 0)
		newLabel := app.L.T("slash.new")
		r, ok := tt.Find(newLabel)
		if !ok {
			t.Fatalf("expected %q in popover: %q", newLabel, tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if app.draft != "" {
			t.Fatalf("draft after clicking new task = %q, want empty", app.draft)
		}
		if !app.nt.open {
			t.Fatalf("expected New task sheet to open")
		}
		tt.Type("ship it")
		tt.Frame()
		if app.nt.words != "ship it" || app.draft != "" {
			t.Fatalf("expected sheet to hold focus: nt.words=%q draft=%q", app.nt.words, app.draft)
		}
	})

	t.Run("click_outside_dismisses_popover", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 0)
		if !hasText(tt, "code-review") {
			t.Fatalf("expected popover open")
		}
		tt.ClickAt(20, 200)
		tt.Frame()
		tt.Frame()
		if hasText(tt, "code-review") {
			t.Fatalf("expected clicking outside to close popover")
		}
		if p := app.mn().pops["composer"]; p != nil && p.kind != 0 {
			t.Fatalf("expected pop closed, got %+v", p)
		}
	})

	t.Run("hover_then_enter", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 0)
		r, ok := tt.Find("code-review")
		if !ok {
			t.Fatalf("expected 'code-review' in popover")
		}
		tt.Move(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Key(0, ui.KeyEnter)
		tt.Frame()
		tt.Frame()
		if app.draft != "code-review " {
			t.Fatalf("draft after hover+Enter = %q, want %q", app.draft, "code-review ")
		}
	})

	t.Run("arrow_and_tab", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 0)
		steps := slashIndex(partnerSlashEntries(0), "send-file")
		for i := 0; i < steps; i++ {
			tt.Key(0, ui.KeyDown)
		}
		tt.Key(0, ui.KeyTab)
		tt.Frame()
		tt.Frame()
		if app.draft != "send-file " {
			t.Fatalf("draft after arrow+Tab = %q, want %q", app.draft, "send-file ")
		}
	})

	t.Run("arrow_and_enter", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 0)
		steps := slashIndex(partnerSlashEntries(0), "send-file")
		for i := 0; i < steps; i++ {
			tt.Key(0, ui.KeyDown)
		}
		tt.Key(0, ui.KeyEnter)
		tt.Frame()
		tt.Frame()
		if app.draft != "send-file " {
			t.Fatalf("draft after arrow+Enter = %q, want %q", app.draft, "send-file ")
		}
	})

	t.Run("wheel_scroll_and_click_far_skill", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 25)
		r, ok := tt.Find("send-file")
		if !ok {
			t.Fatalf("expected 'send-file' in popover")
		}
		tt.Move(r.X+r.W/2, r.Y+r.H/2)
		for i := 0; i < 12; i++ {
			tt.Scroll(r.X+r.W/2, r.Y+r.H/2, 0, 120)
			tt.Frame()
		}
		tt.Move(2, 2)
		tt.Frame()
		far, ok := tt.Find("skill-24")
		if !ok {
			t.Fatalf("expected scrolled 'skill-24' to remain visible after extra frame")
		}
		tt.ClickAt(far.X+far.W/2, far.Y+far.H/2)
		tt.Frame()
		tt.Frame()
		if app.draft != "skill-24 " {
			t.Fatalf("draft after clicking scrolled skill = %q, want %q", app.draft, "skill-24 ")
		}
	})

	t.Run("wheel_scroll_then_filter_reveals_row_zero", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 25)
		anchor, ok := tt.Find("send-file")
		if !ok {
			t.Fatalf("expected 'send-file' in popover")
		}
		tt.Move(anchor.X+anchor.W/2, anchor.Y+anchor.H/2)
		for i := 0; i < 12; i++ {
			tt.Scroll(anchor.X+anchor.W/2, anchor.Y+anchor.H/2, 0, 120)
			tt.Frame()
		}
		tt.Move(2, 2)
		tt.Type("skill")
		tt.Frame()
		tt.Frame()
		first, ok := tt.Find("skill-00")
		if !ok {
			t.Fatalf("expected filtered row 0 'skill-00' visible after filtering")
		}
		tt.ClickAt(first.X+first.W/2, first.Y+first.H/2)
		tt.Frame()
		tt.Frame()
		if app.draft != "skill-00 " {
			t.Fatalf("expected filtered row 0 'skill-00' scrolled into clickable view, got draft=%q", app.draft)
		}
	})

	t.Run("arrow_scrolls_long_list_into_view_and_picks", func(t *testing.T) {
		app, tt := openPartnerSlash(t, 25)
		steps := slashIndex(partnerSlashEntries(25), "skill-15")
		for i := 0; i < steps; i++ {
			tt.Key(0, ui.KeyDown)
			tt.Frame()
		}
		row, ok := tt.Find("skill-15")
		if !ok {
			t.Fatalf("expected 'skill-15' scrolled into view")
		}
		tt.ClickAt(row.X+row.W/2, row.Y+row.H/2)
		tt.Frame()
		tt.Frame()
		if app.draft != "skill-15 " {
			t.Fatalf("expected keyboard-scrolled 'skill-15' to be inside clickable viewport, got draft=%q", app.draft)
		}
	})
}

func TestSlashTaskInteractions(t *testing.T) {
	openTaskSlash := func(t *testing.T) (*App, *ui.Tester, *[]any) {
		t.Helper()
		app, tt, sent := d325Task(t, i18n.ZH, "claude-code", false)
		*sent = nil
		app.focusComposer = true
		tt.Frame()
		tt.Type("/")
		tt.Frame()
		tt.Frame()
		feedTaskSlashList(app, sent, "k1", "claude-code")
		tt.Frame()
		tt.Frame()
		return app, tt, sent
	}

	t.Run("mouse_click_native_cmd", func(t *testing.T) {
		app, tt, _ := openTaskSlash(t)
		r, ok := tt.Find("/compact")
		if !ok {
			t.Fatalf("expected '/compact' in task popover: %q", tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if app.taskDrafts["k1"] != "/compact " {
			t.Fatalf("task draft after mouse click = %q, want %q", app.taskDrafts["k1"], "/compact ")
		}
		tt.Type("now")
		tt.Frame()
		if app.taskDrafts["k1"] != "/compact now" {
			t.Fatalf("task draft after typing post-click = %q, want %q", app.taskDrafts["k1"], "/compact now")
		}
	})

	t.Run("mouse_click_skill_ref", func(t *testing.T) {
		app, tt, _ := openTaskSlash(t)
		r, ok := tt.Find("review-pr")
		if !ok {
			t.Fatalf("expected 'review-pr' in task popover: %q", tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if app.taskDrafts["k1"] != "review-pr " {
			t.Fatalf("task draft after clicking skill = %q, want %q", app.taskDrafts["k1"], "review-pr ")
		}
		refs := app.mn().refs["k1"]
		if len(refs) != 1 || refs[0].Kind != "skill" || refs[0].ID != "review-pr" {
			t.Fatalf("expected skill ref recorded, got %+v", refs)
		}
	})

	t.Run("mouse_click_run_action_clears_slash_draft", func(t *testing.T) {
		app, tt, _ := openTaskSlash(t)
		swAbout := app.L.T("slash.switch.about")
		r, ok := tt.Find(swAbout)
		if !ok {
			t.Fatalf("expected %q in task popover: %q", swAbout, tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if app.taskDrafts["k1"] != "" {
			t.Fatalf("task draft after clicking switch = %q, want empty", app.taskDrafts["k1"])
		}
	})

	t.Run("arrow_and_tab", func(t *testing.T) {
		app, tt, _ := openTaskSlash(t)
		steps := slashIndex(taskSlashEntries(), "compact")
		for i := 0; i < steps; i++ {
			tt.Key(0, ui.KeyDown)
		}
		tt.Key(0, ui.KeyTab)
		tt.Frame()
		tt.Frame()
		if app.taskDrafts["k1"] != "/compact " {
			t.Fatalf("task draft after arrow+Tab = %q, want %q", app.taskDrafts["k1"], "/compact ")
		}
	})

	t.Run("arrow_and_enter", func(t *testing.T) {
		app, tt, _ := openTaskSlash(t)
		steps := slashIndex(taskSlashEntries(), "compact")
		for i := 0; i < steps; i++ {
			tt.Key(0, ui.KeyDown)
		}
		tt.Key(0, ui.KeyEnter)
		tt.Frame()
		tt.Frame()
		if app.taskDrafts["k1"] != "/compact " {
			t.Fatalf("task draft after arrow+Enter = %q, want %q", app.taskDrafts["k1"], "/compact ")
		}
	})

	t.Run("filter_then_tab_and_enter", func(t *testing.T) {
		for _, tc := range []struct {
			name string
			key  ui.Key
		}{{"tab", ui.KeyTab}, {"enter", ui.KeyEnter}} {
			t.Run(tc.name, func(t *testing.T) {
				app, tt, _ := openTaskSlash(t)
				tt.Type("com")
				tt.Frame()
				tt.Frame()
				tt.Key(0, tc.key)
				tt.Frame()
				tt.Frame()
				if app.taskDrafts["k1"] != "/compact " {
					t.Fatalf("task draft after filter+%s = %q, want %q", tc.name, app.taskDrafts["k1"], "/compact ")
				}
			})
		}
	})

	t.Run("run_action_clears_slash_draft", func(t *testing.T) {
		app, tt, _ := openTaskSlash(t)
		steps := slashIndex(taskSlashEntries(), "switch")
		for i := 0; i < steps; i++ {
			tt.Key(0, ui.KeyDown)
		}
		tt.Key(0, ui.KeyEnter)
		tt.Frame()
		tt.Frame()
		if app.taskDrafts["k1"] != "" {
			t.Fatalf("task draft after /switch = %q, want empty", app.taskDrafts["k1"])
		}
	})

	t.Run("at_mention_tab_and_enter", func(t *testing.T) {
		for _, tc := range []struct {
			name string
			key  ui.Key
		}{{"tab", ui.KeyTab}, {"enter", ui.KeyEnter}} {
			t.Run(tc.name, func(t *testing.T) {
				app, tt, sent := d325Task(t, i18n.ZH, "claude-code", false)
				*sent = nil
				app.focusComposer = true
				tt.Frame()
				tt.Type("@")
				tt.Frame()
				tt.Frame()
				mf, ok := lastFrame[protocol.MentionFind](sent)
				if !ok {
					t.Fatalf("no mention_find sent")
				}
				app.Receive(protocol.ServerFrame{T: "mention_list", Mentions: &protocol.MentionList{
					ID: mf.ID,
					Items: []protocol.MentionItem{
						{Ref: protocol.Ref{Kind: "file", ID: "src/cart.ts", Label: "cart.ts"}},
					},
				}})
				tt.Frame()
				tt.Frame()
				tt.Key(0, tc.key)
				tt.Frame()
				tt.Frame()
				if app.taskDrafts["k1"] != "@cart.ts " {
					t.Fatalf("task draft after @ mention %s = %q, want %q", tc.name, app.taskDrafts["k1"], "@cart.ts ")
				}
			})
		}
	})
}

func TestSlashSplitColumnTaskInteractions(t *testing.T) {
	app, tt, sent := d325Task(t, i18n.ZH, "claude-code", false)
	now := time.Now().UTC().Format(time.RFC3339Nano)
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
		{TaskID: "k1", Persona: "default", Title: "任务一", Harness: "claude-code", Attention: protocol.Working, Residency: "hot", OpenedAt: now, UpdatedAt: now},
		{TaskID: "k2", Persona: "default", Title: "任务二", Harness: "codex", Attention: protocol.Working, Residency: "hot", OpenedAt: now, UpdatedAt: now},
	}}})
	app.OpenBeside("k2")
	tt.SetSize(1400, 900)
	tt.Frame()
	tt.Frame()

	*sent = nil
	app.FocusColumn("k2")
	app.focusComposer = true
	tt.Frame()
	tt.Type("/")
	tt.Frame()
	tt.Frame()
	feedTaskSlashList(app, sent, "k2", "codex")
	tt.Frame()
	tt.Frame()

	r, ok := tt.Find("/model")
	if !ok {
		t.Fatalf("expected '/model' in split column k2 popover: %q", tt.Texts())
	}
	tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
	tt.Frame()
	tt.Frame()
	if app.taskDrafts["k2"] != "/model " {
		t.Fatalf("split column k2 draft after mouse click = %q, want %q", app.taskDrafts["k2"], "/model ")
	}
	if app.taskDrafts["k1"] != "" {
		t.Fatalf("split column k1 draft unexpectedly changed: %q", app.taskDrafts["k1"])
	}

	for _, tc := range []struct {
		name string
		key  ui.Key
	}{{"tab", ui.KeyTab}, {"enter", ui.KeyEnter}} {
		t.Run(tc.name, func(t *testing.T) {
			app.taskDrafts["k2"] = ""
			app.focusComposer = true
			tt.Frame()
			tt.Type("/com")
			tt.Frame()
			tt.Frame()
			tt.Key(0, tc.key)
			tt.Frame()
			tt.Frame()
			if app.taskDrafts["k2"] != "/compact " {
				t.Fatalf("split column k2 draft after %s = %q, want %q", tc.name, app.taskDrafts["k2"], "/compact ")
			}
		})
	}
}

func TestSlashSheetMouseClick(t *testing.T) {
	t.Run("newtask_words_mouse_click", func(t *testing.T) {
		app, sent, tt := newTaskApp(t, i18n.ZH)
		app.Receive(newTaskOptions(i18n.ZH))
		app.OpenNewTask(nil)
		tt.Frame()
		tt.Frame()
		*sent = nil
		tt.Type("/")
		tt.Frame()
		tt.Frame()
		sf, ok := lastFrame[protocol.SlashFind](sent)
		if !ok {
			t.Fatalf("no slash_find for new task words")
		}
		app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{
			ID: sf.ID, Harness: sf.Harness, Device: sf.Device, Cwd: sf.Cwd,
			Entries: []protocol.SlashEntry{
				{Name: "review-pr", Group: "skills", About: "Review a PR", Ref: &protocol.Ref{Kind: "skill", ID: "review-pr", Label: "review-pr"}},
			},
		}})
		tt.Frame()
		tt.Frame()
		r, ok := tt.Find("review-pr")
		if !ok {
			t.Fatalf("expected 'review-pr' in new task popover: %q", tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if !strings.Contains(app.nt.words, "review-pr ") {
			t.Fatalf("new task words after mouse click = %q, want contains %q", app.nt.words, "review-pr ")
		}
	})

	t.Run("handover_note_mouse_click", func(t *testing.T) {
		app, sent, tt := handApp(t, i18n.ZH, 1400, 1000, "")
		tt.Frame()
		*sent = nil
		hr, ok := tt.Find(app.L.T("hand.note", app.personaName()))
		if !ok {
			t.Fatalf("no note heading")
		}
		tt.ClickAt(hr.X+20, hr.Y+hr.H+40)
		tt.Frame()
		tt.Type("/")
		tt.Frame()
		tt.Frame()
		sf, ok := lastFrame[protocol.SlashFind](sent)
		if !ok {
			t.Fatalf("no slash_find for handover note")
		}
		app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{
			ID: sf.ID, Harness: sf.Harness, Device: sf.Device,
			Entries: []protocol.SlashEntry{
				{Name: "review-pr", Group: "skills", About: "Review a PR", Ref: &protocol.Ref{Kind: "skill", ID: "review-pr", Label: "review-pr"}},
			},
		}})
		tt.Frame()
		tt.Frame()
		r, ok := tt.Find("review-pr")
		if !ok {
			t.Fatalf("expected 'review-pr' in handover popover: %q", tt.Texts())
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		tt.Frame()
		if !strings.Contains(app.ho.note, "review-pr ") {
			t.Fatalf("handover note after mouse click = %q, want contains %q", app.ho.note, "review-pr ")
		}
	})
}
