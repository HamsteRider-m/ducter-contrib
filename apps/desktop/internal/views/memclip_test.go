package views

import (
	"bytes"
	"fmt"
	"image"
	"image/png"
	"log"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (research/258 item 4): signing in to Nowledge Mem without pasting, the Mac's half
// (memclip.go). The sign-in step opens Mem's own page; when the window comes back to the front with
// what Mem copies on the clipboard, the step offers it, one tap, never by itself; a non-link offers
// nothing; a dismissed or used one is not offered again; the clipboard is read only on that return
// while the step shows; and the link never reaches a log.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../../.shots/mem-signin/after/mac go test ./internal/views -run MemClip

// A made-up token in Mem's shape (never a real one): Mem's copied prompt carries it with its origin.
const fakeConnect = "nmem_ct_0000000000000000000000000000000000000000000000000000000000000000"

func memPrompt(tok string) string {
	return "Connect this agent to my Nowledge Mem.\n1. POST https://cloud.nowledge.co/api/remote-access/redeem-connect-token with {\"token\":\"" + tok + "\"}\n2. nmem config client set --url https://cloud.nowledge.co --api-key <api_key>"
}

type clipRig struct {
	app    *App
	sent   *[]any
	tt     *ui.Tester
	clip   string
	reads  int
	opened []string
}

func newClipRig(t *testing.T, lang i18n.Lang, dark bool, get *protocol.MemLinkPage) *clipRig {
	t.Helper()
	r := &clipRig{}
	app, sent := memApp(t, lang, "on")
	app.S.Bridge = &protocol.BridgeView{State: "sign_in", Identity: "ducter", Home: "hel", Version: "0.10.126", GetLink: get}
	app.S.Mem.Health = nil
	app.ReadClipboard = func() string { r.reads++; return r.clip }
	app.OpenExternal = func(u string) error { r.opened = append(r.opened, u); return nil }
	app.openTab(TabMemory)
	app.S.SettingsN++
	r.app, r.sent = app, sent
	r.tt = d329Tester(app, 1150, 2400, dark)
	r.tt.SetWindowActive(true)
	r.tt.Frame()
	return r
}

// away and back: the window goes to the back, then comes to the front again.
func (r *clipRig) awayAndBack() {
	r.tt.SetWindowActive(false)
	r.tt.Frame()
	r.tt.SetWindowActive(true)
	r.tt.Frame()
}

func (r *clipRig) signIns() []string {
	var out []string
	for _, f := range *r.sent {
		if s, ok := f.(protocol.BridgeMemSignIn); ok {
			out = append(out, s.Link)
		}
	}
	return out
}

func TestMemClipShape(t *testing.T) {
	yes := []string{
		memPrompt(fakeConnect),
		"https://cloud.nowledge.co/app?nmem_connect=" + fakeConnect,
		"  https://mem.example.com/app?nmem_connect=abc123def456  ",
		"https://mem.example.com/connect?x=1&nmem_api_key=k_abcdef",
		fakeConnect,
	}
	no := []string{"", "hello", "https://cloud.nowledge.co/app", "nmem_ct_short", "https://example.com/?nmem_connect=", strings.Repeat("x", memLinkMax) + fakeConnect, "ssh-ed25519 AAAAC3Nza nmem"}
	for _, s := range yes {
		if !memLinkShaped(s) {
			t.Errorf("not link-shaped: %q", s)
		}
	}
	for _, s := range no {
		if memLinkShaped(s) {
			t.Errorf("link-shaped: %.60q", s)
		}
	}
}

func TestMemClipOffer(t *testing.T) {
	L := i18n.New(i18n.ZH)
	var logs bytes.Buffer
	log.SetOutput(&logs)
	defer log.SetOutput(os.Stderr)

	r := newClipRig(t, i18n.ZH, false, &protocol.MemLinkPage{At: "cloud", URL: "https://cloud.nowledge.co/app/settings/integrations"})
	offer := L.T("bridge.mem.signin.clip")
	r.clip = memPrompt(fakeConnect)
	// Showing the step reads nothing: only a return to the front does.
	for i := 0; i < 3; i++ {
		r.tt.Frame()
	}
	if r.reads != 0 || hasText(r.tt, offer) {
		t.Fatalf("read %d times before any return; offer %v", r.reads, hasText(r.tt, offer))
	}
	// The way to Mem's page: its Connectors page.
	if err := r.tt.Click(L.T("bridge.mem.signin.get")); err != nil {
		t.Fatal(err)
	}
	if len(r.opened) != 1 || r.opened[0] != "https://cloud.nowledge.co/app/settings/integrations" {
		t.Fatalf("opened %q", r.opened)
	}
	// Back with Mem's prompt copied: the offer, read once; nothing sent by itself.
	r.awayAndBack()
	r.tt.Frame()
	if !hasText(r.tt, offer) || r.reads != 1 || len(r.signIns()) != 0 {
		t.Fatalf("offer %v, reads %d, sent %d: %q", hasText(r.tt, offer), r.reads, len(r.signIns()), r.tt.Texts())
	}
	// The link itself is never drawn.
	for _, s := range r.tt.Texts() {
		if strings.Contains(s, "nmem_ct_") {
			t.Fatalf("the link is on screen: %q", s)
		}
	}
	// No thanks: gone, and the same clipboard isn't offered on the next return.
	if err := r.tt.Click(L.T("bridge.mem.signin.clip.no")); err != nil {
		t.Fatal(err)
	}
	r.tt.Frame()
	if hasText(r.tt, offer) {
		t.Fatal("dismissed, still offered")
	}
	r.awayAndBack()
	if hasText(r.tt, offer) {
		t.Fatal("the same clipboard offered again after No thanks")
	}
	// A non-link offers nothing.
	r.clip = "a shopping list: eggs, milk"
	r.awayAndBack()
	if hasText(r.tt, offer) {
		t.Fatal("a non-link offered")
	}
	// A fresh link is offered; the tap sends it, once, and it is not offered again.
	fresh := strings.Replace(fakeConnect, "0000", "1111", 1)
	r.clip = memPrompt(fresh)
	r.awayAndBack()
	if !hasText(r.tt, offer) {
		t.Fatalf("a fresh link not offered: %q", r.tt.Texts())
	}
	before := r.reads
	if err := r.tt.Click(offer); err != nil {
		t.Fatal(err)
	}
	if got := r.signIns(); len(got) != 1 || got[0] != memPrompt(fresh) {
		t.Fatalf("sent %q", got)
	}
	if r.reads != before+1 {
		t.Fatalf("the tap read %d times, want once (to send only what was offered)", r.reads-before)
	}
	if r.app.S.Bridge.State != "signing_in" {
		t.Fatalf("state %s", r.app.S.Bridge.State)
	}
	// Signing in: no step to offer on, and the clipboard is not read.
	r.tt.Frame()
	n := r.reads
	r.awayAndBack()
	if r.reads != n {
		t.Fatal("read the clipboard while the sign-in step wasn't showing")
	}
	// The step again (Mem said the link was used): the same clipboard isn't offered.
	r.app.S.Bridge = &protocol.BridgeView{State: "sign_in", SignIn: "used", Identity: "ducter", Home: "hel", Version: "0.10.126"}
	r.app.S.SettingsN++
	r.tt.Frame()
	r.awayAndBack()
	if hasText(r.tt, offer) {
		t.Fatal("a used link offered again")
	}
	// Nothing of the link reached a log, and nothing on the App holds it.
	if strings.Contains(logs.String(), "nmem_ct_") || strings.Contains(logs.String(), "nmem_connect") {
		t.Fatalf("the link reached the log: %q", logs.String())
	}
	if strings.Contains(fmt.Sprintf("%+v", r.app.memClip), "nmem_") || r.app.bridgeLink != "" {
		t.Fatal("the App holds the link")
	}
}

// The clipboard changed between the offer and the tap: nothing is sent.
func TestMemClipChangedBeforeTap(t *testing.T) {
	L := i18n.New(i18n.EN)
	r := newClipRig(t, i18n.EN, false, nil)
	r.clip = "https://cloud.nowledge.co/app?nmem_connect=" + fakeConnect
	r.awayAndBack()
	if !hasText(r.tt, L.T("bridge.mem.signin.clip")) {
		t.Fatalf("no offer: %q", r.tt.Texts())
	}
	r.clip = "something else"
	if err := r.tt.Click(L.T("bridge.mem.signin.clip")); err != nil {
		t.Fatal(err)
	}
	if len(r.signIns()) != 0 {
		t.Fatal("sent a clipboard that wasn't the one offered")
	}
	// Typing in the field puts the offer aside.
	r.clip = "https://cloud.nowledge.co/app?nmem_connect=" + strings.Replace(fakeConnect, "00", "22", 1)
	r.awayAndBack()
	r.app.bridgeLink = "https://"
	r.tt.Frame()
	if hasText(r.tt, L.T("bridge.mem.signin.clip")) {
		t.Fatal("offered over the person's own typing")
	}
}

// The app on the home: the button asks the home to open it; an older home: Mem's own site.
func TestMemClipGetLinkApp(t *testing.T) {
	L := i18n.New(i18n.EN)
	r := newClipRig(t, i18n.EN, false, &protocol.MemLinkPage{At: "app"})
	if err := r.tt.Click(L.T("bridge.mem.signin.get")); err != nil {
		t.Fatal(err)
	}
	opened := 0
	for _, f := range *r.sent {
		if a, ok := f.(protocol.BridgeAction); ok && a.T == "bridge_mem_open" {
			opened++
		}
	}
	if opened != 1 || len(r.opened) != 0 {
		t.Fatalf("app: %d opens on the home, %q in the browser", opened, r.opened)
	}
	old := newClipRig(t, i18n.EN, false, nil)
	if err := old.tt.Click(L.T("bridge.mem.signin.get")); err != nil {
		t.Fatal(err)
	}
	if len(old.opened) != 1 || old.opened[0] != memSite {
		t.Fatalf("older home opened %q", old.opened)
	}
}

// Shots: the step, and the offer showing, both themes and languages, with a 2x crop of the offer row.
func TestMemClipShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS unset")
	}
	dir := shotsDir(t)
	save := func(n string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, n+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			L := i18n.New(lang)
			theme := map[bool]string{false: "light", true: "dark"}[dark]
			r := newClipRig(t, lang, dark, &protocol.MemLinkPage{At: "cloud", URL: "https://cloud.nowledge.co/app/settings/integrations"})
			r.clip = memPrompt(fakeConnect)
			for _, state := range []string{"step", "offer"} {
				if state == "offer" {
					r.awayAndBack()
				}
				r.tt.SetScale(2)
				r.tt.Frame()
				img := r.tt.Image()
				at, ok := r.tt.Find(L.T("mem.step.signin"))
				if !ok {
					t.Fatalf("no step in %q", r.tt.Texts())
				}
				y0 := max(0, int(at.Y-60)*2)
				x0 := max(0, int(at.X-120)*2)
				save(fmt.Sprintf("mac-%s-%s-%s", state, lang, theme), img.SubImage(image.Rect(x0, y0, img.Bounds().Dx(), min(img.Bounds().Dy(), y0+900))))
				if state == "offer" {
					o, ok := r.tt.Find(L.T("bridge.mem.signin.clip"))
					if !ok {
						t.Fatalf("no offer in %q", r.tt.Texts())
					}
					oy := max(0, int(o.Y-36)*2)
					save(fmt.Sprintf("mac-offer-row-%s-%s", lang, theme), img.SubImage(image.Rect(max(0, int(o.X-60)*2), oy, min(img.Bounds().Dx(), int(o.X+640)*2), min(img.Bounds().Dy(), oy+(36+int(o.H)+72)*2))))
				}
				r.tt.SetScale(1)
			}
		}
	}
}
