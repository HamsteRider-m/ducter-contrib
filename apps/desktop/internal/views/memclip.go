package views

import (
	"crypto/sha256"
	"regexp"
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (research/258 item 4): signing in to Nowledge Mem without pasting, Ducter's half.
//
// 去 Nowledge Mem 拿连接链接 / Get a connect link from Nowledge Mem opens Mem's own page for where
// the person's Mem is (the home's BridgeView.GetLink: Mem Cloud's Connectors page, their own
// server's page, or the Nowledge Mem app on the home). When the window comes back to the front
// while the sign-in step is showing, and the clipboard holds what Mem copies (its sign-in link or
// the prompt carrying its one-time token), the step offers 用刚复制的链接登录 / Sign in with the
// link you just copied, one tap, never by itself.
//
// 放心: the clipboard is read only on that return to the front, only while this step is drawn,
// and only to check its shape. Nothing of it is kept: the offer holds a digest of what was seen,
// never the text, and the tap reads the clipboard again and sends it only if it is still the same.
// A digest used or dismissed is never offered again. Nothing here logs.

// memClipState is the offer's state on the App.
type memClipState struct {
	// armed: the step was drawn while the window was in the back, so the next draw in front is
	// the person coming back.
	armed bool
	// drawn: the sign-in step was drawn this frame (reset by memSetup around its steps).
	drawn bool
	// offer: the digest of the link-shaped clipboard on offer; "" none.
	offer [32]byte
	on    bool
	// done: digests used or dismissed, never offered again.
	done map[[32]byte]bool
}

// memLinkMax bounds what the shape check looks at: Mem's prompt is a few hundred characters.
const memLinkMax = 8 << 10

var (
	memLinkURL   = regexp.MustCompile(`(?i)https?://\S*(?:nmem_connect=|nmem_api_key=)[^\s&"'<>]+`)
	memLinkToken = regexp.MustCompile(`\bnmem_ct_[A-Za-z0-9_-]{8,}`)
)

// memLinkShaped: what Nowledge Mem copies for a sign-in, by its shape only (the shapes core's
// connectLinkFrom takes and hideMemSecrets hides): a link carrying nmem_connect= or nmem_api_key=,
// or the prompt carrying a one-time nmem_ct_ token. Anything else, or anything too long, is not.
func memLinkShaped(s string) bool {
	s = strings.TrimSpace(s)
	if s == "" || len(s) > memLinkMax {
		return false
	}
	return memLinkURL.MatchString(s) || memLinkToken.MatchString(s)
}

// memClipLook runs on each draw of the sign-in step: on the person's return to the front, it reads
// the clipboard once and offers it if it is link-shaped and not used or dismissed before.
func (a *App) memClipLook(c *ui.Context) {
	a.memClip.drawn = true
	if !c.WindowActive() {
		a.memClip.armed = true
		return
	}
	if !a.memClip.armed {
		return
	}
	a.memClip.armed = false
	a.memClip.on = false
	if a.ReadClipboard == nil {
		return
	}
	s := a.ReadClipboard()
	if !memLinkShaped(s) {
		return
	}
	d := sha256.Sum256([]byte(strings.TrimSpace(s)))
	if a.memClip.done[d] {
		return
	}
	a.memClip.offer, a.memClip.on = d, true
}

// memClipSettle ends a frame of the setup: a sign-in step no longer drawn forgets its offer and
// its return, so a later draw never reads the clipboard without a fresh return to the front.
func (a *App) memClipSettle() {
	if !a.memClip.drawn {
		a.memClip.armed, a.memClip.on = false, false
	}
	a.memClip.drawn = false
}

// memClipDone marks the offer used or dismissed: that clipboard is not offered again.
func (a *App) memClipDone() {
	if a.memClip.done == nil {
		a.memClip.done = map[[32]byte]bool{}
	}
	a.memClip.done[a.memClip.offer] = true
	a.memClip.on = false
}

// memClipTake is the offer's tap: the clipboard read again, sent only if it is the one offered.
func (a *App) memClipTake(b *protocol.BridgeView) {
	offered := a.memClip.offer
	a.memClipDone()
	if a.ReadClipboard == nil || b == nil {
		return
	}
	s := strings.TrimSpace(a.ReadClipboard())
	if sha256.Sum256([]byte(s)) != offered || !memLinkShaped(s) {
		return
	}
	b.State = "signing_in"
	a.send(protocol.BridgeMemSignIn{T: "bridge_mem_sign_in", Link: s})
}

// memGetLink opens where the person gets a sign-in link: Mem's page in the browser, or the
// Nowledge Mem app on the home. Without the home's word (an older home), Mem Cloud's own site.
func (a *App) memGetLink(b *protocol.BridgeView) {
	if b != nil && b.GetLink != nil {
		switch {
		case b.GetLink.At == "app":
			a.send(protocol.BridgeAction{T: "bridge_mem_open"})
			return
		case b.GetLink.URL != "":
			a.openLink(b.GetLink.URL)
			return
		}
	}
	a.openLink(memSite)
}

// memSignInRow is the sign-in in place: the way to Mem's page, the link field with 登录, and,
// when the person comes back with Mem's link copied, the offer to use it.
func (a *App) memSignInRow(c *ui.Context, b *protocol.BridgeView, label, home string) {
	t := a.T
	a.memClipLook(c)
	if a.memClip.on && strings.TrimSpace(a.bridgeLink) != "" {
		a.memClip.on = false // the person is typing or pasted their own: the offer steps aside
	}
	offered := a.memClip.on
	if !offered {
		ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			if a.buttonFor(c, a.L.T("bridge.mem.signin.get"), "Nowledge Mem", btnSecondary, t.ControlSM, t.Surface) {
				a.memGetLink(b)
			}
		})
	} else {
		// The link is in hand: the offer takes the way-to-Mem's place (one row of actions at a
		// time); No thanks brings the way back.
		ui.Row(c.Key("mem-clip")).Gap(t.S3).AlignItems(ui.Center).Children(func() {
			if a.buttonFor(c, a.L.T("bridge.mem.signin.clip"), home, btnPrimary, t.ControlSM, t.Surface) {
				a.memClipTake(b)
			}
			if a.quietButton(c, "mem-clip-no", a.L.T("bridge.mem.signin.clip.no"), a.L.T("bridge.mem.signin.clip"), false, 0) {
				a.memClipDone()
			}
		})
	}
	// The field is its own group under the action row: more space above it than between its label and box.
	ui.Row(c).Gap(t.S2).Padding(t.S2, 0, 0, 0).AlignItems(ui.End).Children(func() {
		ui.Column(c).Grow(1).MinWidth(0).Children(func() {
			a.field(c, "bridge-link", a.L.T("bridge.mem.signin.link"), &a.bridgeLink, a.L.T("bridge.mem.signin.ph"), "")
		})
		kind := btnPrimary
		if offered {
			kind = btnSecondary // one primary on the step: the offer's
		}
		if a.buttonFor(c, label, home, kind, t.ControlMD, t.Surface) && strings.TrimSpace(a.bridgeLink) != "" && b != nil {
			b.State = "signing_in"
			a.send(protocol.BridgeMemSignIn{T: "bridge_mem_sign_in", Link: strings.TrimSpace(a.bridgeLink)})
			a.bridgeLink = ""
		}
	})
}
