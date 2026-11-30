package views

// D715 (tapnow): a tap that sends an action answers in the same frame; it stays busy
// until the outcome that carries its id, the item leaving, or core's no (the why in one line,
// the control tappable again); after 15 s with no word it is released with a gentle line. The
// guard fails a view that builds an action frame outside the shared path (actions.go).

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func lastTaskAction(t *testing.T, sent *[]any) (protocol.TaskAction, bool) {
	t.Helper()
	for i := len(*sent) - 1; i >= 0; i-- {
		if f, ok := (*sent)[i].(protocol.TaskAction); ok {
			return f, true
		}
		if f, ok := (*sent)[i].(*protocol.TaskAction); ok {
			return *f, true
		}
	}
	return protocol.TaskAction{}, false
}

func TestKeepReleaseTapIsBusyUntilItsOwnOutcome(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, sent := tapnowApp(t, lang)
		L := app.L
		title := "修 #10932 的 lint，等 e2e 重跑"
		key := "release:nowledge-co/mem#10932"
		goName := spoken(L, L.T("keep.item.release"), title)
		// 1. The row's 不用跟了 opens the ask in place (the spoken name names the PR's row).
		if err := tt.Click(goName); err != nil {
			t.Fatalf("%s: no row button: %v", lang, err)
		}
		tt.Frame()
		if app.oh.keep.release != "nowledge-co/mem#10932" {
			t.Fatalf("%s: the ask did not open: %q", lang, app.oh.keep.release)
		}
		// 2. Its Go: the same frame turns the control busy and sends one action with an id.
		if err := tt.Click(goName); err != nil {
			t.Fatalf("%s: no Go in the ask: %v", lang, err)
		}
		tt.Frame()
		if !app.actBusy(key) {
			t.Fatalf("%s: the Go is not busy in the frame it was tapped", lang)
		}
		if !hasText(tt, L.T("keep.item.releasing")) {
			t.Errorf("%s: no busy line; texts %q", lang, tt.Texts())
		}
		sentAct, ok := lastTaskAction(t, sent)
		if !ok || sentAct.Action != "end" || sentAct.TaskID != "t_10932" || sentAct.ClientID == "" {
			t.Fatalf("%s: sent %#v (want one end with its own id)", lang, sentAct)
		}
		// A second tap is ignored: the busy control is no target, and nothing more goes out.
		n := len(*sent)
		_ = tt.Click(goName)
		tt.Frame()
		if len(*sent) != n {
			t.Errorf("%s: a second tap sent %d frames", lang, len(*sent)-n)
		}
		// 3. Core's no: the why in one line, the control tappable again.
		app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_10932", Action: "end", OK: false, ClientID: sentAct.ClientID, Message: "它没接。"})
		tt.Frame()
		if app.actBusy(key) || app.actErr(key) != "它没接。" {
			t.Fatalf("%s: the failure did not release it: busy %v why %q", lang, app.actBusy(key), app.actErr(key))
		}
		if !hasText(tt, "它没接。") {
			t.Errorf("%s: the why is not one line under the row: %q", lang, tt.Texts())
		}
		// 4. Tappable again: the row's button opens the ask once more.
		if err := tt.Click(L.T("keep.item.release")); err != nil {
			t.Fatalf("%s: not tappable after the failure: %v", lang, err)
		}
		tt.Frame()
		if app.oh.keep.release == "" {
			t.Errorf("%s: the ask did not open again", lang)
		}
		// 5. The outcome with its id ends it (a success leaves no line).
		if err := tt.Click(goName); err != nil {
			t.Fatalf("%s: second Go: %v", lang, err)
		}
		tt.Frame()
		okAct, _ := lastTaskAction(t, sent)
		app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_10932", Action: "end", OK: true, ClientID: okAct.ClientID})
		tt.Frame()
		if app.actBusy(key) || app.actErr(key) != "" {
			t.Errorf("%s: a success did not clear the tap: busy %v why %q", lang, app.actBusy(key), app.actErr(key))
		}
	}
}

func TestKeepActionTimeoutReleasesWithAGentleLine(t *testing.T) {
	app, tt, sent := tapnowApp(t, i18n.ZH)
	L := app.L
	key := "take:h_11179"
	clock := pastNow
	app.Now = func() time.Time { return clock }
	// 让它现在接: the tap turns its control busy in the same frame.
	if err := tt.Click(L.T("keep.handoff.take")); err != nil {
		t.Fatalf("no 让它现在接: %v", err)
	}
	tt.Frame()
	tt.Frame()
	if !app.actBusy(key) {
		t.Fatal("让它现在接 is not busy in the frame it was tapped")
	}
	if !hasText(tt, L.T("keep.handoff.taking")) {
		t.Errorf("no busy control: %q", tt.Texts())
	}
	// Fifteen seconds with no word: released, with the gentle line, never a stuck spinner.
	clock = clock.Add(actWait + time.Second)
	tt.Frame()
	tt.Frame()
	if app.actBusy(key) {
		t.Fatal("a tap stayed busy past actWait")
	}
	if got := app.actErr(key); got != L.T("act.timeout") {
		t.Fatalf("the timeout line is %q", got)
	}
	if !hasText(tt, L.T("act.timeout")) {
		t.Errorf("the gentle line is not shown: %q", tt.Texts())
	}
	// The control is back, and a new tap sends again (a fresh id).
	if err := tt.Click(L.T("keep.handoff.take")); err != nil {
		t.Fatalf("not tappable after the timeout: %v", err)
	}
	tt.Frame()
	tt.Frame()
	var ids []string
	for _, f := range *sent {
		if k, ok := f.(protocol.HandoffReq); ok && k.T == "handoff_take" {
			ids = append(ids, k.ClientID)
		}
	}
	if len(ids) != 2 || ids[0] == "" || ids[0] == ids[1] {
		t.Errorf("take taps carried ids %q", ids)
	}
}

// TestActionsGoThroughTheSharedPath is the deny-by-default guard: an action frame is built in
// actions.go alone, so every caller gets the tap's id, the second-tap guard, the outcome match
// and the timeout. A new view that builds one fails here, as a raw control fails D161.
func TestActionsGoThroughTheSharedPath(t *testing.T) {
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	files, err := filepath.Glob(filepath.Join(dir, "*.go"))
	if err != nil {
		t.Fatal(err)
	}
	frames := []string{
		"protocol.TaskAction{", "protocol.KeepAct{", "protocol.HandoffReq{", "protocol.OngoingAct{",
		"protocol.RoutineAction{", "protocol.WaiterAction{", "protocol.UntilAction{",
	}
	for _, path := range files {
		base := filepath.Base(path)
		if strings.HasSuffix(base, "_test.go") || base == "actions.go" {
			continue
		}
		b, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		for i, line := range strings.Split(string(b), "\n") {
			for _, f := range frames {
				if strings.Contains(line, f) {
					t.Errorf("%s:%d builds %s outside actions.go: a tap's action frames go through the shared path (D715, tapnow)", base, i+1, f)
				}
			}
		}
	}
}
