package views

// D757 (research/258 item 3): the mailbox health on Agent messaging, the same rules as the
// web (apps/web/test/bridge-health.test.ts): under the Nowledge Mem card, when the last message
// arrived in words; the one-fix row for a place Mem won't let the home read (D334's unread) with
// 再试一次 where a recheck helps; two homes reading the same mailbox stay the existing 只留这台 row.
// The recheck is read-only (mem_health setup); nothing is revoked or written from here.

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

func TestBridgeHealthArrivalLine(t *testing.T) {
	at := time.Date(2026, 11, 22, 9, 3, 0, 0, time.UTC)
	cases := []struct {
		lang i18n.Lang
		want string
		none string
	}{
		{i18n.ZH, "上一条 3 分钟前到", "还没有消息来过"},
		{i18n.EN, "Last message arrived 3 min ago", "No messages yet"},
	}
	for _, c := range cases {
		app, _ := iaApp(t, c.lang)
		app.Now = func() time.Time { return at }
		if got := app.arrivalLine(at.Add(-3 * time.Minute).UnixMilli()); got != c.want {
			t.Errorf("%s: arrivalLine = %q, want %q", c.lang, got, c.want)
		}
		if got := app.arrivalLine(0); got != c.none {
			t.Errorf("%s: no arrival = %q, want %q", c.lang, got, c.none)
		}
	}
}

// healthApp renders the peers pane with one BridgeView, as the home would send it.
func healthApp(t *testing.T, lang i18n.Lang, b protocol.BridgeView) (*App, *ui.Tester, *[]any) {
	t.Helper()
	return healthAppAt(t, lang, b, 1280)
}

func healthAppAt(t *testing.T, lang i18n.Lang, b protocol.BridgeView, width int) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Status = 2
	f := settingsFrame()
	f.Settings.Peers = &protocol.Peers{Reach: "own", Trusted: []string{}, Muted: []string{}}
	f.OwnAgents = []string{"claude-code", "codex"}
	f.Bridge = &b
	app.Receive(f)
	// The person's own agents, their Mem plugins in: the head says who reaches the partner, not
	// an unrelated one-step line (the mailbox health is the point of these shots).
	plugin := &protocol.MemPluginView{State: "installed", Version: "0.7.38"}
	app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{{
		ID: "local", Name: "hel", Kind: "laptop", Home: true, State: "awake",
		Harnesses: []protocol.DeviceHarness{
			{Harness: "claude-code", Installed: true, LoggedIn: true, Mem: plugin},
			{Harness: "codex", Installed: true, LoggedIn: true, Mem: plugin},
		},
	}}})
	app.openTab(TabPeers)
	tt := ui.NewTesterWith(app.View, width, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	tt.Frame()
	return app, tt, sent
}

func TestBridgeHealthUnreadRow(t *testing.T) {
	at := time.Date(2026, 11, 22, 9, 3, 0, 0, time.UTC)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, sent := healthApp(t, lang, protocol.BridgeView{
			State: "connected", Identity: "ducter",
			Unread:      []protocol.BridgeUnread{{Label: "Everyone", Status: 404}},
			LastArrival: at.Add(-3 * time.Minute).UnixMilli(),
		})
		app.Now = func() time.Time { return at }
		tt.Frame()
		L := app.L
		for _, w := range []string{L.T("peers.unread.title", "小鸭", "Everyone"), L.T("peers.unread.line"), L.T("bridge.retry"), L.T("peers.arrived", L.T("time.ago.min", 3))} {
			if !hasText(tt, w) {
				t.Fatalf("%s: no %q in %q", lang, w, tt.Texts())
			}
		}
		n := len(*sent)
		if err := tt.Click(spoken(L, L.T("bridge.retry"), "Nowledge Mem")); err != nil {
			t.Fatalf("%s: %v in %q", lang, err, tt.Texts())
		}
		var looked bool
		for _, m := range (*sent)[n:] {
			if r, ok := m.(protocol.MemHealthReq); ok && r.Setup {
				looked = true
			}
		}
		if !looked {
			t.Fatalf("%s: 再试一次 did not ask for a read-only look: %v", lang, (*sent)[n:])
		}
	}
}

