package views

import (
	"errors"
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"

	"github.com/wey-gu/ducter/apps/desktop/internal/remote"
)

// PairCommand is what prints a pairing code on the machine running Ducter.
const PairCommand = "ducter pair"

// connectState is the "Connect to your Ducter" card: an address and a
// one-time pairing code, traded for a device token (D54).
type connectState struct {
	open          bool
	address, code string
	busy          bool
	err           string
	// moving: opened from Settings while this Mac runs its own Ducter; on
	// success the app switches to the other one.
	moving bool
	// firstRun: opened from the first run's card. On success this window is
	// only a client: no local Ducter, no login item and nothing to stop.
	firstRun bool
}

// openConnect shows the connect card, prefilled with a pair link the
// clipboard holds (copied from `ducter pair` or the phone's page).
func (a *App) openConnect() {
	a.conn.open = true
	a.conn.err = ""
	if a.conn.address == "" && a.ReadClipboard != nil {
		if s := strings.TrimSpace(a.ReadClipboard()); IsPairLink(s) {
			a.conn.address = s
		}
	}
}

// IsPairLink: the whole link `ducter pair` prints (…/pair#c=CODE).
func IsPairLink(s string) bool {
	if len(s) > 512 || strings.ContainsAny(s, " \n") {
		return false
	}
	_, code, err := remote.Parse(s, "")
	return err == nil && code != "" && (strings.HasPrefix(s, "http://") || strings.HasPrefix(s, "https://"))
}

// connectElsewhere is Settings' way to the card while this Mac runs its own Ducter.
func (a *App) connectElsewhere() {
	a.conn.moving = a.Backend != nil
	a.openConnect()
}

// connectFirstRun is the first run's way out: the person only wants this Mac as a window onto a
// Ducter on another computer. It holds the local check back so nothing starts (issue #303).
func (a *App) connectFirstRun() {
	a.setup.elsewhere = true
	a.conn.moving = true
	a.conn.firstRun = true
	a.openConnect()
}

// resumeFirstRun comes back from the connect card to the local check, untouched.
func (a *App) resumeFirstRun() {
	a.setup.elsewhere = false
	a.conn.firstRun = false
	a.conn.moving = false
	if a.setup.phase != setupIdle || !a.setup.report.OK {
		return
	}
	// A ready Mac whose check was held while the card was open: go on, as if it had never opened.
	a.launch()
}

// submitConnect pairs off the UI thread; Pair (set by main) saves the
// token and points the client at the new address.
func (a *App) submitConnect() {
	if a.conn.busy || a.Pair == nil {
		return
	}
	base, code, err := remote.Parse(a.conn.address, a.conn.code)
	if err != nil {
		a.conn.err = a.connectError(err, a.conn.address)
		return
	}
	if code != "" {
		a.conn.code = code
	}
	a.conn.busy, a.conn.err = true, ""
	moving, firstRun := a.conn.moving, a.conn.firstRun
	done := func(err error) {
		a.conn.busy = false
		if err != nil {
			a.conn.err = a.connectError(err, base)
			return
		}
		if moving {
			// Another Ducter: nothing of this Mac's conversation carries over.
			// A hello from the start, in case the new connection asked from
			// this Mac's cursor.
			unused := a.localUnused()
			a.forgetShown()
			a.send(protocol.Hello{T: "hello", Locale: string(a.L.Lang), TZ: localZone(), Client: "desktop"})
			if firstRun {
				// This Mac never became a home: no backend, no login item, no stop question.
				// `elsewhere` stays set, so a doctor that is still running can't start one after us.
				a.Backend = nil
				a.setup.phase = setupIdle
				a.hereBackend, a.askStopHere = nil, false
			} else {
				a.hereBackend, a.Backend, a.askStopHere, a.askStopUnused = a.Backend, nil, true, unused
				a.Route, a.settings.tab = RouteSettings, TabRun
			}
		}
		a.conn = connectState{}
		a.Unauthorized, a.goneWhy = false, ""
		a.Failed = false
		a.URL = remote.WSURL(base)
	}
	if a.Win == nil { // tests: inline
		done(a.Pair(base, code))
		return
	}
	go func() {
		err := a.Pair(base, code)
		a.Win.Update(func() { done(err) })
	}()
}

