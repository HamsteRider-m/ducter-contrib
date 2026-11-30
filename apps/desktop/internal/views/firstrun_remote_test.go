package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/local"
)

// Issue #303: a Mac that is only a window onto a home elsewhere can say so at the start, without
// signing in to an AI tool and without a local Ducter running, and Settings can still stop the
// local Ducter an earlier first run left running.
func TestFirstRunConnectElsewhere(t *testing.T) {
	f := &fakeBackend{reports: []local.Report{blockedReport()}}
	h := newSetup(t, i18n.EN, f)
	var paired string
	h.app.Pair = func(base, code string) error {
		paired = base + " " + code
		return nil
	}
	h.app.StartLocal()
	h.has("One thing first", "My Ducter is on another computer")
	h.click("My Ducter is on another computer")
	h.has("Connect to your Ducter", "Address", "Code")

	// The choice comes before any AI sign-in: nothing ran in Terminal, nothing started.
	if len(f.ran) != 0 || f.started != 0 {
		t.Fatalf("first run did work before the person chose: ran %v started %d", f.ran, f.started)
	}
	// Back returns to the local check, not a dead end and not a local start.
	h.click("Back")
	h.has("One thing first", "My Ducter is on another computer")
	if f.started != 0 {
		t.Fatalf("Back started the local Ducter: %d", f.started)
	}
	h.click("My Ducter is on another computer")

	h.app.conn.address = "https://hel.example.com"
	h.app.conn.code = "K7QM-4XPA"
	h.click("Connect")
	if paired != "https://hel.example.com K7QM-4XPA" {
		t.Fatalf("paired %q", paired)
	}
	// A window, not a home: no local Ducter, no login item, and nothing to stop later.
	if f.started != 0 {
		t.Errorf("started the local Ducter: %d", f.started)
	}
	if h.app.Backend != nil || h.app.hereBackend != nil || h.app.askStopHere {
		t.Errorf("kept a local home: backend %v here %v ask %v", h.app.Backend, h.app.hereBackend, h.app.askStopHere)
	}
	if h.app.setup.phase != setupIdle || h.app.conn.open {
		t.Errorf("didn't settle on the paired home: phase %v open %v", h.app.setup.phase, h.app.conn.open)
	}
	if len(f.ran) != 0 || len(f.runs) != 0 {
		t.Errorf("asked for an AI fix: ran %v runs %v", f.ran, f.runs)
	}
}

type fakeLocalHome struct {
	running bool
	stopped int
}

func (f *fakeLocalHome) Running() bool { return f.running }
func (f *fakeLocalHome) Stop() error {
	f.running = false
	f.stopped++
	return nil
}

// A local Ducter only the first run made, never used: stopping it is the suggested default.
func TestUnusedLocalSuggestsStop(t *testing.T) {
	h := newSetup(t, i18n.EN, &fakeBackend{reports: []local.Report{readyReport()}})
	h.app.Backend = nil
	h.app.URL = "wss://hel.example.com/ws"
	h.app.Pair = func(string, string) error { return nil }
	here := &fakeBackend{background: true}
	h.app.hereBackend, h.app.askStopHere, h.app.askStopUnused = here, true, true
	h.app.Route, h.app.settings.tab = RouteSettings, TabRun
	h.tt.Frame()
	for _, want := range []string{"The first run set it up, and it hasn't been used.", "Keep it running", "Stop it"} {
		if !hasText(h.tt, want) {
			t.Errorf("lacks %q: %q", want, h.tt.Texts())
		}
	}
	h.click("Stop it")
	if here.rested != 1 {
		t.Errorf("the default didn't stop it: rested %d", here.rested)
	}
}

// After relaunching onto a home elsewhere, the app no longer runs the local Ducter but can still
// stop the one the first run left behind (issue #303).
func TestSettingsStopsTheLocalDucterItNoLongerRuns(t *testing.T) {
	h := dial(t, "wss://hel.example.com/ws", i18n.EN)
	h.app.Backend = nil
	h.app.Pair = func(string, string) error { return nil }
	here := &fakeLocalHome{running: true}
	h.app.LocalHome = here
	h.app.Route, h.app.settings.tab = RouteSettings, TabRun
	h.tt.Frame()
	for _, want := range []string{"The Ducter on this Mac is still running", "Stop it"} {
		if !hasText(h.tt, want) {
			t.Errorf("lacks %q: %q", want, h.tt.Texts())
		}
	}
	h.click("Stop it")
	if here.stopped != 1 || here.running {
		t.Errorf("stop: %d running %v", here.stopped, here.running)
	}
}
