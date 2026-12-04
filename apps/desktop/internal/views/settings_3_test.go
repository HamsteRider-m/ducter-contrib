package views

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Settings pass 3 on the Mac: About's one 更新 comes after what it updates and the order it takes;
// an add row says what the thing is for only while its list is empty; D822's switch is found by
// 找设置 / Find a setting by its own words. The web's twin is apps/web/test/settings-3.test.ts.

func TestSettings3UpdateAfterWhatItUpdates(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, _ := uaApp(t, lang, &protocol.UpdateAllView{Offer: uaItems()}, false)
		L := app.L
		tt.SetSize(1150, 1800)
		for i := 0; i < 5; i++ {
			tt.Advance(150 * time.Millisecond)
			tt.Frame()
		}
		row, ok := tt.Find(L.T("upall.item.ducter", "hel"))
		if !ok {
			t.Fatalf("%s: no offer row: %q", lang, tt.Texts())
		}
		order, ok := findText(tt, app.updAllOrder())
		if !ok {
			t.Fatalf("%s: no order note: %q", lang, tt.Texts())
		}
		btn, ok := tt.Find(L.T("upall.button"))
		if !ok {
			t.Fatalf("%s: no 更新: %q", lang, tt.Texts())
		}
		if !(row.Y < order.Y && order.Y < btn.Y) {
			t.Errorf("%s: want the row (%.0f), then the order (%.0f), then 更新 (%.0f)", lang, row.Y, order.Y, btn.Y)
		}
	}
}

func TestSettings3AddRowWhyOnlyWhileEmpty(t *testing.T) {
	if afWhy(0, "why") != "why" || afWhy(2, "why") != "" {
		t.Fatal("an add row's why is said only while its list is empty")
	}
}

func TestSettings3MemTalkFindable(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := homeApp(t, lang, false)
		q := map[i18n.Lang]string{i18n.ZH: "我们聊过的", i18n.EN: "what we talk about"}[lang]
		hits := app.setFind(q)
		if len(hits) == 0 || hits[0].e.id != "memtalk" {
			t.Errorf("%s: %q finds %v, want memtalk first", lang, q, hits)
		}
		if syn := map[i18n.Lang]string{i18n.ZH: "聊天记录", i18n.EN: "chat history"}[lang]; len(app.setFind(syn)) == 0 {
			t.Errorf("%s: %q finds nothing", lang, syn)
		}
	}
}
