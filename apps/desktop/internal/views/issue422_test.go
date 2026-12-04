package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D-PENDING (#422): reading X. Through OOMOL (the author's default) the X
// row's detail says to tick only the read scopes and that the person's own
// X account pays per post; through X's own MCP address with read_only the
// card says it only reads and what it costs.
func issue422Frame() protocol.ServerFrame {
	return protocol.ServerFrame{T: "connections", Connections: []protocol.ConnectionView{
		{ID: "c1", Name: "OOMOL", URL: "https://connector.oomol.com/v1/mcp", Source: "oomol", Via: "manual", State: "ok", Apps: []protocol.OoApp{
			{Service: "gmail", Title: "Gmail", Accounts: []string{"weyl.gu@gmail.com"}},
			{Service: "twitter", Title: "X", Accounts: []string{"@wey_gu"}},
		}},
		{ID: "c2", Name: "X", URL: "https://api.x.com/mcp?read_only=true", Source: "mcp", Via: "manual", State: "ok", ReadOnly: true, Cost: "x"},
	}}
}

func squash(s string) string { return strings.Join(strings.Fields(s), "") }

func TestIssue422XWords(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		app.Status = client.Connected
		app.LocaleFixed = true
		app.Receive(settingsFrame())
		app.Receive(issue422Frame())
		app.openTab(TabAccounts)
		app.cards().tile["c1"] = "twitter:@wey_gu"
		tt := ui.NewTesterWith(app.View, 1000, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		for i := 0; i < 4; i++ {
			tt.Frame()
			tt.Advance(120 * time.Millisecond)
		}
		got := squash(strings.Join(tt.Texts(), ""))
		for _, want := range []string{app.L.T("tile.x.scopes", "OOMOL"), app.L.T("card.cost.x"), app.L.T("card.conn.mcp.ro")} {
			if !strings.Contains(got, squash(want)) {
				t.Errorf("%s: missing %q", lang, want)
			}
		}
		if n := strings.Count(got, squash(app.L.T("card.cost.x"))); n != 2 {
			t.Errorf("%s: the cost is said once on the X row and once on the X card, got %d", lang, n)
		}
	}
}

//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../../.shots/issue-422/mac \
//	  go test ./internal/views -run Issue422Shots
func TestIssue422Shots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, width := range []int{1000, 1400} {
				app, _ := iaApp(t, lang)
				app.Status = client.Connected
				app.LocaleFixed = true
				if dark {
					app.T = theme.PebbleDark()
				}
				app.Receive(settingsFrame())
				app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{{ID: "local", Name: "hel", Kind: "server", Home: true, AlwaysOn: true, State: protocol.DeviceAwake}}})
				app.Receive(issue422Frame())
				app.openTab(TabAccounts)
				app.cards().tile["c1"] = "twitter:@wey_gu"
				tt := ui.NewTesterWith(app.View, width, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				for i := 0; i < 5; i++ {
					tt.Frame()
					tt.Advance(120 * time.Millisecond)
				}
				name := fmt.Sprintf("mac-accounts-x-%s-%s-%d", lang, mode, width)
				shotTester(t, tt, name)
				img := tt.Image()
				b := img.Bounds()
				sub := img.SubImage(image.Rect(0, b.Dy()/4, b.Dx(), b.Dy()))
				f, err := os.Create(filepath.Join(shotsDir(t), "crop-2x-"+name+".png"))
				if err != nil {
					t.Fatal(err)
				}
				_ = png.Encode(f, sub)
				f.Close()
			}
		}
	}
}
