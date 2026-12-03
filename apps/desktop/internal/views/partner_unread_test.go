package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #407 (D-PENDING): a partner's words not read yet (a plain report that
// needs nothing) leave a quiet dot on its row, at the trailing edge of the name line; the
// conversation in view never has one; reading it takes it away; and the dot
// is never a count: no needs-you number, no Dock badge, no total moves.

// unreadPartners is d513's four, with 小家's last words a report it posted
// that needs nothing (unread), 小新's a question (unread), and the shown
// default's own new reply (unread, but in view).
func unreadPartners(lang i18n.Lang) []protocol.PartnerInfo {
	ps := d513Partners(lang)
	zh := lang == i18n.ZH
	pick := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	ps[0].Unread = true
	ps[1].Unread = true
	ps[1].Last = &protocol.PartnerLast{Text: pick("这周的家务和药都看过了，没有要你处理的。", "This week's chores and prescriptions are checked; nothing needs you."), At: "2026-11-24T06:00:00Z"}
	ps[3].Unread = true
	ps[3].Name = pick("小新管账单报销和保险的事", "Bills and insurance desk") // a long name: cut before the dot, never under it
	ps[3].Last = &protocol.PartnerLast{Text: pick("让司机重开那张打车发票吗？", "Ask for the taxi receipt to be reissued?"), At: "2026-11-24T05:00:00Z"}
	return ps
}

func unreadApp(t *testing.T, lang i18n.Lang, w int, partners []protocol.PartnerInfo) (*App, *ui.Tester) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: partners})
	app.Receive(protocol.ServerFrame{T: "events", Events: d541Talk(map[i18n.Lang]string{i18n.ZH: "工作", i18n.EN: "Work"}[lang], 1000, 60)})
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Asks: []protocol.PartnerAsk{
		{Persona: "p2", DecisionID: "d_home", Question: "约周六 9:30 吗？", At: "2026-11-24T04:00:00Z"},
		{Persona: "p4", DecisionID: "d_money", Question: "让司机重开那张打车发票吗？", At: "2026-11-24T05:00:00Z"},
	}}})
	tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	d513Frames(tt)
	return app, tt
}

func TestPartnerNewDotRule(t *testing.T) {
	p := protocol.PartnerInfo{ID: "p2", Unread: true}
	if !protocol.PartnerNewDot(p, "default") || protocol.PartnerNewDot(p, "p2") || !protocol.PartnerNewDot(p, "") {
		t.Fatal("the dot: unread and not the conversation in view")
	}
	if protocol.PartnerNewDot(protocol.PartnerInfo{ID: "p2"}, "") {
		t.Fatal("nothing new, no dot")
	}
}

func TestPartnerUnreadDot(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1400, 1000} {
			app, tt := unreadApp(t, lang, w, unreadPartners(lang))
			L := app.L
			ps := app.S.Partners
			// 小家 (a report that needs nothing, one ask of its own) and 小新 say so.
			if _, ok := tt.Find(L.T("partners.new", L.T("partners.switch.asks", ps[1].Name, 1))); !ok {
				t.Errorf("%s %d: 小家's row doesn't say it has something new: %q", lang, w, tt.Texts())
			}
			if _, ok := tt.Find(L.T("partners.new", L.T("partners.switch.asks", ps[3].Name, 1))); !ok {
				t.Errorf("%s %d: 小新's row doesn't say it has something new", lang, w)
			}
			// 多比 has nothing new; the default is in view.
			if _, ok := tt.Find(L.T("partners.switch", ps[2].Name)); !ok {
				t.Errorf("%s %d: 多比's row changed", lang, w)
			}
			if _, ok := tt.Find(L.T("partners.here", ps[0].Name)); !ok {
				t.Errorf("%s %d: the shown partner carries a dot", lang, w)
			}
			// Read (the frame comes back without unread): the dot goes.
			app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: d513Partners(lang)})
			d513Frames(tt)
			if _, ok := tt.Find(L.T("partners.new", L.T("partners.switch.asks", ps[1].Name, 1))); ok {
				t.Errorf("%s %d: read, the dot stays", lang, w)
			}
		}
	}
}

