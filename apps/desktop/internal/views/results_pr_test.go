package views

// D508, D685 fix (the lead's shot): a finished task's result reads its live PR, never what the
// report once offered. A merged or closed PR is never merged again and is not a draft; an open PR
// offers the merge only when it is ready (D679's one rule, store.PROf).

import (
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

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
			LastReport: &protocol.Report{State: "done", Summary: "Fixed: #11302 merged.", Branch: &protocol.BranchChanges{Commits: 2, Files: &one}},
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
