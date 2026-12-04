package views

import (
	"fmt"
	"image"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// Chinese lines break between words (D-PENDING) on the Mac: at 1150, 2x, zh, light and dark, against
// a demo core (fakes, never the network):
//
//	DUCTER_PORT=7995 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_NEEDS=1 bun apps/web/demo-settings-real.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7995/ws DUCTER_SHOTS_DIR=<.shots/zh-breaks/after/mac> SHOT_PAGES=home,memory,notify \
//	  go test ./internal/views -run ZhBreaksShots -count=1
//
// SHOT_PAGES names settings tabs, "conv" (the conversation; demo-reply.ts) and "onhand" (demo-onhand.ts).
func TestZhBreaksShots(t *testing.T) {
	url := envOr("DUCTER_SHELL_URL", "")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	L := i18n.New(i18n.ZH)
	dir := shotsDir(t)
	h := newLive(t, url, i18n.ZH)
	h.app.LocaleFixed, h.app.L = true, L
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	settle := func() {
		for i := 0; i < 8; i++ {
			h.tt.Frame()
			time.Sleep(60 * time.Millisecond)
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	const w = 1150
	crop := func(name, text string, above, below int) {
		r, ok := h.tt.Find(text)
		if !ok {
			t.Logf("crop %s: %q not on screen", name, text)
			return
		}
		d539Crop(t, h.tt, w, image.Rect(railW+8, max(0, int(r.Y)-above), w-8, int(r.Y)+below), name)
	}
	pages := strings.Split(envOr("SHOT_PAGES", "home,memory,notify"), ",")
	tall := map[string]int{TabHome: 1500, TabMemory: 2500, TabNotify: 1700, "conv": 1400, "onhand": 1600}
	h.until("home", func() bool { return true })
	for _, dark := range []bool{false, true} {
		paper := map[bool]string{false: "light", true: "dark"}[dark]
		h.tt.SetDark(dark)
		h.tt.SetScale(2)
		for _, page := range pages {
			switch page {
			case "conv":
				h.app.Route = RouteConversation
			case "onhand":
				h.app.Route = RouteOnHand
			default:
				h.app.openTab(page)
				h.until("settings", func() bool { return h.app.S.Settings != nil })
			}
			ht := tall[page]
			if ht == 0 {
				ht = 2000
			}
			h.tt.SetSize(w, ht)
			settle()
			name := fmt.Sprintf("mac-%d-zh-%s-%s", w, paper, page)
			writePNG(t, filepath.Join(dir, name+".png"), h.tt.Image())
			switch page {
			case TabMemory:
				crop(name+"-mem-talk@2x", L.T("memtalk.row"), 40, 90)
			case TabNotify:
				crop(name+"-quiet@2x", L.T("partner.quiet"), 60, 120)
			}
		}
	}
}