func (a *App) connectError(err error, where string) string {
	host := where
	if i := strings.Index(host, "://"); i >= 0 {
		host = host[i+3:]
	}
	switch {
	case errors.Is(err, remote.ErrBadCode):
		return a.L.T("connect.err.code")
	case errors.Is(err, remote.ErrLocked):
		return a.L.T("connect.err.locked")
	case errors.Is(err, remote.ErrNoCode):
		return a.L.T("connect.err.nocode")
	case errors.Is(err, remote.ErrBadAddress):
		return a.L.T("connect.err.address")
	case errors.Is(err, remote.ErrNotDucter):
		return a.L.T("connect.err.notducter", host)
	default:
		return a.L.T("connect.err.unreachable", host)
	}
}

// connect is the card itself: calm, one step, the literal words.
func (a *App) connect(c *ui.Context) {
	a.bareChrome(c)
	// The card scrolls in a short window rather than running off its foot;
	// it sits centred, clear of the titlebar's zone, when it fits.
	ui.Scroll(c.Key("connect-scroll")).Grow(1).MinHeight(0).Children(func() {
		ui.Column(c).MinHeightPercent(100).Justify(ui.Center).AlignItems(ui.Center).Padding(0, 32, ChromeH, 32).Children(func() {
			a.connectCard(c)
		})
	})
}

func (a *App) connectCard(c *ui.Context) {
	t := a.T
	{
		card := ui.Column(c.Key("connect")).Width(560).MaxWidthPercent(100).Padding(t.S6, t.S7, t.S6, t.S7).Gap(t.S3).
			Radius(t.RadiusXL).Background(t.Surface).Shadow(0, t.Raised.Y, t.Raised.Blur, 0, t.Raised.Color)
		a.enter(c, card)
		card.Children(func() {
			a.avatar(c, theme.Idle, 64) // D520: the whole card fits a 760-high window
			a.heading(c, a.L.T("connect.title"), t.XXL)
			if a.Unauthorized {
				uiText(c, a.goneLine()).FontSize(t.MD).LineHeight(1.5).TextColor(t.NeedsYou.Ink)
			}
			uiText(c, a.L.T("connect.body")).FontSize(t.LG).LineHeight(1.55).TextColor(t.InkSoft)
			a.commandBox(c, PairCommand)

			a.field(c, "address", a.L.T("connect.address"), &a.conn.address, a.L.T("connect.address.placeholder"), "")
			a.field(c, "code", a.L.T("connect.code"), &a.conn.code, a.L.T("connect.code.placeholder"), a.L.T("connect.code.hint"))

			if a.conn.err != "" {
				uiText(c, a.conn.err).FontSize(t.MD).LineHeight(1.5).TextColor(t.NeedsYou.Ink).Role(ui.RoleAlert)
			}
			ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Margin(6, 0, 0, 0).Children(func() {
				label := a.L.T("connect.go")
				if a.conn.busy {
					label = a.L.T("connect.busy")
				}
				if a.button(c, label, btnPrimary, t.ControlLG, t.Surface) {
					a.submitConnect()
				}
				if !a.Unauthorized && a.button(c, a.L.T("connect.back"), btnText, t.ControlLG, t.Surface) {
					firstRun := a.conn.firstRun
					a.conn.open = false
					if firstRun {
						a.resumeFirstRun()
					}
				}
			})
			uiText(c, a.L.T("connect.safe")).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(1.5)
		})
	}
}

// field is one labelled single-line input on the connect card.
func (a *App) field(c *ui.Context, key, label string, value *string, placeholder, hint string) {
	t := a.T
	ui.Column(c.Key("field:" + key)).Gap(t.S2).Children(func() {
		uiText(c, label).FontSize(t.SM).FontWeight(700).TextColor(t.InkSoft)
		// What is typed is an address or a code, in mono; the placeholder is
		// words in the reading face and muted ink, so 例如 K7QM-4XPA never
		// passes for a code already filled in.
		font := t.Mono
		if *value == "" {
			font = t.Body
		}
		ui.TextInput(c.Key("input:"+key), value).Placeholder(placeholder).Label(label).
			Font(font).FontSize(t.MD).Padding(t.S3, t.S4).Radius(t.RadiusSM).
			Background(t.SurfaceSunken).Border(1, t.LineSoft).
			OnSubmit(a.submitConnect)
		if hint != "" {
			uiText(c, hint).FontSize(t.XS).TextColor(t.InkMuted)
		}
	})
}
