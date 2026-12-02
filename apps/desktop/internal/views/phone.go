package views

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// Phone calls (D189, D193; design/phone.md) on the Mac: the offer and the
// phone card in Settings › Accounts, the device sign-in (a QR and a code
// the owner checks on their phone), a call's Go card, a question from the
// line (on top of the conversation, pushed), and the call's row on On hand
// with its result in place. Only shared controls (design/ui.md).

// phoneState is what the phone views keep between frames.
type phoneState struct {
	connecting bool                 // 连上 Tuwa was tapped; the sign-in frame is on its way
	stopping   bool                 // 不用 Tuwa 打电话了 asks in place
	deleting   bool                 // 删除我的声音 asks in place
	voiceAbout bool                 // D289: 说明 under the voice row is open
	voiceBack  bool                 // Batch D: 去 Tuwa 录 was tapped; 录好了 shows once, as the confirm
	summary    map[string]bool      // a Go card's provider summary, unfolded
	open       map[string]bool      // an ended call's result, open in place
	script     map[string]bool      // its transcript, unfolded
	answer     map[string]string    // a question's typed answer, by decision
	now        map[string]bool      // D208: Call now was tapped on this Go card
	copied     map[string]time.Time // D215: Copy number was tapped on this call sheet, when
}

func (a *App) ph() *phoneState {
	p := &a.phone
	if p.summary == nil {
		p.summary, p.open, p.script, p.answer, p.now = map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]string{}, map[string]bool{}
		p.copied = map[string]time.Time{}
	}
	return p
}

// phoneCaps are the daily limits the phone card offers, in dollars.
var phoneCaps = []float64{5, 10, 20, 50}

func money(v float64) string { return strconv.FormatFloat(v, 'f', 2, 64) }

// prettyNumber groups an E.164 number for reading: +81 3 1234 5678.
func prettyNumber(n string) string {
	d := strings.TrimPrefix(n, "+")
	cc := ""
	switch {
	case strings.HasPrefix(d, "1"):
		cc = "1"
	default:
		for _, p := range []string{"852", "853", "886", "81", "86", "44", "33", "49", "82", "61", "65", "66", "84", "91", "63", "52", "55", "39", "34", "31"} {
			if strings.HasPrefix(d, p) {
				cc = p
				break
			}
		}
		if cc == "" && len(d) > 2 {
			cc = d[:2]
		}
	}
	rest := strings.TrimPrefix(d, cc)
	var g []string
	if cc == "1" && len(rest) == 10 {
		g = []string{rest[:3], rest[3:6], rest[6:]} // +1 415 555 0123
	} else if len(rest) > 8 {
		g = []string{rest[:len(rest)-8], rest[len(rest)-8 : len(rest)-4], rest[len(rest)-4:]}
	} else if len(rest) > 4 {
		g = []string{rest[:len(rest)-4], rest[len(rest)-4:]}
	} else {
		g = []string{rest}
	}
	return "+" + cc + " " + strings.Join(g, " ")
}

// phoneConn is the calling connection, if there is one.
func (a *App) phoneConn() *protocol.ConnectionView {
	for i := range a.S.Connections {
		if a.S.Connections[i].Phone != nil {
			return &a.S.Connections[i]
		}
	}
	return nil
}

// ---------- Settings › Accounts ----------

// phoneSignInRow is the device sign-in while it runs, and how it ended, on
// top of the Accounts page; it also takes the last voice answer.
func (a *App) phoneSignInRow(c *ui.Context) {
	a.drainVoice()
	a.phoneSignIn(c)
}

// phoneOfferRow is the offer, while there is no calling connection and no
// sign-in waiting.
func (a *App) phoneOfferRow(c *ui.Context) {
	if a.phoneConn() == nil && !(a.S.SignIn != nil && a.S.SignIn.State == "waiting") {
		a.phoneOffer(c)
	}
}

// phoneOffer is 用 Tuwa 打 / Call through Tuwa (under 打电话 / Phone calls) before any calling connection (D289:
// one group like the others): the handset not yet lit in the tile column,
// what it does and the price, and Connect Tuwa at the right edge.
func (a *App) phoneOffer(c *ui.Context) {
	t := a.T
	p := a.ph()
	a.group(c, "phone-offer", "", "", func() {
		a.headRow(c, "phone-offer", a.clayTile(c, "ab_call_later", false), a.L.T("phone.offer.title"), a.L.T("phone.offer.lede"), sideMuted, func() {
			label := a.L.T("phone.offer.go")
			if p.connecting {
				label = a.L.T("phone.offer.going")
			}
			if a.buttonFor(c, label, a.L.T("phone.offer.title"), btnPrimary, t.ControlMD, t.Surface) && !p.connecting {
				p.connecting = true
				a.send(protocol.ConnectionAdd{T: "connection_add", URL: protocol.TuwaMCP})
			}
		})
		// As on the web: how it starts and that every call asks first, the group's last line.
		a.footRow(c, "phone-offer", a.L.T("phone.offer.how"), nil)
	})
}

