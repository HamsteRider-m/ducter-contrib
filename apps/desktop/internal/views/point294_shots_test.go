package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D704 (#294, HamsteRider-m): the Mac app window's 点选 / Point, shot in its
// states: at rest (one quiet 点选 beside 修改), point mode on with two pins and
// their notes in the page, and the edit composer with the pins as chips. The
// test renderer has no web view, so the page states come from headless Chrome
// (apps/web/shot-point294.ts writes .shots/point294/mac-pages/); the native head
// and foot are this view's own.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/point294 \
//	DUCTER_APP_PAGES=<repo>/.shots/point294/mac-pages \
//	go test ./internal/views -run Point294Shots
func TestPoint294Shots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	pages := os.Getenv("DUCTER_APP_PAGES")
	if pages == "" {
		t.Skip("DUCTER_APP_PAGES=<dir> names the page stills")
	}
	still := func(name string, stage int, lang i18n.Lang, mode string) *ui.Bitmap {
		f, err := os.Open(filepath.Join(pages, fmt.Sprintf("page-%d-%s-%s%s.png", stage, lang, mode, name)))
		if err != nil {
			return nil
		}
		defer f.Close()
		img, err := png.Decode(f)
		if err != nil {
			return nil
		}
		return ui.NewBitmap(img)
	}
	w := func(lang i18n.Lang, zh, en string) string { return appWords(lang, zh, en) }
	points := func(lang i18n.Lang) []protocol.AppPoint {
		return []protocol.AppPoint{
			{ID: "p1", Selector: "#total", Name: w(lang, "¥1,734", "$1,734"), Text: w(lang, "¥1,734", "$1,734"), Note: w(lang, "把合计放大", "Make the total bigger")},
			{ID: "p2", Selector: "#next", Name: w(lang, "最大的一笔：酒店 ¥1,212", "Biggest: 酒店 $1,212"), Text: w(lang, "最大的一笔：酒店 ¥1,212", "Biggest: 酒店 $1,212"), Note: w(lang, "这一行小一点", "Make this line smaller")},
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := "light"
			if dark {
				mode = "dark"
			}
			for _, width := range []int{600, 1150} {
				stage := width - 32
				tag := fmt.Sprintf("%d-%s-%s", width, lang, mode)
				app, _ := shelfApp(t, lang, shelfFixture(lang), nil)
				if dark {
					app.T = theme.PebbleDark()
				}
				// The window names the app the stills show (the spend app).
				apps := shelfFixture(lang)
				apps[0].Name = w(lang, "这个月的花销", "Spending this month")
				apps[0].Summary = w(lang, "5 笔，合计 ¥1,734", "5 costs, ¥1,734 in all")
				apps[0].Opened = time.Now().UTC().Add(-time.Hour).Format(time.RFC3339)
				app.Receive(protocol.ServerFrame{T: "apps", AppsF: &protocol.AppsFrame{T: "apps", Apps: apps}})
				win := app.NewAppWin("a1b2c3")
				render := func() *ui.Tester {
					tt := ui.NewTesterWith(app.AppWinView(win), width, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: AppWinHeadH, Left: 78})
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(120 * time.Millisecond)
					}
					return tt
				}
				// At rest: nothing under the app.
				win.compose, win.pointing, win.points = false, false, nil
				win.Still = still("-rest", stage, lang, mode)
				tt := render()
				tt.Move(float32(width)/2, 400)
				shotTester(t, tt, "mac-rest-"+tag)
				// Point mode on: the page shows the two pins, the head says 点选 is pressed.
				win.Still = still("", stage, lang, mode)
				win.pointing = true
				tt = render()
				tt.Move(float32(width)/2, 400)
				shotTester(t, tt, "mac-pins-"+tag)
				// The edit composer: the pins as chips above the words.
				win.pointing = false
				win.compose = true
				win.points = points(lang)
				win.Still = still("-rest", stage, lang, mode)
				tt = render()
				tt.Move(float32(width)/2, 400)
				shotTester(t, tt, "mac-composer-"+tag)
			}
		}
	}
}
