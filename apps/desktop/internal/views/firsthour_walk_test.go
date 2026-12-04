package views

import (
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/local"
)

// The first hour on a bare Mac (research/264), on the Mac app's own views, at 1150 × 800 and 2x,
// light and dark, zh and en. The first run before Ducter starts is against a fake Mac (nothing
// installed); the rest is against a REAL home started on a bare scratch computer
// (apps/web/shot-first-hour.ts's environment: `ducter up --headless`, no agents, the scripted model):
//
//	DUCTER_SHOTS=1 DUCTER_FIRST_HOUR_DIR=<dir> go test ./internal/views -run FirstHourMac -v
//	DUCTER_FIRST_HOUR_URL=ws://127.0.0.1:7951/ws DUCTER_LOCALE=en … -run FirstHourMacLive
func firstHourDir(t *testing.T) string {
	t.Helper()
	dir := os.Getenv("DUCTER_FIRST_HOUR_DIR")
	if dir == "" {
		dir = filepath.Join("..", "..", "..", "..", ".shots", "first-hour", "before", "mac")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	return dir
}

// walkShots draws the app on a light and a dark window of the same size and saves both.
type walkShots struct {
	t     *testing.T
	app   *App
	light *ui.Tester
	dark  *ui.Tester
	lang  i18n.Lang
}

func newWalkShots(t *testing.T, app *App, lang i18n.Lang, main *ui.Tester) *walkShots {
	w := &walkShots{t: t, app: app, lang: lang, light: main}
	main.SetSize(1150, 800)
	main.SetScale(2)
	w.dark = ui.NewTesterWith(app.View, 1150, 800, ui.TesterOptions{Dark: true, Preferences: ui.Preferences{ReduceMotion: true}})
	w.dark.SetScale(2)
	return w
}

func (w *walkShots) shot(name string) {
	w.t.Helper()
	if os.Getenv("DUCTER_SHOTS") == "" {
		return
	}
	for _, v := range []struct {
		tt    *ui.Tester
		paper string
	}{{w.light, "light"}, {w.dark, "dark"}} {
		v.tt.Advance(time.Second)
		v.tt.Frame()
		f, err := os.Create(filepath.Join(firstHourDir(w.t), name+"-"+string(w.lang)+"-1150-"+v.paper+".png"))
		if err != nil {
			w.t.Fatal(err)
		}
		if err := png.Encode(f, v.tt.Image()); err != nil {
			w.t.Fatal(err)
		}
		f.Close()
	}
}

// Before Ducter runs: the first run on a Mac with nothing installed.
func TestFirstHourMacFirstRun(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		t.Run(string(lang), func(t *testing.T) {
			dw := doctorWords[lang]
			L := func(k string, _ ...any) string { return dw[k] }
			fresh := freshReport(L)
			f := &fakeBackend{reports: []local.Report{fresh}}
			h := newSetup(t, lang, f)
			h.app.Backend = &keyBackend{fakeBackend: f} // the real app can take a key (D298)
			T := h.app.L.T
			w := newWalkShots(t, h.app, lang, h.tt)

			h.app.setup.phase = setupChecking
			w.shot("00-setup-checking")
			h.app.StartLocal()
			h.has(T("setup.pick.body"))
			w.shot("01-setup-fresh")

			h.click(spoken(h.app.L, T("fix.install.short"), "Claude Code"))
			j := f.jobs["claude.install"]
			j.Line("Setting up Claude Code...")
			h.app.Now = func() time.Time { return j.Started.Add(23 * time.Second) }
			w.shot("02-setup-installing")
			h.app.Now = time.Now

			f.reports = []local.Report{signedOut(fresh, L)}
			f.doctored = 0
			j.Line("✅ Installation complete!")
			j.Finish(nil)
			h.tt.Frame()
			h.tt.Frame()
			h.click(spoken(h.app.L, T("fix.signin.short"), "Claude Code"))
			s := f.jobs["claude.signin"]
			s.Line("Opening browser to sign in…")
			s.Line("If the browser didn't open, visit: https://claude.com/cai/oauth/authorize?code=true")
			w.shot("03-setup-signin")

			f.reports = []local.Report{signedIn(fresh)}
			f.doctored = 0
			s.Finish(nil)
			h.tt.Frame()
			h.tt.Frame()
			if h.app.setup.phase != setupName {
				t.Fatalf("no name question; phase %d", h.app.setup.phase)
			}
			w.shot("04-setup-name")
			h.tt.Type(map[i18n.Lang]string{i18n.ZH: "小鸭", i18n.EN: "Pip"}[lang])
			h.click(T("setup.name.ok"))
			w.shot("05-setup-starting")
		})
	}
}

// After Ducter runs: the conversation, the first message with nothing to think with, Settings,
// Memory and adding a phone, against a real home on a bare scratch computer.
func TestFirstHourMacLive(t *testing.T) {
	url := os.Getenv("DUCTER_FIRST_HOUR_URL")
	if url == "" || os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_FIRST_HOUR_URL / DUCTER_SHOTS not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_LOCALE") == "en" {
		lang = i18n.EN
	}
	h := newLive(t, url, lang)
	h.wait = 90 * time.Second
	w := newWalkShots(t, h.app, lang, h.tt)
	T := h.app.L.T
	h.until("the first screen", func() bool { return h.app.S.First != nil })
	h.settle(2 * time.Second)
	w.shot("06-conv-first")

	// The first message, with nothing to think with yet (D440).
	ask := map[i18n.Lang]string{i18n.ZH: "这个周末带家人去附近哪儿玩？", i18n.EN: "Somewhere nearby for the family this weekend?"}[lang]
	before := len(h.app.S.Channel)
	h.app.SendMessage(ask)
	h.until("the kept line", func() bool {
		for _, e := range h.app.S.Channel[min(before, len(h.app.S.Channel)):] {
			if e.AI != nil {
				return true
			}
		}
		return false
	})
	h.settle(time.Second)
	w.shot("07-conv-first-message")

	h.app.OpenSettings()
	h.settle(2 * time.Second)
	w.shot("08-settings")
	h.app.OpenPartner()
	h.settle(2 * time.Second)
	w.shot("09-partner")
	h.app.openTab(TabMemory)
	h.settle(3 * time.Second)
	w.shot("10-memory")

	h.app.OpenDevices()
	h.until("devices", func() bool { return len(h.app.S.Devices) > 0 })
	h.settle(time.Second)
	w.shot("11-devices")
	h.app.openAdd()
	h.settle(time.Second)
	w.shot("12-add-device")
	talk := T("add.talk", h.app.S.PersonaName)
	if hasText(h.tt, talk) {
		h.click(talk)
		h.settle(3 * time.Second)
		w.shot("13-pair-phone")
	} else {
		t.Logf("no %q in %s", talk, strings.Join(h.tt.Texts(), " | "))
	}
}