// phoneSignIn is the device sign-in (RFC 8628): the QR to scan with the
// phone, the code to check there, the link, and the wait; then how it ended.
func (a *App) phoneSignIn(c *ui.Context) {
	t := a.T
	si := a.S.SignIn
	if si == nil {
		return
	}
	p := a.ph()
	name := firstNonEmpty(si.Name, "Tuwa")
	switch si.State {
	case "done":
		a.partner.say(a.L.T("phone.signin.done", name), noticeDone, a.Now())
		a.S.SignIn, p.connecting = nil, false
		return
	case "waiting":
	default:
		p.connecting = false
		words := map[string]string{"denied": a.L.T("phone.signin.denied", name), "expired": a.L.T("phone.signin.expired")}[si.State]
		if words == "" {
			words = a.L.T("phone.signin.failed", name)
		}
		a.notice(c, "signin-end", noticeAlert, func() { a.glyph(c, 22, drawBang(t.Failed.Ink)) }, func() {
			uiText(c, words).FontSize(t.SM).FontWeight(700).TextColor(t.Failed.Ink).MaxLines(3)
		}, func() {
			if a.buttonFor(c, a.L.T("phone.signin.cancel"), name, btnText, t.ControlSM, t.Failed.Surface) {
				a.S.SignIn = nil
			}
			if a.buttonFor(c, a.L.T("phone.signin.again"), name, btnSecondary, t.ControlSM, t.Failed.Surface) {
				a.S.SignIn, p.connecting = nil, true
				if si.Reconnect && si.ID != "" {
					a.send(protocol.ConnectionReauth{T: "connection_reauth", ID: si.ID})
				} else {
					a.send(protocol.ConnectionAdd{T: "connection_add", URL: firstNonEmpty(si.URL, protocol.TuwaMCP)})
				}
			}
		})
		return
	}
	ui.Row(c.Key("signin")).Gap(t.S5).Padding(t.S5).Radius(t.RadiusLG).Background(t.Surface).
		Shadow(0, t.Raised.Y, t.Raised.Blur, 0, t.Raised.Color).AlignItems(ui.Center).Wrap().Role(ui.RoleGroup).
		Label(a.L.T("phone.signin.title", name)).Children(func() {
		if len(si.QR) > 0 {
			qrBox(c, si.QR, 148, t.Ink, t.Surface)
		}
		ui.Column(c).Grow(1).Basis(280).MinWidth(0).Gap(t.S3).Children(func() {
			a.heading(c, autospace(a.L.T("phone.signin.title", name)), t.LG)
			a.note(c, a.L.T("phone.signin.lede"))
			ui.Column(c).Gap(2).Padding(t.S3, t.S4).Radius(t.RadiusMD).Background(t.SurfaceSunken).AlignSelf(ui.Start).Children(func() {
				uiText(c, a.L.T("phone.signin.code")).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted)
				uiText(c, spaced(si.UserCode)).FontSize(t.XL + 6).FontWeight(800).FontFeatures("tnum").Label(si.UserCode)
			})
			ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				a.glyph(c, 16, drawClock(t.InkMuted))
				line := a.L.T("phone.signin.waiting")
				if at := store.ParseTime(si.ExpiresAt); !at.IsZero() {
					if m := int(time.Until(at).Minutes() + 0.5); m > 0 {
						line += "  " + a.L.T("phone.signin.valid", m)
					}
					c.After(30 * time.Second)
				}
				uiText(c, line).FontSize(t.SM).TextColor(t.InkSoft).Shrink(1).MinWidth(0)
			})
			ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				if a.buttonFor(c, a.L.T("phone.signin.open"), name, btnPrimary, t.ControlMD, t.Surface) {
					a.openLink(firstNonEmpty(si.VerifyURLComplete, si.VerifyURL))
				}
				if a.buttonFor(c, a.L.T("phone.signin.cancel"), name, btnText, t.ControlMD, t.Surface) {
					a.send(protocol.ConnectionSignInCancel{T: "connection_signin_cancel"})
					a.S.SignIn, p.connecting = nil, false
				}
			})
		})
	})
}

// spaced sets a short code apart for reading aloud: WXYZ-2345 → WXYZ – 2345.
func spaced(code string) string { return strings.ReplaceAll(code, "-", " – ") }

// drainVoice turns the last phone_voice answer into its effect: the
// recording page opens in the browser, or one line says why not.
func (a *App) drainVoice() {
	r := a.S.VoiceResult
	if r == nil {
		return
	}
	a.S.VoiceResult = nil
	switch {
	case r.OK && r.URL != "":
		a.openLink(r.URL)
	case r.OK:
	case r.Reason == "no_voice":
		a.partner.say(a.L.T("phone.voice.not_yet"), noticeInfo, a.Now())
	default:
		a.partner.say(a.L.T("phone.voice.failed"), noticeAlert, a.Now())
	}
}

