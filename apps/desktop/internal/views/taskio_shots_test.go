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
)

// D677 (1): an opened task shows the work: one merge, the PR watch and the
// restatements (research/249, user-3), against apps/web/demo-taskio.ts,
// at 1400 and 1000, zh and en, light and dark. A live run only:
//
//	DUCTER_PORT=7677 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-taskio.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7677/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/taskio/mac> \
//	  DUCTER_SHOTS_TAG=after [DUCTER_SHOTS_DARK=1] go test ./internal/views -run TaskioShots
func TestTaskioShots(t *testing.T) {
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
	shoot := func(name string, w, hgt int) {
		h.tt.SetSize(w, hgt)
		settle()
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac%d-%s-%s-%s.png", w, lang, paper, name)))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
	}
	for _, w := range []int{1400, 1000} {
		h.app.OpenTask("t677")
		h.until("history", func() bool { return h.app.S.Task("t677").HistoryLoaded })
		shoot("task", w, 900)
		shoot("task-tall", w, 3200)
		if w == 1400 || w == 1000 && lang == i18n.ZH && paper == "light" {
			// D680: the turn whose last words and report now draw once, and the card's
			// 「它的原话」 opening them in place.
			scrollTaskTo(h.app, "t677", 0.62)
			shoot("task-merge", w, 900)
			h.click(h.app.L.T("result.said"))
			settle()
			shoot("task-merge-words", w, 900)
			// The card at 2x, closed and open (the same scroll, the same state).
			crop2x := func(name string) {
				if w != 1400 {
					return
				}
				x0, y0, x1, y1 := 500, 300, 1190, 620
				h.tt.SetScale(2)
				settle()
				img := h.tt.Image()
				r := image.Rect(x0*2, y0*2, x1*2, y1*2).Intersect(img.Bounds())
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac%d-%s-%s-%s-2x.png", w, lang, paper, name)))
				if err != nil {
					t.Fatal(err)
				}
				_ = png.Encode(f, img.SubImage(r))
				f.Close()
				h.tt.SetScale(1)
			}
			crop2x("task-merge-words")
			h.click(h.app.L.T("result.said"))
			settle()
			crop2x("task-merge")
		}
	}
}
