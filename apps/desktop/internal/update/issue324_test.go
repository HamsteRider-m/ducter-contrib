package update

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// Issue #324: the kept previous build was a launchable Ducter.app in
// updates/previous; launched (Spotlight, LaunchServices), it took the
// LaunchAgent, staged updates inside updates/previous and swapped with
// target == prev, failing and reopening itself forever.

func TestMain(m *testing.M) {
	// Hermetic: never compare against the Mac's own /Applications, and never run lsregister.
	defaultAppDirs = func() []string { return nil }
	os.Setenv("DUCTER_LSREGISTER", "/usr/bin/true")
	os.Exit(m.Run())
}

// apps lists every folder named *.app under dir: what LaunchServices and
// Spotlight would take for an app.
func apps(t *testing.T, dir string) []string {
	t.Helper()
	var out []string
	filepath.Walk(dir, func(p string, fi os.FileInfo, err error) error {
		if err == nil && fi.IsDir() && strings.HasSuffix(p, ".app") {
			out = append(out, p)
			return filepath.SkipDir
		}
		return nil
	})
	return out
}

// 1. The kept previous build is never a launchable app, and a rollback
// still puts it back.
func TestKeptVersionIsNotAnApp(t *testing.T) {
	w := setup(t, "0.2.0", "TEAM", nil)
	if st := w.u.CheckNow(context.Background()); st.State != Ready {
		t.Fatalf("status %+v", st)
	}
	app := exec.Command("sleep", "0.3")
	app.Start()
	w.u.cfg.Pid = app.Process.Pid
	if ok, err := w.u.Quit(false); !ok || err != nil {
		t.Fatalf("quit %v %v", ok, err)
	}
	app.Wait()
	if r := waitFor(t, filepath.Join(w.support, "last-result.txt")); r != "update: installed 0.2.0" {
		t.Fatalf("result %q", r)
	}
	if a := apps(t, w.support); len(a) != 0 {
		t.Fatalf("a launchable app is left in the updates folder: %v", a)
	}
	kept := filepath.Join(w.support, "previous.noindex", "Ducter.app.kept")
	if version(t, kept) != "0.1.0" {
		t.Fatal("the previous version is kept, not as an app")
	}
	u, err := New(Config{App: w.app, Feed: w.feed.url(), Arch: "arm64", Dir: w.support, Check: w.check})
	if err != nil || !u.Status().CanRollBack {
		t.Fatalf("rollback offered: %+v %v", u.Status(), err)
	}
	if err := u.RollBackOnQuit(); err != nil {
		t.Fatal(err)
	}
	app = exec.Command("sleep", "0.2")
	app.Start()
	u.cfg.Pid = app.Process.Pid
	if ok, err := u.Quit(false); !ok || err != nil {
		t.Fatalf("rollback quit %v %v", ok, err)
	}
	app.Wait()
	if r := waitFor(t, filepath.Join(w.support, "last-result.txt")); r != "rollback to 0.1.0: installed 0.1.0" {
		t.Fatalf("result %q", r)
	}
	if version(t, w.app) != "0.1.0" || version(t, kept) != "0.2.0" {
		t.Fatal("rolled back; the version rolled back from is kept, not as an app")
	}
	if a := apps(t, w.support); len(a) != 0 {
		t.Fatalf("a launchable app is left after the rollback: %v", a)
	}
}

