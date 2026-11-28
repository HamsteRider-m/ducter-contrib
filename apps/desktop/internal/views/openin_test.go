package views

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D198: 打开 / Open on an opened task, shown only while its working copy
// is on this Mac, with the editors found here; the path itself always.
// D679: its places are a submenu of the header's ⋯ (the bar keeps the
// PR, its verb and the workbench).
func TestOpenInMenu(t *testing.T) {
	wt := filepath.Join(t.TempDir(), "worktrees", "hawdb", "compaction-fix")
	if err := os.MkdirAll(wt, 0o755); err != nil {
		t.Fatal(err)
	}
	type call struct{ with, path string }
	open := func(lang i18n.Lang, url string, place protocol.Place, devices []protocol.DeviceView) (*App, *ui.Tester, *[]call) {
		app, _ := iaApp(t, lang)
		app.Status = client.Connected
		app.LocaleFixed = true
		app.URL = url
		app.ThisComputer = "MacBook"
		var calls []call
		app.OpenFolder = func(with, path string) error { calls = append(calls, call{with, path}); return nil }
		app.Editors = []Editor{{Name: "Zed", App: "/Applications/Zed.app"}, {Name: "Cursor", App: "/Applications/Cursor.app"}}
		app.Terminals = []Editor{
			{Name: "Ghostty", App: "/Applications/Ghostty.app", Bundle: "com.mitchellh.ghostty"},
			{Name: "Terminal", App: "/System/Applications/Utilities/Terminal.app", Bundle: appleTerminal},
			{Name: "iTerm2", App: "/Applications/iTerm.app", Bundle: "com.googlecode.iterm2"},
		}
		now := time.Now().UTC().Format(time.RFC3339)
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
			{TaskID: "t1", Title: "Fix the flaky compaction test", Project: "HawDB", Place: place, Harness: "claude-code", Attention: protocol.Done, OpenedAt: now, UpdatedAt: now},
		}}})
		app.S.Devices = devices
		app.Route, app.TaskID = RouteTask, "t1"
		tt := ui.NewTesterWith(app.View, 1280, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.Frame()
		return app, tt, &calls
	}
	repo := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/Users/someone/dev/hawdb", Worktree: wt, Branch: "ducter/compaction-fix", BaseBranch: "main"}

	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		about := L.T("task.open.about")
		more := L.T("task.more")
		// has: ⋯ offers 打开 / Open.
		has := func(tt *ui.Tester) bool {
			if tt.Click(more) != nil {
				return false
			}
			defer tt.CloseMenu()
			for _, it := range tt.Menu() {
				if it == about {
					return true
				}
			}
			return false
		}
		choose := func(tt *ui.Tester, item string) error {
			if err := tt.Click(more); err != nil {
				return err
			}
			return tt.ChooseMenuItem(about, item)
		}

		// This Mac's own Ducter: the menu, Finder, then each editor, then each
		// terminal (D201), each group in the order found (the one used last first).
		_, tt, calls := open(lang, "", repo, nil)
		// D530: the place is the header's; the transcript never prints the raw path.
		if hasText(tt, tildePath(wt)) {
			t.Errorf("%s: the raw path shows: %q", lang, tt.Texts())
		}
		newTaskShot(t, tt, "open-in-"+string(lang))
		if !has(tt) {
			t.Fatalf("%s: no %s in ⋯: %q", lang, about, tt.Texts())
		}
		want := []string{L.T("task.open.finder"), "-", L.T("task.open.editor", "Zed"), L.T("task.open.editor", "Cursor"),
			"-", L.T("task.open.in", "Ghostty"), L.T("task.open.terminal"), L.T("task.open.in", "iTerm2")}
		wantWords := map[i18n.Lang][]string{
			i18n.ZH: {"在访达中显示", "-", "用 Zed 打开", "用 Cursor 打开", "-", "在 Ghostty 里打开", "在终端里打开", "在 iTerm2 里打开"},
			i18n.EN: {"Show in Finder", "-", "Open in Zed", "Open in Cursor", "-", "Open in Ghostty", "Open in Terminal", "Open in iTerm2"},
		}[lang]
		if !reflect.DeepEqual(want, wantWords) {
			t.Errorf("%s: menu words %q, want %q", lang, want, wantWords)
		}
		for _, it := range want {
			if it == "-" {
				continue
			}
			if err := choose(tt, it); err != nil {
				t.Fatalf("%s: %s > %s: %v", lang, about, it, err)
			}
		}
		*calls = nil
		if err := choose(tt, L.T("task.open.editor", "Zed")); err != nil {
			t.Fatal(err)
		}
		if len(*calls) != 1 || (*calls)[0] != (call{"/Applications/Zed.app", wt}) {
			t.Errorf("%s: Open in Zed opened %+v", lang, *calls)
		}
		_ = choose(tt, L.T("task.open.finder"))
		if len(*calls) != 2 || (*calls)[1] != (call{"finder", wt}) {
			t.Errorf("%s: Show in Finder opened %+v", lang, *calls)
		}
		_ = choose(tt, L.T("task.open.in", "Ghostty"))
		if len(*calls) != 3 || (*calls)[2] != (call{"/Applications/Ghostty.app", wt}) {
			t.Errorf("%s: Open in Ghostty opened %+v", lang, *calls)
		}

		// A Ducter elsewhere, its place on that computer: no menu, and no raw path (D530).
		_, tt, _ = open(lang, "wss://hel.example.com/ws", repo, nil)
		if has(tt) {
			t.Errorf("%s: %s shows for a remote place", lang, about)
		}
		if hasText(tt, tildePath(wt)) {
			t.Errorf("%s: a remote place's raw path shows: %q", lang, tt.Texts())
		}

		// A Ducter elsewhere whose task runs on this Mac's own worker: the menu.
		mine := repo
		mine.Device = "dev_mac"
		_, tt, _ = open(lang, "wss://hel.example.com/ws", mine, []protocol.DeviceView{{ID: "hel", Name: "hel", Home: true}, {ID: "dev_mac", Name: "MacBook", Computer: "MacBook"}})
		if !has(tt) {
			t.Errorf("%s: no %s for a task on this Mac's worker: %q", lang, about, tt.Texts())
		}
		// ... and on another Mac's worker, none.
		other := repo
		other.Device = "dev_mini"
		_, tt, _ = open(lang, "wss://hel.example.com/ws", other, []protocol.DeviceView{{ID: "hel", Name: "hel", Home: true}, {ID: "dev_mini", Name: "Mac mini", Computer: "Mac mini"}})
		if has(tt) {
			t.Errorf("%s: %s shows for another Mac's worker", lang, about)
		}

		// A folder task (D142) opens the folder itself; no editors and no
		// terminals found: Finder, and macOS's own Terminal all the same.
		app, tt, calls := open(lang, "", protocol.Place{Kind: "folder", Device: "local", Path: wt}, nil)
		app.Editors, app.Terminals = nil, nil
		tt.Frame()
		if !has(tt) {
			t.Fatalf("%s: folder: no %s", lang, about)
		}
		if err := choose(tt, L.T("task.open.editor", "Zed")); err == nil {
			t.Errorf("%s: folder: an editor is offered with none found", lang)
		}
		tt.CloseMenu()
		_ = choose(tt, L.T("task.open.terminal"))
		if len(*calls) != 1 || (*calls)[0] != (call{"terminal", wt}) {
			t.Errorf("%s: folder: Open in Terminal opened %+v", lang, *calls)
		}

		// Its worktree gone (archived after a merge): nothing to open.
		gone := repo
		gone.Worktree = filepath.Join(filepath.Dir(wt), "merged-and-removed")
		_, tt, _ = open(lang, "", gone, nil)
		if has(tt) {
			t.Errorf("%s: %s shows for a worktree that's gone", lang, about)
		}
	}
}
