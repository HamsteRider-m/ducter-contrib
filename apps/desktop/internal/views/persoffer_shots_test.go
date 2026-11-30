package views

// D713 (persoffer): the morning note in a second partner's own conversation, on the Mac.
// Before: every offer was the default partner's, so 小新's conversation held only yesterday's
// exchange. After: 小新's own short morning note is there, under its own name. A live run against
// apps/web/demo-persoffer.ts (before: DEMO_PERSOFFER_BEFORE=1), zh and en, light and dark, at 1000,
// 1150 and 1400, with 2x crops of the window's corner and the conversation's note:
//
//	DUCTER_PORT=7961 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-persoffer.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7961/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<repo>/.shots/persoffer/after/mac \
//	  DUCTER_SHOTS_TAG=after go test ./internal/views -run PersofferShots -v
//	[DUCTER_SHOTS_DARK=1 for dark]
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

func TestPersofferShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	tag := os.Getenv("DUCTER_SHOTS_TAG")
	if tag == "" {
		tag = "after"
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	settle := func() {
		for i := 0; i < 8; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	h.app.Route = RouteConversation
	settle()
	if len(h.app.S.Partners) < 2 {
		t.Fatal("the home has no second partner")
	}
	// 小新's own conversation (the second partner in the list).
	next := h.app.S.Partners[1].ID
	h.app.SwitchPartner(next)
	h.until("the other partner", func() bool { return h.app.S.Welcomed && h.app.S.Persona == next })
	settle()
	shoot := func(name string, w, hgt int) {
		h.tt.SetSize(w, hgt)
		settle()
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%s-%s-%d-%s-%s.png", tag, lang, w, paper, name)))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
	}
	for _, w := range []int{1000, 1150, 1400} {
		shoot("conv", w, 900)
	}
	// 2x: the whole window at 1150, then the corner (traffic lights and the shown partner) and the
	// conversation's note, both cropped from the same 2x image.
	h.tt.SetSize(1150, 900)
	settle()
	h.tt.SetScale(2)
	h.tt.Frame()
	src := h.tt.Image()
	sc := float32(src.Bounds().Dx()) / 1150
	crop := func(name string, x, y, w, hgt int) {
		out := image.NewRGBA(image.Rect(0, 0, int(float32(w)*sc), int(float32(hgt)*sc)))
		draw.Draw(out, out.Bounds(), src, image.Pt(int(float32(x)*sc), int(float32(y)*sc)), draw.Src)
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%s-%s-1150-%s-%s@2x.png", tag, lang, paper, name)))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, out)
		f.Close()
	}
	crop("corner", 0, 0, 360, 200)
	if tag == "before" {
		// Nothing was said this morning: the last exchange, and the empty paper under it.
		crop("note", 230, 130, 640, 330)
	} else {
		crop("note", 225, 290, 640, 395)
	}
	h.tt.SetScale(1)
}