// phoneCard is the calling connection as one raised group (D289; D193,
// D208): its first row the handset, whether it can call and today's
// calls; the daily limit as a row with its choice at the right edge; what
// Ducter turned off on the provider as quiet check lines; the owner's own
// voice as a row with its switch; and the last line: the rails, 说明 (the
// consent and deleting the voice) and Disconnect, quiet until confirmed.
func (a *App) phoneCard(c *ui.Context, cv protocol.ConnectionView) {
	t := a.T
	p := a.ph()
	pv := cv.Phone
	name := firstNonEmpty(pv.Provider, cv.Name)
	// One readiness table for calls: only an ok connection can call; unreachable (and any state a
	// newer home adds) says it cannot, with the one action that asks again.
	ready := cv.State == "ok"
	down := !ready
	a.group(c, "phone:"+cv.ID, "", "", func() {
		art := "ab_call"
		if down {
			art = "ab_call_later"
		}
		today := a.L.T("phone.card.today.none") // D208: none / one / many
		if pv.Calls == 1 {
			today = a.L.T("phone.card.today.one", money(pv.SpentTodayUSD))
		} else if pv.Calls > 1 {
			today = a.L.T("phone.card.today", pv.Calls, money(pv.SpentTodayUSD))
		}
		// D291: the state word in its ink; today's calls their own muted element at the right edge.
		line, tone := a.L.T("phone.card.ready"), sideDone
		control := func() {
			uiText(c, today).FontSize(t.SM).TextColor(t.InkMuted).FontFeatures("tnum").SingleLine()
		}
		switch {
		case cv.State == "unauthorized":
			line, tone = a.L.T("phone.card.signed_out", name), sideFailed
			control = func() {
				if a.buttonFor(c, a.L.T("phone.signin.reauth"), name, btnSecondary, t.ControlSM, t.Surface) {
					a.send(protocol.ConnectionReauth{T: "connection_reauth", ID: cv.ID})
				}
			}
		case cv.State == "unknown":
			// Not looked at yet (a home just started): a muted "checking", never "can't reach".
			line, tone = a.L.T("phone.card.checking", name), sideMuted
			control = func() {}
		case down:
			line, tone = a.L.T("phone.card.down", name), sideFailed
			control = func() {
				if a.buttonFor(c, a.L.T("acct.retry"), name, btnSecondary, t.ControlSM, t.Surface) {
					a.send(protocol.ConnectionsReq{T: "connections"})
				}
			}
		}
		tile := a.clayTile(c, art, down)
		if strings.EqualFold(name, "Tuwa") {
			tile = a.brandTile(c, "tuwa", down) // D314: the provider by its own mark
		}
		a.headRow(c, "phone:"+cv.ID, tile, name, line, tone, control) // the section says 打电话; the group says who
		a.tileRow(c, "phone-cap", nil, a.L.T("phone.card.cap"), a.L.T("phone.card.cap.help"), func() {
			labels := make([]string, len(phoneCaps))
			sel := -1
			for i, v := range phoneCaps {
				labels[i] = "$" + strconv.Itoa(int(v))
				if v == pv.CapUSD {
					sel = i
				}
			}
			if i := a.choices(c, "phone-cap", a.L.T("phone.card.cap"), labels, sel); i >= 0 {
				pv.CapUSD = phoneCaps[i]
				a.send(protocol.PhoneCap{T: "phone_cap", USD: phoneCaps[i]})
			}
		})
		// D208: what Ducter turned off on the provider, one quiet check line each.
		var off []string
		if r := pv.Rails; r != nil {
			if r.Sampling {
				off = append(off, a.L.T("phone.card.sampling"))
			}
			if r.Shared {
				off = append(off, a.L.T("phone.card.shared"))
			}
		}
		if pv.DoNotCall > 0 {
			off = append(off, a.L.T("phone.card.dnc", pv.DoNotCall))
		}
		if len(off) > 0 {
			a.sep(c)
			ui.Column(c.Key("phone-off")).Gap(t.S2).Padding(t.S4, t.S5).Children(func() {
				ui.Row(c).Gap(t.S3).Children(func() {
					ui.Box(c).Width(40).Shrink(0)
					uiText(c, a.L.T("phone.card.off")).FontSize(t.MD).FontWeight(700).LineHeight(a.leading(1.4))
				})
				for i, s := range off {
					ui.Row(c.Key("phone-off:" + strconv.Itoa(i))).Gap(t.S3).AlignItems(ui.Center).Children(func() {
						a.tileCol(c, func() { a.glyph(c, 14, drawCheck(t.Done.Ink)) })
						uiText(c, s).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.5)).Grow(1).MinWidth(0)
					})
				}
			})
		}
		a.phoneVoice(c, cv)
		if p.voiceAbout {
			a.textBlock(c, "phone-voice-about", func() {
				a.note(c, a.L.T("phone.voice.consent"))
				if v := pv.Voice; v != nil && v.Enrolled && !p.deleting {
					ui.Row(c).Children(func() {
						if a.quietDanger(c, "phone-voice-del", a.L.T("phone.voice.delete"), "") {
							p.deleting = true
						}
					})
				}
			})
			if p.deleting {
				keep, del := a.confirmRow(c, "phone-voice-del", a.L.T("phone.voice.delete.ask"), a.L.T("phone.voice.keep"), a.L.T("phone.voice.delete"), a.L.T("phone.voice.title"))
				if keep {
					p.deleting = false
				}
				if del {
					p.deleting = false
					a.send(protocol.PhoneVoice{T: "phone_voice", Action: "delete"})
				}
			}
		}
		if p.stopping {
			keep, stop := a.confirmRow(c, "phone-stop:"+cv.ID, a.L.T("phone.stop.ask"), a.L.T("phone.voice.keep"), a.L.T("phone.stop.go"), name)
			if keep {
				p.stopping = false
			}
			if stop {
				p.stopping = false
				a.send(protocol.ConnectionRemove{T: "connection_remove", ID: cv.ID})
			}
			return
		}
		a.footRow(c, "phone:"+cv.ID, a.L.T("phone.card.rails"), func() {
			if a.quietButton(c, "phone-voice-about", a.L.T("phone.voice.about"), a.L.T("phone.voice.title"), false, map[bool]int{true: 2, false: 1}[p.voiceAbout]) {
				p.voiceAbout = !p.voiceAbout
			}
			if a.quietDanger(c, "phone-stop:"+cv.ID, a.L.T("phone.stop"), "") {
				p.stopping = true
			}
		})
	})
}

// phoneVoice is 你的声音 / Your voice as one row (D289): recorded on the
// provider's own page (the owner agrees and reads aloud there; Ducter
// never touches audio), then on or off here with its switch.
func (a *App) phoneVoice(c *ui.Context, cv protocol.ConnectionView) {
	t := a.T
	v := cv.Phone.Voice
	if v == nil || !v.Enrolled {
		a.tileRow(c, "phone-voice", nil, a.L.T("phone.voice.title"), a.L.T("phone.voice.none"), func() {
			// Batch D: one state — not recorded shows 去 Tuwa 录 › alone; 录好了 is the
			// one-time confirm after recording (set by the record tap), never resting beside it.
			if a.buttonFor(c, a.L.T("phone.voice.record"), a.L.T("phone.voice.title"), btnSecondary, t.ControlSM, t.Surface) {
				a.ph().voiceBack = true
				a.send(protocol.PhoneVoice{T: "phone_voice", Action: "record"})
			}
			if a.ph().voiceBack {
				if a.quietButton(c, "phone-voice-recorded", a.L.T("phone.voice.recorded"), a.L.T("phone.voice.title"), false, 0) {
					a.ph().voiceBack = false
					a.send(protocol.PhoneVoice{T: "phone_voice", Action: "refresh"})
				}
			}
		})
		return
	}
	a.tileRow(c, "phone-voice", nil, a.L.T("phone.voice.use"), a.L.T("phone.voice.use.help"), func() {
		on := v.On
		if a.switchControl(c, "phone-voice-on", a.L.T("phone.voice.use"), &on) {
			v.On = on
			action := "off"
			if on {
				action = "on"
			}
			a.send(protocol.PhoneVoice{T: "phone_voice", Action: action})
		}
	})
}

// ---------- a call's cards ----------

