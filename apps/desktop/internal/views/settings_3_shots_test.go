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

// The settings sweep, pass 3, on the Mac: the panes it walks at 1150, 2x, full length, light and
// dark, plus 2x crops of each spot it touched, against the real-shape demo core:
//
//	DUCTER_PORT=7995 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_NEEDS=1 bun apps/web/demo-settings-real.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7995/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/settings-3/after/mac> \
//	  go test ./internal/views -run Settings3Shots -count=1
//
// SHOT_ONLY narrows the tabs (comma-separated).
func TestSettings3Shots(t *testing.T) {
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
		d539Crop(t, h.tt, w, image.Rect(railW+8, int(r.Y)-above, w-8, int(r.Y)+below), name)
	}
	tabs := []string{TabHome, TabMemory, TabNotify, TabAutofill, TabLook, TabRun, TabAbout}
	if only := os.Getenv("SHOT_ONLY"); only != "" {
		tabs = strings.Split(only, ",")
	}
	tall := map[string]int{TabHome: 1500, TabMemory: 2500, TabNotify: 1700, TabAutofill: 1900, TabLook: 2300, TabRun: 2300, TabAbout: 1500}
	h.until("settings", func() bool { return true })
	for _, dark := range []bool{false, true} {
		paper := map[bool]string{false: "light", true: "dark"}[dark]
		h.tt.SetDark(dark)
		h.tt.SetScale(2)
		for _, tab := range tabs {
			h.app.openTab(tab)
			h.until("settings", func() bool { return h.app.S.Settings != nil })
			ht := tall[tab]
			if ht == 0 {
				ht = 2000
			}
			h.tt.SetSize(w, ht)
			settle()
			name := fmt.Sprintf("mac-%d-%s-%s-%s", w, lang, paper, tab)
			writePNG(t, filepath.Join(dir, name+".png"), h.tt.Image())
			switch tab {
			case TabMemory:
				crop(name+"-mem-talk@2x", L.T("memtalk.row"), 40, 90)
			case TabNotify:
				crop(name+"-quiet@2x", L.T("partner.quiet"), 60, 120)
			case TabAbout:
				crop(name+"-update@2x", L.T("need.update.one"), 40, 260)
			case TabAutofill:
				crop(name+"-signins@2x", L.T("af.signins"), 30, 420)
			}
		}
		// 找设置 / Find a setting: D822's switch by words of its own, then the jump to it.
		q := "别的 AI"
		if lang == i18n.EN {
			q = "other AI tools"
		}
		h.app.openTab(TabHome)
		h.tt.SetSize(w, 1000)
		h.app.sf.q, h.app.sf.focus = q, true
		settle()
		name := fmt.Sprintf("mac-%d-%s-%s-find", w, lang, paper)
		writePNG(t, filepath.Join(dir, name+".png"), h.tt.Image())
		for _, hit := range h.app.setFind(q) {
			if hit.e.id == "memtalk" {
				h.app.setJump(hit.e)
				h.tt.SetSize(w, 1400)
				for i := 0; i < 6; i++ {
					h.tt.Frame()
					time.Sleep(60 * time.Millisecond)
					h.until("frames", func() bool { return true })
					h.tt.Advance(110 * time.Millisecond)
				}
				writePNG(t, filepath.Join(dir, name+"-landed.png"), h.tt.Image())
			}
		}
		h.app.sf.q, h.app.sf.focus = "", false
	}
}
