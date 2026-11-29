package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/imessage"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D283: Settings › 聊天软件 / Chat apps pictured in each state, Telegram,
// Slack, Feishu / Lark (D622) and iMessage, for review:
//
//	DUCTER_CHATS_SHOTS=1 DUCTER_SHOTS_DIR=../../../../.shots/d283/after go test ./internal/views -run ChatsShots
//
// and against a demo core (the states it really has):
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7831/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=… go test ./internal/views -run ChatsLiveShots
func TestChatsShots(t *testing.T) {
	if os.Getenv("DUCTER_CHATS_SHOTS") == "" {
		t.Skip("DUCTER_CHATS_SHOTS not set")
	}
	dir := shotsDir(t)
	at := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	manifest := "{\n  \"display_information\": { \"name\": \"小鸭\" },\n  \"features\": { \"bot_user\": { \"display_name\": \"小鸭\" } },\n  \"settings\": { \"socket_mode_enabled\": true }\n}"
	states := map[string][]protocol.ChannelView{
		"empty": {{Kind: "telegram", State: "off"}, {Kind: "slack", State: "off"}, {Kind: "feishu", State: "off"}, {Kind: "dingtalk", State: "off"}, {Kind: "wecom", State: "off"}, {Kind: "wechat", State: "off"}},
		"setup": {{Kind: "telegram", State: "off"}, {Kind: "slack", State: "off"}, {Kind: "feishu", State: "off"}, {Kind: "dingtalk", State: "off"}, {Kind: "wecom", State: "off"}, {Kind: "wechat", State: "off"}},
		"linked": {
			{Kind: "telegram", State: "linked", Bot: &protocol.ChannelBot{Name: "小鸭", Handle: "xiaoya_bot"}, Linked: &protocol.ChannelLinked{Name: "Wey", At: at}},
			{Kind: "slack", State: "unlinked", Bot: &protocol.ChannelBot{Name: "小鸭", Team: "Nowledge"}},
			{Kind: "feishu", State: "unlinked", Domain: "feishu", Bot: &protocol.ChannelBot{Name: "小鸭"}},
			// D687 (research/252): DingTalk and WeCom, one linked, one waiting for its code.
			{Kind: "dingtalk", State: "linked", Bot: &protocol.ChannelBot{Name: ""}, Linked: &protocol.ChannelLinked{Name: "小鸭", At: at}},
			{Kind: "wecom", State: "linked", Bot: &protocol.ChannelBot{Name: ""}, Linked: &protocol.ChannelLinked{Name: "", At: at}},
			{Kind: "wechat", State: "off"},
		},
		"bad": {
			{Kind: "telegram", State: "cant_connect", Reason: "token"},
			{Kind: "slack", State: "cant_connect", Reason: "network", Bot: &protocol.ChannelBot{Name: "小鸭", Team: "Nowledge"}},
			{Kind: "feishu", State: "cant_connect", Reason: "setup", Domain: "feishu"},
			{Kind: "dingtalk", State: "cant_connect", Reason: "setup"},
			{Kind: "wecom", State: "cant_connect", Reason: "conflict"},
			{Kind: "wechat", State: "off"},
		},
	}
	ims := map[string]imessage.Status{
		"empty":  {State: imessage.StateOff, Automation: true, Disk: true},
		"setup":  {State: imessage.StateOff, Automation: true, Disk: true},
		"linked": {State: imessage.StateOn, Mode: imessage.ModePartner, Handle: "+86 138 0000 0000", Automation: true, Disk: true},
		"bad":    {State: imessage.StateNeedsDisk, Mode: imessage.ModePartner, Automation: false, Disk: false},
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, name := range []string{"empty", "setup", "linked", "bad"} {
			app, _ := iaApp(t, lang)
			app.Receive(settingsFrame())
			app.Backend = &fakeBackend{}
			app.IMessage = (&fakeIMessage{}).set(ims[name])
			app.Receive(protocol.ServerFrame{T: "channels", Channels: states[name], SlackManifest: manifest})
			if name == "setup" {
				app.chatsInit()
				app.chats.open["dingtalk"] = true
				app.chats.open["wecom"] = true
			}
			if name == "linked" {
				app.Receive(protocol.ServerFrame{T: "channel_result", ChannelKind: "slack", Op: "code", OK: true, Code: "K7QM-4XPA", ExpiresAt: time.Now().Add(10 * time.Minute).UTC().Format(time.RFC3339)})
				app.Receive(protocol.ServerFrame{T: "channel_result", ChannelKind: "feishu", Op: "code", OK: true, Code: "K7QM-4XPA", ExpiresAt: time.Now().Add(10 * time.Minute).UTC().Format(time.RFC3339), Link: "https://applink.feishu.cn/client/bot/open?appId=cli_fake"})
				app.Receive(protocol.ServerFrame{T: "channel_result", ChannelKind: "dingtalk", Op: "code", OK: true, Code: "K7QM-4XPA", ExpiresAt: time.Now().Add(10 * time.Minute).UTC().Format(time.RFC3339)})
				app.Receive(protocol.ServerFrame{T: "channel_result", ChannelKind: "wecom", Op: "code", OK: true, Code: "K7QM-4XPA", ExpiresAt: time.Now().Add(10 * time.Minute).UTC().Format(time.RFC3339)})
			}
			app.openTab(TabChats)
			for _, w := range []int{1000, 1280, 1400} {
				tt := ui.NewTesterWith(app.View, w, 2800, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				for i := 0; i < 4; i++ {
					tt.Frame()
				}
				save(t, dir, fmt.Sprintf("mac-chats-%s-%s-%d.png", name, lang, w), tt)
				// The two new rows as a crop, and at 2x: what the lead reviews.
				if crop, ok := cardsCrop(app, tt, w); ok {
					saveRect(t, dir, fmt.Sprintf("mac-cards-%s-%s-%d.png", name, lang, w), tt, crop)
					tt2 := ui.NewTesterWith(app.View, w, 2800, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt2.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt2.SetScale(2)
					for i := 0; i < 4; i++ {
						tt2.Frame()
					}
					if crop2, ok := cardsCrop(app, tt2, w); ok {
						// Find's rects are DIPs; a 2x frame's image is in device pixels.
						crop2 = ui.Rect{X: crop2.X * 2, Y: crop2.Y * 2, W: crop2.W * 2, H: crop2.H * 2}
						saveRect(t, dir, fmt.Sprintf("mac-cards-%s-%s-%d-2x.png", name, lang, w), tt2, crop2)
					}
				}
			}
		}
	}
}

// cardsCrop is the two new rows' region: from a little above DingTalk's name to the next card
// after WeCom, on the Settings pane's content column (rail 267; content at most 813 wide, D561).
func cardsCrop(app *App, tt *ui.Tester, w int) (ui.Rect, bool) {
	dt, ok := tt.Find(app.chatName("dingtalk"))
	if !ok {
		return ui.Rect{}, false
	}
	wc, ok := tt.Find(app.chatName("wecom"))
	if !ok {
		return ui.Rect{}, false
	}
	end := wc.Y + wc.H + 260
	for _, k := range []string{"telegram", "slack", "feishu", "dingtalk", "wecom", "wechat"} {
		if k == "dingtalk" || k == "wecom" {
			continue
		}
		if n, ok := tt.Find(app.chatName(k)); ok && n.Y > wc.Y && n.Y < end {
			end = n.Y
		}
	}
	content := w - 267 - 48
	if content > 813 {
		content = 813
	}
	left := 267 + 24 + float32(max(0, (w-267-48-content)/2))
	top := dt.Y - 24
	return ui.Rect{X: left, Y: top, W: float32(content), H: end - top - 8}, true
}

// saveRect writes a crop of the last frame.
func saveRect(t *testing.T, dir, name string, tt *ui.Tester, r ui.Rect) {
	t.Helper()
	img := tt.Image()
	b := img.Bounds()
	x0, y0 := max(b.Min.X, int(r.X)), max(b.Min.Y, int(r.Y))
	x1, y1 := min(b.Max.X, int(r.X+r.W)), min(b.Max.Y, int(r.Y+r.H))
	if x1 <= x0 || y1 <= y0 {
		t.Fatalf("%s: empty crop %v", name, r)
	}
	f, err := os.Create(filepath.Join(dir, name))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, img.SubImage(image.Rect(x0, y0, x1, y1))); err != nil {
		t.Fatal(err)
	}
}

func save(t *testing.T, dir, name string, tt *ui.Tester) {
	t.Helper()
	f, err := os.Create(filepath.Join(dir, name))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, tt.Image()); err != nil {
		t.Fatal(err)
	}
}

func TestChatsLiveShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir := shotsDir(t)
	h := newLive(t, url, lang)
	h.app.LocaleFixed = true
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.app.openTab(TabChats)
	h.until("the chat apps", func() bool { return h.app.S.Channels != nil })
	for _, sz := range [][2]int{{1280, 820}, {900, 1100}} {
		h.tt.SetSize(sz[0], sz[1])
		for i := 0; i < 8; i++ {
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
		save(t, dir, fmt.Sprintf("mac-chats-live-%d-%s.png", sz[0], lang), h.tt)
	}
}