// callBody is a call's decision inside its card: the Go card (who, what,
// what may and won't be said, the voice, the number it calls from, the
// cost, when) or a question from the line.
func (a *App) callBody(c *ui.Context, d *store.DecisionState) {
	if d.Call.Kind == "question" {
		a.callQuestionBody(c, d)
		return
	}
	t := a.T
	if d.Call.Kind == "sheet" && d.Call.Plan != nil && d.Call.Plan.Sheet != nil {
		// D215: a call sheet: the question, why, the sheet (kept after it's answered: they may
		// still read from it), then 先不打 and 打完了 (Copy number sits by the number).
		a.heading(c, autospace(d.Question), t.XL).LineHeight(1.35)
		a.callSheetBody(c, d, true)
		ui.Column(c).Padding(t.S1, 0, 0, 0).Children(func() {
			a.decisionButtons(c, d, decisionStyle{height: t.ControlMD, quietBg: t.NeedsYou.Surface})
		})
		return
	}
	a.heading(c, autospace(d.Question), t.XL).LineHeight(1.35)
	if d.Call.Plan != nil && d.Resolved == nil && d.Pending == "" {
		a.callPlanBody(c, d)
	}
	ui.Column(c).Padding(t.S1, 0, 0, 0).Children(func() {
		a.decisionButtons(c, d, decisionStyle{height: t.ControlMD, quietBg: t.NeedsYou.Surface})
	})
}

// callFactsCard is the Go card's facts under the partner's question in the
// conversation, on the needs-you surface like a routine's facts.
func (a *App) callFactsCard(c *ui.Context, d *store.DecisionState) {
	t := a.T
	ui.Column(c.Key("callfacts:"+d.DecisionID)).MaxWidth(t.BubbleMeasure).Gap(t.S3).Padding(t.S4, t.S4).Radius(t.RadiusLG).
		Background(t.NeedsYou.Surface).Shadow(0, t.Raised.Y, 0, 0, t.NeedsYou.Ledge).Children(func() {
		if d.Call.Kind == "sheet" && d.Call.Plan.Sheet != nil {
			a.callSheetBody(c, d, false) // the partner just said why
			return
		}
		a.callPlanBody(c, d)
	})
}

// callSheetBody is a call sheet (D215): why Ducter can't call (while it's
// open), the number with Copy number (the Mac can't dial), what for, the
// first words set apart as the line to speak, then the questions, what may
// be given, what not to share, what to note down.
func (a *App) callSheetBody(c *ui.Context, d *store.DecisionState, why bool) {
	t := a.T
	pl := d.Call.Plan
	s := pl.Sheet
	p := a.ph()
	if why && d.Resolved == nil && d.Pending == "" {
		key := "call.sheet.why"
		if s.Why == "own" {
			key = "call.sheet.why.own" // D278: 你来打 / You call
		}
		uiText(c, autospace(a.L.T(key))).FontSize(t.SM).TextColor(t.NeedsYou.Ink).LineHeight(a.leading(1.45))
	}
	row := func(key, label string, lines []string) {
		if len(lines) == 0 {
			return
		}
		ui.Row(c.Key("sheet:" + key)).Gap(t.S3).AlignItems(ui.Baseline).Children(func() {
			uiText(c, label).FontSize(t.SM).TextColor(t.InkMuted).Width(84).Shrink(0)
			ui.Column(c).Gap(2).Grow(1).MinWidth(0).Children(func() {
				for i, l := range lines {
					uiText(c.Key(i), autospace(l)).FontSize(t.MD).TextColor(t.Ink).LineHeight(a.leading(1.45))
				}
			})
		})
	}
	ui.Column(c.Key("sheet:" + d.DecisionID)).Gap(t.S3).Children(func() {
		ui.Column(c).Gap(t.S2).Padding(t.S3, t.S4).Radius(t.RadiusMD).Background(t.Surface).Children(func() {
			ui.Row(c.Key("sheet:number")).Gap(t.S3).AlignItems(ui.Center).Children(func() {
				uiText(c, a.L.T("call.number")).FontSize(t.SM).TextColor(t.InkMuted).Width(84).Shrink(0)
				uiText(c, prettyNumber(pl.To)).FontSize(t.MD).FontWeight(700).TextColor(t.Ink).FontFeatures("tnum").Grow(1).MinWidth(0)
				label := a.L.T("call.sheet.copy")
				if at, ok := p.copied[d.DecisionID]; ok && a.Now().Sub(at) < 2*time.Second {
					label = a.L.T("call.sheet.copied")
					c.After(2 * time.Second)
				}
				if a.buttonFor(c.Key("copy"), label, pl.Name, btnText, t.ControlSM, t.Surface) {
					c.WriteClipboard(pl.To)
					p.copied[d.DecisionID] = a.Now()
				}
			})
			row("goal", a.L.T("call.goal"), []string{pl.Goal})
		})
		ui.Column(c.Key("sheet:open")).Gap(t.S1).Padding(t.S3, t.S4).Radius(t.RadiusMD).Background(t.SurfaceSunken).Children(func() {
			uiText(c, a.L.T("call.sheet.open")).FontSize(t.XS).FontWeight(800).TextColor(t.InkMuted)
			uiText(c, autospace(s.Open)).FontSize(t.LG).FontWeight(700).TextColor(t.Ink).LineHeight(a.leading(1.45))
		})
		if len(s.Ask)+len(pl.Say)+len(s.Dont)+len(s.Note) > 0 {
			ui.Column(c).Gap(t.S2).Padding(t.S3, t.S4).Radius(t.RadiusMD).Background(t.Surface).Children(func() {
				row("ask", a.L.T("call.sheet.ask"), s.Ask)
				row("say", a.L.T("call.say"), pl.Say)
				row("dont", a.L.T("call.sheet.dont"), s.Dont)
				row("note", a.L.T("call.sheet.note"), s.Note)
			})
		}
		if d.Resolved == nil && d.Pending == "" {
			a.callSheetDial(c, d)
		}
	})
}

// callSheetDial is 在 Pixel Fold 上拨打 / Call on Pixel Fold (D278): the Mac
// can't dial, but the Ducter app on the person's Android phone can; the line
// under it says how the phone took it.
func (a *App) callSheetDial(c *ui.Context, d *store.DecisionState) {
	t := a.T
	pl := d.Call.Plan
	cur := a.S.Dials[d.Call.CallID]
	list := a.dialers()
	if len(list) == 0 && cur == nil {
		return
	}
	ui.Column(c.Key("sheet:dial")).Gap(t.S2).Children(func() {
		if len(list) > 0 {
			ph := list[0]
			name := phoneName(ph.Name)
			ui.Row(c).Children(func() {
				if a.buttonFor(c.Key("dial"), a.L.T("call.sheet.dial.on", name), pl.Name, btnPrimary, t.ControlSM, t.NeedsYou.Surface) && (cur == nil || cur.Phase != "asking") {
					if a.S.Dials == nil {
						a.S.Dials = map[string]*store.Dial{}
					}
					a.S.Dials[d.Call.CallID] = &store.Dial{Phase: "asking", Phone: name}
					a.send(protocol.HandsetDialReq{T: "handset_dial", CallID: d.Call.CallID, Device: ph.ID})
				}
			})
		}
		if line, warn := a.dialLine(cur); line != "" {
			ink := t.InkSoft
			if warn {
				ink = t.Failed.Ink
			}
			uiText(c, line).FontSize(t.SM).TextColor(ink).LineHeight(a.leading(1.45)).Role(ui.RoleStatus)
		}
	})
}

