package views

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D679 (D677 part 3): the opened task's header is its PR. A task that
// holds PRs shows the chip (#n, where it stands, +n) in place of its branch
// slug, the branch in the chip's name; a ready PR's verb is 到 GitHub 合并;
// a finished branch with no PR offers 开草稿 PR (task_action open_pr); the
// walk names the neighbours in ⋯ and leaves the bar when it is narrow.
func TestTaskHeaderIsItsPR(t *testing.T) {
	now := time.Now().UTC().Format(time.RFC3339)
	place := func(b string) protocol.Place {
		return protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/mem", Branch: b, BaseBranch: "main"}
	}
	ready := protocol.TaskPR{PR: "nowledge-co/mem#11230", URL: "https://github.com/nowledge-co/mem/pull/11230", State: "open", At: now,
		Standing: &protocol.OwnedStanding{At: now, ApprovedBy: []string{"hawkingrei"}, Checks: &protocol.OwnedChecks{Total: 12, Passed: 12}, Merge: "clean"}}
	older := protocol.TaskPR{PR: "nowledge-co/mem#11163", URL: "https://github.com/nowledge-co/mem/pull/11163", State: "merged", At: "2026-11-01T00:00:00Z"}
	running := protocol.TaskPR{PR: "nowledge-co/mem#11070", State: "open", At: now,
		Standing: &protocol.OwnedStanding{At: now, Checks: &protocol.OwnedChecks{Total: 12, Passed: 11, Pending: []string{"tide"}}}}
	one := 3
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, sent := iaApp(t, lang)
		app.LocaleFixed = true
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
			{TaskID: "t1", Title: "Refactor access anywhere settings", Project: "mem", Place: place("ducter/11115-11108-11156"), Harness: "claude-code", Attention: protocol.Done, OpenedAt: now, UpdatedAt: now, PRs: []protocol.TaskPR{ready, older}},
			{TaskID: "t2", Title: "Thread search keeps its cursor", Project: "mem", Place: place("ducter/thread-cursor"), Harness: "codex", Attention: protocol.Blocked, OpenedAt: now, UpdatedAt: now, PRs: []protocol.TaskPR{running}},
			// Two open PRs: the newer in review, the older ready: the ready one is first everywhere.
			{TaskID: "t4", Title: "Two PRs", Project: "mem", Place: place("ducter/two"), Harness: "codex", Attention: protocol.Done, OpenedAt: now, UpdatedAt: now,
				PRs: []protocol.TaskPR{{PR: "nowledge-co/mem#11300", State: "open", At: now, Standing: &protocol.OwnedStanding{At: now, Awaiting: []string{"hawkingrei"}}}, func() protocol.TaskPR { r := ready; r.At = "2026-11-27T00:00:00Z"; return r }()}},
			{TaskID: "t3", Title: "Write the release notes", Project: "mem", Place: place("ducter/release-notes"), Harness: "claude-code", Attention: protocol.Done, OpenedAt: now, UpdatedAt: now,
				LastReport: &protocol.Report{State: "done", Summary: "Written.", Branch: &protocol.BranchChanges{Commits: 1, Files: &one}}},
		}}})
		app.Route, app.TaskID = RouteTask, "t1"
		tt := ui.NewTesterWith(app.View, 1000, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.Frame()
		texts := strings.Join(tt.Texts(), "|")
		for _, want := range []string{"#11230", L.T("head.pr.ready"), L.T("head.pr.more", 1), L.T("onhand.prs.merge")} {
			if !strings.Contains(texts, want) {
				t.Errorf("%s: the bar lacks %q: %q", lang, want, texts)
			}
		}
		if _, ok := tt.Find("ducter/11115-11108-11156"); ok {
			t.Errorf("%s: the branch slug still stands in the bar", lang)
		}
		if !strings.Contains(texts, L.T("head.pr.branch", "ducter/11115-11108-11156")) {
			t.Errorf("%s: the chip's name lacks its branch: %q", lang, texts)
		}
		// 1000 is narrow: no ‹ › and no 对话 crumb; ⋯ names the next task.
		if _, ok := tt.Find(L.T("tv.pos", 1, 3)); ok {
			t.Errorf("%s: ‹ › stands in a narrow bar", lang)
		}
		if err := tt.Click(L.T("task.more")); err != nil {
			t.Fatalf("%s: no ⋯: %v", lang, err)
		}
		menu := strings.Join(tt.Menu(), "|")
		if !strings.Contains(menu, strings.TrimSuffix(L.T("tv.next.to", "X"), "X")) || !strings.Contains(menu, "Thread search") {
			t.Errorf("%s: ⋯ does not name the next task: %q", lang, menu)
		}
		tt.CloseMenu()

		// The header chip and the board's row name the same first PR.
		if t4 := app.S.Task("t4"); t4 != nil {
			hp, more := headPRs(t4)
			rp, _, _ := prRow(t4)
			if hp == nil || rp == nil || hp.PR != "nowledge-co/mem#11230" || rp.PR != hp.PR || more != 1 {
				t.Errorf("%s: header %+v (+%d) and row %+v disagree", lang, hp, more, rp)
			}
		} else {
			t.Errorf("%s: no t4", lang)
		}
		// CI still running: 检查 11/12, no merge verb.
		app.OpenTask("t2")
		tt.Frame()
		texts = strings.Join(tt.Texts(), "|")
		if !strings.Contains(texts, L.T("head.pr.checks.n", 11, 12)) || strings.Contains(texts, L.T("onhand.prs.merge")) {
			t.Errorf("%s: a PR in CI: %q", lang, texts)
		}

		// A finished branch with no PR: its branch, and 开草稿 PR, which sends open_pr.
		app.OpenTask("t3")
		tt.Frame()
		if _, ok := tt.Find(spoken(L, L.T("info.about"), "ducter/release-notes")); !ok {
			t.Errorf("%s: no branch for a task with no PR: %q", lang, tt.Texts())
		}
		*sent = nil
		if err := tt.Click(L.T("result.pr")); err != nil {
			t.Fatalf("%s: no %s: %v", lang, L.T("result.pr"), err)
		}
		found := false
		for _, f := range *sent {
			if a, ok := f.(protocol.TaskAction); ok && a.TaskID == "t3" && a.Action == "open_pr" {
				found = true
			}
		}
		if !found {
			t.Errorf("%s: 开草稿 PR sent %+v", lang, *sent)
		}
	}
}

