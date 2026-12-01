package views

import (
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// TestD589TalkingSitsWithTheActions: the partner you're talking with says 正在聊 at its row's
// trailing edge, on the same row as the row's own act (Batch B: the whole row opens its edit;
// there is no 换到 and no separate 修改 button).
func TestD589TalkingSitsWithTheActions(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		ps := d568Partners(lang)
		app, _ := d568App(t, lang, ps, "p4")
		_, tt := figsOf(t, app, TabPartner)
		talk, ok := tt.Find(app.L.T("partners.talking"))
		if !ok {
			t.Fatalf("%s: no %q in %q", lang, app.L.T("partners.talking"), tt.Texts())
		}
		// Every row's whole body is one button labelled 修改 and the partner's name.
		var bounds []ui.Rect
		for _, p := range ps {
			label := spoken(app.L, app.L.T("partners.change"), p.Name)
			found := false
			for _, e := range tt.AccessAll() {
				if e.Role == ui.RoleButton && asSaid(e.Name) == asSaid(label) {
					bounds = append(bounds, e.Bounds)
					found = true
				}
			}
			if !found {
				t.Fatalf("%s: %s's row is not the 修改 act", lang, p.Name)
			}
		}
		// 正在聊 sits on the shown partner's row: the row's own act holds its mid line.
		mid := talk.Y + talk.H/2
		near := false
		for _, b := range bounds {
			if b.Y <= mid && mid <= b.Y+b.H {
				near = true
			}
		}
		if !near {
			t.Errorf("%s: 正在聊 (y %.0f) is not on the row whose body is the act", lang, talk.Y)
		}
	}
}
