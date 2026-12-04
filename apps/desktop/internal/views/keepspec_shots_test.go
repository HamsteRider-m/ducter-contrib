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

// D-PENDING (research/266): a Keep whose rules live in a file: its page's one
// file fact (规则写在 / Rules live in, the repository, the path, the commit)
// first among its rules, and the file's lines among the rounds. A live run only,
// against apps/web/demo-keep-spec.ts:
//
//	DUCTER_PORT=7266 DUCTER_DATA_DIR=<scratch> bun apps/web/demo-keep-spec.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7266/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/keep-spec/mac> \
//	  [DUCTER_SHOTS_DARK=1] go test ./internal/views -run KeepSpecShots -count=1
func TestKeepSpecShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil && len(h.app.S.OnHand.Keeps) > 0 })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	settle := func() {
		for i := 0; i < 10; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	save := func(file string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, file))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, img)
		f.Close()
	}
	const width = 1150
	crop := func(name string, r image.Rectangle) {
		src := h.tt.Image()
		r = r.Intersect(src.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
		for y := 0; y < r.Dy(); y++ {
			for x := 0; x < r.Dx(); x++ {
				draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{src.At(r.Min.X+x, r.Min.Y+y)}, image.Point{}, draw.Src)
			}
		}
		save(fmt.Sprintf("mac-%s-2x-%d-%s-%s.png", name, width, lang, paper), out)
	}
	var sitter string
	for _, k := range h.app.S.OnHand.Keeps {
		if k.Run == "perItem" {
			sitter = k.ID
		}
	}
	if sitter == "" {
		t.Fatal("no babysitter in the demo")
	}
	h.tt.SetSize(width, 1500)
	h.tt.Move(2, 2)
	h.app.Route = RouteOnHand
	h.app.openKeep(sitter)
	h.until("page", func() bool { return h.app.S.KeepPages[sitter] != nil && h.app.S.KeepPages[sitter].Spec != nil })
	settle()
	save(fmt.Sprintf("mac-page-%d-%s-%s.png", width, lang, paper), h.tt.Image())
	crop("rules", image.Rect(width-372, 40, width-4, 640))
	crop("rounds", image.Rect(240, 300, width-372, 900))
}
