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

// D705 (284): the pick among several "Only me" places as the Mac draws it, at 1000 and 1150,
// Agent messaging (and Overview's need), in zh or en, light or dark. A live run only, against a demo
// core (apps/web/demo-mem-pick.ts):
//
//	DUCTER_PORT=7797 DUCTER_DATA_DIR=<scratch> DEMO_STAGE=pick bun apps/web/demo-mem-pick.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7797/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/spacepick284/after> \
//	  DUCTER_SHOTS_STAGE=pick go test ./internal/views -run MemPickSpaceShots -count=1
func TestMemPickSpaceShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	stage := os.Getenv("DUCTER_SHOTS_STAGE")
	if stage == "" {
		stage = "pick"
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.app.peersAsked = true // the pane a person who runs agents of their own sees
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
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
	shoot := func(name string, w, hgt int) {
		h.tt.SetSize(w, hgt)
		settle()
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%d-%s-%s-%s-%s.png", w, lang, stage, name, paper)))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
	}
	// D705 (issue 284): the moment after a tap (its row checked, the step working), for the
	// shot only: the real tap is the person's. No extra look is sent, so the staged frame stays.
	picked := os.Getenv("DUCTER_SHOTS_PICKED")
	if picked != "" {
		h.app.memSetupActive = true
	}
	for _, tab := range []struct{ name, key string }{{"peers", TabPeers}, {"overview", TabHome}} {
		h.app.openTab(tab.key)
		h.until("tab", func() bool { return h.app.S.Settings != nil })
		settle()
		for _, w := range []int{1000, 1150} {
			if picked != "" {
				h.tt.SetSize(w, 2200)
				settle()
				// The tap's frame: the row checked and the step working, drawn once and kept (no
				// settings frame can land between the set and the capture).
				h.app.memPicked = picked
				h.app.memChecking = true
				h.app.memLookedAt = h.app.Now()
				h.app.memLookFrom = h.app.S.SettingsN
				h.tt.Frame()
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%d-%s-%s-%s-%s.png", w, lang, stage, tab.name, paper)))
				if err != nil {
					t.Fatal(err)
				}
				_ = png.Encode(f, h.tt.Image())
				f.Close()
				continue
			}
			shoot(tab.name, w, 2200)
		}
	}
}