// dialLine says how the phone took a dial (the web's dialWords).
func (a *App) dialLine(d *store.Dial) (string, bool) {
	if d == nil {
		return "", false
	}
	name := firstNonEmpty(phoneName(d.Phone), "Android")
	switch d.Phase {
	case "asking":
		return a.L.T("call.sheet.dialing", name), false
	case "done":
		switch d.How {
		case "dialer":
			return a.L.T("call.sheet.dialer", name), false
		case "note":
			return a.L.T("call.sheet.noted", name), false
		}
		return a.L.T("call.sheet.rang", name), false
	}
	switch d.Reason {
	case "timeout":
		return a.L.T("call.sheet.dialtimeout", name), true
	case "no_phone":
		return a.L.T("call.sheet.nophone", name), true
	}
	return a.L.T("call.sheet.dialfail", name), true
}

// callPlanBody is the facts, a warning when there is one, the opening line
// and the provider's own summary behind a fold.
func (a *App) callPlanBody(c *ui.Context, d *store.DecisionState) {
	t := a.T
	pl := d.Call.Plan
	a.callFacts(c, d)
	if pl.Note != "" {
		ui.Row(c).Gap(t.S2).AlignItems(ui.Start).Children(func() {
			a.glyph(c, 16, drawBang(t.NeedsYou.Ink))
			uiText(c, pl.Note).FontSize(t.SM).FontWeight(700).TextColor(t.NeedsYou.Ink).Grow(1).MinWidth(0)
		})
	}
	uiText(c, a.L.T("call.opens", a.S.PersonaName)).FontSize(t.SM).TextColor(t.NeedsYou.Ink).LineHeight(a.leading(1.45))
	if pl.Summary != "" {
		p := a.ph()
		if a.disclosureRow(c, "callsum:"+d.DecisionID, a.L.T("call.summary"), "", p.summary[d.DecisionID]) {
			p.summary[d.DecisionID] = !p.summary[d.DecisionID]
		}
		if p.summary[d.DecisionID] {
			a.providerWording(c, pl.Summary)
		}
	}
}

// summaryLabels maps the provider's own "Key: value" labels to ours (D208);
// the values stay exactly as the provider wrote them.
var summaryLabels = []struct{ prefix, key string }{
	{"calling from", "call.from"}, {"may tell them", "call.say"}, {"may share", "call.say"}, {"must not", "call.mustnot"},
	{"private", "call.keep"}, {"scope", "call.sum.scope"}, {"goal", "call.goal"}, {"voice", "call.voice"},
	{"when", "call.when"}, {"from", "call.from"}, {"to", "call.number"},
}

// summaryRows reads the provider's summary as label/value lines, or nil
// when it isn't written that way (then it shows as is).
func (a *App) summaryRows(text string) [][2]string {
	var rows [][2]string
	for _, ln := range strings.Split(strings.TrimSpace(text), "\n") {
		ln = strings.TrimSpace(strings.TrimLeft(ln, "-\u2022* ")) // a provider's Markdown list marker
		if ln == "" {
			continue
		}
		i := strings.Index(ln, ":")
		if i <= 0 || i > 32 {
			return nil
		}
		k, v := strings.TrimSpace(ln[:i]), strings.TrimSpace(ln[i+1:])
		label := k
		lk := strings.ToLower(k)
		for _, m := range summaryLabels {
			if strings.HasPrefix(lk, m.prefix) {
				label = a.L.T(m.key)
				if m.prefix == "when" && lk != "when" {
					// "When in UTC" → 什么时候（UTC） / When (UTC)
					zone := strings.TrimPrefix(strings.TrimSpace(strings.Trim(k[4:], " ()")), "in ")
					label = fmt.Sprintf(a.L.T("words.paren"), label, zone)
				}
				break
			}
		}
		rows = append(rows, [2]string{label, v})
	}
	if len(rows) < 2 {
		return nil
	}
	return rows
}

// providerWording is the provider's own confirmation, secondary: label and
// value lines when it reads that way, else the text as is.
func (a *App) providerWording(c *ui.Context, text string) {
	t := a.T
	rows := a.summaryRows(text)
	if rows == nil {
		uiText(c, text).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.5)).Padding(0, t.S3)
		return
	}
	ui.Column(c.Key("callsum-rows")).Gap(t.S1).Padding(t.S2, t.S3).Radius(t.RadiusMD).Background(t.SurfaceSunken).Children(func() {
		for i, r := range rows {
			r := r
			ui.Row(c.Key(i)).Gap(t.S3).AlignItems(ui.Baseline).Children(func() {
				uiText(c, r[0]).FontSize(t.XS).TextColor(t.InkMuted).Width(84).Shrink(0)
				uiText(c, r[1]).FontSize(t.SM).TextColor(t.InkSoft).Grow(1).MinWidth(0).LineHeight(a.leading(1.45))
			})
		}
	})
}

// callAnswered is how a question from the line was answered, in words.
func (a *App) callAnswered(d *store.DecisionState) string {
	text := ""
	if d.Resolved != nil {
		if d.Resolved.By == "default" {
			return a.L.T("decision.resolved.default")
		}
		text = d.Resolved.Text
	}
	switch text {
	case "yes":
		text = a.L.T("call.q.yes")
	case "no":
		text = a.L.T("call.q.no")
	}
	if text == "" {
		return a.L.T("call.q.sent")
	}
	return a.L.T("call.q.sent.v", text)
}

