package views

import (
	"fmt"
	"image"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING (#353): a connection write that goes without asking is a row under
// 不用问我的 on Settings › Partner: the action, where (the connection), whether
// Done for you can undo it, their words or their tap, and 收回. A write set to
// Never is a row too, and its 收回 sends connection_never. Done for you shows
// Undo only where an inverse exists (write_undo) and says plainly where none does.
//
//	DUCTER_WRITEGOES_SHOTS=/Users/weyl/dev/ducter/.shots/without-asking-writes go test ./internal/views -run TestWriteGoes
func TestWriteGoesOnPartner(t *testing.T) {
	dir := os.Getenv("DUCTER_WRITEGOES_SHOTS")
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		var two d322Case
		for _, k := range d322Cases() {
			if k.name == "two-agents" {
				two = k
			}
		}
		app, sent := d322App(t, lang, two)
		tt := ui.NewTesterWith(app.View, 1180, 4200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		frames := func() {
			for i := 0; i < 3; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
		}
		frames()
		said := map[i18n.Lang]string{i18n.ZH: "往清单里加待办不用问我", i18n.EN: "adding to-dos to my list, don't ask me"}[lang]
		w := func(zh, en string) string { return pastWord(lang, zh, en) }
		addT, doneT, shareT := w("添加待办", "Add a to-do"), w("完成待办", "Complete a to-do"), w("分享待办", "Share a to-do")
		app.Receive(protocol.ServerFrame{T: "rules",
			StandingList: []protocol.StandingView{
				{ID: "st_add", Action: "connection_write", Text: said, CreatedAt: "2026-12-01T05:08:00Z", Conn: &protocol.ConnGo{ConnectionID: "c1", Connection: "Tasks", Action: "add_task", Title: addT, Kind: "write"}},
				{ID: "st_tag", Action: "connection_write", Text: said, CreatedAt: "2026-12-01T05:08:00Z", Conn: &protocol.ConnGo{ConnectionID: "c1", Connection: "Tasks", Action: "tag_task", Kind: "write"}},
				{ID: "st_done", Action: "connection_write", Text: L.T("always.do"), By: "tap", CreatedAt: "2026-12-01T05:08:00Z", Conn: &protocol.ConnGo{ConnectionID: "c1", Connection: "Tasks", Action: "complete_task", Title: doneT, Kind: "write", Inverse: &protocol.ConnInverse{Action: "reopen_task", By: "service"}}},
			},
			Nevers: []protocol.ConnNever{{ConnectionID: "c1", Connection: "Tasks", Action: "share_task", Title: shareT, Kind: "message"}, {ConnectionID: "c1", Connection: "Tasks", Action: "send_message", Kind: "message"}},
		})
		frames()
		if err := tt.Click(L.T("partner.trust.title")); err != nil {
			t.Fatalf("%s: open 要不要先问: %v", lang, err)
		}
		frames()
		for _, want := range []string{
			L.T("standing.write", addT), L.T("standing.write.where", "Tasks"), L.T("standing.write.noUndo"), L.T("standing.said", said),
			L.T("standing.write", doneT), L.T("standing.write.undo"), L.T("standing.tapped", L.T("always.do")),
			L.T("standing.write.any", "Tasks"), L.T("standing.never", shareT), L.T("standing.never.message", "Tasks"),
		} {
			if !hasText(tt, want) {
				t.Fatalf("%s: no %q in %q", lang, want, tt.Texts())
			}
		}
		// Never the tool id, raw or spaced.
		for _, s := range tt.Texts() {
			for _, id := range []string{"add_task", "add task", "tag_task", "tag task", "share_task", "share task", "send_message", "send message"} {
				if strings.Contains(s, id) {
					t.Fatalf("%s: an action id is shown: %q", lang, s)
				}
			}
		}
		if dir != "" {
			_ = os.MkdirAll(dir, 0o755)
			for _, mode := range []string{"light", "dark"} {
				app.Local.SetAppearance(mode)
				tt.SetScale(2)
				frames()
				r, ok := tt.Find(L.T("standing.title"))
				if !ok {
					t.Fatalf("%s: the title isn't drawn", lang)
				}
				img := tt.Image()
				sub := img.SubImage(image.Rect(0, int((r.Y-430)*2), 1180*2, int((r.Y+470)*2)))
				d596Write(t, dir, fmt.Sprintf("mac-settings-1180-%s-%s-2x", lang, mode), sub)
				tt.SetScale(1)
			}
			app.Local.SetAppearance("system")
			frames()
		}
		n := len(*sent)
		if err := tt.Click(spoken(L, L.T("standing.revoke"), L.T("standing.never", shareT))); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		frames()
		got := false
		for _, f := range (*sent)[n:] {
			if r, ok := f.(protocol.ConnectionNever); ok && r.T == "connection_never" && r.ConnectionID == "c1" && r.Action == "share_task" && !r.On {
				got = true
			}
		}
		if !got {
			t.Fatalf("%s: Take back sent no connection_never: %#v", lang, (*sent)[n:])
		}
	}
}

func TestWriteGoesDoneForYou(t *testing.T) {
	dir := os.Getenv("DUCTER_WRITEGOES_SHOTS")
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, sent := pastApp(t, lang)
		app.OpenDid()
		at := pastNow.Add(-time.Hour).UTC().Format(time.RFC3339)
		said := map[i18n.Lang]string{i18n.ZH: "往清单里加待办不用问我", i18n.EN: "adding to-dos to my list, don't ask me"}[lang]
		w := func(zh, en string) string { return pastWord(lang, zh, en) }
		items := []protocol.DidItem{
			{ID: "e1", Kind: "changed", Sub: "write", At: at, Via: "Tasks", Line: w("勾掉「取快递」", "Tick off “pick up the parcel”"), Who: protocol.DidWho{By: "you"}, Go: &protocol.DidGo{By: "said", At: at, Words: L.T("always.do"), Tapped: true}, Where: &protocol.DidWhere{Kind: "home", Name: "Tasks"}, UndoWrite: &protocol.DidUndoWrite{CallID: "cc_1"}},
			{ID: "e2", Kind: "changed", Sub: "write", At: at, Via: "Tasks", Line: w("加上「买牛奶」", "Add “milk”"), Who: protocol.DidWho{By: "you"}, Go: &protocol.DidGo{By: "said", At: at, Words: said}, Where: &protocol.DidWhere{Kind: "home", Name: "Tasks"}, NoUndo: true},
		}
		app.Receive(didResult(items, items, ""))
		tt := didTester(app)
		for _, want := range []string{L.T("did.noUndo"), L.T("did.go.tapped", L.T("always.do")), L.T("did.go.said", said)} {
			if !hasText(tt, want) {
				t.Fatalf("%s: no %q in %q", lang, want, tt.Texts())
			}
		}
		didNoJoined(t, tt.Texts())
		undos := 0
		for _, s := range tt.Texts() {
			if s == L.T("did.undo") {
				undos++
			}
		}
		if undos != 1 {
			t.Fatalf("%s: %d Undo (only where an inverse exists): %q", lang, undos, tt.Texts())
		}
		if dir != "" {
			for _, mode := range []string{"light", "dark"} {
				app.Local.SetAppearance(mode)
				tt.SetScale(2)
				tt.Frame()
				tt.Frame()
				img := tt.Image()
				d596Write(t, dir, fmt.Sprintf("mac-did-1280-%s-%s-2x", lang, mode), img.SubImage(image.Rect(0, 0, 1280*2, 700*2)))
				tt.SetScale(1)
			}
			app.Local.SetAppearance("system")
			tt.Frame()
		}
		if err := tt.Click(spoken(L, L.T("did.undo"), app.didLine(&items[0]))); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		u, ok := lastPast[protocol.WriteUndo](*sent)
		if !ok || u.CallID != "cc_1" || u.T != "write_undo" {
			t.Fatalf("%s: Undo sent %#v", lang, u)
		}
	}
}
