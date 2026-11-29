package views

// #295 (D703): the Mac's two / pops with an agent that has no verified native skill form
// (Antigravity): the New task's words (now the shared composer, scoped to the chosen Where + Who)
// and an opened Antigravity task, each in zh/en × light/dark. A live run only:
//
//	DUCTER_PORT=7989 DUCTER_DATA_DIR=/tmp/slash295-data DEMO_LANG=zh bun apps/web/demo-slash295.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7989/ws DUCTER_SHOTS_DIR=../../../.shots/slash295 \
//	  go test ./internal/views -run Slash295Shots -count=1
//	(DUCTER_SHELL_LANG=en / DUCTER_SHOTS_DARK=1 for the other three)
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

func TestSlash295Shots(t *testing.T) {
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
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.Task("t_agy") != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	const w, hgt = 1180, 900
	h.tt.SetSize(w, hgt)
	h.tt.Move(2, 2)
	settle := func() {
		for i := 0; i < 8; i++ {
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
	shoot := func(file string) { save(file, h.tt.Image()) }
	crop := func(file string, r image.Rectangle) {
		src := h.tt.Image()
		r = r.Intersect(src.Bounds())
		if r.Empty() {
			return
		}
		out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
		for y := 0; y < r.Dy(); y++ {
			for x := 0; x < r.Dx(); x++ {
				c := src.At(r.Min.X+x, r.Min.Y+y)
				draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{c}, image.Point{}, draw.Src)
			}
		}
		save(file, out)
	}
	// A fresh / answer whose key belongs to the place named (a New task's starts "new\x00", a
	// task's with its id).
	hasSlash := func(prefix string) bool {
		for k := range h.app.S.Mentions.Slash {
			if strings.HasPrefix(k, prefix) {
				return true
			}
		}
		return false
	}
	typeIn := func(label, s string) {
		_ = h.tt.Click(label)
		settle()
		h.tt.Type(s)
		settle()
	}
	tag := fmt.Sprintf("%s-%s", lang, paper)

	// The New task's words.
	h.app.OpenNewTask(nil)
	settle()
	shoot("mac-newtask-pop-before-" + tag + ".png")
	typeIn(h.app.L.T("newtask.what"), "/")
	h.until("new task / list", func() bool { return hasSlash("new\x00") })
	settle()
	shoot("mac-newtask-pop-" + tag + ".png")
	crop("mac-newtask-pop-2x-"+tag+".png", image.Rect(w/2-40, 240, w, 640))
	h.tt.Key(0, ui.KeyEscape)
	h.app.nt.open = false
	h.app.nt.words = ""
	settle()

	// The opened Antigravity task.
	h.app.OpenTask("t_agy")
	settle()
	shoot("mac-agy-task-pop-before-" + tag + ".png")
	h.app.taskDrafts["t_agy"] = ""
	typeIn(h.app.L.T("composer.task"), "/")
	h.until("task / list", func() bool { return hasSlash("t_agy\x00") })
	settle()
	// The task's acts and fixed commands stand first; walk down to the agent's skills, which
	// scrolls them into the list's view.
	for i := 0; i < 6; i++ {
		h.tt.Key(0, ui.KeyDown)
		settle()
	}
	shoot("mac-agy-task-pop-" + tag + ".png")
	crop("mac-agy-task-pop-2x-"+tag+".png", image.Rect(w/2, 300, w, 850))
	h.tt.Key(0, ui.KeyEscape)
	h.app.taskDrafts["t_agy"] = ""
	settle()
}
