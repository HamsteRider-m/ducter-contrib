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
		if s.ID != "nmem" || s.Look != "failed" || s.Act != "update" {
			t.Fatalf("%s: next is %s/%s/%s, want nmem/failed/update", lang, s.ID, s.Look, s.Act)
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
