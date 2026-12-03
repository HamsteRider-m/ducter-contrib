package views

import (
	"fmt"
	"image"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// The settings sweep, pass 2, on the Mac: Partner and Memory at 1150, 2x, full length, light and
// dark, plus 2x crops of each spot the pass touched (做事的's head card, 更多 closed and with 做事的规则
// open, Memory's 详情 foot), against the real-shape demo core:
//
//	DUCTER_PORT=7983 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_NEEDS=1 bun apps/web/demo-settings-real.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7983/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/settings-sweep2/after/mac> \
//	  go test ./internal/views -run SettingsSweep2Shots -count=1
func TestSettingsSweep2Shots(t *testing.T) {
	url := envOr("DUCTER_SHELL_URL", "")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if envOr("DUCTER_SHELL_LANG", "") == "en" {
		lang = i18n.EN
	}
	L := i18n.New(lang)
	dir := shotsDir(t)
	h := newLive(t, url, lang)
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
		left := railW + 8
		d539Crop(t, h.tt, w, image.Rect(left, int(r.Y)-above, w-8, int(r.Y)+below), name)
	}
	h.until("settings", func() bool { return true })
	for _, dark := range []bool{false, true} {
		paper := map[bool]string{false: "light", true: "dark"}[dark]
		h.tt.SetDark(dark)
		h.tt.SetScale(2)
		for _, tab := range []string{TabPartner, TabMemory} {
			h.app.openTab(tab)
			h.until("settings", func() bool { return h.app.S.Settings != nil })
			h.tt.SetSize(w, map[string]int{TabPartner: 2700, TabMemory: 2300}[tab])
			settle()
			name := fmt.Sprintf("mac-%d-%s-%s-%s", w, lang, paper, tab)
			writePNG(t, filepath.Join(dir, name+".png"), h.tt.Image())
			switch tab {
			case TabPartner:
				crop(name+"-tasks-head@2x", L.T("loadout.tasks.title"), 24, 130)
				crop(name+"-more-closed@2x", L.T("partner.more"), 24, 420)
				if err := h.tt.Click(L.T("loadout.rules.title")); err == nil {
					settle()
					crop(name+"-more-rules-open@2x", L.T("partner.more"), 24, 520)
					writePNG(t, filepath.Join(dir, name+"-rules-open.png"), h.tt.Image())
					_ = h.tt.Click(L.T("loadout.rules.title"))
					settle()
				}
			case TabMemory:
				crop(name+"-details-foot@2x", L.T("mem.details"), 60, 40)
				if err := h.tt.Click(L.T("mem.details")); err == nil {
					settle()
					crop(name+"-details-open@2x", L.T("mem.details"), 300, 40)
					_ = h.tt.Click(L.T("mem.details"))
					settle()
				}
			}
		}
	}
}
