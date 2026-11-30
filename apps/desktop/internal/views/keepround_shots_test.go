package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D711: the author's Keep page against the demo core seeded with the whole night's history
// (apps/web/demo-keepround.ts): as 0.1.117 drew it (a skipped row an hour) and as this build does
// (one row for the skips, 等你 once). A live demo core only:
//
//	DUCTER_PORT=7960 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-keepround.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7960/ws KEEP_ID=kp_… DUCTER_SHOTS_TAG=before \
//	  DUCTER_SHOTS_DIR=<.shots/keepround/before/mac> go test ./internal/views -run KeepRoundShots -count=1
func TestKeepRoundShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	id := os.Getenv("KEEP_ID")
	if id == "" {
		t.Fatal("KEEP_ID is needed (the demo prints it)")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	tag := os.Getenv("DUCTER_SHOTS_TAG")
	if tag == "" {
		tag = "after"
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
	name := func(n string) string { return fmt.Sprintf("mac-%s-%s-%d-%s-%s.png", tag, n, width, lang, paper) }
	crop := func(n string, r image.Rectangle) {
		src := h.tt.Image()
		r = r.Intersect(src.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
		for y := 0; y < r.Dy(); y++ {
			for x := 0; x < r.Dx(); x++ {
				draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{src.At(r.Min.X+x, r.Min.Y+y)}, image.Point{}, draw.Src)
			}
		}
		save(name(n+"-2x"), out)
	}
	// The whole page in one frame (the rounds card is in it), then its top at 2x.
	h.tt.SetSize(width, 2400)
	h.tt.Move(2, 2)
	h.app.Route = RouteOnHand
	h.app.openKeep(id)
	h.until("page", func() bool { return h.app.S.KeepPages[id] != nil && len(h.app.S.KeepPages[id].Rounds) > 0 })
	settle()
	save(name("page"), h.tt.Image())
	heading := "每一轮"
	if lang == i18n.EN {
		heading = "Rounds"
	}
	if r, ok := h.tt.Find(heading); ok {
		crop("rounds", image.Rect(0, int(r.Y)-16, width, int(r.Y)+560))
	}
	if os.Getenv("DUCTER_SHOTS_OPENED") != "" {
		// The skipped fold opened in place (after): every skipped round under it.
		for _, s := range h.tt.Texts() {
			if !strings.Contains(s, "跳过了 15 次") && !strings.Contains(s, "Skipped 15 times") {
				continue
			}
			if err := h.tt.Click(s); err == nil {
				settle()
				save(name("rounds-open"), h.tt.Image())
				if r, ok := h.tt.Find(s); ok {
					crop("rounds-open", image.Rect(0, int(r.Y)-16, width, int(r.Y)+520))
				}
			}
			break
		}
	}
}
