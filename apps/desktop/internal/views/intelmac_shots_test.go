// D688: Intel Macs run the same app. The lend sheet's Mac kind is the one place its words
// changed from "Apple silicon (M1 or later)" to "a Mac, Apple silicon or Intel, macOS 13 or later".
// The shots show that line in both languages and both papers, at 2x.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../../.shots/intelmac/after/mac go test ./internal/views -run IntelMacShots
package views

import (
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

func TestIntelMacShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	dir := shotsDir(t)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			app, tt, _ := lendApp(t, lang, 1400, 900)
			tt.SetScale(2)
			tt.SetDark(dark)
			app.openLend()
			lendFrame(tt)
			paper := "light"
			if dark {
				paper = "dark"
			}
			save := func(name string) {
				f, err := os.Create(filepath.Join(dir, name))
				if err != nil {
					t.Fatal(err)
				}
				if err := png.Encode(f, tt.Image()); err != nil {
					f.Close()
					t.Fatal(err)
				}
				f.Close()
			}
			save("lend-" + string(lang) + "-" + paper + ".png")
			app.lend.kind = "mac"
			lendFrame(tt)
			save("lend-" + string(lang) + "-" + paper + "-mac-line.png")
		}
	}
}
