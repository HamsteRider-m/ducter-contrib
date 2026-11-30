package views

// issue 284 + nowledge-co/mem#11743: on a self-hosted Mem with a Local Bridge, Settings says the
// limited truth in the person's words. An nmem before 0.10.126 can't route the Local Bridge yet
// (local_needs_update: the row offers the update when Ducter can run it, memory still works, no
// Cloud-only words); on 0.10.126 a server that still lacks the capability is local_unsupported
// (the fix is on the server). The web's twin test is apps/web/test/mem-local-284.test.ts.

import (
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestMemLocalBridgeStateRows(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		word := func(w memWord) string { return L.T(w.Key, w.Args...) }
		for _, tc := range []struct {
			name  string
			b     *protocol.BridgeView
			state string
			line  string
			act   string
		}{
			{"needs-update", &protocol.BridgeView{State: "local_needs_update", Identity: "ducter", Home: "hel", Version: "0.10.125", Where: "server", CanRun: true}, "local_needs_update", "", "mem.health.old.go"},
			{"needs-update-other", &protocol.BridgeView{State: "local_needs_update", Identity: "ducter", Home: "hel", Version: "0.10.125", Where: "server"}, "local_needs_update", "", "mem.health.again"},
			{"unsupported", &protocol.BridgeView{State: "local_unsupported", Identity: "ducter", Home: "hel", Version: "0.10.126", Where: "server", Detail: "This server does not support the Local Bridge."}, "local_unsupported", "", "mem.health.again"},
		} {
			v := memStateOf(nil, tc.b, "hel", "")
			if v == nil {
				t.Fatalf("%s/%s: no row", lang, tc.name)
			}
			if v.State != tc.state || v.Act != tc.act || v.NeedPage != "peers" {
				t.Fatalf("%s/%s: state/act/page = %q/%q/%q", lang, tc.name, v.State, v.Act, v.NeedPage)
			}
			for _, w := range []memWord{v.Title, v.Line, v.Overview, v.Need} {
				s := word(w)
				if s == "" || strings.Contains(s, "%!") {
					t.Fatalf("%s/%s: empty or unformatted %q (%s)", lang, tc.name, s, w.Key)
				}
				low := strings.ToLower(s)
				for _, raw := range []string{"local_needs_update", "local_unsupported", "selection_needed", "cloud_bridge_setup_", "policy_invalid", "does not support the local bridge"} {
					if strings.Contains(low, raw) {
						t.Fatalf("%s/%s: a line leaks %q in %q", lang, tc.name, raw, s)
					}
				}
			}
			if tc.name == "needs-update" && !strings.Contains(word(v.Line), "0.10.125") {
				t.Fatalf("%s: the line should name the CLI version: %q", lang, word(v.Line))
			}
			if tc.name == "needs-update-other" && (!strings.Contains(word(v.Line), "hel") || !strings.Contains(word(v.Line), "0.10.125")) {
				t.Fatalf("%s: the no-update line should name the home and version: %q", lang, word(v.Line))
			}
		}
		if L.T("bridge.local_old.title") == "bridge.local_old.title" || L.T("bridge.local_unsupported.title") == "bridge.local_unsupported.title" {
			t.Fatalf("%s: new Local keys are missing", lang)
		}
	}
}

func TestMemLocalBridgeSetupStep(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		b := &protocol.BridgeView{State: "local_needs_update", Identity: "ducter", Home: "hel", Version: "0.10.125", Where: "server", CanRun: true}
		v := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, b, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: true})
		next := -1
		for i, s := range v.Steps {
			if s.Look != "done" {
				next = i
				break
			}
		}
		if next < 0 {
			t.Fatalf("%s: no next step", lang)
		}
		s := v.Steps[next]
		if s.ID != "nmem" || s.Look != "now" || s.Act != "update" {
			t.Fatalf("%s: next is %s/%s/%s, want nmem/now/update", lang, s.ID, s.Look, s.Act)
		}
		line := L.T(s.Line.Key, s.Line.Args...)
		if !strings.Contains(line, "0.10.125") {
			t.Fatalf("%s: the nmem step should name the version: %q", lang, line)
		}
		if strings.Contains(strings.ToLower(line), "cloud") {
			t.Fatalf("%s: Cloud-only word on a Local line: %q", lang, line)
		}
	}
}

