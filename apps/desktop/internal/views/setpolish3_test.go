package views

import (
	"math"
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

// ---- Batch E: the craft list (2026-12-01 Settings review, ranks 6, 9, 10) ----

// Plugins draws the Look pane's own conversation in each look's tokens; the look in use wears the
// shared accent ring and the one word 正在用, never the done green and a second check.
func TestPluginsLookPreviewIsTheConversation(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.Receive(protocol.ServerFrame{T: "themes", Themes: &protocol.ThemesFrame{
				Active: "moss",
				Themes: []protocol.ThemeRow{{ID: "moss", Name: protocol.ThemeName{En: "Moss", Zh: "苔"}, Version: "0.1.0", Consented: true, Active: true, Official: true, RepoID: "official"}},
			}})
		}, TabPlugins)
		if !hasText(tt, app.L.T("settings.preview.user")) || !hasText(tt, app.L.T("settings.preview.reply")) || !hasText(tt, app.L.T("settings.preview.noted")) {
			t.Fatalf("%s: a look's card is not the whole conversation: %q", lg, tt.Texts())
		}
		if n := countText(tt, app.L.T("plugins.on")); n != 1 {
			t.Fatalf("%s: %q said %d times, want the chosen card once", lg, app.L.T("plugins.on"), n)
		}
	}
	src, err := os.ReadFile("components.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(src), "Border(2, t.Accent)") {
		t.Error("the chosen look's ring is not the shared accent")
	}
	market, err := os.ReadFile("plugins_market.go")
	if err != nil {
		t.Fatal(err)
	}
	// The miniature centres the partner's own clay stone, not a generic dot face.
	if !strings.Contains(string(market), `a.stone(c, "preview"`) {
		t.Error("a look's preview does not draw the partner's stone")
	}
	if strings.Contains(string(market), "clayDot(") {
		t.Error("a look's preview still draws a generic dot face")
	}
	if strings.Contains(string(src), "func (a *App) plugOn") && strings.Contains(string(src), "drawCheck(t.Done.Ink)") {
		// The done check belongs to the app, not to this one word; plugOn must not draw it.
		start := strings.Index(string(src), "func (a *App) plugOn")
		if end := strings.Index(string(src)[start:], "\n}\n"); end > 0 && strings.Contains(string(src)[start:start+end], "drawCheck") {
			t.Error("正在用 still draws the done check beside its ring")
		}
	}
}

// Batch E, the lead's review: one left edge in each look's card. The title, its one line, 正在用 and
// the 预览 / 安装 row all start on the card's text column; a text button keeps its hit area while its
// words line up with the title.
func TestLookCardOneLeftEdge(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1180, 1400} {
			app, tt := setPolish3Tester(t, lg, w, func(t *testing.T, app *App) {
				app.Receive(protocol.ServerFrame{T: "themes", Themes: &protocol.ThemesFrame{
					Active: "moss",
					Themes: []protocol.ThemeRow{{ID: "moss", Name: protocol.ThemeName{En: "Moss", Zh: "苔"}, Version: "0.1.0", Consented: true, Active: true, Official: true, RepoID: "official"}},
				}})
				app.Receive(protocol.ServerFrame{T: "imports", Imports: &protocol.ImportsFrame{
					Looks: []protocol.ImportAvailableLook{{ID: "dusk", Name: protocol.ThemeName{En: "Dusk", Zh: "暮"}, Version: "0.1.0", Source: "official", Reviewed: true}},
				}})
			}, TabPlugins)
			// The title is the card's text node, not its group label (which starts at the card's edge).
			txt := func(role ui.Role, name string) ui.Rect {
				t.Helper()
				a, ok := tt.AccessByRole(role, name)
				if !ok {
					t.Fatalf("%s %d: no %q: %q", lg, w, name, tt.Texts())
				}
				return a.Bounds
			}
			// Pebble: its title and its one line.
			pebble := txt(ui.RoleText, "Pebble")
			char := txt(ui.RoleText, app.lookCharWords(nil))
			if d := math.Abs(float64(char.X - pebble.X)); d > 1 {
				t.Fatalf("%s %d: the line starts at %.1f, the title at %.1f (%.1f off)", lg, w, char.X, pebble.X, float64(char.X-pebble.X))
			}
			// An offered look: its title and the 预览 words (a text button's words on the title's x).
			dusk := txt(ui.RoleText, app.pick(protocol.ThemeName{En: "Dusk", Zh: "暮"}))
			preview, ok := tt.Find(app.L.T("plugins.try"))
			if !ok {
				t.Fatalf("%s %d: no 预览: %q", lg, w, tt.Texts())
			}
			if d := math.Abs(float64(preview.X - dusk.X)); d > 1 {
				t.Fatalf("%s %d: 预览 starts at %.1f, the title at %.1f (%.1f off)", lg, w, preview.X, dusk.X, float64(preview.X-dusk.X))
			}
			// The look in use: its title and 正在用.
			moss := txt(ui.RoleText, app.pick(protocol.ThemeName{En: "Moss", Zh: "苔"}))
			on, ok := tt.Find(app.L.T("plugins.on"))
			if !ok {
				t.Fatalf("%s %d: no 正在用: %q", lg, w, tt.Texts())
			}
			if d := math.Abs(float64(on.X - moss.X)); d > 1 {
				t.Fatalf("%s %d: 正在用 starts at %.1f, the title at %.1f (%.1f off)", lg, w, on.X, moss.X, float64(on.X-moss.X))
			}
		}
	}
}

