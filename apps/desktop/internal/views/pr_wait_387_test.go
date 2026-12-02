package views

// Issue #387 (D-PENDING): a finished task whose PR is open and green waits on
// a reviewer. Core says so (D508, D661: waiting, named), and the row keeps
// saying it after half an hour: the Mac never ages a wait core named into a
// stop of its own. Only a stop is aged, by core or by the same clock. A stop's
// last words about CI yield to what Ducter read of that PR on GitHub. The web's
// pr-wait-387.test.ts checks the same.

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

const green387 = "All 4 CI checks passed on PR #42, waiting for review."

func pr42(pending ...string) protocol.TaskPR {
	return protocol.TaskPR{PR: "acme/app#42", URL: "https://github.com/acme/app/pull/42", State: "open",
		Standing: &protocol.OwnedStanding{Checks: &protocol.OwnedChecks{Total: 4, Passed: 4 - len(pending), Failed: []string{}, Pending: append([]string{}, pending...)}}}
}

func TestIssue387NamedWaitNeverStops(t *testing.T) {
	app, _ := iaApp(t, i18n.EN)
	app.Status = client.Connected
	app.LocaleFixed = true
	now := time.Now()
	app.Now = func() time.Time { return now }
	iso := func(d time.Duration) string { return now.Add(d).UTC().Format(time.RFC3339) }
	card := func(id string, a protocol.Attention, truth protocol.TaskTruth) protocol.TaskCard {
		return protocol.TaskCard{TaskID: id, Title: "Task " + id, Place: protocol.Place{Kind: "none"}, Harness: "codex", Attention: a,
			OpenedAt: iso(-3 * time.Hour), UpdatedAt: iso(-45 * time.Minute), Truth: &truth}
	}
	// As core's truthOf says them (packages/core/src/truth.ts).
	done := card("t_pr", protocol.Done, protocol.TaskTruth{State: protocol.TruthWaiting, Wait: &protocol.TruthWait{Name: "#42 is waiting for a review."}})
	done.PRs = []protocol.TaskPR{pr42()}
	done.LastReport = &protocol.Report{TaskID: "t_pr", State: "done", Summary: green387}
	rounds := card("t_rounds", protocol.Blocked, protocol.TaskTruth{State: protocol.TruthWaiting, Wait: &protocol.TruthWait{Name: "The next round will look again.", Back: iso(15 * time.Minute)}})
	aged := card("t_aged", protocol.Blocked, protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "stopped", WaitsFor: "It stopped without saying what it waits for."})
	fresh := card("t_fresh", protocol.Blocked, protocol.TaskTruth{State: protocol.TruthStopped}) // said 20 minutes in; now 45
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{done, rounds, aged, fresh}}})

	for id, want := range map[string]bool{"t_pr": false, "t_rounds": false, "t_aged": true, "t_fresh": true} {
		if got := app.stoppedWait(app.S.Task(id)); got != want {
			t.Errorf("%s: stoppedWait %v, want %v", id, got, want)
		}
	}
	for _, x := range app.splitOf(app.S.Board()).stopped {
		if x.ID == "t_pr" || x.ID == "t_rounds" {
			t.Errorf("%s stands under stopped", x.ID)
		}
	}
}

func TestIssue387LastWordsYieldToGitHub(t *testing.T) {
	app, _ := iaApp(t, i18n.EN)
	app.LocaleFixed = true
	// Read green on GitHub: never "waiting on CI", and Continue does not ask it to check CI.
	if line, pr, ci := app.lastWords(green387, []protocol.TaskPR{pr42()}); ci || pr != "42" || line != app.L.T("onhand.stuck.pr", "42") {
		t.Errorf("green: %q %q %v", line, pr, ci)
	}
	merged := pr42("build")
	merged.State = "merged"
	if _, _, ci := app.lastWords(green387, []protocol.TaskPR{merged}); ci {
		t.Error("merged: still said to wait on CI")
	}
	// Checks still running on GitHub: CI is what it waits on, whatever its words said.
	if line, _, ci := app.lastWords("Opened PR #42.", []protocol.TaskPR{pr42("build")}); !ci || line != app.L.T("onhand.stuck.pr_ci", "42") {
		t.Errorf("running: %q %v", line, ci)
	}
	// Not read yet, or another PR read: the words stay the guess.
	unread := pr42()
	unread.Standing = nil
	other := pr42()
	other.PR = "acme/app#7"
	for _, prs := range [][]protocol.TaskPR{nil, {unread}, {other}} {
		if _, _, ci := app.lastWords("PR #42 is up; CI is still running.", prs); !ci {
			t.Errorf("unread %v: lost the words' CI", prs)
		}
	}
}
