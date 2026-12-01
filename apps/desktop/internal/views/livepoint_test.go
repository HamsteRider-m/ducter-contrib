package views

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #294 Phase 3 on the Mac: 点选 / Point in a watch of a task's tab. On, a
// click on the frame asks the home (live_point) and never goes in; the pin
// comes back as a chip in the task's composer, outlined on the frame for a
// moment; nothing there says so; Esc lets Point go; the task's next words
// carry the pins as task_send.points.
func TestLivePointToTaskChips(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			app, sent := iaApp(t, lang)
			app.Status = client.Connected
			app.LocaleFixed = true
			title := pick(lang, "在 Greenleaf 上找 V60 滤纸", "Find V60 filter paper on Greenleaf")
			app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{
				TaskID: "t_buy", Title: title, Harness: "codex", Attention: protocol.Working, Place: protocol.Place{Kind: "browser", Device: "local"},
			}}}})
			tt := ui.NewTesterWith(app.View, 1150, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			if dark {
				tt.SetDark(true)
				for i := 0; i < 8; i++ {
					tt.Advance(100 * time.Millisecond)
				}
			}
			tt.Frame()
			app.OpenWatch("t_buy")
			data, w, h := testFrame(t)
			app.Receive(protocol.ServerFrame{T: "live", ID: "lv1", DecisionID: protocol.WatchLive, State: "open", URL: "https://shop.example.com/p/v60-filters", Width: w, Height: h, Turn: "agent", TaskID: "t_buy", Task: &protocol.LiveTask{Title: title, Harness: "codex"}})
			app.Receive(protocol.ServerFrame{T: "live_frame", ID: "lv1", Seq: 1, Data: data, Width: w, Height: h})
			tt.Frame()
			tt.Frame()
			point := app.L.T("app.point")
			if !hasText(tt, point) {
				t.Fatalf("%s: no Point in the watch: %q", lang, tt.Texts())
			}
			if err := tt.Click(point); err != nil {
				t.Fatal(err)
			}
			tt.Frame()
			if !app.live.pointing || !hasText(tt, app.L.T("live.point.hint")) {
				t.Fatalf("%s: Point didn't turn on: %v %q", lang, app.live.pointing, tt.Texts())
			}
			// A click on the frame is a question, never input.
			*sent = nil
			r, ok := tt.Find(app.L.T("live.point.hint"))
			_ = r
			if !ok {
				t.Fatal("no hint")
			}
			tt.ClickAt(575, 300)
			tt.Frame()
			req, ok := lastSent[protocol.LivePointReq](*sent)
			if !ok || req.ID != "lv1" || req.X <= 0 || req.X >= 1 || req.Y <= 0 || req.Y >= 1 || req.Pin == "" {
				t.Fatalf("%s: live_point %+v (%v)", lang, req, *sent)
			}
			if _, in := lastSent[protocol.LiveInputReq](*sent); in {
				t.Fatalf("%s: a click while pointing went into the page", lang)
			}
			pin := func(id, name, note string) protocol.AppPoint {
				return protocol.AppPoint{ID: id, Selector: "button.add", Role: "button", Name: name, Text: name, Note: note,
					Page: &protocol.AppPointPage{URL: "https://shop.example.com/p/v60-filters", Route: "/p/v60-filters", Viewport: "1000×700", In: "browser"}}
			}
			app.Receive(protocol.ServerFrame{T: "live_point", LivePoint: &protocol.LivePoint{ID: "lv1", Pin: req.Pin,
				Point: ptrPoint(pin(req.Pin, pick(lang, "加入购物车", "Add to cart"), "")), Box: &protocol.LiveBox{X: 0.42, Y: 0.36, W: 0.18, H: 0.07}}})
			tt.Frame()
			if got := app.taskPointsOf("t_buy"); len(got) != 1 || got[0].Page == nil || got[0].Page.In != "browser" {
				t.Fatalf("%s: task points %+v", lang, got)
			}
			paper := map[bool]string{false: "light", true: "dark"}[dark]
			quoteShot(t, tt, fmt.Sprintf("mac-%s-%s-1150-live-point", lang, paper))
			// Nothing there: said, and no chip.
			app.Receive(protocol.ServerFrame{T: "live_point", LivePoint: &protocol.LivePoint{ID: "lv1", Pin: "b-none"}})
			tt.Frame()
			if len(app.taskPointsOf("t_buy")) != 1 {
				t.Errorf("%s: an empty answer added a chip", lang)
			}
			tt.Key(0, ui.KeyEscape)
			tt.Frame()
			if app.live.pointing {
				t.Errorf("%s: Esc didn't let Point go", lang)
			}
			if app.S.Live == nil {
				t.Fatalf("%s: Esc closed the live view instead of Point", lang)
			}
			app.CloseLive(false)
			// The task's composer: the chips, up to eight, with long names and notes.
			for i := 2; i <= 8; i++ {
				name := pick(lang, "数量选择器里的第二个规格按钮", "The second size button in the quantity picker")
				note := ""
				if i%3 == 0 {
					note = pick(lang, "这里换成 100 张装，别选 40 张的", "switch this to the 100-sheet pack, not the 40")
				}
				app.addTaskPoint("t_buy", pin(fmt.Sprintf("b%d", i), name, note))
			}
			app.OpenTask("t_buy")
			tt.Frame()
			tt.Frame()
			for _, width := range []int{1000, 1150, 1400} {
				tt.SetSize(width, 860)
				tt.Frame()
				tt.Frame()
				quoteShot(t, tt, fmt.Sprintf("mac-%s-%s-%d-task-points-8", lang, paper, width))
			}
			if !hasText(tt, appPointLabel(pin("x", pick(lang, "加入购物车", "Add to cart"), ""))) || !hasText(tt, app.L.T("app.point.clear")) {
				t.Fatalf("%s: the task composer shows no chips: %q", lang, tt.Texts())
			}
			*sent = nil
			if !app.SendToTask("t_buy", "") {
				t.Fatalf("%s: pins alone didn't send", lang)
			}
			s, ok := lastSent[protocol.TaskSend](*sent)
			if !ok || len(s.Points) != 8 || s.Points[0].Page == nil || !strings.HasPrefix(s.Points[0].Page.URL, "https://shop.example.com") {
				t.Fatalf("%s: task_send %+v", lang, s)
			}
			if len(app.taskPointsOf("t_buy")) != 0 {
				t.Errorf("%s: the pins stayed after the send", lang)
			}
			// A resend carries them too.
			if sd := app.S.Tasks["t_buy"].Sends; len(sd) == 0 || len(sd[len(sd)-1].Points) != 8 {
				t.Errorf("%s: the send kept no pins for a resend", lang)
			}
		}
	}
}

func ptrPoint(p protocol.AppPoint) *protocol.AppPoint { return &p }