// 2. Only the installed copy is the installed copy.
func TestLocate(t *testing.T) {
	root := t.TempDir()
	appsDir := filepath.Join(root, "Applications")
	store := filepath.Join(root, "Library", "Application Support", "Ducter", "updates")
	installed := writeApp(t, appsDir, "co.nowledge.ducter", "0.2.0", "T")
	legacy := writeApp(t, filepath.Join(store, "previous"), "co.nowledge.ducter", "0.1.0", "T")
	staged := writeApp(t, filepath.Join(store, "previous", ".Ducter.app.update-0.2.0"), "co.nowledge.ducter", "0.2.0", "T")
	second := writeApp(t, filepath.Join(root, "Downloads"), "co.nowledge.ducter", "0.1.0", "T")
	scratch := writeApp(t, filepath.Join(root, "scratch"), "co.nowledge.ducter.scratch", "0.0.1", "T")
	dirs := []string{appsDir}
	for _, c := range []struct {
		app   string
		where Where
		home  string
	}{
		{installed, Installed, ""},
		{legacy, Copy, installed},
		{staged, Copy, installed},
		{second, Copy, installed},
		{scratch, Installed, ""},
		{"/Volumes/Ducter/Ducter.app", Mounted, ""},
		{"/private/var/folders/x/T/AppTranslocation/AB/d/Ducter.app", Mounted, ""},
	} {
		got, why, home := Locate(c.app, dirs, store)
		if got != c.where || home != c.home {
			t.Errorf("Locate(%s) = %v %q %q, want %v %q", c.app, got, why, home, c.where, c.home)
		}
	}
	// No installed copy found: a copy in the updates folder is still never the installed one.
	if got, _, home := Locate(legacy, nil, store); got != Copy || home != "" {
		t.Errorf("legacy alone: %v %q", got, home)
	}
	// The Application Support folder holds no installed app, whatever its store.
	if got, _, _ := Locate(legacy, nil); got != Copy {
		t.Errorf("legacy, no store named: %v", got)
	}
}

// 2. A copy that isn't the installed one says so, never reads the last
// result, never stages and never swaps.
func TestOldCopyNeverStagesOrSwaps(t *testing.T) {
	w := setup(t, "0.2.0", "TEAM", nil)
	old := writeApp(t, filepath.Join(w.support, "previous"), "co.nowledge.ducter", "0.0.9", "TEAM")
	result := filepath.Join(w.support, "last-result.txt")
	os.WriteFile(result, []byte("update: installed 0.1.0\n"), 0o644)
	u, err := New(Config{App: old, Feed: w.feed.url(), Arch: "arm64", Dir: w.support, Check: w.check, AppDirs: []string{w.apps}})
	if err != nil {
		t.Fatal(err)
	}
	if st := u.Status(); st.State != Available || st.Reason != ReasonCopy || st.Home != w.app || st.CanRollBack {
		t.Fatalf("status %+v", st)
	}
	if !exists(result) {
		t.Fatal("the installed copy's last result is left for it")
	}
	if st := u.CheckNow(context.Background()); st.State != Available || st.Reason != ReasonCopy {
		t.Fatalf("checked: %+v", st)
	}
	var staged []string
	filepath.Walk(filepath.Dir(w.support), func(p string, fi os.FileInfo, err error) error {
		if err == nil && strings.Contains(filepath.Base(p), ".update-") {
			staged = append(staged, p)
		}
		return nil
	})
	if len(staged) != 0 {
		t.Fatalf("an old copy staged an update: %v", staged)
	}
	if ok, _ := u.Begin(true); ok {
		t.Fatalf("an old copy started a swap")
	}
	if err := u.RollBackOnQuit(); err == nil {
		t.Fatal("an old copy never rolls back")
	}
}

// 3. The swap guards itself: target == prev, or a target inside the
// updates folder, moves nothing.
func TestSwapScriptRefusesUnsafePaths(t *testing.T) {
	root := t.TempDir()
	store := filepath.Join(root, "updates")
	for name, c := range map[string]struct{ target, prev string }{
		"same":     {filepath.Join(store, "previous", "Ducter.app"), filepath.Join(store, "previous", "Ducter.app")},
		"in store": {filepath.Join(store, "previous", "Ducter.app"), filepath.Join(store, "previous.noindex", "Ducter.app.kept")},
		"nested":   {filepath.Join(root, "Applications", "Ducter.app"), filepath.Join(root, "Applications", "Ducter.app", "Contents", "kept")},
	} {
		os.RemoveAll(root)
		target := writeApp(t, filepath.Dir(c.target), "x", "1.0.0", "T")
		newApp := writeApp(t, filepath.Join(root, "stage"), "x", "2.0.0", "T")
		result := filepath.Join(root, "result")
		out, err := exec.Command("/bin/sh", "-c", swapScript, "t", "999999", target, newApp, c.prev, "", "", "0", result, "update", "", "", store, "2.0.0").CombinedOutput()
		if err == nil {
			t.Errorf("%s: the script went ahead: %s", name, out)
		}
		if r := waitFor(t, result); !strings.Contains(r, "refused") || !strings.Contains(r, "nothing changed") {
			t.Errorf("%s: result %q", name, r)
		}
		if version(t, target) != "1.0.0" || version(t, newApp) != "2.0.0" {
			t.Errorf("%s: something moved", name)
		}
	}
}

