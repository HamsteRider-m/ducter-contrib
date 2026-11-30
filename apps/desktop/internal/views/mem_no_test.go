package views

// D669 (#4): Mem's no reaches the person, on the Mac. 去 Nowledge Mem 看 opens the app where
// Mem lives (the site only for Cloud, a server's label names the computer); a stuck mailbox's code
// is a fact behind 详情, never the line. The web has the twin rules (apps/web/test/mem-no.test.ts).

import (
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func memNoTester(app *App) *ui.Tester {
	tt := ui.NewTesterWith(app.View, 1150, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	for i := 0; i < 6; i++ {
		tt.Advance(80 * time.Millisecond)
		tt.Frame()
	}
	return tt
}

func TestMemNoAppLink(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		for _, tc := range []struct {
			name   string
			where  string
			link   string
			site   bool
			server *protocol.MemServer
		}{
			{name: "cloud", where: "cloud", link: L.T("mem.all.open"), site: true},
			{name: "local", where: "local", link: L.T("mem.all.open"), site: false},
			// D691 (issue #277): a server of the person's own opens its own page, never the home's app.
			{name: "server", where: "server", link: L.T("mem.all.open"), site: true, server: &protocol.MemServer{Host: "mem.example.test", Page: "https://mem.example.test/app"}},
		} {
			app, sent := memApp(t, lang, "on")
			app.S.Bridge = &protocol.BridgeView{State: "connected", Identity: "ducter", Home: "hel", Version: "0.10.121", Where: tc.where, Server: tc.server}
			opened := []string{}
			app.OpenExternal = func(u string) error { opened = append(opened, u); return nil }
			app.openTab(TabMemory)
			tt := memNoTester(app)
			if _, ok := tt.Find(tc.link); !ok {
				t.Fatalf("%s %s: no %q in %q", lang, tc.name, tc.link, tt.Texts())
			}
			if err := tt.Click(tc.link); err != nil {
				t.Fatalf("%s %s: %v", lang, tc.name, err)
			}
			tt.Frame()
			if tc.site {
				want := memSite
				if tc.server != nil {
					want = tc.server.Page
				}
				if len(opened) != 1 || opened[0] != want {
					t.Fatalf("%s %s: opened %v", lang, tc.name, opened)
				}
				if a, ok := lastSent[protocol.BridgeAction](*sent); ok {
					t.Fatalf("%s %s: a site link sent %#v", lang, tc.name, a)
				}
			} else {
				if len(opened) != 0 {
					t.Fatalf("%s %s: the site opened %v", lang, tc.name, opened)
				}
				if a, ok := lastSent[protocol.BridgeAction](*sent); !ok || a.T != "bridge_mem_open" {
					t.Fatalf("%s %s: sent %#v", lang, tc.name, *sent)
				}
			}
		}
		// A status that didn't say where: no link at all, never the wrong place.
		app, _ := memApp(t, lang, "on")
		app.S.Bridge = &protocol.BridgeView{State: "connected", Identity: "ducter", Home: "hel"}
		app.openTab(TabMemory)
		tt := memNoTester(app)
		// Batch D: every row link is 查看, so the page has others (Agent messaging's row); a link
		// for the count row would add one more. It draws none when the place isn't known.
		n := 0
		for _, s := range tt.Texts() {
			if s == L.T("mem.all.open") {
				n++
			}
		}
		if n != 2 {
			t.Errorf("%s: a link with no known place: %q", lang, tt.Texts())
		}
	}
}

func TestMemNoStuckCodeBehindDetails(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, _ := memApp(t, lang, "on")
		code := "cloud_mailbox_own_source_unreconciled"
		app.S.Bridge = &protocol.BridgeView{State: "connected", Identity: "ducter", Home: "hel", Stuck: &protocol.BridgeStuck{Code: code}}
		app.openTab(TabPeers)
		tt := memNoTester(app)
		if hasText(tt, code) {
			t.Fatalf("%s: the code is the line: %q", lang, tt.Texts())
		}
		if !hasText(tt, L.T("peers.stuck.line")) && !hasText(tt, L.T("peers.stuck.line")) {
			t.Fatalf("%s: no stuck line: %q", lang, tt.Texts())
		}
		if err := tt.Click(L.T("mem.details")); err != nil {
			t.Fatalf("%s: no 详情: %v", lang, err)
		}
		tt.Frame()
		if !hasText(tt, code) {
			t.Fatalf("%s: 详情 does not carry the code: %q", lang, tt.Texts())
		}
	}
}

func TestMemWhereServerPrecedence(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, _ := memApp(t, lang, "on")
		b := &protocol.BridgeView{State: "local_mem", Identity: "ducter", Home: "hel", Where: "server", Server: &protocol.MemServer{Host: "nmem.example", Page: "https://nmem.example/app"}}
		app.S.Bridge = b
		if got, want := app.memWhere(b), L.T("mem.app.kept.server"); got != want {
			t.Fatalf("%s: memWhere = %q, want %q", lang, got, want)
		}
		// D691: a server of the person's own opens its own page, never the home's app.
		if got, ok := app.memOpenLabel(b); !ok || got != L.T("mem.all.open") {
			t.Fatalf("%s: memOpenLabel = (%q, %v), want (%q, true)", lang, got, ok, L.T("mem.all.open"))
		}
	}
}
