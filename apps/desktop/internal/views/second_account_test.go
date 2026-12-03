package views

// D-PENDING (where.md §21): a second subscription on the same computer. The home has Claude Code
// signed in twice (the person's own sign-in and a second account in a folder Ducter keeps) and
// Codex once. Partner › 做事的 shows the two Claude Code accounts as two rows, each line saying whose
// it is, the allowance one per line under the collapsed row; 另一个 Claude Code 账号 / Another Claude
// Code account is offered there and in the agent's detail on Devices, where the second account has
// its own row with 移除 / Remove. With DUCTER_SHOTS_DIR set, the shots go there at 2x (mac-acct-*).

import (
	"image"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func secondAccountDevices() []protocol.DeviceView {
	soon := time.Now().Add(3 * time.Hour).UTC().Format(time.RFC3339)
	week := time.Now().Add(4 * 24 * time.Hour).UTC().Format(time.RFC3339)
	return []protocol.DeviceView{{ID: "local", Name: "MacBook Pro", Kind: "laptop", Home: true, State: protocol.DeviceAwake, Platform: "darwin-arm64",
		Harnesses: []protocol.DeviceHarness{
			{Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true, Billing: "plan", Version: "2.1.400", How: "installer", Who: "wey@nowledge.co", Allowance: &protocol.Allowance{Left: 0.08, ResetsAt: soon}},
			{Harness: "codex", Installed: true, LoggedIn: true, CanBePartner: true, Billing: "plan", Version: "0.169.1", How: "npm", Allowance: &protocol.Allowance{Left: 0.64, ResetsAt: week}},
		},
		Accounts: []protocol.DeviceHarness{
			{Harness: "claude-code", Slot: 2, Installed: true, LoggedIn: true, Billing: "plan", Who: "wey.gu@work.example", Allowance: &protocol.Allowance{Left: 0.71, ResetsAt: week}},
		},
	}}
}

func secondAccountApp(t *testing.T, lang i18n.Lang, w, h int, dark bool) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Status = 1 // client.Connected
	app.OpenPartner()
	f := settingsFrame()
	f.Settings.Brain = &protocol.Brain{Harness: "claude-code"}
	app.Receive(f)
	app.Receive(protocol.ServerFrame{T: "devices", Devices: secondAccountDevices()})
	app.Receive(protocol.ServerFrame{T: "first_screen", First: &protocol.FirstScreen{Visit: "returning"}})
	mode := map[bool]string{false: "light", true: "dark"}[dark]
	app.Local.SetAppearance(mode)
	t.Cleanup(func() { app.Local.SetAppearance("system") })
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.SetDark(dark)
	return app, tt, sent
}

