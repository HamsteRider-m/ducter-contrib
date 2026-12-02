package views

import (
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// TestCustomFigurePicker (#374, D-PENDING): Settings › 伙伴's 它的样子 for a
// partner wearing a folder of the person's own: the folder is the first
// chip and the chosen one, named by its folder; picking a built-in sends
// it, and the folder's chip stays, so picking it sends the folder back. A
// folder whose frames the Mac doesn't have (unusable) shows no chip.
func TestCustomFigurePicker(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.LocaleFixed = true
	owl := protocol.CustomFigureInfo{Slug: "owl", Name: "Hoot", Tint: "none", Poses: []string{"idle"}, Format: "png"}
	lark := protocol.CustomFigureInfo{Slug: "lark", Name: "Lark", Poses: []string{"idle"}, Format: "png"}
	frame := func(fig string) protocol.ServerFrame {
		return protocol.ServerFrame{T: "partners", Shown: "default", Figures: []protocol.CustomFigureInfo{owl, lark},
			Partners: []protocol.PartnerInfo{{ID: "default", Name: "Ducter", Look: "sand"}, {ID: "p2", Name: "咕咕", Look: "sky", Figure: fig}}}
	}
	app.Receive(frame("owl"))
	owlPack(t, "none") // as if fetched; lark's frames never came
	app.Receive(settingsFrame())
	app.openTab(TabPartner)
	tt := ui.NewTesterWith(app.View, 1150, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	app.partners.editing = "p2"
	d513Frames(tt)
	ownLabel := app.L.T("partners.figure.label", "Hoot", app.L.T("partners.figure.yours"))
	bunLabel := app.L.T("partners.figure.label", app.L.T("partners.figure.bun"), app.L.T("partners.figure.air.bun"))
	chosen := func(label string) bool {
		t.Helper()
		info, ok := tt.Access(label)
		if !ok {
			t.Fatalf("no chip %q: %q", label, tt.Texts())
		}
		return info.Selected || info.Checked
	}
	if !chosen(ownLabel) || chosen(bunLabel) {
		t.Fatalf("the folder's chip is not the chosen one")
	}
	if _, ok := tt.Access(app.L.T("partners.figure.label", "Lark", app.L.T("partners.figure.yours"))); ok {
		t.Errorf("a folder the Mac has no frames for shows a chip")
	}
	pick := func(label, want string) {
		t.Helper()
		*sent = nil
		if err := tt.Click(label); err != nil {
			t.Fatal(err)
		}
		d513Frames(tt)
		for _, f := range *sent {
			if s, ok := f.(protocol.PartnerSet); ok && s.ID == "p2" && s.Figure == want {
				return
			}
		}
		t.Errorf("click %q: no partner_set to %s: %+v", label, want, *sent)
	}
	pick(bunLabel, "bun")
	app.Receive(frame("bun"))
	d513Frames(tt)
	if chosen(ownLabel) || !chosen(bunLabel) {
		t.Errorf("after the bun: the folder still chosen, or the bun not")
	}
	pick(ownLabel, "owl")
	app.Receive(frame("owl"))
	d513Frames(tt)
	if !chosen(ownLabel) {
		t.Errorf("the folder isn't chosen again")
	}
	if !hasText(tt, app.L.T("said.figure", "Hoot")) {
		t.Errorf("the partner's word doesn't name the folder: %q", tt.Texts())
	}
}
