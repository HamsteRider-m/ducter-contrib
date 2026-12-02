package views

// D-PENDING: the past conversation's 想起了 card on the Mac, at 1000 and 1400 (and the card at 2x),
// zh and en, light and dark: the lines the answer leaned on with who said each, 不再显示这条 beside
// Open. Before: the same fixture without lines (an older line; today's card). Fixtures only
// (threadApp), never a real Mem.
//
//	DUCTER_THREADLINES_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/mem-next-150/after/mac \
//	  go test ./internal/views -run ThreadLinesShots -v
//	DUCTER_THREADLINES_SHOTS=1 DUCTER_THREADLINES_BEFORE=1 DUCTER_SHOTS_DIR=<repo>/.shots/mem-next-150/before/mac \
//	  go test ./internal/views -run ThreadLinesShots -v
import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

func TestThreadLinesShots(t *testing.T) {
	if os.Getenv("DUCTER_THREADLINES_SHOTS") == "" {
		t.Skip("DUCTER_THREADLINES_SHOTS=1 to write the shots")
	}
	before := os.Getenv("DUCTER_THREADLINES_BEFORE") == "1"
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := threadApp(t, lang, !before)
		for _, w := range []struct {
			w, h  int
			scale float32
			name  string
		}{{1000, 900, 1, "1000"}, {1400, 900, 1, "1400"}, {1000, 900, 2, "1000-2x"}} {
			tt := ui.NewTesterWith(app.View, w.w, w.h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			if w.scale != 1 {
				tt.SetScale(w.scale)
			}
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			settle := func() {
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
			}
			app.recall.open = 10
			d302Both(t, app, tt, settle, fmt.Sprintf("thread-card-%s", w.name), lang)
			app.recall.open = 0
		}
	}
}
