package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Issue #340: shots of Replies in with 我用的语言 / Languages I write in,
// Mac at 1180, zh and en, light and dark: the pane, a 2x crop of the card,
// the open list, and the guessed state. A shot run only:
//
//	DUCTER_SHOTS_DIR=<.shots/issue340> DUCTER_SHOTS_340=1 go test ./internal/views -run Issue340Shots
func TestIssue340Shots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS_340") == "" {
		t.Skip("DUCTER_SHOTS_340 not set")
	}
	dir := shotsDir(t)
	for _, l := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, state := range []string{"chosen", "guessed", "open"} {
				app, _ := iaApp(t, l)
				f := settingsFrame()
				f.Settings.Name = "Ducter"
				f.Settings.Brain = &protocol.Brain{Harness: "claude-code", Model: "opus"}
				if state == "guessed" {
					f.Settings.Languages = &protocol.YourLanguages{Tags: []string{"pt", "en"}, By: "inferred", Heard: []string{"pt"}}
				} else {
					f.Settings.Languages = &protocol.YourLanguages{Tags: []string{"pt-BR", "en"}, By: "chosen"}
				}
				app.Receive(f)
				app.OpenPartner()
				tt := ui.NewTesterWith(app.View, 1180, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				paper := "light"
				if dark {
					tt.SetDark(true)
					paper = "dark"
				}
				tt.SetScale(2)
				settle := func() {
					tt.Frame()
					for i := 0; i < 8; i++ {
						tt.Advance(100 * time.Millisecond)
					}
				}
				settle()
				row := map[i18n.Lang]string{i18n.ZH: "我用的语言", i18n.EN: "Languages I write in"}[l]
				r, ok := tt.Find(row)
				if !ok {
					t.Fatalf("%s: no %q", l, row)
				}
				if state == "open" {
					shown := map[i18n.Lang]string{i18n.ZH: "Português (Brasil)、English", i18n.EN: "Português (Brasil), English"}[l]
					if err := tt.Click(shown); err != nil {
						t.Fatal(err)
					}
					settle()
				}
				// The card: from the group title above Replies in to below the row (and the list, open).
				h := 260
				if state == "open" {
					h = 520
				}
				top := max(0, int(r.Y)-170)
				img := tt.Image()
				sc := float32(img.Bounds().Dx()) / 1180
				clip := image.Rect(0, int(float32(top)*sc), img.Bounds().Dx(), min(img.Bounds().Dy(), int(float32(top+h)*sc)))
				out := image.NewRGBA(image.Rect(0, 0, clip.Dx(), clip.Dy()))
				draw.Draw(out, out.Bounds(), img, clip.Min, draw.Src)
				write := func(name string, m image.Image) {
					fp, err := os.Create(filepath.Join(dir, name))
					if err != nil {
						t.Fatal(err)
					}
					_ = png.Encode(fp, m)
					fp.Close()
				}
				write(fmt.Sprintf("mac-1180-%s-%s-%s-card.png", l, paper, state), out)
				if state == "chosen" {
					// The pane at the window's height (the shots stay under 4096 on a side).
					pane := image.NewRGBA(image.Rect(0, 0, img.Bounds().Dx(), min(img.Bounds().Dy(), int(1600*sc))))
					draw.Draw(pane, pane.Bounds(), img, image.Point{}, draw.Src)
					write(fmt.Sprintf("mac-1180-%s-%s-pane.png", l, paper), pane)
				}
			}
		}
	}
}
