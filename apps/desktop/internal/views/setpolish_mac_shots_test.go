package views

import (
	"fmt"
	"image"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// The Mac Settings polish pass (setpolish-mac): every pane in the rail's order at 1000, 1180 and
// 1400, light and dark, against the real-shape demo core, plus true 2x crops of the window's
// corners and the pane's first card edge at 1180:
//
//	DUCTER_PORT=7983 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_PARTNERS=1 DEMO_NEEDS=1 DEMO_USAGE=1 bun apps/web/demo-settings-real.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7983/ws DUCTER_SHELL_LANG=zh DUCTER_SETPOLISH_MAC=<.shots/setpolish-mac/before> \
//	  go test ./internal/views -run SetPolishMacShots -count=1   (DUCTER_SHOTS_TABS=memory,peers for some)
func TestSetPolishMacShots(t *testing.T) {
	url, dir := os.Getenv("DUCTER_SHELL_URL"), os.Getenv("DUCTER_SETPOLISH_MAC")
	if url == "" || dir == "" {
		t.Skip("DUCTER_SHELL_URL or DUCTER_SETPOLISH_MAC not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	if err := os.MkdirAll(filepath.Join(dir, "crops"), 0o755); err != nil {
		t.Fatal(err)
	}
	h := newLive(t, url, lang)
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	settle := func() {
		for i := 0; i < 8; i++ {
			h.tt.Frame()
			time.Sleep(80 * time.Millisecond)
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	h.until("settings", func() bool { return true })
	only := os.Getenv("DUCTER_SHOTS_TABS")
	for _, dark := range []bool{false, true} {
		paper := map[bool]string{false: "light", true: "dark"}[dark]
		h.tt.SetDark(dark)
		for _, tab := range settingsTabs {
			if only != "" && !strings.Contains(","+only+",", ","+tab+",") {
				continue
			}
			h.app.openTab(tab)
			h.until("settings", func() bool { return h.app.S.Settings != nil })
			hgt := 1600
			switch tab {
			case TabAccounts, TabPartner, TabPlugins:
				hgt = 2600
			case TabMemory, TabAutofill, TabLook, TabChats, TabRun, TabAbout, TabHome:
				hgt = 2100
			}
			for _, w := range []int{1000, 1180, 1400} {
				h.tt.SetScale(1)
				h.tt.SetSize(w, hgt)
				settle()
				writePNG(t, filepath.Join(dir, fmt.Sprintf("%s-%d-%s-%s.png", tab, w, lang, paper)), h.tt.Image())
				if w != 1180 {
					continue
				}
				// True 2x: the titlebar and rail corner, the top right, and the pane's first 420 pt.
				h.tt.SetSize(w, 900)
				h.tt.SetScale(2)
				settle()
				img := h.tt.Image()
				for _, c := range []struct {
					name         string
					x, y, cw, ch int
				}{
					{"tl", 0, 0, 520, 260},
					{"tr", w - 520, 0, 520, 260},
					{"edge", railW - 40, 60, 560, 420},
				} {
					r := image.Rect(c.x*2, c.y*2, (c.x+c.cw)*2, (c.y+c.ch)*2).Intersect(img.Bounds())
					writePNG(t, filepath.Join(dir, "crops", fmt.Sprintf("%s-%s-%s-%s.png", tab, c.name, lang, paper)), img.SubImage(r))
				}
				h.tt.SetScale(1)
			}
		}
	}
}
