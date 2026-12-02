package views

import (
	"math"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// The Mac Settings polish of 2026-11-30 (setpolish-mac, D719): each pane says a thing once,
// keeps one left edge per card, and folds what isn't set up into one calm card.

func seedRestingChats(t *testing.T, app *App) {
	t.Helper()
	at := "2026-11-20T08:00:00Z"
	app.S.Channels = &protocol.ServerFrame{T: "channels", Channels: []protocol.ChannelView{
		{Kind: "telegram", State: "linked", Bot: &protocol.ChannelBot{Name: "Wey's Ducter", Handle: "weys_ducter_bot"}, Linked: &protocol.ChannelLinked{Name: "Wey Gu", At: at}},
		{Kind: "slack", State: "off"},
		{Kind: "feishu", State: "off", Domain: "feishu"},
		{Kind: "dingtalk", State: "off"},
		{Kind: "wecom", State: "off"},
	}}
}

// Chat apps never set up are rows of one card under 还能连上, never a card each that says 还没连上.
func TestChatsRestingAppsShareOneCard(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			app, tt := setPolish3Tester(t, lg, w, seedRestingChats, TabChats)
			// D719/D720: one heading on both clients, 还能连上 / You can also connect.
			if want := map[i18n.Lang]string{i18n.ZH: "还能连上", i18n.EN: "You can also connect"}[lg]; app.L.T("chats.more") != want || !hasText(tt, want) {
				t.Fatalf("%s %d: no %q group: %q", lg, w, want, tt.Texts())
			}
			// Batch E: a resting row is short — where to find the partner — and the privacy sentence
			// waits in the app's own setup, not under every resting name.
			for _, k := range []string{"chats.sl.who", "chats.fs.who", "chats.dt.who", "chats.wc.who"} {
				if hasText(tt, app.L.T(k)) {
					t.Fatalf("%s %d: the resting rows still carry the privacy sentence %q: %q", lg, w, app.L.T(k), tt.Texts())
				}
			}
			for _, kind := range []string{"slack", "feishu", "dingtalk", "wecom"} {
				if !hasText(tt, app.chatWhere(protocol.ChannelView{Kind: kind})) {
					t.Fatalf("%s %d: no short line for %s: %q", lg, w, kind, tt.Texts())
				}
			}
			if n := countText(tt, app.L.T("chats.state.off")); n != 0 {
				t.Fatalf("%s %d: %q said %d times; the group title says it once", lg, w, app.L.T("chats.state.off"), n)
			}
			// One row each: the same left edge as the linked app's name, the set-up button on each.
			var xs []float32
			for _, k := range []string{"Slack", app.L.T("chats.feishu"), "DingTalk", "WeCom"} {
				if lg == i18n.ZH && (k == "DingTalk" || k == "WeCom") {
					k = map[string]string{"DingTalk": "钉钉", "WeCom": "企业微信"}[k]
				}
				r, ok := tt.Find(k)
				if !ok {
					t.Fatalf("%s %d: no row for %q: %q", lg, w, k, tt.Texts())
				}
				xs = append(xs, r.X)
			}
			for _, x := range xs[1:] {
				if math.Abs(float64(x-xs[0])) > 1 {
					t.Fatalf("%s %d: the resting rows' names don't share one edge: %v", lg, w, xs)
				}
			}
		}
	}
}

// With no chat app in use yet, the group has no "also": 可以连上这些 / You can connect these.
func TestChatsRestingFirstHeading(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			seedRestingChats(t, app)
			app.S.Channels.Channels[0] = protocol.ChannelView{Kind: "telegram", State: "off"}
		}, TabChats)
		if want := map[i18n.Lang]string{i18n.ZH: "可以连上这些", i18n.EN: "You can connect these"}[lg]; !hasText(tt, want) || hasText(tt, app.L.T("chats.more")) {
			t.Fatalf("%s: want only %q: %q", lg, want, tt.Texts())
		}
		if !hasText(tt, app.chatWhere(protocol.ChannelView{Kind: "telegram"})) {
			t.Fatalf("%s: Telegram's row has no short line: %q", lg, tt.Texts())
		}
	}
}

