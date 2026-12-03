package views

import (
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #395: an HTML file opens as its page: the whole file goes to the page's
// own web view (App.PageView), 看原文 shows its source, a page whose parts
// load from elsewhere says so, and the web view goes with the sheet.
func TestFileViewerPage(t *testing.T) {
	app, h, _ := fileApp(t, i18n.ZH)
	tt := mediaTester(app, 1100, 900)
	var made [][]byte
	let := 0
	app.PageView = func(html []byte) (ui.NativeWebView, func()) {
		made = append(made, html)
		return nil, func() { let++ }
	}
	doc := "<!doctype html><title>覆盖率</title><script src=\"https://cdn.jsdelivr.net/npm/chart.js\"></script>\n<h1>覆盖率 84.2%</h1>\n" + strings.Repeat("<tr><td>packages/core/src/media.ts</td><td>91%</td></tr>\n", 30_000)
	ref := h.fileRef([]byte(doc), "text/html", "coverage.html")
	if fileKind(ref) != protocol.FilePage {
		t.Fatalf("an HTML file's kind: %s", fileKind(ref))
	}
	app.OpenFile(ref, ui.Rect{})
	tt.Frame()
	fv := app.fileView
	if len(made) != 1 || string(made[0]) != doc {
		t.Fatalf("the page's web view got %d files (the whole one: %v)", len(made), len(made) == 1 && len(made[0]) == len(doc))
	}
	if !fv.cut || len(fv.text) > protocol.FileViewBytes || !fv.out {
		t.Errorf("the page's source: cut %v, %d bytes, reaches out %v", fv.cut, len(fv.text), fv.out)
	}
	got := texts(tt)
	for _, want := range []string{"coverage.html", "看原文", "这个页面有些部分在网上或别的文件里，这里不加载。", "存一份"} {
		if !strings.Contains(got, want) {
			t.Errorf("the page's sheet lacks %q:\n%s", want, got)
		}
	}
	click(t, tt, "看原文")
	tt.Frame()
	if !fv.source || !strings.Contains(texts(tt), "看排版") || strings.Contains(texts(tt), "这里不加载") {
		t.Errorf("看原文: source %v\n%s", fv.source, texts(tt))
	}
	if !fileFindable(fv) {
		t.Errorf("a page's source isn't findable")
	}
	fv.open = false
	tt.Frame()
	if let != 1 || app.fileView != nil {
		t.Errorf("closing: the web view let go %d times", let)
	}
}

// The page's sheet on the Mac, as the tests can draw it (D75: outside
// git). A real web view needs the app's window, so here the page's place
// shows its source; the head (看原文), the line about parts that load
// from elsewhere and the foot are the Mac's own.
//
//	DUCTER_PAGE_SHOTS=<dir> go test ./internal/views -run FileViewerPageShots
func TestFileViewerPageShots(t *testing.T) {
	dir := os.Getenv("DUCTER_PAGE_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_PAGE_SHOTS not set")
	}
	_ = os.MkdirAll(dir, 0o755)
	cov, err := os.ReadFile("../../../web/demo-files/coverage-protocol.html")
	if err != nil {
		t.Fatal(err)
	}
	notes := `<!doctype html><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter"><h1>Ducter 0.1.161</h1>`
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			app, h, _ := fileApp(t, lang)
			// The page's place (its web view is the app window's; white paper here).
			app.PageView = func([]byte) (ui.NativeWebView, func()) { return nil, func() {} }
			tt := ui.NewTesterWith(app.View, 1150, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}, Dark: dark})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			tt.SetScale(2)
			tt.Frame()
			mode := "light"
			if dark {
				mode = "dark"
			}
			shot := func(s string) {
				tt.Advance(time.Second)
				tt.Frame()
				f, err := os.Create(filepath.Join(dir, "mac-"+s+"-"+string(lang)+"-"+mode+".png"))
				if err != nil {
					t.Fatal(err)
				}
				defer f.Close()
				_ = png.Encode(f, tt.Image())
			}
			app.OpenFile(h.fileRef(cov, "text/html", "protocol-coverage.html"), ui.Rect{})
			tt.Frame()
			shot("report-page-place")
			app.fileView.source = true
			tt.Frame()
			shot("report-source")
			app.fileView.closeFile()
			app.fileView = nil
			app.OpenFile(h.fileRef([]byte(notes), "text/html", "release-notes-0.1.161.html"), ui.Rect{})
			tt.Frame()
			shot("sent-outside-line")
			app.fileView = nil
		}
	}
}
