package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING: 说一声就改. The same rules as apps/web/test/set-said.test.tsx: a setting said in the
// chat leaves one quiet line under the reply while the person hasn't spoken since; 撤销 sends
// setting_undo; a taken-back line says so alone; the look is this Mac's own tap; a chat app opens
// its row in Settings. Pictures, zh and en, light and dark:
//
//	DUCTER_SETSAID_SHOTS=/path/to/.shots/setting-by-talk/mac go test ./internal/views -run SetSaid

func setSaidConversation(t *testing.T, lang i18n.Lang) (*App, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Status = client.Connected
	pick := func(z, e string) string {
		if lang == i18n.ZH {
			return z
		}
		return e
	}
	f := settingsFrame()
	f.Settings.Quiet = &protocol.QuietHours{Start: "23:00", End: "08:00", TZ: "Asia/Shanghai"}
	app.Receive(f)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		d329Ev(1, "user", protocol.KindUserMsg, protocol.UserMsg{Text: pick("晚上 11 点到早上 8 点别吵我", "Don't ping me between 11pm and 8am.")}),
		d329Ev(2, "partner", protocol.KindSettingSaid, protocol.SettingSaid{ID: "quiet", Did: "set", ReplyTo: 1}),
		d329Ev(3, "partner", protocol.KindAIMsg, protocol.AIMsg{Text: pick("好，晚上 11 点到早上 8 点我不吵你，醒来一起告诉你。", "Got it: quiet from 11pm to 8am, and I'll tell you everything after."), ReplyTo: 1}),
		d329Ev(4, "user", protocol.KindUserMsg, protocol.UserMsg{Text: pick("换成深色吧，顺便把 Telegram 连上", "Switch to dark, and connect my Telegram too.")}),
		d329Ev(5, "partner", protocol.KindSettingSaid, protocol.SettingSaid{ID: "theme", Did: "device", To: "dark", ReplyTo: 4}),
		d329Ev(6, "partner", protocol.KindSettingSaid, protocol.SettingSaid{ID: "telegram", Did: "where", ReplyTo: 4}),
		d329Ev(7, "partner", protocol.KindAIMsg, protocol.AIMsg{Text: pick("深色每台设备各自设，点下面那行就换。Telegram 要用你自己的机器人密钥，得你在设置里连。", "Each device keeps its own look: tap the line below to switch this one. Telegram needs your own bot key, so that one's yours in Settings."), ReplyTo: 4}),
	}})
	return app, sent
}

func setSaidShot(t *testing.T, tt *ui.Tester, name string, dark bool, lang i18n.Lang) {
	t.Helper()
	dir := os.Getenv("DUCTER_SETSAID_SHOTS")
	if dir == "" {
		return
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	theme := map[bool]string{false: "light", true: "dark"}[dark]
	f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%s-%s-%s.png", name, theme, lang)))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, tt.Image()); err != nil {
		t.Fatal(err)
	}
}

func TestSetSaidLines(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			L := i18n.New(lang)
			app, sent := setSaidConversation(t, lang)
			// The first reply's line is no longer fresh (the person spoke at 4): only the second's show.
			tt := d329Tester(app, 1150, 760, dark)
			title := L.T("partner.quiet")
			if hasText(tt, L.T("setsaid.set", title)) {
				t.Fatalf("%s: a line after the person spoke: %q", lang, tt.Texts())
			}
			for _, w := range []string{L.T("setsaid.device", L.T("settings.look.mode")), L.T("setsaid.device.go.dark"), L.T("setsaid.where", "Telegram"), L.T("setsaid.where.go")} {
				if !hasText(tt, w) {
					t.Fatalf("%s: no %q in %q", lang, w, tt.Texts())
				}
			}
			setSaidShot(t, tt, "device-where", dark, lang)

			// Fresh: the person's last words are the quiet-hours ask.
			app, sent = setSaidConversation(t, lang)
			app.S.LastUserSeq = 1
			app.S.SetLines = app.S.SetLines[:1]
			tt = d329Tester(app, 1150, 760, dark)
			for _, w := range []string{L.T("setsaid.set", title), L.T("setfind.range", "23:00", "08:00"), L.T("setsaid.undo")} {
				if !hasText(tt, w) {
					t.Fatalf("%s: no %q in %q", lang, w, tt.Texts())
				}
			}
			setSaidShot(t, tt, "set", dark, lang)
			if err := tt.Click(L.T("setsaid.undo")); err != nil {
				t.Fatal(err)
			}
			if u, ok := lastSent[protocol.SettingUndo](*sent); !ok || u.T != "setting_undo" || u.Seq != 2 {
				t.Fatalf("%s: sent %#v", lang, *sent)
			}
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{d329Ev(8, "user", protocol.KindSettingSaid, protocol.SettingSaid{ID: "quiet", Did: "undone", Of: 2, ReplyTo: 1})}})
			tt.Frame()
			if !hasText(tt, L.T("setsaid.undone", title)) || hasText(tt, L.T("setsaid.undo")) {
				t.Fatalf("%s: undone: %q", lang, tt.Texts())
			}
			setSaidShot(t, tt, "undone", dark, lang)
		}
	}
}