// 3. Begin refuses the same paths before starting anything.
func TestBeginRefusesUnsafePaths(t *testing.T) {
	w := setup(t, "0.2.0", "TEAM", nil)
	if st := w.u.CheckNow(context.Background()); st.State != Ready {
		t.Fatalf("status %+v", st)
	}
	w.u.pending.prev = w.app
	if ok, err := w.u.Begin(true); ok || err == nil || !strings.Contains(err.Error(), "refused") {
		t.Fatalf("begin %v %v", ok, err)
	}
	if version(t, w.app) != "0.1.0" {
		t.Fatal("nothing moved")
	}
}

// 4. "installed" counts only when it names the version that is running.
func TestInstalledLineMustNameThisVersion(t *testing.T) {
	w := setup(t, "0.2.0", "TEAM", nil)
	res := filepath.Join(w.support, "last-result.txt")
	newU := func() Status {
		u, err := New(Config{App: w.app, Feed: w.feed.url(), Arch: "arm64", Dir: w.support, Check: w.check})
		if err != nil {
			t.Fatal(err)
		}
		return u.Status()
	}
	os.WriteFile(res, []byte("update: installed 0.2.0\n"), 0o644)
	if JustInstalled(w.support, "0.1.0") {
		t.Fatal("JustInstalled: another version's line")
	}
	if st := newU(); st.State != Failed || st.Reason != ReasonInstall || st.Installed != "" {
		t.Fatalf("stale line: %+v", st)
	}
	os.WriteFile(res, []byte("update: installed 0.1.0\n"), 0o644)
	if !JustInstalled(w.support, "0.1.0") {
		t.Fatal("JustInstalled: this version's line")
	}
	if st := newU(); st.State != Idle || st.Installed != "0.1.0" {
		t.Fatalf("this version: %+v", st)
	}
	// An older app's line without a version is held to the version the swap expected.
	os.WriteFile(filepath.Join(w.support, "state.json"), []byte(`{"expect":"0.2.0"}`), 0o644)
	os.WriteFile(res, []byte("update: installed\n"), 0o644)
	if st := newU(); st.State != Failed || st.Reason != ReasonInstall {
		t.Fatalf("expected 0.2.0, running 0.1.0: %+v", st)
	}
}

