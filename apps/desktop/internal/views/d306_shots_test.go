package views

import (
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D716 (#306): the finished task opened at its latest, and Jump to latest after
// scrolling up. Run it twice, once on the old code and once on the new:
//
//	DUCTER_D306_SHOTS=<repo>/.shots/pr306/before/mac go test ./internal/views -run D306Shots
//	DUCTER_D306_SHOTS=<repo>/.shots/pr306/after/mac  go test ./internal/views -run D306Shots
func TestD306Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_D306_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_D306_SHOTS=<dir> to write the shots")
	}
	if err := os.MkdirAll(filepath.Join(dir, "crops"), 0o755); err != nil {
		t.Fatal(err)
	}
	for _, one := range []struct {
		name string
		lang i18n.Lang
	}{
		{"a review loop on its own wait (zh)", i18n.ZH},
		{"a review loop on its own wait (zh)", i18n.EN},
	} {
		app, tt, id := fixtureTaskLang(t, one.name, protocol.Done, true, one.lang)
		tt.SetSize(1150, 900)
		tt.SetScale(2)
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle := func() {
			for i := 0; i < 8; i++ {
				tt.Advance(100 * time.Millisecond)
				tt.Frame()
			}
		}
		settle()
		shot := func(name string) {
			settle()
			f, err := os.Create(filepath.Join(dir, name+".png"))
			if err != nil {
				t.Fatal(err)
			}
			defer f.Close()
			if err := png.Encode(f, tt.Image()); err != nil {
				t.Fatal(err)
			}
		}
		tag := string(one.lang)
		shot("open-" + tag)
		app.taskList(id).ScrollTo(0, ui.Start)
		settle()
		shot("scrolled-" + tag)
		if ls := app.taskList(id); ls.AtEnd() {
			t.Fatalf("%s: scrolling to the head left the list at its end", tag)
		}
		// 2x crop of the foot, where the round Jump to latest stands.
		img := tt.Image()
		b := img.Bounds()
		cw, ch := 700, 380
		if b.Dx() < cw || b.Dy() < ch {
			continue
		}
		x0 := b.Min.X + (b.Dx()-cw)/2
		y0 := b.Max.Y - ch - 24
		sub := image.NewRGBA(image.Rect(0, 0, cw, ch))
		draw.Draw(sub, sub.Bounds(), img, image.Pt(x0, y0), draw.Src)
		cf, err := os.Create(filepath.Join(dir, "crops", "foot-"+tag+".png"))
		if err != nil {
			t.Fatal(err)
		}
		if err := png.Encode(cf, sub); err != nil {
			cf.Close()
			t.Fatal(err)
		}
		cf.Close()
	}
}
