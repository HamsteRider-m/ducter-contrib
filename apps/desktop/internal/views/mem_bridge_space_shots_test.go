package views

// D755 (D705 (4), research/258 item 1): the Mac's Bridge place step at 1180, 2x: the one line
// (「你的 agent 在「{place}」里找我」) with 换个地方 behind it, and the list of the other places open.
// Live only, against a demo core:
//
//	DUCTER_PORT=7791 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_MEM=bridge_space bun apps/web/demo-memory.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7791/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DARK= \
//	  DUCTER_SHOTS_DIR=<repo>/.shots/bridge-space/mac go test ./internal/views -run MemBridgeSpaceShots -count=1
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

func TestMemBridgeSpaceShots(t *testing.T) {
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
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, L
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
	shot := func(name string) {
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-1180-%s-%s-%s.png", lang, paper, name)))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, h.tt.Image()); err != nil {
			t.Fatal(err)
		}
	}
	h.app.openTab(TabPeers)
	h.until("peers", func() bool { return h.app.S.Settings != nil && h.app.S.Bridge != nil })
	h.tt.SetSize(1180, 1400)
	settle()
	label := ""
	if b := h.app.S.Bridge; b != nil && b.Space != nil {
		label = b.Space.Label
	}
	if label == "" {
		t.Fatalf("no place in the frame: %#v", h.app.S.Bridge)
	}
	// Once every step is done the setup folds behind 每一步; bring the pane's foot into view,
	// open it, and check the words are drawn.
	line := L.T("memsetup.space.found", label)
	h.tt.Wheel(590, 700, 0, 1400)
	settle()
	if _, ok := h.tt.Find(line); !ok {
		if err := h.tt.Click(L.T("memsetup.steps")); err != nil {
			t.Logf("steps click: %v", err)
		}
		settle()
	}
	if _, ok := h.tt.Find(line); !ok {
		h.tt.Wheel(590, 700, 0, 1400)
		settle()
		_ = h.tt.Click(L.T("memsetup.steps"))
		settle()
	}
	if _, ok := h.tt.Find(line); !ok {
		t.Fatalf("the one line is not drawn: %q", h.tt.Texts())
	}
	for i := 0; i < 6; i++ {
		r, ok := h.tt.Find(line)
		if ok && r.Y > ChromeH && r.Y+r.H < 1400 {
			break
		}
		h.tt.Wheel(590, 700, 0, 700)
		settle()
	}
	shot("done")
	// 换个地方 reveals the other places, and only then.
	if err := h.tt.Click(L.T("memsetup.space.change")); err != nil {
		t.Fatalf("no 换个地方: %v", err)
	}
	settle()
	for i := 0; i < 6; i++ {
		r, ok := h.tt.Find(line)
		if ok && r.Y > ChromeH && r.Y+r.H < 1400 {
			break
		}
		h.tt.Wheel(590, 700, 0, 700)
		settle()
	}
	shot("list")
}