func TestSecondAccountRows(t *testing.T) {
	shots := os.Getenv("DUCTER_SHOTS_DIR") != ""
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1150, 1400} {
			for _, dark := range []bool{false, true} {
				if !shots && (w != 1150 || dark) {
					continue
				}
				mode := map[bool]string{false: "light", true: "dark"}[dark]
				app, tt, sent := secondAccountApp(t, lang, w, 1800, dark)
				if shots {
					tt.SetScale(2)
				}
				L := app.L
				settle := func() {
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(300 * time.Millisecond)
					}
				}
				name := func(s string) string { return "mac-acct-" + s + "-" + itoa(int64(w)) + "-" + mode + "-" + string(lang) }
				settle()
				// Closed: the allowance one account per line, each named by whose it is.
				all := strings.Join(tt.Texts(), "\n")
				for _, who := range []string{"wey@nowledge.co", "wey.gu@work.example", "Codex"} {
					if !strings.Contains(all, who) {
						t.Errorf("%s %d: the closed 做事的 line doesn't name %q: %q", lang, w, who, tt.Texts())
					}
				}
				if shots {
					d302Write(t, tt, name("partner"))
				}
				app.lo.tasksOpen = true
				settle()
				// Open: two Claude Code rows, each its own line and its own switch.
				if n := strings.Count(strings.Join(tt.Texts(), "\n"), "Claude Code"); n < 2 {
					t.Errorf("%s %d: %d Claude Code rows in 做事的, want two: %q", lang, w, n, tt.Texts())
				}
				own, other := -1, -1
				for i, s := range tt.Texts() {
					if strings.HasPrefix(s, "wey@nowledge.co\n") && own < 0 {
						own = i
					}
					if s == "wey.gu@work.example" && other < 0 {
						other = i
					}
				}
				if own < 0 || other < own {
					t.Errorf("%s %d: the second account's row isn't after the own one: %q", lang, w, tt.Texts())
				}
				offer := L.T("loadout.acct.another", "Claude Code")
				if !hasText(tt, offer) || !hasText(tt, L.T("loadout.acct.another", "Codex")) {
					t.Fatalf("%s %d: no %q offer in 做事的: %q", lang, w, offer, tt.Texts())
				}
				if shots {
					d302Write(t, tt, name("partner-tasks-open"))
					if r, ok := tt.Find(L.T("loadout.tasks.how")); ok {
						d539Crop(t, tt, w, image.Rect(railW+8, int(r.Y)-24, w-8, int(r.Y)+800), name("crop-tasks-open"))
					}
					if r, ok := tt.Find(offer); ok {
						d539Crop(t, tt, w, image.Rect(railW+8, int(r.Y)-30, w-8, int(r.Y)+110), name("crop-offer"))
					}
				}
				// The offer signs another account in on the agent's own sign-in, a new folder.
				*sent = nil
				if err := tt.Click(offer); err != nil {
					t.Fatal(err)
				}
				settle()
				var asked *protocol.AgentSetupReq
				for _, f := range *sent {
					if r, ok := f.(protocol.AgentSetupReq); ok {
						asked = &r
					}
				}
				if asked == nil || asked.Action != "login" || asked.Harness != "claude-code" || asked.Slot != "new" || asked.Device != "local" {
					t.Errorf("%s %d: the offer asked %+v, want login claude-code slot new", lang, w, asked)
				}

				// Devices: Claude Code's detail has the second account's row, with 移除, and the offer.
				app.OpenDevices()
				app.devState().sel = "local"
				app.devState().card.sheet.coin = coinKey("local", "claude-code")
				settle()
				if !hasText(tt, "wey.gu@work.example") || !hasText(tt, L.T("ag.account.remove")) || !hasText(tt, offer) {
					t.Errorf("%s %d: Claude Code's detail lacks the other account, 移除 or the offer: %q", lang, w, tt.Texts())
				}
				if shots {
					d302Write(t, tt, name("devices-claude"))
					if r, ok := tt.Find("wey.gu@work.example"); ok {
						d539Crop(t, tt, w, image.Rect(int(r.X)-72, int(r.Y)-44, int(r.X)+420, int(r.Y)+150), name("crop-devices-row"))
					}
				}
				*sent = nil
				if err := tt.Click(L.T("ag.account.remove")); err != nil {
					t.Fatal(err)
				}
				settle()
				asked = nil
				for _, f := range *sent {
					if r, ok := f.(protocol.AgentSetupReq); ok {
						asked = &r
					}
				}
				if asked == nil || asked.Action != "logout" || asked.Slot != 2 {
					t.Errorf("%s %d: 移除 asked %+v, want logout slot 2", lang, w, asked)
				}
			}
		}
	}
}