// 4. A failed install isn't turned back into Ready by the next automatic
// check for the same version: it backs off; the person's own Check now
// still tries at once.
func TestFailedInstallBacksOff(t *testing.T) {
	w := setup(t, "0.2.0", "TEAM", nil)
	now := time.Date(2026, 11, 30, 10, 0, 0, 0, time.UTC)
	var mu sync.Mutex
	clock := func() time.Time { mu.Lock(); defer mu.Unlock(); return now }
	os.WriteFile(filepath.Join(w.support, "state.json"), []byte(`{"expect":"0.2.0"}`), 0o644)
	os.WriteFile(filepath.Join(w.support, "last-result.txt"), []byte("update: couldn't move the running version aside; nothing changed\n"), 0o644)
	u, err := New(Config{App: w.app, Feed: w.feed.url(), Arch: "arm64", Dir: w.support, Check: w.check, Now: clock})
	if err != nil {
		t.Fatal(err)
	}
	if st := u.autoCheck(context.Background()); st.State != Failed || st.Reason != ReasonInstall {
		t.Fatalf("automatic check right after a failed install: %+v", st)
	}
	if exists(filepath.Join(w.apps, ".Ducter.app.update-0.2.0")) {
		t.Fatal("staged again at once")
	}
	mu.Lock()
	now = now.Add(25 * time.Hour)
	mu.Unlock()
	if st := u.autoCheck(context.Background()); st.State != Ready {
		t.Fatalf("a day later: %+v", st)
	}

	// The person's own Check now tries again at once.
	w2 := setup(t, "0.2.0", "TEAM", nil)
	os.WriteFile(filepath.Join(w2.support, "state.json"), []byte(`{"expect":"0.2.0"}`), 0o644)
	os.WriteFile(filepath.Join(w2.support, "last-result.txt"), []byte("update: couldn't move the running version aside; nothing changed\n"), 0o644)
	u2, _ := New(Config{App: w2.app, Feed: w2.feed.url(), Arch: "arm64", Dir: w2.support, Check: w2.check})
	if st := u2.CheckNow(context.Background()); st.State != Ready {
		t.Fatalf("check now: %+v", st)
	}
}

// 5. The installed app heals what older versions left: the launchable
// previous/Ducter.app becomes the kept form, stray staging folders go.
func TestHealsWhatOlderVersionsLeft(t *testing.T) {
	root := t.TempDir()
	appsDir := filepath.Join(root, "Applications")
	support := filepath.Join(root, "Support", "updates")
	app := writeApp(t, appsDir, "co.nowledge.ducter", "0.1.109", "TEAM")
	legacy := writeApp(t, filepath.Join(support, "previous"), "co.nowledge.ducter", "0.1.108", "TEAM")
	staleIn := writeApp(t, filepath.Join(support, "previous", ".Ducter.app.update-0.1.109"), "co.nowledge.ducter", "0.1.109", "TEAM")
	staleTop := writeApp(t, filepath.Join(support, ".Ducter.app.update-0.1.105"), "co.nowledge.ducter", "0.1.105", "TEAM")
	staleNext := writeApp(t, filepath.Join(appsDir, ".Ducter.app.update-0.1.107"), "co.nowledge.ducter", "0.1.107", "TEAM")
	oldRollback := writeApp(t, filepath.Join(support, "rollback"), "co.nowledge.ducter", "0.1.100", "TEAM")
	var mu sync.Mutex
	var unregistered, logged []string
	u, err := New(Config{App: app, Feed: "http://127.0.0.1:1/none", Arch: "arm64", Dir: support, Check: &fakeCheck{}, AppDirs: []string{appsDir},
		Unregister: func(p string) { mu.Lock(); unregistered = append(unregistered, p); mu.Unlock() },
		Logf: func(f string, a ...any) {
			mu.Lock()
			logged = append(logged, strings.TrimSpace(fmt.Sprintf(f, a...)))
			mu.Unlock()
		}})
	if err != nil {
		t.Fatal(err)
	}
	<-u.healed
	kept := filepath.Join(support, "previous.noindex", "Ducter.app.kept")
	if version(t, kept) != "0.1.108" || !u.Status().CanRollBack {
		t.Fatalf("the old previous build is kept, not as an app: %+v", u.Status())
	}
	for _, p := range []string{legacy, staleIn, staleTop, filepath.Dir(staleNext), oldRollback, filepath.Join(support, "previous")} {
		if exists(p) {
			t.Errorf("left behind: %s", p)
		}
	}
	if a := apps(t, support); len(a) != 0 {
		t.Fatalf("launchable apps left: %v", a)
	}
	if version(t, app) != "0.1.109" {
		t.Fatal("the installed app is untouched")
	}
	mu.Lock()
	defer mu.Unlock()
	if len(unregistered) == 0 || unregistered[0] != legacy {
		t.Errorf("the old previous app is taken out of LaunchServices: %v", unregistered)
	}
	if !strings.Contains(strings.Join(logged, "\n"), "cleaned") {
		t.Errorf("what was cleaned is logged: %v", logged)
	}
}
