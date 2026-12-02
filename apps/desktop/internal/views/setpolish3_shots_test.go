package views

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The five Settings leftovers of the 2026-11-28 pass (D675's findings 10–14), as the web's
// setpolish3 tests: a count with its measure word, Feishu / Lark's own mark, one update with no
// list marker, Memory's empty state calm, and a long vault name kept to one line.
//
//	DUCTER_SETPOLISH3_SHOTS=<.shots/setpolish3/{before,after}/mac> go test ./internal/views -run SetPolish3Shots -count=1
func TestSetPolish3Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_SETPOLISH3_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SETPOLISH3_SHOTS not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	panes := []struct {
		name, tab, findZH, findEN string
		seed                      func(t *testing.T, app *App)
		cropH                     float32
	}{
		{"autofill", TabAutofill, "我替你锁着", "I keep", seedAutofill, 220},
		{"chats", TabChats, "飞书", "Feishu", seedChats, 330},
		{"update", TabAbout, "有一项更新可以装。", "One update is ready.", seedDevices, 360},
		{"memory", TabMemory, "记得你", "I remember you", seedMemory, 220},
		{"todos", TabTodos, "个人知识库（工作、生活和读书笔记）", "个人知识库（工作、生活和读书笔记）", seedTodos, 280},
	}
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1000, 1400} {
				for _, p := range panes {
					p := p
					name := fmt.Sprintf("mac-%s-%d-%s-%s", p.name, w, lg, map[bool]string{true: "dark", false: "light"}[dark])
					t.Run(name, func(t *testing.T) {
						app, _ := iaApp(t, lg)
						app.Receive(settingsFrame())
						p.seed(t, app)
						app.openTab(p.tab)
						tt := ui.NewTesterWith(app.View, w, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
						tt.SetDark(dark)
						tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
						for i := 0; i < 6; i++ {
							tt.Frame()
							tt.Advance(200 * time.Millisecond)
						}
						img := tt.Image()
						writePNG(t, filepath.Join(dir, name+".png"), img)
						find := p.findZH
						if lg == i18n.EN {
							find = p.findEN
						}
						if r, ok := findText(tt, find); ok {
							cropAround(t, img, w, 1400, 0, r.Y-24, float32(min(w, 760)), p.cropH, filepath.Join(dir, name+"-crop.png"))
						} else {
							t.Logf("no %q to crop at %d %s", find, w, lg)
						}
					})
				}
			}
		}
	}
}

// findText finds a drawn label by its words as said, whatever joiners keepClauses put in them.
func findText(tt *ui.Tester, s string) (ui.Rect, bool) {
	want := asSaid(s)
	for _, got := range tt.Texts() {
		if strings.Contains(asSaid(got), want) {
			return tt.Find(got)
		}
	}
	return ui.Rect{}, false
}

func seedAutofill(t *testing.T, app *App) {
	t.Helper()
	keys := []protocol.KeyView{{ID: "k1", Kind: "key", Name: "DigitalOcean 部署用的令牌", Env: "DO_TOKEN"}, {ID: "k2", Kind: "key", Name: "Cloudflare 的 API 令牌（ducter.ai）", Env: "CLOUDFLARE_API_TOKEN"}}
	app.S.Saved = &protocol.ServerFrame{T: "saved", SavedItems: []protocol.SavedView{
		{ID: "s1", Kind: "signin", Label: "United MileagePlus", Username: "weyl.gu@gmail.com"},
		{ID: "s2", Kind: "signin", Label: "booking.com", Username: "weyl.gu@gmail.com"},
		{ID: "s3", Kind: "signin", Label: "铁路 12306", Username: "weyl-gu-2024"},
		{ID: "c1", Kind: "card", Label: "招商银行信用卡", Last4: "0002", Exp: "08/29", Name: "Wey Gu"},
		{ID: "c2", Kind: "card", Label: "公司差旅卡", Last4: "0004", Exp: "03/28", Name: "Wey Gu"},
	}, SavedKeys: keys, SavedDetails: []protocol.DetailView{{Key: "name", Kept: true, Value: "Wey Gu"}, {Key: "email", Kept: true, Value: "weyl.gu@gmail.com"}, {Key: "phone", Kept: true, Value: "+86 138 0000 0000"}}}
}

func seedChats(t *testing.T, app *App) {
	t.Helper()
	at := "2026-11-20T08:00:00Z"
	app.S.Channels = &protocol.ServerFrame{T: "channels", Channels: []protocol.ChannelView{
		{Kind: "telegram", State: "linked", Bot: &protocol.ChannelBot{Name: "Wey's Ducter", Handle: "weys_ducter_bot"}, Linked: &protocol.ChannelLinked{Name: "Wey Gu", At: at}},
		{Kind: "feishu", State: "linked", Domain: "feishu", Bot: &protocol.ChannelBot{Name: "Ducter"}, Linked: &protocol.ChannelLinked{Name: "Wey Gu", At: at}},
	}}
}

func seedDevices(t *testing.T, app *App) {
	t.Helper()
	app.S.UpdateAll = &protocol.UpdateAllView{Offer: []protocol.UpdateAllItem{{Key: "local", Kind: "ducter", Device: "local", DeviceName: "Hetzner Server", From: "0.1.106", To: "0.1.107", State: "queued", At: "2026-11-29T04:00:00Z"}}}
}

func seedMemory(t *testing.T, app *App) {
	t.Helper()
	f := settingsFrame()
	f.Settings.Memory = true
	f.Mem = &protocol.MemView{State: "connected", Noted: nil}
	app.Receive(f)
	app.S.Bridge = &protocol.BridgeView{State: "ready", Identity: "ducter", Home: "Hetzner Server"}
}

// seedMemoryNotConnected is Batch D's empty Memory: Mem is on but not connected, so the empty
// card (with the partner's calm figure) is what the page says.
func seedMemoryNotConnected(t *testing.T, app *App) {
	t.Helper()
	f := settingsFrame()
	f.Settings.Memory = true
	f.Mem = &protocol.MemView{State: "missing", Noted: nil}
	app.Receive(f)
	app.S.Bridge = &protocol.BridgeView{State: "ready", Identity: "ducter", Home: "Hetzner Server"}
}

func seedTodos(t *testing.T, app *App) {
	t.Helper()
	app.S.Sources = &protocol.SourcesView{Sources: []protocol.SourceView{{
		ID: "v1", Kind: "obsidian", Name: "个人知识库（工作、生活和读书笔记）", State: "ok", WhenNew: "tell", WhenDone: "tick", Open: 3, CheckedAt: "2026-11-29T03:50:00Z",
	}}}
}
