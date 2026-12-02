package views

// Settings Batch B (D759): 伙伴 / Partner in three tiers at 1180, zh and en, light and
// dark — a fresh home with no agent (更多 hidden: none of the agent-only rows) and the author's
// heavy home (several partners and agents), with 更多 open so the OpenRow pattern shows in place.
//
//	DUCTER_PORT=7981 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_PARTNERS=1 DEMO_NEEDS=1 DEMO_USAGE=1 bun apps/web/demo-settings-real.ts
//	DUCTER_PORT=7991 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_STAGE=nobrain bun apps/web/demo-first.ts
//	DUCTER_PARTNER_URL=ws://127.0.0.1:7981/ws DUCTER_PARTNER_FRESH_URL=ws://127.0.0.1:7991/ws \
//	  DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<repo>/.shots/settings-partner \
//	  go test ./internal/views -run TestSettingsPartnerShots

import (
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

func TestSettingsPartnerShots(t *testing.T) {
	url, freshURL := os.Getenv("DUCTER_PARTNER_URL"), os.Getenv("DUCTER_PARTNER_FRESH_URL")
	if url == "" || freshURL == "" {
		t.Skip("DUCTER_PARTNER_URL / DUCTER_PARTNER_FRESH_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	settle := func(h *liveHarness) {
		for i := 0; i < 8; i++ {
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	shoot := func(u, name string) *liveHarness {
		h := newLive(t, u, lang)
		h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
		h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		// The settings frame arrives only once the pane asks for it.
		h.app.openTab(TabPartner)
		h.wait = 40 * time.Second // a fresh home's first words come before the settings frame
		h.until("settings", func() bool { return h.app.S.Settings != nil })
		h.tt.SetSize(1180, 1800)
		settle(h)
		d302Both(t, h.app, h.tt, func() { settle(h) }, name, lang)
		return h
	}
	// The author's heavy home: several partners and agents, the cards collapsed to their lines.
	shoot(url, "partner-heavy-1180")
	// A fresh home with no agent: no 更多, the blocker card and the add group.
	shoot(freshURL, "partner-fresh-1180")
	// 更多 open: one OpenRow each, opening in place (the rules and the trust lists).
	h := newLive(t, url, lang)
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.app.openTab(TabPartner)
	h.wait = 40 * time.Second
	h.until("settings", func() bool { return h.app.S.Settings != nil })
	if h.app.open == nil {
		h.app.open = map[string]bool{}
	}
	h.app.open["more:rules"] = true
	h.app.open["more:trust"] = true
	h.tt.SetSize(1180, 2800)
	settle(h)
	d302Both(t, h.app, h.tt, func() { settle(h) }, "partner-more-1180", lang)
}
