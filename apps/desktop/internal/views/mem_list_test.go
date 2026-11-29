package views

// D689: the whole-list line under an answer to "what do you remember about me?".
// The partner marks the answer [[memory]]; code draws one quiet line under it that opens
// Settings › 记忆 / Memory, the whole list. The web's is apps/web/src/recall.tsx.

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
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func memListApp(t *testing.T, lang i18n.Lang, withLine bool) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status = 2 // client.Connected
	app.LocaleFixed = true
	app.Now = func() time.Time { return recallNow }
	evs := []protocol.LogEvent{
		recallEv(1, protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: map[i18n.Lang]string{i18n.ZH: "你都记得我些什么？", i18n.EN: "What do you actually know about me?"}[lang]}),
		recallEv(2, protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: map[i18n.Lang]string{
			i18n.ZH: "你习惯先看结论；周报每周五下午发给 Nowledge 全组；写 Go 之前会先跑 gofmt。",
			i18n.EN: "You like the conclusion first; the weekly report goes to the whole Nowledge team on Friday afternoons; and you run gofmt before committing Go.",
		}[lang], ReplyTo: 1}),
	}
	if withLine {
		evs = append(evs, recallEv(3, protocol.OriginPartner, protocol.KindMemoryListed, protocol.MemoryListed{AboutSeq: 2, ReplyTo: 1}))
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	return app
}

func TestMemoryListLine(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := memListApp(t, lang, true)
		tt := ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		L := i18n.New(lang)
		line := L.T("memory.list.line")
		if !hasText(tt, line) {
			t.Fatalf("%s: no whole-list line in %q", lang, tt.Texts())
		}
		if err := tt.Click(line); err != nil {
			t.Fatalf("%s: the line is not tappable: %v", lang, err)
		}
		tt.Frame()
		if app.Route != RouteSettings || app.settingsTab() != TabMemory {
			t.Fatalf("%s: the line did not open Settings › Memory (route %v, tab %q)", lang, app.Route, app.settingsTab())
		}
	}
}

func TestMemoryListLineNothingWhenNone(t *testing.T) {
	app := memListApp(t, i18n.ZH, false)
	tt := ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	if hasText(tt, i18n.New(i18n.ZH).T("memory.list.line")) {
		t.Fatalf("a line under an answer that did not carry the mark")
	}
}

// D689: while the one Nowledge Mem setup is not done (a sign-in waits), an agent plugin's
// update is not a need at the head: it waits under the sign-in in the setup group.
func TestMemPluginWaitsUnderSignIn(t *testing.T) {
	app, _ := memApp(t, i18n.ZH, "sign_in")
	app.S.Devices = []protocol.DeviceView{{
		ID: "local", Name: "hel", Home: true, State: "awake",
		Harnesses: []protocol.DeviceHarness{{Harness: "claude-code", Installed: true, LoggedIn: true, Mem: &protocol.MemPluginView{State: "update", Version: "0.7.34", Available: "0.7.38"}}},
	}}
	for _, n := range app.setNeeds() {
		if len(n.key) > 5 && n.key[:5] == "memp:" {
			t.Fatalf("the plugin's update is a need at the head while the sign-in waits: %#v", n)
		}
	}
	app.openTab(TabMemory)
	tt := ui.NewTesterWith(app.View, 1150, 1200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	signin, ok := tt.Find(app.L.T("mem.step.signin"))
	if !ok {
		t.Fatalf("the sign-in step is not there: %q", tt.Texts())
	}
	row, ok := tt.Find(app.L.T("memp.row", "Claude Code", "hel"))
	if !ok {
		t.Fatalf("the plugin's update row is not under the steps: %q", tt.Texts())
	}
	if row.Y <= signin.Y {
		t.Fatalf("the plugin's update row is beside the sign-in, not under it: sign-in %+v, row %+v", signin, row)
	}
}

// D689: the Memory head signed out with an agent plugin's update, at 2x, before and after.
// A live run against apps/web/demo-memory.ts (DEMO_MEM=sign_in DEMO_HEALTH=update):
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7864/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_STAGE=after \
//	  DUCTER_SHOTS_DIR=<repo>/.shots/memlist/after/mac go test ./internal/views -run MemListLiveHead
func TestMemListLiveHead(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	stage := os.Getenv("DUCTER_SHOTS_STAGE")
	if stage == "" {
		stage = "after"
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.app.openTab(TabMemory)
	h.until("memory", func() bool { return h.app.S.Settings != nil })
	settle := func() {
		for i := 0; i < 8; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	for _, dark := range []bool{false, true} {
		paper := map[bool]string{false: "light", true: "dark"}[dark]
		h.tt.SetDark(dark)
		h.tt.SetSize(1150, 900)
		h.tt.SetScale(2)
		settle()
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-1150-%s-%s-memory-head-%s.png", lang, stage, paper)))
		if err != nil {
			t.Fatal(err)
		}
		if err := png.Encode(f, h.tt.Image()); err != nil {
			t.Fatal(err)
		}
		f.Close()
		h.tt.SetScale(1)
	}
}

func TestMemListShots(t *testing.T) {
	if os.Getenv("DUCTER_MEMLIST_SHOTS") == "" {
		t.Skip("DUCTER_MEMLIST_SHOTS=1 to write the shots")
	}
	dir := shotsDir(t)
	settle := func(tt *ui.Tester) {
		for i := 0; i < 6; i++ {
			tt.Frame()
			tt.Advance(200 * time.Millisecond)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := memListApp(t, lang, true)
		app.Local.SetAppearance("light")
		tt := ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle(tt)
		save := func(name string, img image.Image) {
			f, err := os.Create(filepath.Join(dir, name))
			if err != nil {
				t.Fatal(err)
			}
			defer f.Close()
			if err := png.Encode(f, img); err != nil {
				t.Fatal(err)
			}
		}
		for _, dark := range []bool{false, true} {
			paper := map[bool]string{false: "light", true: "dark"}[dark]
			app.Local.SetAppearance(paper)
			settle(tt)
			save(fmt.Sprintf("mac-answer-%s-1150-%s.png", lang, paper), tt.Image())
			// The line is the one quiet thing under the answer: a 2x crop of both.
			if r, ok := tt.Find(i18n.New(lang).T("memory.list.line")); ok {
				tt.SetScale(2)
				settle(tt)
				z := float32(tt.Image().Bounds().Dx()) / 1150
				crop := image.Rect(int((r.X-24)*z), int((r.Y-96)*z), int((r.X+700)*z), int((r.Y+56)*z))
				save(fmt.Sprintf("mac-answer-%s-1150-%s-crop.png", lang, paper), cropShot(tt.Image(), crop))
				tt.SetScale(1)
				settle(tt)
			}
		}
	}
}
