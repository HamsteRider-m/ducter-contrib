package views

import (
	"math"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D707 (setcalm): a Settings card's left-aligned clay action sits on the card's text column.
// The update offer is the card that had `textRow`'s text-button pull on a clay button: its face
// began 12 left of the title and notes. The shadow and the ledge may overhang; the clay face may not.
// The button's box is its face; its label names it (the accessible name is the button's).
func TestSettingsCardActionFaceOnTextColumn(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := uaApp(t, lang, &protocol.UpdateAllView{Offer: uaItems()}, false)
		L := app.L
		for _, w := range []int{1000, 1150, 1400} {
			tt.SetSize(w, 1800)
			for i := 0; i < 5; i++ {
				tt.Advance(150 * time.Millisecond)
				tt.Frame()
			}
			title, ok := tt.Find(L.T("upall.item.ducter", "hel"))
			if !ok {
				t.Fatalf("%s %d: no card row: %q", lang, w, tt.Texts())
			}
			face, ok := tt.Find(L.T("upall.button"))
			if !ok {
				t.Fatalf("%s %d: no 全部更新: %q", lang, w, tt.Texts())
			}
			if face.W < 40 || face.H < 36 {
				t.Fatalf("%s %d: %q is not the button's face: %+v", lang, w, L.T("upall.button"), face)
			}
			if d := math.Abs(float64(face.X) - float64(title.X)); d > 1 {
				t.Fatalf("%s %d: the clay face starts at %.1f, the card's text column at %.1f (%.1f off)", lang, w, face.X, title.X, float64(face.X)-float64(title.X))
			}
		}
	}
}

// Batch E: one left edge in each pane head — the partner's lede, its note and 怎么做到的 all start
// on the lede's text column (past the face), never the page edge.
func TestPaneHeadOneLeftEdge(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1180, 1400} {
			app, tt := setPolish3Tester(t, lang, w, seedRestingChats, TabChats)
			lede, ok := findText(tt, app.paneSay(TabChats, ""))
			if !ok {
				t.Fatalf("%s %d: no lede: %q", lang, w, tt.Texts())
			}
			note, ok := findText(tt, app.L.T("chats.goes"))
			if !ok {
				t.Fatalf("%s %d: no note: %q", lang, w, tt.Texts())
			}
			how, ok := tt.Find(app.L.T("how.more"))
			if !ok {
				t.Fatalf("%s %d: no 怎么做到的: %q", lang, w, tt.Texts())
			}
			for name, r := range map[string]ui.Rect{"note": note, "how": how} {
				if d := math.Abs(float64(r.X - lede.X)); d > 1 {
					t.Fatalf("%s %d: the %s starts at %.1f, the lede at %.1f (%.1f off)", lang, w, name, r.X, lede.X, float64(r.X-lede.X))
				}
			}
		}
	}
}