// TestPartnerUnreadNeverCounts: the dot never enters the person's one count:
// each row's number, the bar's, the Dock badge and On hand's head stay what
// they were when every partner has something new.
func TestPartnerUnreadNeverCounts(t *testing.T) {
	counts := func(app *App) []int {
		out := []int{app.WaitingCount(), len(app.needsYou()), app.barNeeds(app.S.Board())}
		for _, p := range app.S.Partners {
			out = append(out, app.partnerNeeds(p))
		}
		return out
	}
	app, tt := unreadApp(t, i18n.ZH, 1400, d513Partners(i18n.ZH))
	before := counts(app)
	all := d513Partners(i18n.ZH)
	for i := range all {
		all[i].Unread = true
	}
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: all})
	d513Frames(tt)
	if after := counts(app); fmt.Sprint(after) != fmt.Sprint(before) {
		t.Fatalf("the dot moved a count: %v, was %v", after, before)
	}
}

// TestPartnerUnreadShots: before/after evidence for the lead.
// DUCTER_SHOTS_DIR=<repo>/.shots/partner-unread SHOT_TAG=after go test ./internal/views -run PartnerUnreadShots
func TestPartnerUnreadShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS_DIR") == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	tag := os.Getenv("SHOT_TAG")
	if tag == "" {
		tag = "after"
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1400, 1000} {
			app, tt := unreadApp(t, lang, w, unreadPartners(lang))
			for _, mode := range []string{"", "thin", "hidden"} {
				if w == 1000 && mode != "" {
					continue
				}
				for _, look := range []string{"light", "dark"} {
					app.Local.SetAppearance(look)
					app.setRail(mode)
					app.rail.changed = app.Now().AddDate(-1, 0, 0)
					d513Frames(tt)
					name := mode
					if name == "" {
						name = "full"
					}
					base := fmt.Sprintf("mac-%s-%s-%d-%s-%s", tag, name, w, lang, look)
					d302Write(t, tt, base)
					// 2x crops: a row with the dot (小家) and one without (多比), or the bar's stack.
					tt.SetScale(2)
					d513Frames(tt)
					img := tt.Image()
					sc := float32(img.Bounds().Dx()) / float32(w)
					crop := func(r ui.Rect, pad float32, suffix string) {
						rr := image.Rect(int((r.X-pad)*sc), int((r.Y-pad)*sc), int((r.X+r.W+pad)*sc), int((r.Y+r.H+pad)*sc)).Intersect(img.Bounds())
						out := image.NewRGBA(image.Rect(0, 0, rr.Dx(), rr.Dy()))
						draw.Draw(out, out.Bounds(), img, rr.Min, draw.Src)
						f, err := os.Create(filepath.Join(shotsDir(t), base+"-"+suffix+"@2x.png"))
						if err != nil {
							t.Fatal(err)
						}
						defer f.Close()
						if err := png.Encode(f, out); err != nil {
							t.Fatal(err)
						}
					}
					L := app.L
					ps := app.S.Partners
					if mode == "hidden" {
						for _, k := range []string{L.T("partners.new", L.T("partners.back.asks", 2)), L.T("partners.back.asks", 2)} {
							if r, ok := tt.Find(k); ok {
								crop(r, 14, "stack")
								break
							}
						}
					} else {
						for _, k := range []string{L.T("partners.new", L.T("partners.switch.asks", ps[1].Name, 1)), L.T("partners.switch.asks", ps[1].Name, 1)} {
							if r, ok := tt.Find(k); ok {
								crop(r, 6, "row-new")
								break
							}
						}
						if r, ok := tt.Find(L.T("partners.switch", ps[2].Name)); ok {
							crop(r, 6, "row-plain")
						}
						if r, ok := tt.Find(L.T("partners.new", L.T("partners.switch.asks", ps[3].Name, 1))); ok {
							crop(r, 6, "row-long")
						}
					}
					tt.SetScale(1)
				}
			}
			app.setRail("")
			app.Local.SetAppearance("system")
		}
	}
}