// A named refusal is Mem's step: no 再试一次 from here (it would change nothing).
func TestBridgeHealthNoRetryWhenMemNamedTheStep(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := healthApp(t, lang, protocol.BridgeView{
			State: "connected", Identity: "ducter",
			Unread: []protocol.BridgeUnread{{Label: "Board", Code: "cloud_bridge_setup_role_attachment_mismatch", Status: 403}},
		})
		L := app.L
		if !hasText(tt, L.T("peers.unread.title", "小鸭", "Board")) {
			t.Fatalf("%s: no row in %q", lang, tt.Texts())
		}
		if hasText(tt, L.T("bridge.retry")) {
			t.Fatalf("%s: 再试一次 offered where Mem named the step: %q", lang, tt.Texts())
		}
	}
}

// Two homes reading one mailbox is the existing 只留这台 row, never a new one; the health facts
// (one home, its places, the last arrival) ride along read-only.
func TestBridgeHealthTwoReaders(t *testing.T) {
	at := time.Date(2026, 11, 22, 9, 3, 0, 0, time.UTC)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := healthApp(t, lang, protocol.BridgeView{
			State: "connected", Identity: "ducter", Home: "hel",
			Reads:       []protocol.BridgePlaceRead{{ID: "p1", Label: "Only me"}, {ID: "s2", Label: "Everyone", Kind: "team"}},
			LastArrival: at.Add(-3 * time.Minute).UnixMilli(),
			Others:      []protocol.BridgeOther{{Label: "ducter-on-mac-def456", Home: "mac"}},
		})
		app.Now = func() time.Time { return at }
		tt.Frame()
		L := app.L
		if !hasText(tt, L.T("peers.twice.title", "mac")) || !hasText(tt, L.T("peers.twice.go")) {
			t.Fatalf("%s: the two-reader row is missing: %q", lang, tt.Texts())
		}
		if !hasText(tt, L.T("peers.arrived", L.T("time.ago.min", 3))) {
			t.Fatalf("%s: the last arrival is missing: %q", lang, tt.Texts())
		}
	}
}

// The shots for .shots/bridge-health: healthy, and two readers; 1180, zh and en, light and dark.
func TestBridgeHealthShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("set DUCTER_SHOTS=1 (and DUCTER_SHOTS_DIR) to write the shots")
	}
	at := time.Date(2026, 11, 22, 9, 3, 0, 0, time.UTC)
	states := []struct {
		name string
		b    protocol.BridgeView
	}{
		{"healthy", protocol.BridgeView{State: "connected", Identity: "ducter", Home: "hel", Reads: []protocol.BridgePlaceRead{{ID: "p1", Label: "Only me"}, {ID: "s2", Label: "Everyone", Kind: "team"}}, LastArrival: at.Add(-3 * time.Minute).UnixMilli()}},
		{"two-readers", protocol.BridgeView{State: "connected", Identity: "ducter", Home: "hel", Reads: []protocol.BridgePlaceRead{{ID: "p1", Label: "Only me"}}, LastArrival: at.Add(-3 * time.Minute).UnixMilli(), Others: []protocol.BridgeOther{{Label: "ducter-on-mac-def456", Home: "mac"}}}},
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, s := range states {
			for _, dark := range []bool{false, true} {
				app, tt, _ := healthAppAt(t, lang, s.b, 1180)
				if dark {
					app.T = theme.PebbleDark()
					tt.SetDark(true)
				}
				app.Now = func() time.Time { return at }
				tt.Frame()
				tt.Frame()
				dir := shotsDir(t)
				file, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%s-%s-%s.png", s.name, lang, map[bool]string{false: "light", true: "dark"}[dark])))
				if err != nil {
					t.Fatal(err)
				}
				if err := png.Encode(file, tt.Image()); err != nil {
					file.Close()
					t.Fatal(err)
				}
				file.Close()
			}
		}
	}
}
