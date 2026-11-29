package views

// #277: a remote Nowledge Mem of the person's own whose Bridge endpoints are not exposed is its own
// D646 state, remote_no_bridge: never local_mem, never a plain no_space, never a raw code on a line.
// The Memory pane's where line says the person's own server, never this computer's app. The web's
// twin test is apps/web/test/mem-remote-277.test.ts.

import (
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestMemRemoteNoBridgeRow(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		v := memStateOf(nil, &protocol.BridgeView{State: "remote_no_bridge", Identity: "ducter", Home: "hel", Where: "server", Detail: "Target endpoint is not exposed in remote mode."}, "hel", "")
		if v == nil {
			t.Fatalf("%s: no row for remote_no_bridge", lang)
		}
		if v.State != "remote_no_bridge" {
			t.Fatalf("%s: state %q", lang, v.State)
		}
		word := func(w memWord) string { return L.T(w.Key, w.Args...) }
		for _, c := range []struct{ what, got, want string }{
			{"title", word(v.Title), L.T("bridge.remote.title")},
			{"line", word(v.Line), L.T("bridge.remote.line")},
			{"overview", word(v.Overview), L.T("home.mem.remote")},
			{"need", word(v.Need), L.T("need.mem.remote")},
		} {
			if c.got != c.want || c.got == "" {
				t.Fatalf("%s: %s is %q, want %q", lang, c.what, c.got, c.want)
			}
		}
		if v.NeedPage != "peers" || v.Action != "check_again" || v.Act != "mem.health.again" || v.Tone != "bad" {
			t.Fatalf("%s: page/action/act/tone = %q/%q/%q/%q", lang, v.NeedPage, v.Action, v.Act, v.Tone)
		}
		// Mem's HTTP status, the endpoint and its raw words never reach a line (they are behind 详情).
		for _, got := range []string{word(v.Title), word(v.Line), word(v.Overview), word(v.Need), L.T("mem.health.again")} {
			for _, raw := range []string{"403", "remote-api", "endpoint", "http_status", "%!"} {
				if strings.Contains(strings.ToLower(got), strings.ToLower(raw)) {
					t.Fatalf("%s: a line leaks %q in %q", lang, raw, got)
				}
			}
		}
	}
}

func TestMemWhereRemoteServer(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := memApp(t, lang, "on")
		server := app.L.T("mem.app.kept.server")
		local := app.L.T("mem.app.kept.local", app.memHome())
		// A remote Mem of the person's own says their server, whatever state reads it.
		for _, state := range []string{"remote_no_bridge", "ready", "connected"} {
			got := app.memWhere(&protocol.BridgeView{State: state, Home: "hel", Where: "server"})
			if got != server {
				t.Fatalf("%s %s: where line %q, want the person's own server %q", lang, state, got, server)
			}
			if got == local {
				t.Fatalf("%s %s: a remote Mem reads as the app on this computer", lang, state)
			}
		}
		// The app / a Vault on this computer still says so.
		if got := app.memWhere(&protocol.BridgeView{State: "local_mem", Home: "hel", Where: "local"}); got != local {
			t.Fatalf("%s: a local Mem says %q, want %q", lang, got, local)
		}
	}
}

// A Mem of the person's own is named by its server (its api_url host), never the home computer:
// the setup head and the 去 Nowledge Mem row (the lead's review; the web has the same).
func TestMemRemoteServerHead(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		b := &protocol.BridgeView{State: "connected", Identity: "ducter", Home: "hel", Where: "server", Version: "0.10.118",
			Server: &protocol.MemServer{Host: "mem.example.com", Page: "https://mem.example.com/app"}}
		v := memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, b, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: false})
		if v.Head.Key != "memsetup.done.server" || len(v.Head.Args) != 1 || v.Head.Args[0] != "mem.example.com" {
			t.Fatalf("%s: head %#v, want the server's host (never the home computer)", lang, v.Head)
		}
		if v.Head.Key == "memsetup.done" {
			t.Fatalf("%s: a remote Mem's head names the home computer", lang)
		}
		// No api_url (a server without a page): still its own server, with no host to name.
		v = memSetupOf(&protocol.MemView{State: "connected", KeptUnder: "Ducter"}, &protocol.BridgeView{State: "connected", Home: "hel", Where: "server"}, memSetupOpts{Home: "hel", Partner: "Ducter", Mailbox: false})
		if v.Head.Key != "memsetup.done.yours" {
			t.Fatalf("%s: head without a host %#v, want memsetup.done.yours", lang, v.Head)
		}
		// The open row opens the server's page, and is left out when there is none.
		app, _ := memApp(t, lang, "on")
		app.S.Bridge = b
		if label, ok := app.memOpenLabel(b); !ok || label != L.T("mem.all.open") {
			t.Fatalf("%s: open row %q, %v", lang, label, ok)
		}
		if label, ok := app.memOpenLabel(&protocol.BridgeView{State: "connected", Home: "hel", Where: "server"}); ok || label != "" {
			t.Fatalf("%s: a server with no page still offers %q", lang, label)
		}
	}
}