// callWaitWords is why a call waits (D208), or "".
func (a *App) callWaitWords(pl *protocol.CallPlan) string {
	if pl.At == "" || pl.Wait == nil {
		return ""
	}
	switch pl.Wait.Why {
	case "callee":
		return a.L.T("call.wait.callee", pl.Wait.Their, pl.Wait.Then)
	case "late":
		return a.L.T("call.wait.late", pl.Wait.Their, pl.Wait.Then)
	case "quiet":
		return a.L.T("call.wait.quiet")
	}
	return ""
}

// callFacts is the Go card's table: one fact a line, the label muted; under
// When, why it waits and (D208) 现在就打 / Call now when the owner may.
func (a *App) callFacts(c *ui.Context, d *store.DecisionState) {
	t := a.T
	pl := d.Call.Plan
	voice := a.L.T("call.voice.ducter")
	if pl.Voice == "owner" {
		voice = a.L.T("call.voice.owner")
	}
	when := a.L.T("call.when.now")
	if at := store.ParseTime(pl.At); !at.IsZero() {
		when = a.L.T("call.when.at", a.when(at.Local()))
		if r := []rune(when); len(r) > 0 && r[0] >= 'a' && r[0] <= 'z' {
			when = strings.ToUpper(string(r[0])) + string(r[1:]) // "Tomorrow 9:00 (your time)"
		}
	}
	mins := strconv.FormatFloat(pl.Minutes, 'f', -1, 64)
	rows := [][2]string{
		{a.L.T("call.number"), prettyNumber(pl.To)},
		{a.L.T("call.goal"), pl.Goal},
		{a.L.T("call.say"), strings.Join(pl.Say, a.L.T("acct.sep"))},
		{a.L.T("call.keep"), pl.Keep},
		{a.L.T("call.mustnot"), strings.Join(pl.MustNot, a.L.T("acct.sep"))},
		{a.L.T("call.voice"), voice},
		{a.L.T("call.from"), a.callFrom(pl)},
		{a.L.T("call.about"), a.callAbout(pl, mins)},
		{a.L.T("call.when"), when},
	}
	ui.Column(c).Gap(t.S2).Padding(t.S3, t.S4).Radius(t.RadiusMD).Background(t.Surface).Children(func() {
		for _, r := range rows {
			if r[1] == "" {
				continue
			}
			r := r
			ui.Row(c.Key("fact:" + r[0])).Gap(t.S3).AlignItems(ui.Baseline).Children(func() {
				uiText(c, r[0]).FontSize(t.SM).TextColor(t.InkMuted).Width(84).Shrink(0)
				uiText(c, autospace(r[1])).FontSize(t.MD).TextColor(t.Ink).Grow(1).MinWidth(0).LineHeight(a.leading(1.45)).FontFeatures("tnum")
			})
		}
		why := a.callWaitWords(pl)
		if why == "" {
			return
		}
		open := d.Resolved == nil && d.Pending == ""
		ui.Row(c.Key("fact:wait")).Gap(t.S3).AlignItems(ui.Center).Wrap().Padding(0, 0, 0, 84+t.S3).Children(func() {
			uiText(c, autospace(why)).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.45)).Grow(1).Basis(180).MinWidth(0)
			if pl.CanNow && open && a.buttonFor(c.Key("callnow"), a.L.T("call.now"), d.Question, btnSecondary, t.ControlSM, t.Surface) {
				a.ph().now[d.DecisionID] = true
				d.Pending, d.AnsweredAt = "go", a.Now()
				a.markRead()
				a.send(protocol.CallNow{T: "call_now", CallID: d.Call.CallID})
			}
		})
	})
}

// callQuestionBody is a question from the line: who asks, the question,
// the likely answers as buttons, a reply in the owner's own words, and the
// 90 s the line waits.
func (a *App) callQuestionBody(c *ui.Context, d *store.DecisionState) {
	t := a.T
	p := a.ph()
	who := ""
	if call := a.S.Call(d.Call.CallID); call != nil {
		who = call.Plan.Name
	}
	ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
		a.glyph(c, 18, drawAsk(t.NeedsYou.Ink))
		head := a.L.T("call.q.title")
		if who != "" {
			head = a.L.T("call.q.title.who", who)
		}
		uiText(c, head).FontSize(t.SM).FontWeight(800).TextColor(t.NeedsYou.Ink)
	})
	a.heading(c, autospace(d.Question), t.XL+2).LineHeight(1.35)
	if d.Resolved != nil || d.Pending != "" {
		ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			a.glyph(c, 16, drawCheck(t.InkMuted))
			uiText(c, a.callAnswered(d)).FontSize(t.SM).FontWeight(700).TextColor(t.InkSoft)
		})
		return
	}
	ui.Row(c.Key("callq:" + d.DecisionID)).Gap(t.S2).Wrap().AlignItems(ui.Center).Children(func() {
		if d.Call.YesNo {
			if a.buttonFor(c, a.L.T("call.q.yes"), d.Question, btnPrimary, t.ControlMD, t.NeedsYou.Surface) {
				a.Decide(d.DecisionID, "reply", "yes")
			}
			if a.buttonFor(c, a.L.T("call.q.no"), d.Question, btnSecondary, t.ControlMD, t.NeedsYou.Surface) {
				a.Decide(d.DecisionID, "reply", "no")
			}
			return
		}
		for i, ch := range d.Call.Choices {
			kind := btnSecondary
			if i == 0 {
				kind = btnPrimary
			}
			if a.buttonFor(c.Key("ch:"+ch), ch, d.Question, kind, t.ControlMD, t.NeedsYou.Surface) {
				a.Decide(d.DecisionID, "reply", ch)
			}
		}
	})
	draft := p.answer[d.DecisionID]
	send := func(text string) {
		if text = strings.TrimSpace(text); text != "" {
			a.Decide(d.DecisionID, "reply", text)
			p.answer[d.DecisionID] = ""
		}
	}
	ui.Row(c.Key("callq-say:"+d.DecisionID)).Gap(t.S2).Padding(t.S1, t.S1, t.S1, t.S3).Radius(t.RadiusMD).Background(t.Surface).Children(func() {
		ui.TextArea(c, &draft).Lines(1, 3).MinHeight(0).Placeholder(a.L.T("call.q.reply")).
			Background(ui.Transparent).Border(0, ui.Transparent).Padding(t.S2, 0).Grow(1).FontSize(t.MD).
			OnTextKey(func(k ui.TextKey) bool {
				if k.Key == ui.KeyEnter && k.Mods == 0 {
					send(k.Text())
					k.SetText("")
					return true
				}
				return false
			})
		st := sendEmpty
		if strings.TrimSpace(draft) != "" {
			st = sendReady
		}
		if a.sendButton(c, a.L.T("composer.send"), t.ControlMD, st) {
			send(draft)
			draft = ""
		}
	})
	p.answer[d.DecisionID] = draft
	uiText(c, a.L.T("call.q.foot")).FontSize(t.XS).TextColor(t.NeedsYou.Ink)
}