// 密钥 / Keys: the switch row's words sit on the text column with the key rows' names, one left edge.
func TestAutofillKeysOneLeftEdge(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			app, tt := setPolish3Tester(t, lg, w, seedAutofill, TabAutofill)
			sw, ok := tt.Find(app.L.T("af.keys.ask"))
			if !ok {
				t.Fatalf("%s %d: no %q", lg, w, app.L.T("af.keys.ask"))
			}
			key, ok := findText(tt, "DO_TOKEN")
			if !ok {
				t.Fatalf("%s %d: no key row: %q", lg, w, tt.Texts())
			}
			if d := math.Abs(float64(sw.X - key.X)); d > 1 {
				t.Fatalf("%s %d: the switch's words at %.0f, the key names at %.0f", lg, w, sw.X, key.X)
			}
		}
	}
}

// 你的资料 / Your details: the group note says what is kept and what for; the row only adds what else.
func TestAutofillDetailsSaidOnce(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		_, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			seedAutofill(t, app)
			app.S.Saved.SavedDetails = append(app.S.Saved.SavedDetails, protocol.DetailView{Key: "address", Kept: true})
		}, TabAutofill)
		also := map[i18n.Lang]string{i18n.ZH: "只用来填", i18n.EN: "only to fill"}[lg]
		if n := countText(tt, also); n != 1 {
			t.Fatalf("%s: %q said %d times on the pane: %q", lg, also, n, tt.Texts())
		}
		// A card's line is its holder and its date, as zh says it (D697), never "Wey Gu's card".
		if lg == i18n.EN && hasText(tt, "'s card") {
			t.Fatalf("en: a card's line still says whose card: %q", tt.Texts())
		}
	}
}

// 通知 / Notifications: quiet hours on, the live preview says the hours and what happens after; the
// switch row doesn't say it again. Off, the row says what it would do.
func TestNotifyQuietSaidOnce(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.S.Settings.Quiet = &protocol.QuietHours{Start: "23:00", End: "08:00"}
		}, TabNotify)
		if !hasText(tt, app.L.T("notify.pv.quiet", "23:00", "08:00")) {
			t.Fatalf("%s: the preview doesn't say the hours: %q", lg, tt.Texts())
		}
		if hasText(tt, app.L.T("partner.quiet.note")) {
			t.Fatalf("%s: the quiet row repeats the preview's line", lg)
		}
		app2, tt2 := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {}, TabNotify)
		if !hasText(tt2, app2.L.T("partner.quiet.note")) {
			t.Fatalf("%s: quiet hours off, the row doesn't say what it does", lg)
		}
	}
}

// 导入 / Import with nothing brought in: the card says where things come from; the pane's note about
// how a reader reads waits until there is something read.
func TestImportEmptyHasNoReaderNote(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {
			app.S.Imports = &protocol.ImportsFrame{}
		}, TabImport)
		if hasText(tt, app.L.T("imports.where")) {
			t.Fatalf("%s: the empty Import pane explains a reader nobody has", lg)
		}
	}
}

// 关于 / About: the computers that don't update themselves are named plainly, no brackets, and en
// agrees with one computer.
func TestAutoUpdateOthersPlain(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lg)
		app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{AutoUpdate: true}})
		shown := []*protocol.DeviceView{
			{ID: "local", Name: "Hetzner Server", Update: &protocol.DeviceUpdate{How: "self"}},
			{ID: "w1", Name: "MacBook Air", Update: &protocol.DeviceUpdate{How: "manual"}},
		}
		got := app.nightNote(shown)
		if strings.ContainsAny(got, "「」") {
			t.Fatalf("%s: brackets round the names: %q", lg, got)
		}
		if lg == i18n.EN && !strings.Contains(got, "MacBook Air doesn't") {
			t.Fatalf("en: one computer, plural verb: %q", got)
		}
	}
}

// 和你的其他 agent 通信 / Agent messaging: another home receiving is a short title and its line, never
// one bold sentence across two lines.
func TestPeersElsewhereTitleIsShort(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1000, func(t *testing.T, app *App) {
			f := settingsFrame()
			f.Settings.Peers = &protocol.Peers{Reach: "own", Trusted: []string{}, Muted: []string{}}
			f.OwnAgents = []string{"claude-code", "codex"}
			f.Bridge = &protocol.BridgeView{State: "elsewhere", Identity: "ducter", Space: &protocol.BridgeSpace{ID: "6f1c0d2e-personal", Label: "Only me"}, Others: []protocol.BridgeOther{{Label: "ducter-on-hel-1a2b3c", Home: "hel"}}}
			app.Receive(f)
		}, TabPeers)
		title := app.L.T("peers.elsewhere.title", "hel")
		// D719/D720: one title on both clients, the web's words.
		if want := map[i18n.Lang]string{i18n.ZH: "我的消息在 hel 上收", i18n.EN: "My messages go to hel"}[lg]; title != want {
			t.Fatalf("%s: title %q, want %q", lg, title, want)
		}
		r, ok := tt.Find(title)
		if !ok {
			t.Fatalf("%s: no %q: %q", lg, title, tt.Texts())
		}
		if r.H > 30 {
			t.Fatalf("%s: the title wraps (%.0f tall)", lg, r.H)
		}
		if !hasText(tt, app.L.T("peers.elsewhere.line")) {
			t.Fatalf("%s: no line under it: %q", lg, tt.Texts())
		}
	}
}

