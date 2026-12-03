package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// The find fields' glyph and words (findalign_test.go), for the eye: Settings' rail with 找设置 /
// Find a setting at 1150, light and dark, zh and en, at 2x, empty, typed and typed while focused
// (the accent ring, the caret, the clear ×), each with a tight 2x crop of the field; and a crop of
// every other place the rule reached (places/).
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/find-align/after go test ./internal/views -run FindAlignShots
func TestFindAlignShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	dir := shotsDir(t)
	save := func(sub, name string, img image.Image) {
		d := filepath.Join(dir, sub)
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
		f, err := os.Create(filepath.Join(d, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
	}
	crop := func(img *image.RGBA, r ui.Rect, padX, padY float32) image.Image {
		b := image.Rect(int(2*(r.X-padX)), int(2*(r.Y-padY)), int(2*(r.X+r.W+padX)), int(2*(r.Y+r.H+padY))).Intersect(img.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
		draw.Draw(out, out.Bounds(), img, b.Min, draw.Src)
		return out
	}
	typed := map[i18n.Lang]string{i18n.ZH: "免打扰", i18n.EN: "do not disturb"}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			paper := map[bool]string{false: "light", true: "dark"}[dark]
			for _, state := range []string{"empty", "typed", "focused"} {
				app, _ := homeApp(t, lang, false)
				app.LocaleFixed = true
				tt := ui.NewTesterWith(app.View, 1150, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				if state != "empty" {
					app.sf.q = typed[lang]
				}
				if state == "focused" {
					app.sf.focus = true
				}
				for i := 0; i < 6; i++ {
					tt.Frame()
					tt.Advance(150 * time.Millisecond)
				}
				img := tt.Image()
				name := fmt.Sprintf("mac-settings-1150-%s-%s-%s", lang, paper, state)
				save("", name, img)
				f := fieldAt(t, tt, app.L.T("setfind.field"))
				// The track: the lens and its padding before the input, the clear × after it.
				track := ui.Rect{X: f.X - 34, Y: f.Y + f.H/2 - 20, W: f.W + 34 + 40, H: 40}
				save("", name+"-field-2x", crop(img, track, 8, 8))
			}
		}
	}
	for _, p := range fieldPlaces() {
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			for _, words := range []string{"", map[i18n.Lang]string{i18n.ZH: "免打扰", i18n.EN: "quiet"}[lang]} {
				app, tt := drawField(t, lang, p, words)
				f := fieldAt(t, tt, p.label(app))
				state := map[bool]string{false: "empty", true: "typed"}[words != ""]
				save("places", fmt.Sprintf("%s-%s-%s-2x", p.name, lang, state), crop(tt.Image(), ui.Rect{X: f.X - 48, Y: f.Y + f.H/2 - 30, W: min(f.W, 360) + 48, H: 60}, 0, 0))
			}
		}
	}
}
