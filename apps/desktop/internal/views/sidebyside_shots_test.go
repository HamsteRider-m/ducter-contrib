package views

// D685 (D677 (2)): the Mac's shots for the lead: 1400 (two columns and the folded chip) and
// 1700 (three), zh/en, light/dark, and the narrow fold at 1000.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=../../../../.shots/sidebyside go test ./internal/views -run TestSideBySideShots

import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func sideBySideApp(t *testing.T, lang i18n.Lang) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Local = hints.Open(t.TempDir())
	app.Status = 2
	now := time.Now().UTC().Format(time.RFC3339)
	one := 4
	remote := true
	prs := func(ref string, state string, standing *protocol.OwnedStanding) []protocol.TaskPR {
		return []protocol.TaskPR{{PR: ref, URL: "https://github.com/nowledge-co/mem/pull/" + ref[indexOfHash(ref)+1:], State: state, At: now, Standing: standing}}
	}
	place := func(b string) protocol.Place {
		return protocol.Place{Kind: "repo", Device: "local", RepoPath: "/Users/weyl/dev/nowledge-mem", Worktree: "/Users/weyl/ducter/worktrees/nowledge-mem/" + b, Branch: b, BaseBranch: "main", HasRemote: &remote}
	}
	zh := lang == i18n.ZH
	w := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	ready := &protocol.OwnedStanding{At: now, ApprovedBy: []string{"hawkingrei"}, Checks: &protocol.OwnedChecks{Total: 12, Passed: 12}, Merge: "clean"}
	checks := &protocol.OwnedStanding{At: now, Checks: &protocol.OwnedChecks{Total: 12, Passed: 11, Failed: []string{"Windows"}}}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
		{TaskID: "tA", Title: w("重构 Access Anywhere 设置页", "Refactor the Access Anywhere settings"), Persona: "default", Project: "mem", Place: place("ducter/11115-11108-11156"), Harness: "claude-code", Model: "opus", Attention: protocol.Working, OpenedAt: now, UpdatedAt: now, PRs: prs("nowledge-co/mem#11230", "open", ready)},
		{TaskID: "tB", Title: w("接手 Mem 设置页 PR #11389", "Take over the Mem settings PR #11389"), Persona: "default", Project: "mem", Place: place("ducter/11389-settings"), Harness: "codex", Model: "gpt-5.5", Attention: protocol.NeedsYou, OpenedAt: now, UpdatedAt: now, PRs: prs("nowledge-co/mem#11389", "open", checks)},
		{TaskID: "tC", Title: w("修 Mem 首次连接的 403", "Fix the 403 on Mem's first connect"), Persona: "default", Project: "mem", Place: place("ducter/11302-403"), Harness: "claude-code", Model: "opus", Attention: protocol.Done, OpenedAt: now, UpdatedAt: now, PRs: prs("nowledge-co/mem#11302", "merged", nil), LastReport: &protocol.Report{State: "done", Summary: w("修好了：#11302 已合并，首次连接不再 403。", "Fixed: #11302 merged; first connect no longer 403s."), Branch: &protocol.BranchChanges{Commits: 2, Files: &one}}},
		{TaskID: "tD", Title: w("读一下 Tide 的失败日志", "Read Tide's failure log"), Persona: "default", Project: "mem", Place: place("ducter/tide-log"), Harness: "codex", Attention: protocol.Blocked, OpenedAt: now, UpdatedAt: now},
	}}})
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(50, now, "default", "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{DecisionID: "d_11389", TaskID: "tB", Question: w("Windows 那条失败，要先修吗？", "The Windows failure: fix it first?"), GoLabel: w("直接修", "Fix it"), HoldLabel: w("等 #11230", "Wait for #11230"), DefaultOption: "hold", Reversible: true}),
	}})
	// The transcripts: each task's own words, so the columns read as whole tasks.
	evs := []protocol.LogEvent{}
	seq := 100
	add := func(kind string, origin protocol.Origin, body any) {
		seq++
		evs = append(evs, protocol.NewEvent(int64(seq), now, "default", "task:shot", origin, kind, body))
	}
	_ = add
	for id, lines := range map[string][2]string{
		"tA": {w("先读三个 issue 和现在的设置页。", "Reading the three issues and the settings page as it is first."), w("计划：开关合到一页，隧道状态换成人话，关于页修两处。", "Plan: the switches on one page, the tunnel state in words, two About fixes.")},
		"tB": {w("看了一眼 #11389：Windows 那条检查没过。", "Looked at #11389: the Windows check failed."), w("Windows 那条失败是测试里的路径写死了。", "The Windows failure is a hard-coded path in the test.")},
		"tC": {w("403 是设备令牌还没写下就先请求了。", "The 403 was a request before the device token was written."), ""},
	} {
		for _, text := range lines {
			if text == "" {
				continue
			}
			seq++
			evs = append(evs, protocol.NewEvent(int64(seq), now, "default", "task:"+id, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "assistant", Text: text}))
		}
	}
	seq++
	evs = append(evs, protocol.NewEvent(int64(seq), now, "default", "task:tC", protocol.OriginTask, protocol.KindReport, protocol.Report{TaskID: "tC", State: "done", Summary: w("修好了：#11302 已合并，首次连接不再 403。", "Fixed: #11302 merged; first connect no longer 403s."), Branch: &protocol.BranchChanges{Commits: 2, Files: &one}}))
	for _, id := range []string{"tA", "tB", "tC"} {
		app.Receive(protocol.ServerFrame{T: "task_history", TaskID: id, Events: evs})
	}
	app.OpenTask("tA")
	app.OpenBeside("tB")
	app.OpenBeside("tC")
	app.Route, app.TaskID = RouteTask, "tA"
	return app
}

func indexOfHash(s string) int {
	for i := len(s) - 1; i >= 0; i-- {
		if s[i] == '#' {
			return i
		}
	}
	return 0
}

func TestSideBySideShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("set DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1400, 1700, 1000} {
				app := sideBySideApp(t, lang)
				if dark {
					app.Local.SetAppearance("dark")
				}
				tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.Frame()
				tt.Frame()
				name := fmt.Sprintf("mac-%d-%s-%s", w, lang, map[bool]string{true: "dark", false: "light"}[dark])
				d677Shot(t, tt, name)
				t.Log(name)
			}
		}
	}
}

func TestSideBySideBeforeShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("set DUCTER_SHOTS=1 to write the shots")
	}
	for _, w := range []int{1400, 1700} {
		app := sideBySideApp(t, i18n.ZH)
		app.beside = nil
		app.OpenTask("tA")
		tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.Frame()
		tt.Frame()
		d677Shot(t, tt, fmt.Sprintf("mac-%d-before-zh-light", w))
	}
}