// openCallQuestions are the questions from a live line nobody answered yet.
func (a *App) openCallQuestions() []*store.DecisionState {
	var out []*store.DecisionState
	for _, d := range a.S.OpenDecisions() {
		if d.Call != nil && d.Call.Kind == "question" {
			out = append(out, d)
		}
	}
	return out
}

// pinnedCallQuestion says whether a decision is a question from the line
// still open: it sits above the composer, not in the scroll.
func (a *App) pinnedCallQuestion(id string) bool {
	d := a.S.Decisions[id]
	return d != nil && d.Call != nil && d.Call.Kind == "question" && d.Resolved == nil && d.Pending == ""
}

// callQuestionsAboveComposer puts an open question from the line on top of
// the conversation: someone is waiting on the phone.
func (a *App) callQuestionsAboveComposer(c *ui.Context) {
	for _, d := range a.openCallQuestions() {
		d := d
		a.aboveComposer(c, func() { a.decisionCard(c.Key("callq-pin:"+d.DecisionID), d, "") })
	}
}

// ---------- On hand: a call's row ----------

// shownCalls are the calls On hand lists as rows: not the ones held, and
// not one whose card (Go, or a question) already stands in Needs you.
func (a *App) shownCalls() []protocol.CallBody {
	var out []protocol.CallBody
	for _, cl := range a.S.Calls() {
		switch {
		case cl.State == protocol.CallHeld:
			continue
		case cl.State == protocol.CallNeedsGo && cl.DecisionID != "" && a.S.Decisions[cl.DecisionID] != nil:
			continue
		case cl.State == protocol.CallAsking && cl.Question != nil && a.S.Decisions[cl.Question.DecisionID] != nil:
			continue
		}
		out = append(out, cl)
	}
	return out
}

// callRows are the calls under On hand's header: what each is doing now.
func (a *App) callRows(c *ui.Context) {
	t := a.T
	calls := a.shownCalls()
	if len(calls) == 0 {
		return
	}
	ui.Column(c.Key("calls")).Gap(t.S3).Children(func() {
		ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Children(func() {
			a.heading(c, a.L.T("call.lane"), t.XL)
			a.heading(c, fmt.Sprint(len(calls)), t.XL).TextColor(t.InkMuted).FontFeatures("tnum")
		})
		for _, cl := range calls {
			a.callRow(c.Key("call:"+cl.CallID), cl)
		}
	})
}

// callTitle is a call's row in words, by its state.
func (a *App) callTitle(cl protocol.CallBody, now time.Time) string {
	n := cl.Plan.Name
	if cl.State == protocol.CallNeedsGo && cl.Plan.From == "self" {
		return a.L.T("call.row.sheet", n) // D215: a call sheet, for the owner to call
	}
	switch cl.State {
	case protocol.CallWaiting:
		at := store.ParseTime(cl.Plan.At)
		if at.IsZero() {
			return a.L.T("call.row.calling", n)
		}
		return a.L.T("call.row.waiting", a.when(at.Local()), n)
	case protocol.CallFailed:
		if cl.Reason == "call_failed" {
			return a.L.T("call.row.call_failed", n) // D208: dialed, didn't connect
		}
		return a.L.T("call.row.failed", n)
	case protocol.CallNeedsGo, protocol.CallCalling, protocol.CallTalking, protocol.CallAsking, protocol.CallDone, protocol.CallUncertain, protocol.CallAutomated, protocol.CallNoAnswer, protocol.CallCancelled:
		return a.L.T("call.row."+cl.State, n)
	}
	return n
}

// callClock is how long a live call has run, its own muted element beside
// the row's title (D291), or "".
func callClock(cl protocol.CallBody, now time.Time) string {
	since := store.ParseTime(cl.TalkingSince)
	if cl.State != protocol.CallTalking || since.IsZero() {
		return ""
	}
	s := int(now.Sub(since).Seconds())
	if s < 0 {
		s = 0
	}
	return fmt.Sprintf("%d:%02d", s/60, s%60)
}

// callFailWords is why a call failed (D208): the provider's own words when it
// gave them, never "refused" unless it refused.
func (a *App) callFailWords(cl protocol.CallBody) string {
	r := firstNonEmpty(cl.Reason, "provider")
	words := strings.TrimSpace(cl.Error)
	if strings.HasPrefix(strings.ToLower(words), "the provider") {
		words = "" // Ducter's own placeholder, not the provider's words
	}
	if (r == "provider" || r == "call_failed") && words != "" {
		return a.L.T("call.why."+r+".v", words)
	}
	return a.L.T("call.why." + r)
}

// callSub is the line under a call's row title (D208).
func (a *App) callSub(cl protocol.CallBody) string {
	ended := protocol.CallEnded(cl.State)
	if cl.Plan.From == "self" && ended {
		return firstNonEmpty(cl.Outcome, a.L.T("call.self")) // D215: how their own call went, in their words
	}
	var parts []string
	switch {
	case cl.State == protocol.CallFailed:
		parts = append(parts, a.callFailWords(cl))
	case cl.State == protocol.CallCancelled && cl.Reason == "too_long":
		parts = append(parts, a.L.T("call.why.too_long"))
	case cl.State == protocol.CallAutomated && cl.Hint == "":
		parts = append(parts, a.L.T("call.auto.plain"))
	case cl.State == protocol.CallWaiting && cl.Plan.Wait != nil:
		if cl.Plan.Wait.Why == "quiet" {
			parts = append(parts, a.L.T("call.row.wait.quiet"))
		} else {
			parts = append(parts, a.L.T("call.row.wait.callee", cl.Plan.Wait.Then))
		}
	case cl.Outcome != "" && cl.State != protocol.CallAutomated:
		parts = append(parts, cl.Outcome)
	case !ended:
		if cl.Plan.From == protocol.OwnPhone {
			parts = append(parts, a.L.T("call.sub.own", prettyNumber(cl.Plan.To)))
		} else {
			parts = append(parts, prettyNumber(cl.Plan.To))
		}
	}
	if cl.Hint == "screening" && (cl.State == protocol.CallAutomated || cl.State == protocol.CallNoAnswer || cl.State == protocol.CallFailed) {
		parts = append(parts, a.L.T("call.auto.screening"))
	}
	return strings.Join(parts, "\n")
}

