package store

import (
	"sort"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D508: a task whose result is an open pull request is not done: its work
// goes on in the PR (CI, reviews, the merge), and On hand stands it under
// where that PR stands. The Go twin of packages/protocol/src/pr-state.ts,
// over the same cases (fixtures/pr-state.json).

// PR phases: CI running, a check failed, waiting for a reviewer, changes
// asked for, a conflict with its base, still a draft, ready to merge,
// merged, closed without merging, open with nothing read yet.
const (
	PRChecks   = "checks"
	PRFailing  = "failing"
	PRReview   = "review"
	PRChanges  = "changes"
	PRConflict = "conflict"
	PRDraft    = "draft"
	PRReady    = "ready"
	PRMerged   = "merged"
	PRClosed   = "closed"
	PROpen     = "open"
	// D602: the task let it go: a duplicate, or not needed / the task ended.
	PRDuplicate = "duplicate"
	PRLetGo     = "let_go"
)

// PRChecksSaid and PRSaid are the protocol's (a helper's item carries one).
type (
	PRChecksSaid = protocol.PRChecksSaid
	PRSaid       = protocol.PRSaid
)

func firstNames(xs []string) []string {
	var out []string
	for _, x := range xs {
		if x != "" && len(out) < 3 {
			out = append(out, x)
		}
	}
	return out
}

// SayPR is where a PR stands, from its state and its last look.
func SayPR(p protocol.TaskPR) PRSaid {
	switch p.State {
	case "merged":
		return PRSaid{Phase: PRMerged}
	case "closed":
		return PRSaid{Phase: PRClosed}
	}
	st := p.Standing
	sha := ""
	draft := false
	if st != nil {
		draft = st.Draft
		if len(st.Head) > 7 {
			sha = st.Head[:7]
		} else {
			sha = st.Head
		}
	}
	// D602: let go, it says only that: its CI and reviews are no one's to wait on.
	if p.LetGo != nil {
		if p.LetGo.Why == "duplicate" {
			return PRSaid{Phase: PRDuplicate, Draft: draft, Sha: sha}
		}
		return PRSaid{Phase: PRLetGo}
	}
	if st == nil {
		return PRSaid{Phase: PROpen}
	}
	c := st.Checks
	var checks *PRChecksSaid
	if c != nil && c.Total > 0 {
		checks = &PRChecksSaid{Passed: c.Passed, Total: c.Total, Pending: len(c.Pending)}
	}
	if len(st.Changes) > 0 {
		var by []string
		for _, x := range st.Changes {
			by = append(by, x.By)
		}
		return PRSaid{Phase: PRChanges, By: firstNames(by), Checks: checks, Draft: draft, Sha: sha}
	}
	if c != nil && len(c.Failed) > 0 {
		return PRSaid{Phase: PRFailing, Failed: firstNames(c.Failed), Checks: checks, Draft: draft, Sha: sha}
	}
	if st.Merge == "dirty" {
		return PRSaid{Phase: PRConflict, Checks: checks, Draft: draft, Sha: sha}
	}
	if st.Draft {
		return PRSaid{Phase: PRDraft, Checks: checks, Draft: draft, Sha: sha}
	}
	pending := 0
	if c != nil {
		pending = len(c.Pending)
	}
	if len(st.ApprovedBy) == 0 {
		if pending > 0 && len(st.Awaiting) == 0 {
			return PRSaid{Phase: PRChecks, Checks: checks, Draft: draft, Sha: sha}
		}
		return PRSaid{Phase: PRReview, By: firstNames(st.Awaiting), Checks: checks, Draft: draft, Sha: sha}
	}
	if pending > 0 {
		return PRSaid{Phase: PRChecks, Checks: checks, Draft: draft, Sha: sha}
	}
	return PRSaid{Phase: PRReady, By: firstNames(st.ApprovedBy), Checks: checks, Draft: draft, Sha: sha}
}

// PRStands is where On hand stands a finished task under its PR: ready
// waits for the person, merged and closed are done, the rest wait.
func PRStands(phase string) string {
	switch phase {
	case PRReady:
		return "needs"
	case PRMerged, PRClosed, PRDuplicate, PRLetGo:
		return "done"
	}
	return "waiting"
}

// PROf is the PR a task speaks of, one rule for its row, its header chip
// and its head (D679): an open one it carries that needs the person
// (ready to merge), else the newest open one it carries, else an open one
// it let go (D602), else the newest (the latest merged or closed).
func PROf(prs []protocol.TaskPR) *protocol.TaskPR {
	if len(prs) == 0 {
		return nil
	}
	s := append([]protocol.TaskPR(nil), prs...)
	sort.SliceStable(s, func(i, j int) bool { return s[i].At > s[j].At })
	for i := range s {
		if s[i].State == "open" && s[i].LetGo == nil && SayPR(s[i]).Phase == PRReady {
			return &s[i]
		}
	}
	for i := range s {
		if s[i].State == "open" && s[i].LetGo == nil {
			return &s[i]
		}
	}
	for i := range s {
		if s[i].State == "open" {
			return &s[i]
		}
	}
	return &s[0]
}

// PRGoesOn is the PR a finished task's work goes on in, with where it
// stands, or nil when none is open: then the task is done as it is.
func (t *Task) PRGoesOn() (*protocol.TaskPR, PRSaid, string) {
	if t.Card == nil {
		return nil, PRSaid{}, ""
	}
	pr := PROf(t.Card.PRs)
	if pr == nil {
		return nil, PRSaid{}, ""
	}
	said := SayPR(*pr)
	stands := PRStands(said.Phase)
	if stands == "done" {
		return nil, PRSaid{}, ""
	}
	return pr, said, stands
}

// PRsCarried (D602) is the open PRs a task still carries (not let go):
// what 结束任务 / End task lets go.
func PRsCarried(prs []protocol.TaskPR) []protocol.TaskPR {
	var out []protocol.TaskPR
	for _, p := range prs {
		if p.State == "open" && p.LetGo == nil {
			out = append(out, p)
		}
	}
	return out
}
