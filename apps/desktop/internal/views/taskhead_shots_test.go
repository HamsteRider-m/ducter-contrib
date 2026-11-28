package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// The opened task's header is its PR (apps/web/demo-d508.ts: a PR ready to
// merge, a draft with CI running, one waiting on a reviewer, a branch with no
// PR), at 1400 and 1000, the workbench closed and open. A live run only:
//
//	DUCTER_PORT=7611 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-d508.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7611/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/taskhead/after> \
//	  [DUCTER_SHOTS_DARK=1] [DUCTER_SHOTS_NAME=after] go test ./internal/views -run TaskHeadShots -count=1
func TestTaskHeadShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	name := os.Getenv("DUCTER_SHOTS_NAME")
	if name == "" {
		name = "after"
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
	settle := func() {
		for i := 0; i < 8; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	shoot := func(file string) {
		f, err := os.Create(filepath.Join(dir, file))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
	}
	for _, w := range []int{1400, 1000} {
		for _, id := range []string{"t_11019", "t_11027", "t_11031", "t_notes", "t_prefs"} {
			h.tt.SetSize(w, 900)
			h.app.OpenTask(id)
			h.tt.Move(2, 2)
			settle()
			shoot(fmt.Sprintf("mac-%s-%s-%d-%s-%s.png", name, id, w, lang, paper))
		}
	}
	// The workbench beside the conversation, opened from the header.
	h.tt.SetSize(1400, 900)
	h.app.OpenTask("t_11019")
	settle()
	h.app.ToggleBench()
	settle()
	shoot(fmt.Sprintf("mac-%s-bench-1400-%s-%s.png", name, lang, paper))
}
