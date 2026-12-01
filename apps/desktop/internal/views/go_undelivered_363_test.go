package views

import (
	"encoding/json"
	"fmt"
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

// #363 (the reporter's Log, 2026-12-01): a task on a Windows worker asked
// Go, parked, and lost its pi with the worker's user profile; the default's
// countdown said Go. Before: the page said Working, the step said only
// "The message didn't get through" with the cause on hover, after a line
// that claimed a fresh session had started. Now the page says it couldn't
// carry on and why, and the step says why inline.
func goUndelivered(t *testing.T, lang i18n.Lang) (*App, *ui.Tester) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{
		{ID: "local", Name: "Mac mini", Kind: "desktop", Home: true, State: protocol.DeviceAwake},
		{ID: "w1", Name: "windows-book", Kind: "laptop", State: protocol.DeviceAwake},
	}})
	k := protocol.CantStart{Why: "not_installed", Computer: "windows-book", What: "pi", Device: "w1", Harness: "pi", Detail: "harness pi is not installed", Resume: true}
	now := time.Now()
	at := func(ago time.Duration) string { return now.Add(-ago).UTC().Format(time.RFC3339Nano) }
	id, ts := "g3630001", protocol.TaskStream("g3630001")
	title := "Write the 0.1.137 release notes"
	place := protocol.Place{Kind: "none", Device: "w1"}
	go1, _ := json.Marshal(map[string]any{"delivered": "turn", "answer": true})
	failRaw, _ := json.Marshal(map[string]any{"cant": k, "undelivered": 3})
	line := app.cantLine(&k)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(1, at(20*time.Minute), "default", ts, protocol.OriginSystem, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: id, Title: title, Harness: "pi", Place: place, Brief: "Draft the notes and publish them."}),
		protocol.NewEvent(2, at(19*time.Minute), "default", ts, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "assistant", Text: "The notes are drafted in NOTES.md. Publish them?"}),
		protocol.NewEvent(3, at(2*time.Minute), "default", ts, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "user", From: "ducter", Text: "User says Go: Publish the release notes.", Raw: go1}),
		protocol.NewEvent(4, at(2*time.Minute), "default", ts, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "system", From: "runner", Text: "delivery failed: could not start the session: Error: harness pi is not installed", Raw: failRaw}),
		protocol.NewEvent(5, at(2*time.Minute), "default", ts, protocol.OriginSystem, protocol.KindTaskState, protocol.TaskState{TaskID: id, Attention: protocol.Failed, Residency: "parked", Reason: line, Cant: &k}),
	}})
	// The conversation: the person's words, the card under them (the truth), and the partner's one line.
	zh := lang == i18n.ZH
	pick := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(6, at(21*time.Minute), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: pick("把 0.1.137 的发布说明写好，发出去", "Write up the 0.1.137 release notes and publish them")}),
		protocol.NewEvent(7, at(20*time.Minute), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: pick("好，我让 pi 在 windows-book 上写。", "On it: pi is writing them on windows-book.")}),
		protocol.NewEvent(8, at(2*time.Minute), "default", "channel", protocol.OriginSystem, protocol.KindSubjectCard, protocol.SubjectCardBody{Card: protocol.SubjectCard{Key: "task:" + id, MsgSeq: 6, Title: title, State: "failed", Line: line, TaskID: id, At: at(2 * time.Minute)}}),
		protocol.NewEvent(9, at(time.Minute), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: pick("你点的「发布」还在等它：装回 pi 后点「再试一次」，它会从停下的地方接着发；要不要我换 Codex 来接着做？", "Your Publish is still waiting for it: once pi is back there, tap Try again and it carries on where it stopped. Or shall I switch it to Codex?")}),
	}})
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
		{TaskID: id, Title: title, Place: place, Harness: "pi", Attention: protocol.Failed, Residency: "parked", Reason: line, Cant: &k, OpenedAt: at(20 * time.Minute), UpdatedAt: at(2 * time.Minute)},
	}, Truth: &protocol.OnHandTruth{Failed: []protocol.TruthItem{{TaskID: id}}}}})
	tt := ui.NewTesterWith(app.View, 1280, 1100, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	app.OpenTask(id)
	tt.Frame()
	tt.Frame()
	return app, tt
}

func TestGoUndelivered363SaysWhyInline(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := goUndelivered(t, lang)
		L := app.L
		all := texts(tt)
		page := map[i18n.Lang]string{i18n.ZH: "没能接着做：windows-book 上还没装 pi", i18n.EN: "Couldn't carry on: pi isn't installed on windows-book"}[lang]
		step := map[i18n.Lang]string{i18n.ZH: "消息没送到：windows-book 上还没装 pi", i18n.EN: "The message didn't get through: pi isn't installed on windows-book"}[lang]
		if !strings.Contains(all, page) {
			t.Fatalf("%s: the page doesn't say it couldn't carry on (%q): %q", lang, page, all)
		}
		if !strings.Contains(all, step) {
			t.Fatalf("%s: the step doesn't say why inline (%q): %q", lang, step, all)
		}
		for _, label := range []string{L.T("cant.install", "pi", "windows-book"), L.T("who.switch"), L.T("task.action.retry")} {
			if !hasText(tt, label) {
				t.Errorf("%s: no %q: %q", lang, label, all)
			}
		}
		// The agent's own English line repeats the human one: behind 看看为什么, never under the line.
		if strings.Contains(all, "harness pi is not installed") || !hasText(tt, L.T("cant.why")) {
			t.Errorf("%s: the raw line shows, or 看看为什么 is missing: %q", lang, all)
		}
		// The header is true: a task that didn't work out is never "nothing on hand".
		if got, want := app.summary(app.S.Board()), L.T("header.failed", 1); got != want {
			t.Errorf("%s: header %q, want %q", lang, got, want)
		}
		if strings.Contains(all, "没能开始") || strings.Contains(all, "Couldn't start") {
			t.Errorf("%s: a task that ran never says it couldn't start: %q", lang, all)
		}
		if dir := os.Getenv("DUCTER_363_SHOTS"); dir != "" {
			_ = os.MkdirAll(dir, 0o755)
			for _, th := range []string{"light", "dark"} {
				st := ui.NewTesterWith(app.View, 1100, 760, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				st.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				st.SetDark(th == "dark")
				for i := 0; i < 8; i++ {
					st.Advance(150 * time.Millisecond)
					st.Frame()
				}
				if f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-task-%s-%s.png", lang, th))); err == nil {
					_ = png.Encode(f, st.Image())
					f.Close()
				}
				app.Route = RouteConversation
				ct := ui.NewTesterWith(app.View, 1100, 760, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				ct.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				ct.SetDark(th == "dark")
				for i := 0; i < 8; i++ {
					ct.Advance(150 * time.Millisecond)
					ct.Frame()
				}
				if f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-conversation-%s-%s.png", lang, th))); err == nil {
					_ = png.Encode(f, ct.Image())
					f.Close()
				}
				app.OpenTask("g3630001")
			}
		}
	}
}