func (a *App) callRow(c *ui.Context, cl protocol.CallBody) {
	t := a.T
	p := a.ph()
	now := a.Now()
	ended := protocol.CallEnded(cl.State)
	live := cl.State == protocol.CallCalling || cl.State == protocol.CallTalking || cl.State == protocol.CallAsking
	if cl.State == protocol.CallTalking {
		c.After(time.Second)
	}
	title := a.callTitle(cl, now)
	bg, ink := t.Surface, t.Ink
	switch {
	case live:
		bg, ink = t.Working.Surface, t.Working.Ink
	case cl.State == protocol.CallFailed:
		bg, ink = t.Failed.Surface, t.Failed.Ink
	}
	row := ui.Column(c).Gap(t.S2).Padding(t.S4).Radius(t.RadiusLG).Background(bg).Label(title)
	if !ended {
		row.Shadow(0, t.Raised.Y, t.Raised.Blur, 0, t.Raised.Color)
	} else {
		row.Border(1, t.LineSoft)
	}
	row.Children(func() {
		ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Children(func() {
			art := "ab_call"
			if ended {
				art = "ab_call_later"
			}
			if bmp := theme.Clay(art); bmp != nil {
				ui.Image(c, bmp).Size(26, 36).Shrink(0).AccessHidden(true)
			}
			ui.Column(c).Gap(2).Grow(1).MinWidth(0).Children(func() {
				uiText(c, autospace(title)).FontSize(t.MD).FontWeight(800).TextColor(ink).MaxLines(2).FontFeatures("tnum")
				if sub := a.callSub(cl); sub != "" {
					uiText(c, autospace(sub)).FontSize(t.SM).TextColor(t.InkSoft).MaxLines(5).LineHeight(a.leading(1.45))
				}
			})
			if clock := callClock(cl, now); clock != "" {
				uiText(c, clock).FontSize(t.SM).TextColor(t.InkMuted).FontFeatures("tnum").Shrink(0)
			}
			switch {
			case cl.State == protocol.CallWaiting:
				if a.buttonFor(c, a.L.T("call.cancel"), cl.Plan.Name, btnText, t.ControlSM, bg) {
					a.send(protocol.CallCancel{T: "call_cancel", CallID: cl.CallID})
				}
			case live:
				if a.buttonFor(c, a.L.T("call.hangup"), cl.Plan.Name, btnSecondary, t.ControlSM, bg) {
					a.send(protocol.CallCancel{T: "call_cancel", CallID: cl.CallID})
				}
			case cl.State == protocol.CallFailed && cl.PayURL != "":
				if a.buttonFor(c, a.L.T("call.pay"), cl.Plan.Name, btnSecondary, t.ControlSM, bg) {
					a.openLink(cl.PayURL)
				}
			case ended && cl.State != protocol.CallFailed:
				if a.moreButton(c, "callmore:"+cl.CallID, a.L.T("living.details"), p.open[cl.CallID]) {
					p.open[cl.CallID] = !p.open[cl.CallID]
				}
			}
		})
		if ended && p.open[cl.CallID] {
			a.callResult(c, cl)
		}
	})
}

// callResult is an ended call opened in place: the outcome as reported,
// the summary, what was agreed, the transcript behind a fold, length and cost.
func (a *App) callResult(c *ui.Context, cl protocol.CallBody) {
	t := a.T
	p := a.ph()
	ui.Column(c.Key("callres:"+cl.CallID)).Gap(t.S2).Padding(t.S2, 0, 0, 39).Children(func() {
		if cl.State == protocol.CallAutomated && cl.Outcome != "" {
			uiText(c, autospace(cl.Outcome)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.5)) // the provider's words
		}
		if cl.Summary != "" {
			uiText(c, autospace(cl.Summary)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.5))
		}
		if len(cl.Agreed) > 0 {
			uiText(c, a.L.T("call.agreed")).FontSize(t.XS).FontWeight(800).TextColor(t.InkMuted)
			for _, s := range cl.Agreed {
				ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
					a.glyph(c, 14, drawCheck(t.Done.Ink))
					uiText(c, autospace(s)).FontSize(t.SM).TextColor(t.Ink).Grow(1).MinWidth(0)
				})
			}
		}
		if len(cl.Transcript) > 0 {
			if a.disclosureRow(c, "callscript:"+cl.CallID, a.L.T("call.transcript"), "", p.script[cl.CallID]) {
				p.script[cl.CallID] = !p.script[cl.CallID]
			}
			if p.script[cl.CallID] {
				ui.Column(c).Gap(t.S1).Padding(t.S2, t.S3).Radius(t.RadiusMD).Background(t.SurfaceSunken).Children(func() {
					for i, ln := range cl.Transcript {
						who := a.S.PersonaName
						if ln.Who == "them" {
							who = a.L.T("call.them")
						}
						ln := ln
						ui.Row(c.Key(i)).Gap(t.S3).AlignItems(ui.Baseline).Children(func() {
							uiText(c, who).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).Width(52).Shrink(0)
							uiText(c, autospace(ln.Text)).FontSize(t.SM).TextColor(t.Ink).Grow(1).MinWidth(0)
						})
					}
				})
			}
		}
		if cl.DurationSec != nil {
			s := int(*cl.DurationSec)
			cost := ""
			if cl.CostUSD != nil {
				cost = "$" + money(*cl.CostUSD)
			}
			a.facts(c, t.XS, t.InkMuted, a.L.T("call.length", s/60, s%60), cost)
		}
	})
}
