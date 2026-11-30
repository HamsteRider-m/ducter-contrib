package local

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func fakeBundle(t *testing.T, app, id string) string {
	t.Helper()
	helpers := filepath.Join(app, "Contents", "Helpers")
	os.MkdirAll(helpers, 0o755)
	os.WriteFile(filepath.Join(app, "Contents", "Info.plist"), []byte(fmt.Sprintf(
		"<plist><dict><key>CFBundleIdentifier</key><string>%s</string><key>CFBundleShortVersionString</key><string>0.1.0</string></dict></plist>", id)), 0o644)
	cli := filepath.Join(helpers, "ducter")
	os.WriteFile(cli, []byte("#!/bin/sh\n"), 0o755)
	return cli
}

// Issue #324: only the installed copy takes over (the LaunchAgent, the CLI
// link, updates); the build an update kept, a staging folder or a second
// copy while one is in Applications never does.
func TestSettledOnlyTheInstalledCopy(t *testing.T) {
	root := t.TempDir()
	apps := filepath.Join(root, "Applications")
	support := filepath.Join(root, "Library", "Application Support", "Ducter")
	installed := fakeBundle(t, filepath.Join(apps, "Ducter.app"), DefaultBundleID)
	kept := fakeBundle(t, filepath.Join(support, "updates", "previous", "Ducter.app"), DefaultBundleID)
	staged := fakeBundle(t, filepath.Join(support, "updates", "previous", ".Ducter.app.update-0.1.109", "Ducter.app"), DefaultBundleID)
	second := fakeBundle(t, filepath.Join(root, "Desktop", "Ducter.app"), DefaultBundleID)
	scratch := fakeBundle(t, filepath.Join(root, "scratch", "Ducter.app"), "co.nowledge.ducter.scratch")
	dirs := []string{apps}
	for p, want := range map[string]bool{
		installed: true,
		kept:      false,
		staged:    false,
		second:    false,
		scratch:   true,
		"/Volumes/Ducter/Ducter.app/Contents/Helpers/ducter": false,
	} {
		if got := settledIn(p, dirs); got != want {
			t.Errorf("settledIn(%s) = %v, want %v", p, got, want)
		}
	}
	if home := InstalledHome(kept, dirs); home != filepath.Join(apps, "Ducter.app") {
		t.Errorf("the installed copy, from the kept one: %q", home)
	}
}

// Issue #324: a LaunchAgent an old copy pointed at its own helper is
// written again for the installed one, and reloaded; one already on it is
// left alone.
func TestAgentHealsAPlistPointingElsewhere(t *testing.T) {
	a, f := newAgent(t)
	old := *a
	old.CLI = "/Users/x/Library/Application Support/Ducter/updates/previous/Ducter.app/Contents/Helpers/ducter"
	env := map[string]string{"PATH": "/usr/bin"}
	os.MkdirAll(a.Dir, 0o755)
	os.WriteFile(a.PlistPath(), old.Plist(env), 0o644)
	if got, ok := a.Program(); !ok || got != old.CLI {
		t.Fatalf("Program = %q %v", got, ok)
	}
	healed, err := a.Heal(env)
	if err != nil || !healed {
		t.Fatalf("heal: %v %v", healed, err)
	}
	b, _ := os.ReadFile(a.PlistPath())
	if !strings.Contains(string(b), "<string>"+a.CLI+"</string>") || strings.Contains(string(b), "updates/previous") {
		t.Fatalf("plist still points elsewhere:\n%s", b)
	}
	if !strings.Contains(strings.Join(f.calls, "\n"), "bootstrap") {
		t.Errorf("reloaded: %v", f.calls)
	}
	f.calls = nil
	if healed, err := a.Heal(env); healed || err != nil || len(f.calls) != 0 {
		t.Fatalf("on the installed helper already: %v %v %v", healed, err, f.calls)
	}
	// No plist (Ducter stopped by the person): nothing is installed.
	os.Remove(a.PlistPath())
	if healed, _ := a.Heal(env); healed || a.Installed() {
		t.Fatal("a stopped Ducter stays stopped")
	}
}
