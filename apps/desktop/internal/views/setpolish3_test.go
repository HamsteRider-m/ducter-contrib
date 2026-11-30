package views

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// The five Settings leftovers of the 2026-11-28 pass (D675's findings 10–14), as the web's
// settings-setpolish3.test.ts.
func TestKeepCountsMeasureWord(t *testing.T) {
	for _, s := range []string{"有 2 个密钥", "12 个任务", "用了 3 张卡", "第 2 轮"} {
		if !strings.Contains(keepClauses(s), "\u00a0") {
			t.Fatalf("%q kept no count: %q", s, keepClauses(s))
		}
	}
	if !strings.Contains(keepClauses("有 2 个密钥"), "2\u00a0个") {
		t.Fatalf("2 个 broke apart: %q", keepClauses("有 2 个密钥"))
	}
}

func TestFeishuAndLarkHaveTheirMark(t *testing.T) {
	if got := brandOf("feishu"); got != "feishu" {
		t.Fatalf("feishu brand: %q", got)
	}
	if got := brandOf("lark"); got != "feishu" {
		t.Fatalf("lark brand: %q", got)
	}
	if theme.Brand("feishu") == nil {
		t.Fatal("the Feishu / Lark mark does not parse")
	}
}

// D687 (research/252): the two new apps have their own traced marks, on Chat apps and Accounts.
func TestDingTalkAndWeComHaveTheirMarks(t *testing.T) {
	if got := brandOf("dingtalk"); got != "dingtalk" {
		t.Fatalf("dingtalk brand: %q", got)
	}
	if got := brandOf("wecom_bot"); got != "wecom" {
		t.Fatalf("wecom brand: %q", got)
	}
	if theme.Brand("dingtalk") == nil {
		t.Fatal("the DingTalk mark does not parse")
	}
	if theme.Brand("wecom") == nil {
		t.Fatal("the WeCom mark does not parse")
	}
}

func setPolish3Tester(t *testing.T, lang i18n.Lang, w int, seed func(t *testing.T, app *App), tab string) (*App, *ui.Tester) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Receive(settingsFrame())
	seed(t, app)
	app.openTab(tab)
	tt := ui.NewTesterWith(app.View, w, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	for i := 0; i < 6; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	return app, tt
}

func TestMemoryEmptyStateIsCalm(t *testing.T) {
	// Batch D: a connected Mem says "nothing yet" once, in the pane's head; the empty card is for
	// a Mem that isn't connected, and it keeps the partner's calm figure.
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			app, tt := setPolish3Tester(t, lg, w, seedMemoryNotConnected, TabMemory)
			if !hasText(tt, app.L.T("mem.about.empty")) {
				t.Fatalf("%s %d: no empty state", lg, w)
			}
			if !hasText(tt, app.L.T("face.idle", app.personaName())) {
				t.Fatalf("%s %d: the empty state has no calm figure", lg, w)
			}
			// Connected and empty: no third "nothing" under the head's one.
			app2, tt2 := setPolish3Tester(t, lg, w, seedMemory, TabMemory)
			if hasText(tt2, app2.L.T("mem.about.empty")) {
				t.Fatalf("%s %d: a connected Mem still draws the empty card", lg, w)
			}
		}
	}
}

func TestSourceNameStaysOneLine(t *testing.T) {
	name := "个人知识库（工作、生活和读书笔记）"
	for _, w := range []int{1000, 1400} {
		app, _ := iaApp(t, i18n.ZH)
		app.Receive(settingsFrame())
		app.S.Sources = &protocol.SourcesView{Sources: []protocol.SourceView{{ID: "v1", Kind: "obsidian", Name: name, State: "ok", WhenNew: "tell", WhenDone: "tick", Open: 3, CheckedAt: "2026-11-29T03:50:00Z"}}}
		app.openTab(TabTodos)
		tt := ui.NewTesterWith(app.View, w, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		for i := 0; i < 6; i++ {
			tt.Frame()
			tt.Advance(200 * time.Millisecond)
		}
		if !hasText(tt, name) {
			t.Fatalf("%d: the vault name is not drawn", w)
		}
		if !hasText(tt, app.L.T("todos.obsidian.all")) {
			t.Fatalf("%d: the source row lost its line", w)
		}
	}
	// The shared row control keeps the name one element on one line, its whole in the tooltip.
	src, err := os.ReadFile("settings_rows.go")
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"SingleLine().Tooltip(name)", "SingleLine().Tooltip(title)"} {
		if !strings.Contains(string(src), want) {
			t.Fatalf("the one-line source row lost %q", want)
		}
	}
}