// Import lists the importers itself, with 安装 where it would bring something; an app not on this
// computer is one quiet row saying where to find it, with no install.
func TestImportListsAvailableImporters(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.Receive(protocol.ServerFrame{T: "imports", Imports: &protocol.ImportsFrame{Available: []protocol.ImportAvailable{
				{ID: "lody", App: "Lody", Name: "Lody", Version: "1.2.0", Source: "official", Reviewed: true, Detected: true},
				{ID: "acme-notes", App: "Acme Notes", Name: "Acme Notes", Version: "0.9.0", Source: "official", Reviewed: true, Detected: false},
			}}})
		}, TabImport)
		if !hasText(tt, "Lody") || !hasText(tt, "Acme Notes") {
			t.Fatalf("%s: Import does not list its importers: %q", lg, tt.Texts())
		}
		if !hasText(tt, app.L.T("plugins.install")) {
			t.Fatalf("%s: no 安装 on a detected importer: %q", lg, tt.Texts())
		}
		if !hasText(tt, app.L.T("imports.avail.away")) {
			t.Fatalf("%s: an app not here has no quiet where-line: %q", lg, tt.Texts())
		}
		installs := 0
		for _, e := range tt.AccessAll() {
			if e.Role == ui.RoleButton && strings.Contains(e.Name, app.L.T("plugins.install")) {
				installs++
			}
		}
		if installs != 1 {
			t.Fatalf("%s: %d install buttons, want only the app that is here", lg, installs)
		}
	}
}

// A resting chat row is four words: where to find the partner. The privacy sentence waits in the
// setup's first step, where the person is deciding.
func TestChatsRestingRowsShort(t *testing.T) {
	want := map[i18n.Lang]map[string]string{
		i18n.ZH: {"dingtalk": "在钉钉里找我", "wecom": "在企业微信里找我", "telegram": "在 Telegram 里找我"},
		i18n.EN: {"dingtalk": "Find me in DingTalk", "wecom": "Find me in WeCom", "telegram": "Find me in Telegram"},
	}
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, seedRestingChats, TabChats)
		for kind, words := range want[lg] {
			if got := app.chatWhere(protocol.ChannelView{Kind: kind}); got != words {
				t.Fatalf("%s %s: %q, want %q", lg, kind, got, words)
			}
		}
		for _, k := range []string{"chats.sl.who", "chats.fs.who", "chats.dt.who", "chats.wc.who"} {
			if hasText(tt, app.L.T(k)) {
				t.Fatalf("%s: the resting rows still carry the privacy sentence %q: %q", lg, app.L.T(k), tt.Texts())
			}
		}
		if !hasText(tt, app.chatWhere(protocol.ChannelView{Kind: "dingtalk"})) {
			t.Fatalf("%s: no short DingTalk row: %q", lg, tt.Texts())
		}
	}
}

// Accounts group by service: the account is the row's title and the service is its mark, so two
// Gmail addresses never read Gmail twice.
func TestAccountsGroupedByService(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.Receive(protocol.ServerFrame{T: "connections", Connections: []protocol.ConnectionView{{
				ID: "c1", Name: "oo", Source: "oo", Via: "oo", State: "ok",
				Apps: []protocol.OoApp{{Service: "gmail", Title: "Gmail", Accounts: []string{"weyl@example.com", "work@example.com"}}},
			}}})
		}, TabAccounts)
		for _, addr := range []string{"weyl@example.com", "work@example.com"} {
			if !hasText(tt, addr) {
				t.Fatalf("%s: no row titled %q: %q", lg, addr, tt.Texts())
			}
		}
		if app.accountTitle(protocol.AppWatch{Service: "gmail", Title: "Gmail", Account: "weyl@example.com"}, "Gmail") != "weyl@example.com" {
			t.Fatalf("%s: the account is not the title", lg)
		}
		if n := exactText(tt, "Gmail"); n > 1 {
			t.Fatalf("%s: Gmail titled %d rows; the service is the mark, once: %q", lg, n, tt.Texts())
		}
	}
}

