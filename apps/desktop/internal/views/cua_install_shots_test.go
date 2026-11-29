package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D692 (issue #278): the Mac's 用电脑 card through its states — the install button, the Go,
// running, a failure and done — at 1180 and 1000, zh and en, light and dark, 2x crops.
//
//	DUCTER_SHOTS_DIR=$PWD/.shots/setfix/cua/mac go test ./internal/views -run CuaInstallShots -count=1
func TestCuaInstallShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	save := func(name string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		for _, mode := range []string{"light", "dark"} {
			for _, w := range []int{1180, 1000} {
				app := cuaApp(t, lang)
				app.Local.SetAppearance(mode)
				tt := sheetTester(app, w, 1600, true)
				click(t, tt, spoken(L, L.T("chip.computer"), L.T("chip.state.off")))
				tt.Frame()
				shoot := func(state string) {
					tt.SetScale(2)
					tt.Frame()
					// The card's own first line (always there), so the crop is the card at any state.
					r, ok := tt.Find(L.T("ability.computer.about"))
					if !ok {
						t.Fatalf("%s: the card's line isn't drawn", lang)
					}
					img := tt.Image()
					x0, x1 := int((r.X-40)*2), int((r.X+840)*2)
					y0 := int((r.Y - 360) * 2)
					if y0 < 0 {
						y0 = 0
					}
					y1 := int((r.Y + 520) * 2)
					if y1 > img.Bounds().Max.Y {
						y1 = img.Bounds().Max.Y
					}
					save(fmt.Sprintf("mac-%d-%s-%s-%s", w, lang, mode, state), img.SubImage(image.Rect(x0, y0, x1, y1)))
					tt.SetScale(1)
					tt.Frame()
				}
				shoot("install")
				click(t, tt, L.T("computeruse.cua.install"))
				tt.Frame()
				shoot("ask")
				click(t, tt, L.T("computeruse.cua.go"))
				app.Receive(cuaFrame(&protocol.CuaSetupView{State: "running", Seconds: 7}))
				app.devState().sel = "local"
				tt.Frame()
				if !hasText(tt, L.T("computeruse.cua.running", "7")) {
					t.Fatalf("%s: running isn't said: %q", lang, tt.Texts())
				}
				shoot("running")
				app.Receive(cuaFrame(&protocol.CuaSetupView{State: "failed", Detail: "curl: (6) Could not resolve host: cua.ai"}))
				app.devState().sel = "local"
				tt.Frame()
				shoot("failed")
				app.Receive(cuaFrame(&protocol.CuaSetupView{State: "done", Version: "0.44.0"}))
				app.devState().sel = "local"
				tt.Frame()
				shoot("done")
			}
		}
	}
}
