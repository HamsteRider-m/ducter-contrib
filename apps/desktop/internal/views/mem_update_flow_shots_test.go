package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING shots: Mac 1150, zh and en, light and dark. Overview with a Nowledge Mem plugin update
// pending, its 更新 tapped (the ask in place), under way, and done (the partner's word); Memory with
// the update pending (its row leads the page); and a landing from Overview on Accounts' source card.
//
//	DUCTER_SHOTS_DIR=$PWD/../../../../.shots/mem-update-flow/mac go test ./internal/views -run MemUpdateFlowShots
func TestMemUpdateFlowShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" || os.Getenv("DUCTER_MEMFLOW_SHOTS") == "" {
		t.Skip("DUCTER_MEMFLOW_SHOTS=1 DUCTER_SHOTS_DIR=… to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	save := func(img image.Image, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
	}
	settle := func(tt *ui.Tester) {
		for i := 0; i < 6; i++ {
			tt.Advance(150 * time.Millisecond)
			tt.Frame()
		}
	}
	devices := func(m protocol.MemPluginView) []protocol.DeviceView {
		return []protocol.DeviceView{
			{ID: "local", Name: "hel", Kind: "server", Home: true, AlwaysOn: true, State: protocol.DeviceAwake, Harnesses: []protocol.DeviceHarness{
				{Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true, Mem: &m},
				{Harness: "codex", Installed: true, LoggedIn: true, CanBePartner: true, Mem: &protocol.MemPluginView{State: "installed", Version: "0.7.38"}},
			}},
			{ID: "mbp", Name: "MacBook Pro", Kind: "laptop", State: protocol.DeviceAwake, Harnesses: []protocol.DeviceHarness{{Harness: "claude-code", Installed: true}}},
		}
	}
	pending := protocol.MemPluginView{State: "update", Version: "0.7.37", Available: "0.7.38"}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := L(lang)
		for _, dark := range []bool{false, true} {
			paper := map[bool]string{false: "light", true: "dark"}[dark]
			name := func(step string) string { return fmt.Sprintf("mac-%s-%s-1150-%s", step, lang, paper) }
			mk := func(h int) (*App, *ui.Tester) {
				app, _ := memApp(t, lang, "on")
				app.Send = func(any) error { return nil }
				app.Receive(protocol.ServerFrame{T: "devices", Devices: devices(pending)})
				tt := ui.NewTesterWith(app.View, 1150, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetDark(dark)
				return app, tt
			}
			// 1. Overview: the update pending, its 更新 right there.
			app, tt := mk(760)
			app.openTab("")
			settle(tt)
			save(tt.Image(), name("1-overview-before"))
			// 2. Tapped: the Memory row's own ask, in place under the sentence.
			if err := tt.Click(spoken(L, L.T("memp.btn.update"), L.T("need.memplug", "Claude Code"))); err != nil {
				t.Fatalf("%s: %v", lang, err)
			}
			settle(tt)
			save(tt.Image(), name("2-overview-ask"))
			// 3. Under way: the busy button where 更新 was.
			if err := tt.Click(spoken(L, L.T("memp.ok.update"), spoken(L, "Claude Code", "Nowledge Mem"))); err != nil {
				t.Fatalf("%s: %v", lang, err)
			}
			settle(tt)
			save(tt.Image(), name("3-overview-updating"))
			// 4. Done: the check says it took; the need goes and the partner says so, here.
			app.Receive(protocol.ServerFrame{T: "devices", Devices: devices(protocol.MemPluginView{State: "installed", Version: "0.7.38", Updated: true})})
			for i := 0; i < 3; i++ {
				tt.Advance(150 * time.Millisecond)
				tt.Frame()
			}
			if !hasText(tt, L.T("memp.updated", "0.7.38", "Claude Code")) {
				t.Fatalf("%s: no word after the update: %q", lang, tt.Texts())
			}
			save(tt.Image(), name("4-overview-done"))
			// 5. Memory with the update pending: its row leads, in the first screen.
			app, tt = mk(760)
			app.openTab(TabMemory)
			settle(tt)
			save(tt.Image(), name("5-memory-pending"))
			// 6. A way over to another pane's row: Overview's unreachable source lands on its card.
			app, tt = mk(760)
			app.Receive(protocol.ServerFrame{T: "connections", Connections: []protocol.ConnectionView{{ID: "oo", Name: "OOMOL", Via: "oo", Source: "oo", State: "unreachable",
				Apps: []protocol.OoApp{{Service: "gmail", Title: "Gmail", Accounts: []string{"w@nowledge-labs.ai"}}}}}})
			app.openTab("")
			settle(tt)
			if err := tt.Click(spoken(L, L.T("need.go.look"), L.T("need.source", "OOMOL"))); err != nil {
				t.Fatalf("%s: %v", lang, err)
			}
			tt.Advance(100 * time.Millisecond)
			tt.Frame()
			tt.Advance(500 * time.Millisecond)
			tt.Frame()
			save(tt.Image(), name("6-landed-accounts"))
		}
	}
}
