package views

// D508, D685 fix (the lead's shot): a finished task's result reads its live PR, never what the
// report once offered. A merged or closed PR is never merged again and is not a draft; an open PR
// offers the merge only when it is ready (D679's one rule, store.PROf).
// D685 (9): one PR control per outcome. When the outcome offers a PR action, the proof line above
// it does not repeat the same PR as a bare link; without one, the bare link stays (it is all the
// outcome offers). On the Mac a merged or open PR's outcome offers no local action, so its one
// control is the bare PR link; a branch with no PR offers its merge and draft, and no PR link.

import (
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// countLinks is how many links on screen are named s.
func countLinks(tt *ui.Tester, s string) int {
	n := 0
	for _, a := range tt.AccessAll() {
		if a.Role == ui.RoleLink && a.Name == s {
			n++
		}
	}
	return n
}

func TestMergedPRIsNeverOfferedForMerging(t *testing.T) {
	one := 2
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		at := "2026-11-29T10:00:00Z"
		place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/mem", Branch: "ducter/11302-403", BaseBranch: "main"}
		merged := protocol.TaskPR{PR: "nowledge-co/mem#11302", URL: "https://github.com/nowledge-co/mem/pull/11302", State: "merged", At: at}
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{
			TaskID: "t1", Title: "Fix the 403", Persona: "default", Place: place, Harness: "claude-code",
			Attention: protocol.Done, OpenedAt: at, UpdatedAt: at, PRs: []protocol.TaskPR{merged},
			LastReport: &protocol.Report{State: "done", Summary: "Fixed: #11302 merged.", Branch: &protocol.BranchChanges{Commits: 2, Files: &one},
				Evidence: []protocol.EvidenceRef{{Kind: "url", Label: "PR", Ref: merged.URL}}},
		}}}})
		app.OpenTask("t1")
		tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.Frame()
		tt.Frame()
		texts := strings.Join(tt.Texts(), "|")
		if strings.Contains(texts, app.L.T("result.merge", "main")) {
			t.Errorf("%s: a merged PR is still offered for merge: %q", lang, texts)
		}
		if strings.Contains(texts, app.L.T("result.pr")) {
			t.Errorf("%s: a merged PR is still offered as a draft PR: %q", lang, texts)
		}
		// The head's chip still says merged (D679), and at most that.
		if !strings.Contains(texts, app.L.T("head.pr.merged")) {
			t.Errorf("%s: the head no longer says the PR merged: %q", lang, texts)
		}
		// D685 (9): the outcome's one PR control is the bare PR link the report's evidence draws;
		// there is no second control for the same PR (the Mac offers no local action on a merged PR).
		if got := countLinks(tt, "PR"); got != 1 {
			t.Errorf("%s: the merged outcome has %d PR links, want exactly 1", lang, got)
		}
	}
}

// TestOpenReadyOutcomeHasOnePRControl: an open, ready PR offers the merge on GitHub (the head's
// verb, the person's own merge) and never a local one; its outcome's one PR control is the bare
// PR link. Exactly one, never the PR twice.
func TestOpenReadyOutcomeHasOnePRControl(t *testing.T) {
	one := 2
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		at := "2026-11-29T10:00:00Z"
		place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/mem", Branch: "ducter/11302-403", BaseBranch: "main"}
		ready := protocol.TaskPR{PR: "nowledge-co/mem#11302", URL: "https://github.com/nowledge-co/mem/pull/11302", State: "open", At: at,
			Standing: &protocol.OwnedStanding{At: at, ApprovedBy: []string{"hawkingrei"}, Checks: &protocol.OwnedChecks{Total: 12, Passed: 12}, Merge: "clean"}}
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{
			TaskID: "t1", Title: "Fix the 403", Persona: "default", Place: place, Harness: "claude-code",
			Attention: protocol.Done, OpenedAt: at, UpdatedAt: at, PRs: []protocol.TaskPR{ready},
			LastReport: &protocol.Report{State: "done", Summary: "Opened PR #11302; checks pass.", Branch: &protocol.BranchChanges{Commits: 2, Files: &one},
				Evidence: []protocol.EvidenceRef{{Kind: "url", Label: "PR", Ref: ready.URL}}},
		}}}})
		app.OpenTask("t1")
		tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.Frame()
		tt.Frame()
		// Its merge is the head's verb (the person's own merge on GitHub is the Go, D679).
		if !hasText(tt, app.L.T("onhand.prs.merge")) {
			t.Errorf("%s: a ready PR's merge verb is missing: %q", lang, strings.Join(tt.Texts(), "|"))
		}
		// D508: no local merge while a PR holds the branch.
		if strings.Contains(strings.Join(tt.Texts(), "|"), app.L.T("result.merge", "main")) {
			t.Errorf("%s: an open PR still offers a local merge", lang)
		}
		// D685 (9): the outcome's one PR control is the bare PR link — never the same PR twice.
		if got := countLinks(tt, "PR"); got != 1 {
			t.Errorf("%s: the ready outcome has %d PR links, want exactly 1", lang, got)
		}
	}
}

