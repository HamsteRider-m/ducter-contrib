package views

// D712 (the author's home, 0.1.117, 2026-11-30 09:55): a task asked whether to post three hand-over
// comments and the person answered 好 (Go). Before the answer the card said 等你 with the pre-Go
// status; the answer must leave needs-you at once, the card must say 在做 with no pre-Go line, and
// the task's next report revises that one card (the line is replaced, never stacked). The Mac draws
// core's one truth, so this walks both the conversation's living card and On hand's head.
import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

const (
	aaQuestion = "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？"
	aaStale    = "接手留言还没确认发出。"
	aaFresh    = "三条接手留言都已发出，都留好了。"
)

type aaStage int

const (
	aaBefore aaStage = iota // the question is open
	aaAfter                 // the person answered: working on the Go
	aaReport                // the task posted them and reported: the card's line is the new one
)

func aaApp(t *testing.T, lang i18n.Lang, stage aaStage) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	zh := lang == i18n.ZH
	say := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	now := time.Now().UTC()
	at := func(min int) string { return now.Add(time.Duration(min-20) * time.Minute).Format(time.RFC3339) }
	title := say("接手 100gle 的三个 PR", "Take over 100gle's three PRs")
	question := say(aaQuestion, "Post the three hand-over comments on nowledge-co/mem #11590, #11591 and #11593?")
	stale := say(aaStale, "The hand-over comments are not confirmed sent yet.")
	fresh := say(aaFresh, "All three hand-over comments are posted.")
	evs := []protocol.LogEvent{
		protocol.NewEvent(1, at(0), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: say("接手 100gle 的三个 PR，留言发到 #11590、#11591、#11593。", "Take over 100gle's three PRs and comment on #11590, #11591 and #11593.")}),
		protocol.NewEvent(2, at(1), "default", "channel", protocol.OriginSystem, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t1", Title: title, Brief: "接手 100gle 的三个 PR", Place: protocol.Place{Kind: "none"}}),
		protocol.NewEvent(3, at(1), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: question, ReplyTo: 1, DecisionID: "d1"}),
		protocol.NewEvent(4, at(1), "default", "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{DecisionID: "d1", TaskID: "t1", Question: question, GoLabel: say("好，发", "Post them"), DefaultOption: "hold", Reversible: false}),
		protocol.NewEvent(5, at(1), "default", "task:t1", protocol.OriginTask, protocol.KindReport, protocol.Report{TaskID: "t1", State: "needs_input", Summary: stale}),
		protocol.NewEvent(6, at(1), "default", "channel", protocol.OriginSystem, protocol.KindSubjectCard, protocol.SubjectCardBody{Card: protocol.SubjectCard{
			Key: "task:t1", MsgSeq: 1, Title: title, State: protocol.SubjectWaiting, Line: stale, TaskID: "t1", At: at(1),
		}}),
	}
	if stage >= aaAfter {
		// The person tapped Go: the question is answered, the task carries it out.
		evs = append(evs,
			protocol.NewEvent(7, at(2), "default", "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d1", Option: "go", By: "user"}),
			protocol.NewEvent(8, at(2), "default", "channel", protocol.OriginSystem, protocol.KindSubjectCard, protocol.SubjectCardBody{Card: protocol.SubjectCard{
				Key: "task:t1", MsgSeq: 1, Title: title, State: protocol.SubjectWorking, Line: "", TaskID: "t1", At: at(2),
			}}),
		)
	}
	if stage == aaReport {
		evs = append(evs, protocol.NewEvent(9, at(3), "default", "channel", protocol.OriginSystem, protocol.KindSubjectCard, protocol.SubjectCardBody{Card: protocol.SubjectCard{
			Key: "task:t1", MsgSeq: 1, Title: title, State: protocol.SubjectWorking, Line: fresh, TaskID: "t1", At: at(3),
		}}))
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	// On hand's one truth for the same moment: needs-you before the answer, working on it after.
	needs := protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "question", WaitsFor: question}
	working := protocol.TaskTruth{State: protocol.TruthWorking}
	tasks := []protocol.TaskCard{{TaskID: "t1", Title: title, Attention: protocol.NeedsYou, Residency: protocol.Parked, PendingDecisionID: "d1", Truth: &needs}}
	truth := protocol.OnHandTruth{NeedsYou: []protocol.TruthItem{{TaskTruth: needs, TaskID: "t1"}}, AsOf: 6}
	asks := []string{"d1"}
	if stage >= aaAfter {
		tasks = []protocol.TaskCard{{TaskID: "t1", Title: title, Attention: protocol.Working, Residency: protocol.Parked, Truth: &working}}
		truth = protocol.OnHandTruth{Working: []protocol.TruthItem{{TaskTruth: working, TaskID: "t1"}}, AsOf: 8}
		asks = []string{}
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: tasks, Truth: &truth, OpenAsks: &protocol.OpenAsks{IDs: asks, AsOf: truth.AsOf}, Waiters: []protocol.Waiter{}}})
	return app
}

