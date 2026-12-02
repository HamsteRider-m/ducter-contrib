package views

import (
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// TestPartnerKit2Live (#374, D-PENDING): against a demo core with a figure
// folder installed for its home partner, the Mac gets the folder from the
// partners frame, fetches its frames from the home's own route and draws
// it; Settings › 伙伴 with that partner's row open, light and dark.
//
//	DEMO_FIGURE_DIR=<a figure folder> DUCTER_PORT=7971 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_PARTNERS=1 bun apps/web/demo.ts
//	DUCTER_KIT2_URL=ws://127.0.0.1:7971/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<repo>/.shots/partner-kit-2/after \
//	  go test ./internal/views -run PartnerKit2Live
func TestPartnerKit2Live(t *testing.T) {
	url := os.Getenv("DUCTER_KIT2_URL")
	if url == "" {
		t.Skip("DUCTER_KIT2_URL not set")
	}
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	h := newLive(t, url, lang)
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.until("the folder drawn", func() bool { return theme.IsCustomFigure("mochi") })
	id := ""
	for _, p := range h.app.S.Partners {
		if p.Figure == "mochi" {
			id = p.ID
		}
	}
	if id == "" {
		t.Fatalf("no partner wears the folder: %+v", h.app.S.Partners)
	}
	if w := h.app.wearOf(h.app.partnerByID(id)); theme.FigureOf(w) != "mochi" {
		t.Fatalf("wear %q", w)
	}
	h.app.openTab(TabPartner)
	h.until("settings", func() bool { return h.app.S.Settings != nil })
	h.app.partners.editing = id
	p := h.app.partnerByID(id)
	h.app.partners.editName, h.app.partners.editAbout = p.Name, p.About
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	settle := func() {
		for i := 0; i < 6; i++ {
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	h.tt.SetScale(2)
	for _, w := range []int{1000, 1400} {
		h.tt.SetSize(w, 1300)
		d302Both(t, h.app, h.tt, settle, "live-settings-"+itoa(int64(w)), lang)
	}
}