// TestNoPROutcomeHasNoPRControl: a finished branch with no PR offers its merge and draft PR, and
// nothing that opens a PR — no bare link, no 看 PR.
func TestNoPROutcomeHasNoPRControl(t *testing.T) {
	one := 2
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		at := "2026-11-29T10:00:00Z"
		place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/mem", Branch: "ducter/11302-403", BaseBranch: "main"}
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{
			TaskID: "t1", Title: "Fix the 403", Persona: "default", Place: place, Harness: "claude-code",
			Attention: protocol.Done, OpenedAt: at, UpdatedAt: at,
			LastReport: &protocol.Report{State: "done", Summary: "Fixed; tests pass.", Branch: &protocol.BranchChanges{Commits: 2, Files: &one}},
		}}}})
		app.OpenTask("t1")
		tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.Frame()
		tt.Frame()
		texts := strings.Join(tt.Texts(), "|")
		if !strings.Contains(texts, app.L.T("result.merge", "main")) || !strings.Contains(texts, app.L.T("result.pr")) {
			t.Errorf("%s: a branch with no PR keeps its merge and draft PR: %q", lang, texts)
		}
		// D685 (9): no PR, no PR control — nothing on screen opens a pull request.
		if got := countLinks(tt, "PR"); got != 0 {
			t.Errorf("%s: a task with no PR shows %d PR links, want none", lang, got)
		}
	}
}

func TestPROffersMerge(t *testing.T) {
	at := "2026-11-29T10:00:00Z"
	pr := func(state string, letGo bool, standing *protocol.OwnedStanding) []protocol.TaskPR {
		p := protocol.TaskPR{PR: "o/r#1", URL: "https://github.com/o/r/pull/1", State: state, At: at, Standing: standing}
		if letGo {
			p.LetGo = &protocol.PRLetGo{Why: "duplicate"}
		}
		return []protocol.TaskPR{p}
	}
	task := func(prs []protocol.TaskPR) *store.Task {
		return &store.Task{Card: &protocol.TaskCard{PRs: prs}}
	}
	ready := &protocol.OwnedStanding{At: at, ApprovedBy: []string{"hawkingrei"}, Checks: &protocol.OwnedChecks{Total: 12, Passed: 12}, Merge: "clean"}
	failing := &protocol.OwnedStanding{At: at, Checks: &protocol.OwnedChecks{Total: 12, Passed: 11, Failed: []string{"Windows"}}}
	cases := []struct {
		name string
		prs  []protocol.TaskPR
		want bool
	}{
		{"open ready", pr("open", false, ready), true},
		{"open failing", pr("open", false, failing), false},
		{"draft", pr("open", false, &protocol.OwnedStanding{At: at, Draft: true}), false},
		{"merged", pr("merged", false, ready), false},
		{"closed", pr("closed", false, ready), false},
		{"let go", pr("open", true, ready), false},
		{"none", nil, false},
	}
	for _, c := range cases {
		if got := prOffersMerge(task(c.prs)); got != c.want {
			t.Errorf("%s: prOffersMerge %v, want %v", c.name, got, c.want)
		}
	}
}