func TestAnsweredAskCardAndCount(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		zh := lang == i18n.ZH
		// The conversation's living card.
		before := aaApp(t, lang, aaBefore)
		tt := ui.NewTesterWith(before.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		if !hasText(tt, before.L.T("subject.waiting")) {
			t.Errorf("%s: before the answer the card is not 等你: %q", lang, tt.Texts())
		}
		after := aaApp(t, lang, aaAfter)
		tt = ui.NewTesterWith(after.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		if !hasText(tt, after.L.T("subject.working")) {
			t.Errorf("%s: the answered ask does not say 在做: %q", lang, tt.Texts())
		}
		stale := aaStale
		if !zh {
			stale = "The hand-over comments are not confirmed sent yet."
		}
		if hasText(tt, stale) {
			t.Errorf("%s: the pre-Go status is still on the card after the Go: %q", lang, tt.Texts())
		}
		// The task's own report revises the same card: the new line, never the old one.
		reported := aaApp(t, lang, aaReport)
		tt = ui.NewTesterWith(reported.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		fresh := aaFresh
		if !zh {
			fresh = "All three hand-over comments are posted."
		}
		if !hasText(tt, fresh) || hasText(tt, stale) {
			t.Errorf("%s: the report's line did not replace the old one: %q", lang, tt.Texts())
		}
		// On hand's head: one count that drops at the answer, the same words the web and the phone read.
		for _, c := range []struct {
			stage aaStage
			want  string
			not   string
		}{
			{aaBefore, before.L.T("onhand.say.needs.one"), before.L.T("onhand.line.working")},
			{aaAfter, after.L.T("onhand.line.working"), after.L.T("onhand.say.needs.one")},
		} {
			a := aaApp(t, lang, c.stage)
			a.Route = RouteOnHand
			tt := ui.NewTesterWith(a.View, 1150, 1100, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.Frame()
			tt.Frame()
			if !hasText(tt, c.want) || hasText(tt, c.not) {
				t.Errorf("%s stage %d: On hand's head is not %q: %q", lang, c.stage, c.want, tt.Texts())
			}
		}
	}
}

// D712: "thinking" is a partner turn really under way (the home's activity fact), never "the
// person just said something". Answering a task's own ask wakes no turn: no 在想, no waiting line.
// Answering a partner-level ask does wake it: the activity arrives and the line shows.
func TestAnsweredAskNoThinking(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		// The task's ask answered: the card goes to 在做 and the partner says nothing about it.
		app := aaApp(t, lang, aaAfter)
		tt := ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		if app.thinking() {
			t.Errorf("%s: the partner is thinking after a task's answer: %q", lang, tt.Texts())
		}
		want := "在想…"
		waiting := "还在处理。你可以先忙别的，好了告诉你"
		if lang == i18n.EN {
			want = "Thinking…"
			waiting = "Still on it. You can get on with something else; I'll tell you when it's ready"
		}
		if hasText(tt, want) || hasText(tt, waiting) {
			t.Errorf("%s: a thinking or waiting line after the answer: %q", lang, tt.Texts())
		}
		// A partner-level ask answered: the partner's turn starts, so its activity arrives and the
		// one thinking line shows.
		now := time.Now().UTC().Format(time.RFC3339)
		app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
			protocol.NewEvent(20, now, "default", "channel", protocol.OriginPartner, protocol.KindDecision, protocol.Decision{DecisionID: "p1", Question: "要把这个加进日历吗？", GoLabel: "加进去", DefaultOption: "hold"}),
			protocol.NewEvent(21, now, "default", "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "p1", Option: "go", By: "user"}),
		}})
		app.Receive(protocol.ServerFrame{T: "activity", Activity: &protocol.PartnerActivity{Step: "thinking", Since: now, StepSince: now}})
		tt = ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		if !app.thinking() {
			t.Error("the partner is not thinking after its own ask was answered")
		}
		if !hasText(tt, want) {
			t.Errorf("%s: no thinking line after a partner-level answer: %q", lang, tt.Texts())
		}
	}
}

// The shots: the answer's card and the count, at the common laptop width, zh and en, both papers,
// with a 2x crop of the card. Run:
//
//	DUCTER_SHOTS_DIR=$PWD/.shots/goland go test ./internal/views -run TestAnsweredAskShots
func TestAnsweredAskShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	stages := []struct {
		stage aaStage
		name  string
	}{{aaBefore, "before"}, {aaAfter, "after"}, {aaReport, "report"}}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, st := range stages {
			app := aaApp(t, lang, st.stage)
			for _, dark := range []bool{false, true} {
				paper := "light"
				if dark {
					paper = "dark"
				}
				tt := ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.Frame()
				tt.Frame()
				base := fmt.Sprintf("%s-%s-%s-1150", st.name, langName(lang), paper)
				writeSubjectShot(t, filepath.Join(dir, base+".png"), tt.Image())
				title := "接手 100gle 的三个 PR"
				if lang == i18n.EN {
					title = "Take over 100gle's three PRs"
				}
				state := app.L.T("subject.waiting")
				if st.stage >= aaAfter {
					state = app.L.T("subject.working")
				}
				if b, ok := tt.Find(title + ": " + state); ok {
					cropSubjectCard(t, filepath.Join(dir, base+"-card@2x.png"), tt.Image(), b, 2)
				}
			}
			// On hand's head at the same moment: the count the person reads.
			app = aaApp(t, lang, st.stage)
			app.Route = RouteOnHand
			tt := ui.NewTesterWith(app.View, 1150, 1100, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetScale(2)
			tt.Frame()
			tt.Frame()
			writeSubjectShot(t, filepath.Join(dir, fmt.Sprintf("%s-%s-onhand-1150.png", st.name, langName(lang))), tt.Image())
		}
	}
}
