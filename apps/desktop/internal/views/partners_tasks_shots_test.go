package views

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (#361): a task default per partner. Settings › 伙伴 with four
// partners, 小玛's tasks on Antigravity: the resting rows (unchanged), 小玛's
// 改一下 with 任务交给 under 想事情用, and 做事的 opened with the agent row's
// line, at 1000, 1150 and 1400, light and dark, against the demo core:
//
//	DUCTER_PORT=7861 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-partner-tasks.ts
//	DUCTER_TASKS_URL=ws://127.0.0.1:7861/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<repo>/.shots/partner-task-default \
//	  go test ./internal/views -run PartnerTaskDefault
func TestPartnerTaskDefaultShots(t *testing.T) {
	url := os.Getenv("DUCTER_TASKS_URL")
	if url == "" {
		t.Skip("DUCTER_TASKS_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	h := newLive(t, url, lang)
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	settle := func() {
		for i := 0; i < 8; i++ {
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	h.until("partners", func() bool { return len(h.app.S.Partners) == 4 })
	h.app.openTab(TabPartner)
	h.until("settings", func() bool { return h.app.S.Settings != nil && len(h.app.taskAgents()) > 1 })
	var ma protocol.PartnerInfo
	for _, p := range h.app.S.Partners {
		if p.TaskAgent == "antigravity" {
			ma = p
		}
	}
	if ma.ID == "" {
		t.Fatal("no partner with its own task default")
	}
	for _, w := range []int{1000, 1150, 1400} {
		h.tt.SetSize(w, 2300)
		h.app.partners.editing = ""
		d302Both(t, h.app, h.tt, settle, "partner-tasks-"+itoa(int64(w)), lang)
		h.app.partners.editing, h.app.partners.editName, h.app.partners.editAbout = ma.ID, ma.Name, ma.About
		d302Both(t, h.app, h.tt, settle, "partner-tasks-change-"+itoa(int64(w)), lang)
		h.app.partners.editing = ""
	}
	// The 任务交给 pop-up open: the same as New tasks start, then each agent.
	h.tt.SetSize(1150, 2300)
	h.app.partners.editing, h.app.partners.editName, h.app.partners.editAbout = ma.ID, ma.Name, ma.About
	title := h.app.L.T("partners.tasks.title")
	for _, mode := range []string{"light", "dark"} {
		h.app.Local.SetAppearance(mode)
		settle()
		if err := h.tt.Click(spoken(h.app.L, title, "Antigravity")); err != nil {
			t.Fatal(err)
		}
		settle()
		d302Write(t, h.tt, "mac-partner-tasks-pick-1150-"+mode+"-"+string(lang))
		h.tt.CloseMenu()
	}
	h.app.partners.editing = ""
	h.app.Local.SetAppearance("system")
}

// The pick is drawn only for another partner with a choice, from the shared pill.
func TestPartnerTaskDefaultPickSource(t *testing.T) {
	src, err := os.ReadFile("partners_thinks.go")
	if err != nil {
		t.Fatal(err)
	}
	s := string(src)
	body := s[strings.Index(s, "func (a *App) tasksPick"):]
	body = body[:strings.Index(body, "\n}\n")]
	for _, want := range []string{"p.ID == protocol.DefaultPartner", "len(agents) < 2 && own == \"\"", "a.pickPill(", "protocol.SameBrain{}", "said.partner.tasks.direct"} {
		if !strings.Contains(body, want) {
			t.Errorf("tasksPick lacks %q", want)
		}
	}
	p, _ := os.ReadFile("partners.go")
	if !strings.Contains(string(p), "a.thinksPick(c, p)\n\t\t\t\t\t\t\ta.tasksPick(c, p)") {
		t.Error("任务交给 sits right under 想事情用 in 改一下")
	}
}
