package views

// D715 (tapnow): the shots of the Keep page at 1000, 1180 and 1400, zh and en, light and
// dark, 2x, with the tap's busy, failed and timed-out states as frames. Headless rendering only.
// Set DUCTER_TAPNOW_SHOTS=1 to write them into .shots/tapnow/ (D75: not in git).
//
//	go test ./internal/views -run TapnowShots -count=1
//	DUCTER_TAPNOW_SHOTS=1 go test ./internal/views -run TapnowShots -count=1

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestTapnowShots(t *testing.T) {
	if os.Getenv("DUCTER_TAPNOW_SHOTS") == "" {
		t.Skip("DUCTER_TAPNOW_SHOTS=1 to write the shots")
	}
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		dir = filepath.Join("..", "..", "..", "..", ".shots", "tapnow")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			theme := "light"
			if dark {
				theme = "dark"
			}
			for _, w := range []int{1000, 1180, 1400} {
				app, tt, sent := tapnowApp(t, lang)
				app.Now = func() time.Time { return pastNow }
				tt.SetSize(w, 1700)
				tt.SetScale(2)
				tt.SetDark(dark)
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(120 * time.Millisecond)
				}
				write := func(name string) {
					f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-keep-%d-%s-%s-%s.png", w, lang, theme, name)))
					if err != nil {
						t.Fatal(err)
					}
					_ = png.Encode(f, tt.Image())
					f.Close()
				}
				write("after")
				// The tap's busy state: the release ask's Go, the frame it landed in.
				title := "修 #10932 的 lint，等 e2e 重跑"
				goName := spoken(app.L, app.L.T("keep.item.release"), title)
				if err := tt.Click(goName); err != nil {
					t.Fatalf("%s %d: %v", lang, w, err)
				}
				tt.Frame()
				if err := tt.Click(goName); err != nil {
					t.Fatalf("%s %d: no Go: %v", lang, w, err)
				}
				tt.Frame()
				tt.Frame()
				write("busy")
				// Core's no: the why in one line, the control tappable again.
				var id string
				for _, f := range *sent {
					if a, ok := f.(protocol.TaskAction); ok && a.Action == "end" {
						id = a.ClientID
					}
				}
				if id == "" {
					t.Fatalf("%s %d: no action id", lang, w)
				}
				app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_10932", Action: "end", OK: false, ClientID: id, Message: "它没接。"})
				tt.Frame()
				tt.Frame()
				write("failed")
				// A tap with no answer: the gentle line after the wait, never a stuck spinner.
				clock := pastNow
				app.Now = func() time.Time { return clock }
				if err := tt.Click(goName); err != nil { // the row's button opens the ask again
					t.Fatalf("%s %d: tap after failure: %v", lang, w, err)
				}
				tt.Frame()
				if err := tt.Click(goName); err != nil { // and its Go is the tap
					t.Fatalf("%s %d: Go after failure: %v", lang, w, err)
				}
				tt.Frame()
				tt.Frame()
				clock = clock.Add(actWait + time.Second)
				tt.Frame()
				tt.Frame()
				write("timeout")
			}
		}
	}
}