// A task moved to another account says so in its conversation, on the same hairline as a move.
func TestSecondAccountNote(t *testing.T) {
	b, ok := noteOf("", []byte(`{"accountMoved":{"harness":"claude-code","to":2,"who":"wey.gu@work.example","carried":["projects/x/s.jsonl"]}}`))
	if !ok || b.Say != "account" || b.Name != "wey.gu@work.example" {
		t.Fatalf("got %+v", b)
	}
	b, ok = noteOf("", []byte(`{"accountMoved":{"harness":"codex","from":2}}`))
	if !ok || b.Say != "account_other" || b.Name != "Codex" {
		t.Fatalf("got %+v", b)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		if L.T("note.account_other", "Codex") == "note.account_other" {
			t.Fatalf("%s: no words for note.account_other", lang)
		}
	}
}

// The offer under an agent's rows stands on the agent row's geometry: its ＋ centres on the coin of
// the account row above it and its title starts on that row's title, both within 1px, at every
// width, measured on the drawn pixels.
func TestSecondAccountOfferGeometry(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1150, 1400} {
			for _, dark := range []bool{false, true} {
				app, tt, _ := secondAccountApp(t, lang, w, 1800, dark)
				app.OpenDevices()
				app.devState().sel = "local"
				app.devState().card.sheet.coin = coinKey("local", "claude-code")
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
				offer := app.L.T("loadout.acct.another", "Claude Code")
				ro, ok1 := tt.Find(offer)                 // the add row's box (its label)
				re, ok2 := tt.Find("wey.gu@work.example") // the account row's line, on its title's x
				if !ok1 || !ok2 {
					t.Fatalf("%s %d: offer or account row not drawn: %q", lang, w, tt.Texts())
				}
				img := tt.Image()
				sc := float64(img.Bounds().Dx()) / float64(w)
				// The card's ground, read just left of the account row's line.
				br, bgc, bb, _ := img.At(int(float64(re.X-2)*sc), int(float64(re.Y+re.H/2)*sc)).RGBA()
				ink := func(x, y0, y1 int) bool {
					for y := y0; y < y1; y++ {
						r, g, b, _ := img.At(x, y).RGBA()
						if absDiff(r, br)+absDiff(g, bgc)+absDiff(b, bb) > 3*0x3000 {
							return true
						}
					}
					return false
				}
				px := func(v float32) int { return int(float64(v) * sc) }
				// The span of what is drawn in [x0, x1) within a band, in device pixels.
				span := func(x0, x1, y0, y1 int) (int, int) {
					lo, hi := -1, -1
					for x := x0; x < x1; x++ {
						if ink(x, y0, y1) {
							if lo < 0 {
								lo = x
							}
							hi = x
						}
					}
					return lo, hi
				}
				left := px(re.X - 60)
				clo, chi := span(left, px(re.X-4), px(re.Y-26), px(re.Y+14))
				mid := ro.Y + ro.H/2
				plo, phi := span(left, px(re.X-4), px(mid-9), px(mid+9))
				if clo < 0 || plo < 0 {
					t.Fatalf("%s %d dark=%v: coin or ＋ not found", lang, w, dark)
				}
				coin, plus := float64(clo+chi+1)/2/sc, float64(plo+phi+1)/2/sc
				if d := plus - coin; d > 1 || d < -1 {
					t.Errorf("%s %d dark=%v: the ＋ centres at %.1f, the coin at %.1f", lang, w, dark, plus, coin)
				}
				// The titles' first ink: the offer's right of its ＋ on its first line, the account
				// row's line right of its coin.
				first := func(x0, y0, y1 int) float64 {
					for x := x0; x < px(re.X+200); x++ {
						if ink(x, y0, y1) {
							return float64(x) / sc
						}
					}
					return -1
				}
				ot := first(phi+3, px(ro.Y+14), px(ro.Y+34))
				at := first(chi+3, px(re.Y), px(re.Y+re.H))
				if d := ot - at; ot < 0 || at < 0 || d > 1 || d < -1 {
					t.Errorf("%s %d dark=%v: the offer's title starts at %.1f, the account row's at %.1f", lang, w, dark, ot, at)
				}
			}
		}
	}
}

func absDiff(a, b uint32) uint32 {
	if a > b {
		return a - b
	}
	return b - a
}
