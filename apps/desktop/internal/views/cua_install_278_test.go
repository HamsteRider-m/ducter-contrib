package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D692 (issue #278): 装 cua-driver / Install cua-driver on the home's 用电脑 card, in place.
// The button opens the Go that says exactly what will run; 安装 sends the one op; running, a
// failure, a cancel and done each say their line; the card returns to its first state. A worker
// Mac is never installed this way (the app can't run it there yet).
func TestCuaInstallCard(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app := cuaApp(t, lang)
		var sent []any
		app.Send = func(f any) error { sent = append(sent, f); return nil }
		tt := sheetTester(app, 1280, 1000, true)
		click(t, tt, spoken(L, L.T("chip.computer"), L.T("chip.state.off")))
		for _, s := range []string{L.T("computeruse.cua_missing"), L.T("computeruse.cua.install")} {
			if !hasText(tt, s) {
				t.Fatalf("%s: no %q: %q", lang, s, tt.Texts())
			}
		}
		// The button opens the Go first: nothing runs yet.
		click(t, tt, L.T("computeruse.cua.install"))
		if _, ok := lastSent[protocol.CuaSetupReq](sent); ok {
			t.Fatalf("%s: 装 cua-driver ran before the Go: %#v", lang, sent)
		}
		for _, s := range []string{L.T("computeruse.cua.ask", L.T("device.local.inline")), L.T("computeruse.cua.what"), L.T("computeruse.cua.cmd"), "$ " + CuaInstall, L.T("computeruse.cua.github")} {
			if !hasText(tt, s) {
				t.Fatalf("%s: the Go says no %q: %q", lang, s, tt.Texts())
			}
		}
		click(t, tt, L.T("computeruse.cua.go"))
		if r, ok := lastSent[protocol.CuaSetupReq](sent); !ok || r.T != "cua_setup" || r.Op != "install" {
			t.Fatalf("%s: 安装 sent %#v", lang, sent)
		}
		// Running: the seconds and 停下.
		app.Receive(cuaFrame(&protocol.CuaSetupView{State: "running", Seconds: 4}))
		app.devState().sel = "local"
		tt.Frame()
		for _, s := range []string{L.T("computeruse.cua.running", "4"), L.T("computeruse.cua.stop")} {
			if !hasText(tt, s) {
				t.Fatalf("%s: running says no %q: %q", lang, s, tt.Texts())
			}
		}
		click(t, tt, L.T("computeruse.cua.stop"))
		if r, ok := lastSent[protocol.CuaSetupReq](sent); !ok || r.Op != "cancel" {
			t.Fatalf("%s: 停下 sent %#v", lang, sent)
		}
		// Failed: the installer's last line, then 再试一次.
		app.Receive(cuaFrame(&protocol.CuaSetupView{State: "failed", Detail: "curl: (6) Could not resolve host"}))
		app.devState().sel = "local"
		tt.Frame()
		if !hasText(tt, L.T("computeruse.cua.failed", "curl: (6) Could not resolve host")) {
			t.Fatalf("%s: the failure isn't said: %q", lang, tt.Texts())
		}
		click(t, tt, L.T("computeruse.cua.retry"))
		if r, ok := lastSent[protocol.CuaSetupReq](sent); !ok || r.Op != "install" {
			t.Fatalf("%s: 再试一次 sent %#v", lang, sent)
		}
		// Done: what follows, and 再看一次 probes again.
		app.Receive(cuaFrame(&protocol.CuaSetupView{State: "done", Version: "0.44.0"}))
		app.devState().sel = "local"
		tt.Frame()
		if !hasText(tt, L.T("computeruse.cua.done")) {
			t.Fatalf("%s: done isn't said: %q", lang, tt.Texts())
		}
		click(t, tt, L.T("computeruse.cua.again"))
		if r, ok := lastSent[protocol.DevicesReq](sent); !ok || !r.Refresh {
			t.Fatalf("%s: 再看一次 sent %#v", lang, sent)
		}
	}
}

// A worker Mac's card never offers the install: the app can't run it there yet, and it says so.
func TestCuaInstallCardWorker(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app := cuaWorkerApp(t, lang)
		tt := sheetTester(app, 1280, 1000, true)
		click(t, tt, spoken(L, L.T("chip.computer"), L.T("chip.state.off")))
		if !hasText(tt, L.T("computeruse.cua.worker")) {
			t.Fatalf("%s: the worker line is missing: %q", lang, tt.Texts())
		}
		if hasText(tt, L.T("computeruse.cua.install")) {
			t.Fatalf("%s: the worker card offers a local install", lang)
		}
	}
}

func cuaFrame(cua *protocol.CuaSetupView) protocol.ServerFrame {
	return protocol.ServerFrame{T: "devices", Reach: &protocol.Reach{}, Cua: cua, Devices: []protocol.DeviceView{{
		ID: "local", Name: "MacBook", Kind: "mini", Home: true, State: "awake", Platform: "darwin-arm64",
		Abilities: []protocol.DeviceAbility{{ID: "web", State: "on", Where: "chrome"}, {ID: "computer", State: "unavailable", Reason: "cua_missing"}, {ID: "remote", State: "off"}},
	}}}
}

func cuaApp(t *testing.T, lang i18n.Lang) *App {
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	app.Receive(cuaFrame(nil))
	app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "Ducter", Language: "auto"}})
	app.OpenDevices()
	app.devState().sel = "local"
	return app
}

func cuaWorkerApp(t *testing.T, lang i18n.Lang) *App {
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	app.Receive(protocol.ServerFrame{T: "devices", Reach: &protocol.Reach{}, Devices: []protocol.DeviceView{
		{ID: "local", Name: "hel", Kind: "server", Home: true, State: "awake", Platform: "linux-x64", Abilities: []protocol.DeviceAbility{{ID: "web", State: "on"}}},
		{ID: "dev_mac", Name: "MacBook", Kind: "laptop", State: "awake", Platform: "darwin-arm64", Abilities: []protocol.DeviceAbility{{ID: "web", State: "on", Where: "chrome"}, {ID: "computer", State: "unavailable", Reason: "cua_missing"}}},
	}})
	app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "Ducter", Language: "auto"}})
	app.OpenDevices()
	app.devState().sel = "dev_mac"
	return app
}
