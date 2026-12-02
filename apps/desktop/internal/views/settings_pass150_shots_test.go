package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// settings-pass-150 (the D697 leftovers): To-do sources' one count, Accounts' fault said once,
// About's update words and Agent messaging's Local disconnect note, at 1000 and 1400, 2x, light or
// dark (DUCTER_SHOTS_DARK), with a 2x crop around each changed row. Against a demo core:
//
//	DUCTER_PORT=7991 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_NEEDS=1 DEMO_AUTOUPDATE=0 bun apps/web/demo-settings-real.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7991/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/settings-pass-150/after/mac> \
//	  go test ./internal/views -run SettingsPass150Shots
//
// SHOT_TABS (default todos,accounts,about) and SHOT_ANCHOR (tab=text,...) pick what is shot; the
// Local Bridge note is shot over apps/web/demo-memory.ts DEMO_MEM=local_on|local_on127 with
// SHOT_TABS=peers and SHOT_PREFIX naming the stage.
func TestSettingsPass150Shots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	L := i18n.New(lang)
	dir := shotsDir(t)
	h := newLive(t, url, lang)
	h.app.LocaleFixed, h.app.L = true, L
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	h.tt.SetScale(2)
	settle := func() {
		for i := 0; i < 10; i++ {
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	tabs := []string{TabTodos, TabAccounts, TabAbout}
	if s := os.Getenv("SHOT_TABS"); s != "" {
		tabs = strings.Split(s, ",")
	}
	anchor := map[string]string{TabTodos: "GitHub", TabAccounts: "OOMOL", TabAbout: L.T("need.update.one"), TabPeers: L.T("peers.switch.title")}
	for _, kv := range strings.Split(os.Getenv("SHOT_ANCHOR"), ",") {
		if k, v, ok := strings.Cut(kv, "="); ok {
			anchor[k] = v
		}
	}
	prefix := os.Getenv("SHOT_PREFIX")
	h.until("settings", func() bool { return true })
	for _, tab := range tabs {
		for _, w := range []int{1000, 1400} {
			h.app.openTab(tab)
			h.until("settings", func() bool { return h.app.S.Settings != nil })
			h.tt.SetSize(w, 1900)
			settle()
			time.Sleep(1500 * time.Millisecond) // the core's answers (sources, bridge) land
			settle()
			name := fmt.Sprintf("mac-%d-%s-%s-%s%s", w, lang, paper, prefix, tab)
			f, err := os.Create(filepath.Join(dir, name+".png"))
			if err != nil {
				t.Fatal(err)
			}
			if err := png.Encode(f, h.tt.Image()); err != nil {
				t.Fatal(err)
			}
			f.Close()
			if r, ok := h.tt.Find(anchor[tab]); ok {
				content := w - 267 - 48
				if content > 813 {
					content = 813
				}
				left := int(267 + 24 + max(0, (w-267-48-content)/2))
				top := int(r.Y) - 140
				if top < 0 {
					top = 0
				}
				d539Crop(t, h.tt, w, image.Rect(left-8, top, left+content+8, int(r.Y)+300), name+"-crop@2x")
			} else {
				t.Logf("%s: anchor %q not found", name, anchor[tab])
			}
		}
	}
}