// D730 review: local_needs_update says its true cause (this computer's nmem), calmly (a pending
// step, never the failure head), once (no second update row), and never Cloud's account words.
func TestMemLocalOldCalmOnceTrue(t *testing.T) {
	old := func(canRun bool) *protocol.BridgeView {
		n := "0.10.126"
		return &protocol.BridgeView{State: "local_needs_update", Identity: "ducter", Home: "hel", Version: "0.10.125", Where: "server", CanRun: canRun, Newer: &n}
	}
	mem := &protocol.MemView{State: "connected", KeptUnder: "Ducter"}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		for _, canRun := range []bool{true, false} {
			v := memSetupOf(mem, old(canRun), memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: true})
			if v.Tone == "bad" || v.Head.Key == "memsetup.head.failed" {
				t.Fatalf("%s: the head is a failure: %s/%s", lang, v.Tone, v.Head.Key)
			}
			for _, s := range v.Steps {
				if s.Look == "failed" {
					t.Fatalf("%s: step %s is a failure", lang, s.ID)
				}
			}
			title := strings.ToLower(L.T(v.Steps[0].Title.Key, v.Steps[0].Title.Args...))
			if !strings.Contains(title, "nmem") || strings.Contains(title, "服务器") || strings.Contains(title, "server") {
				t.Fatalf("%s: the title should name the nmem, not the server: %q", lang, title)
			}
			if !canRun && !strings.Contains(title, "hel") {
				t.Fatalf("%s: without Ducter's update the title names the home: %q", lang, title)
			}
		}
		if memUpdateRowOf(old(true)) != nil {
			t.Fatalf("%s: the new-version row repeats the step's update", lang)
		}
	}
	n := "0.10.127"
	if memUpdateRowOf(&protocol.BridgeView{State: "connected", Newer: &n}) == nil {
		t.Fatal("a newer Mem elsewhere should still have its row")
	}
}

func TestMemLocalNoCloudAccountWords(t *testing.T) {
	states := []*protocol.BridgeView{
		{State: "local_needs_update", Identity: "ducter", Home: "hel", Version: "0.10.125", Where: "server", CanRun: true},
		{State: "local_needs_update", Identity: "ducter", Home: "hel", Version: "0.10.125", Where: "server"},
		{State: "local_unsupported", Identity: "ducter", Home: "hel", Version: "0.10.126", Where: "server"},
		{State: "ready", Identity: "ducter", Home: "hel", Version: "0.10.126", Where: "server", Backend: "local", Coverage: "selected_space_only", Space: &protocol.BridgeSpace{ID: "p1", Label: "Only me"}},
		{State: "sign_in", Identity: "ducter", Home: "hel", Version: "0.10.126", Where: "server", CanRun: true},
	}
	bad := []string{"注册", "账号", "sign up", "sign-up", "account"}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		for _, b := range states {
			for _, mailbox := range []bool{true, false} {
				v := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, b, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: mailbox})
				for _, s := range v.Steps {
					if s.Account {
						t.Fatalf("%s/%s/%s: the sign-up link is offered on Local", lang, b.State, s.ID)
					}
					for _, w := range []*memWord{&s.Title, s.Line, s.Why} {
						if w == nil {
							continue
						}
						text := strings.ToLower(L.T(w.Key, w.Args...))
						for _, x := range bad {
							if strings.Contains(text, x) {
								t.Fatalf("%s/%s/%s: Cloud account word %q in %q", lang, b.State, s.ID, x, text)
							}
						}
					}
				}
			}
		}
	}
}