// D679: a bound GitHub to-do in the task's head reads "mem#11019" with
// GitHub's issue mark and the spoken name "issue mem#11019", never a PR's look.
func TestTodoChipIsAnIssue(t *testing.T) {
	now := time.Now().UTC().Format(time.RFC3339)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, _ := iaApp(t, lang)
		app.LocaleFixed = true
		ref := protocol.SourceItemRef{Source: "s", Kind: "github", Ref: "nowledge-co/mem#11019", Label: "#11019", Where: "nowledge-co/mem", Title: "Graph export drops edge labels", URL: "https://github.com/nowledge-co/mem/issues/11019"}
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
			{TaskID: "t1", Title: "Graph export", Project: "mem", Place: protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/mem", Branch: "ducter/x"}, Harness: "codex", Attention: protocol.Done, OpenedAt: now, UpdatedAt: now,
				Source: &protocol.TaskSource{SourceItemRef: ref, State: "open"}},
		}}})
		app.Route, app.TaskID = RouteTask, "t1"
		tt := ui.NewTesterWith(app.View, 1400, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		texts := strings.Join(tt.Texts(), "|")
		if !strings.Contains(texts, "mem#11019") || !strings.Contains(texts, L.T("todos.chip.issue", "mem#11019")) {
			t.Errorf("%s: the to-do chip: %q", lang, texts)
		}
	}
}
