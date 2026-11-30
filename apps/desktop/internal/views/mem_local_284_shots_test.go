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

// D730 (#284, nowledge-co/mem#11743): the Mac's Local Bridge states at 2x, for the review
// shots: Agent messaging and Memory at 1150 (2300 px at 2x), zh or en, light or dark, the nmem
// step's update (local_needs_update), the server's capability line (local_unsupported), and the
// connected Local note under the switch (local_on). Live only, against a demo core:
//
//	DUCTER_PORT=7791 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_MEM=local_old bun apps/web/demo-memory.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7791/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/localbridge/mac2x> \
//	  DUCTER_SHOTS_STAGE=local-old go test ./internal/views -run MemLocalBridgeShots2x -count=1
func TestMemLocalBridgeShots2x(t *testing.T) {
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
		stage = "local-old"
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.app.peersAsked = true
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	h.tt.SetScale(2)
	settle := func() {
		for i := 0; i < 10; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	for _, tab := range []struct{ name, key string }{{"peers", TabPeers}, {"memory", TabMemory}} {
		h.app.openTab(tab.key)
		h.until("tab", func() bool { return h.app.S.Settings != nil })
		h.tt.SetSize(1150, 1800)
		settle()
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac2x-1150-%s-%s-%s-%s.png", lang, stage, tab.name, paper)))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
	}
}