// 记忆 / Memory: 我知道的关于你 is the partner speaking; its note never turns to the partner's name in
// the third person (D501: 我 is the partner).
func TestMemoryAboutNoteInOneVoice(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1180, func(t *testing.T, app *App) {}, TabMemory)
		if !hasText(tt, app.L.T("mem.about.title")) {
			t.Fatalf("%s: no %q: %q", lg, app.L.T("mem.about.title"), tt.Texts())
		}
		for _, s := range []string{"小鸭 从你说过的话", "What 小鸭 knows"} {
			if hasText(tt, s) {
				t.Fatalf("%s: the note speaks of the partner in the third person: %q", lg, s)
			}
		}
	}
}

// Batch C: the computers that can't be updated from here share one installer block under the
// versions group (never one per row), and the line block is a dark surface in dark mode, not the
// ink inverted to cream. D690: each row still says why and the one line to run.
func TestAboutOneInstallerBlockAndDarkCode(t *testing.T) {
	at := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	mac := func(id, name string) protocol.DeviceView {
		return protocol.DeviceView{ID: id, Name: name, Kind: "laptop", Platform: "darwin-arm64", State: protocol.DeviceAwake, Version: "0.0.93",
			Update: &protocol.DeviceUpdate{Current: "0.0.93", Latest: "0.0.94", Available: true, How: "app", CheckedAt: at}}
	}
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lg)
		app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{mac("m1", "MacBook Pro M3"), mac("m2", "MacBook Air")},
			UpdateAll: &protocol.UpdateAllView{Offer: []protocol.UpdateAllItem{{Key: "ducter:local", Kind: "ducter", Device: "local", DeviceName: "Hetzner Server", From: "0.0.93", To: "0.0.94", State: "queued", At: at}}}})
		app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{}})
		app.openTab(TabAbout)
		tt := ui.NewTesterWith(app.View, 1180, 2100, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		blocks := 0
		for _, s := range tt.Texts() {
			if strings.Contains(s, updateLineSh) {
				blocks++
			}
		}
		if blocks != 1 {
			t.Errorf("%s: %d installer blocks, want one: %q", lg, blocks, tt.Texts())
		}
		note := app.L.T("upall.run.many", app.listWords([]string{"MacBook Pro M3", "MacBook Air"}))
		if !hasText(tt, note) {
			t.Errorf("%s: no one-block note %q in %q", lg, note, tt.Texts())
		}
		for _, name := range []string{"MacBook Pro M3", "MacBook Air"} {
			if !hasText(tt, app.L.T("devup.how.app", name)) {
				t.Errorf("%s: %s's row no longer says why: %q", lg, name, tt.Texts())
			}
		}
	}
	// The line block's own colours: dark surface in both papers, contrast checked in the dark.
	for _, tok := range []*theme.Tokens{theme.Pebble(), theme.PebbleDark()} {
		ground, ink := codeLineColors(tok)
		if r := wcag(ink, ground); r < 4.5 {
			t.Errorf("%s: the line block's ink on its ground is %.2f:1, want 4.5", tok.Name, r)
		}
		if tok.Dark && luminance(ground) >= luminance(ink) {
			t.Errorf("%s: the dark line block is the ink inverted (a light slab): %v on %v", tok.Name, ground, ink)
		}
	}
}

// wcag is the WCAG 2.x contrast ratio of fg on an opaque bg.
func wcag(fg, bg ui.Color) float64 {
	a, b := luminance(fg), luminance(bg)
	if a < b {
		a, b = b, a
	}
	return (a + 0.05) / (b + 0.05)
}

// luminance is WCAG 2.x relative luminance.
func luminance(c ui.Color) float64 {
	ch := func(v uint8) float64 {
		s := float64(v) / 255
		if s <= 0.03928 {
			return s / 12.92
		}
		return math.Pow((s+0.055)/1.055, 2.4)
	}
	return 0.2126*ch(c.R) + 0.7152*ch(c.G) + 0.0722*ch(c.B)
}