// The password mask and the always-已存 column are out; a use history with nothing is the group's
// note under its title, not a card with an empty tile.
func TestAutofillMaskAndStoredOut(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		_, tt := setPolish3Tester(t, lg, 1180, seedAutofill, TabAutofill)
		if hasText(tt, "••••••") {
			t.Fatalf("%s: the sign-in mask is still drawn: %q", lg, tt.Texts())
		}
		src, err := os.ReadFile("keys.go")
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(src), "firstNonEmpty(x.Hint") {
			t.Fatalf("%s: the never-varying 已存 column is still in the key row", lg)
		}
		app2, tt2 := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) { seedAutofill(t, app); app.S.Saved.Uses = nil }, TabAutofill)
		if !hasText(tt2, app2.L.T("af.uses.none")) {
			t.Fatalf("%s: an empty use history is not the group's note: %q", lg, tt2.Texts())
		}
		if n := exactText(tt2, app2.L.T("af.uses.none.title")); n != 0 {
			t.Fatalf("%s: the empty use history is still a card: %q", lg, tt2.Texts())
		}
	}
}

// The Mac's to-do source filters wait behind D720's OpenRow, its state the scope; the head says
// what is asked (a PR to review), never the open count that the card already says once.
func TestTodosScopeOpenRowAndHeadAsked(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.S.Sources = &protocol.SourcesView{Sources: []protocol.SourceView{{ID: "g1", Kind: "github", Name: "weyl", State: "ok", WhenNew: "tell", WhenDone: "ask", Open: 558, Review: 1, CheckedAt: "2026-11-29T03:50:00Z"}}}
		}, TabTodos)
		if !hasText(tt, app.L.T("todos.scope")) || !hasText(tt, app.L.T("todos.repos.all")) {
			t.Fatalf("%s: no scope row with its state: %q", lg, tt.Texts())
		}
		if hasText(tt, app.L.T("todos.repos")) {
			t.Fatalf("%s: the filter fields are open at rest: %q", lg, tt.Texts())
		}
		r, ok := tt.Find(app.L.T("todos.scope"))
		if !ok {
			t.Fatalf("%s: no scope row", lg)
		}
		tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
		tt.Frame()
		if !hasText(tt, app.L.T("todos.repos")) {
			t.Fatalf("%s: the scope row does not open the fields: %q", lg, tt.Texts())
		}
		head := app.paneSay(TabTodos, "")
		if strings.Contains(head, "558") {
			t.Fatalf("%s: the head repeats the card's open count: %q", lg, head)
		}
		if !strings.Contains(head, "PR") || strings.Contains(head, "1 个 PR") {
			t.Fatalf("%s: the head does not say what is asked: %q", lg, head)
		}
	}
}

// An unbuilt act is one quiet row: its clay, its title, and 即将推出 as the quiet second line. The
// lead's review: the Mac said 用你自己的号码打 twice; the title and the coming-soon line are one row.
func TestUnbuiltRowsQuiet(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.Receive(protocol.ServerFrame{T: "connections", Connections: []protocol.ConnectionView{{ID: "c1", Name: "oo", Source: "oo", Via: "oo", State: "ok"}}})
			app.S.OwnPhone = serverOwnView()
		}, TabAccounts)
		if n := countText(tt, app.L.T("own.title")); n != 1 {
			t.Fatalf("%s: %q said %d times, want the one row's title once", lg, app.L.T("own.title"), n)
		}
		if n := countText(tt, app.L.T("own.away.soon")); n != 1 {
			t.Fatalf("%s: %q said %d times, want it as the row's quiet second line once", lg, app.L.T("own.away.soon"), n)
		}
		if hasText(tt, app.L.T("own.away.soon.row")) {
			t.Fatalf("%s: the combined coming-soon row is still drawn: %q", lg, tt.Texts())
		}
		// The old tag row and the duplicate title are gone at the source.
		src, err := os.ReadFile("ownphone.go")
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(src), "own.away.soon.row") || strings.Contains(string(src), "own.away.how\"") {
			t.Fatalf("%s: the old coming-soon row is still drawn", lg)
		}
		if !strings.Contains(string(src), `a.L.T("own.away.soon")`) {
			t.Fatalf("%s: the coming-soon line is not the row's quiet second line", lg)
		}
		app2, tt2 := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {}, TabTodos)
		if hasText(tt2, app2.L.T("todos.jira.line")) {
			t.Fatalf("%s: Jira's coming-soon line is still at the foot: %q", lg, tt2.Texts())
		}
	}
}

// exactText counts a drawn text exactly (not a substring: a note may contain an empty state's words).
func exactText(tt *ui.Tester, s string) int {
	n := 0
	for _, got := range tt.Texts() {
		if asSaid(got) == asSaid(s) {
			n++
		}
	}
	return n
}

// Look's last row 更多外观 opens Plugins' shelf: choosing a look stays in Look (Batch E).
func TestLookOffersMoreLooks(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.Receive(protocol.ServerFrame{T: "themes", Themes: &protocol.ThemesFrame{Active: "pebble"}})
		}, TabLook)
		if !hasText(tt, app.L.T("settings.look.more")) {
			t.Fatalf("%s: no 更多外观 row: %q", lg, tt.Texts())
		}
		if err := tt.Click(app.L.T("settings.look.more")); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		if !hasText(tt, app.L.T("plugins.shelf.looks")) {
			t.Fatalf("%s: 更多外观 did not open Plugins' shelf: %q", lg, tt.Texts())
		}
	}
}
