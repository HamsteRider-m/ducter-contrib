package views

import (
	"bytes"
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
	xdraw "golang.org/x/image/draw"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// The partner kit's phase 2 on the Mac (#374, D-PENDING): a partner wearing
// a figure folder of its own, before (the pebble stood in) and after (its
// frames fetched from a home over HTTP and drawn), in the conversation with
// the list of partners beside it, in Settings › 伙伴 with its row open (no
// colour row: the folder keeps its own colours), and its six states side by
// side (the missing poses wearing their marks). 1000 and 1400, zh and en,
// light and dark, at 2x.
//
// The figure folder is a fixture made here from the repo's clay masters
// (the bun's idle and working, recoloured to a pastel mint the folder keeps
// as its own; no other pose), served the way a home serves one.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/partner-kit-2 go test ./internal/views -run PartnerKit2Shots
func TestPartnerKit2Shots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	frames := map[string][]byte{}
	for _, pose := range []string{"idle", "working"} {
		frames[pose] = mintFrame(t, "../../../../design/art/assets/alpha/bun_"+pose+".png")
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		pose := strings.TrimSuffix(r.URL.Path[strings.LastIndexByte(r.URL.Path, '/')+1:], ".png")
		if !strings.HasPrefix(r.URL.Path, "/app/art/custom-fig/mochi/") || frames[pose] == nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("content-type", "image/png")
		w.Write(frames[pose])
	}))
	defer srv.Close()
	mochi := protocol.CustomFigureInfo{Slug: "mochi", Name: "Mochi", Tint: "none", Poses: []string{"idle", "working"}, Format: "png"}
	partners := func(lang i18n.Lang) []protocol.PartnerInfo {
		ps := d565Partners(lang)
		ps[1].Figure, ps[1].Look = "mochi", "sage"
		ps[1].Name = appWords(lang, "糯米", "Mochi")
		return ps
	}
	for _, after := range []bool{false, true} {
		phase := map[bool]string{false: "before", true: "after"}[after]
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			for _, dark := range []bool{false, true} {
				mode := map[bool]string{false: "light", true: "dark"}[dark]
				app := func() *App {
					theme.DropCustomFigures(nil)
					app, _ := iaApp(t, lang)
					app.LocaleFixed = true
					fr := protocol.ServerFrame{T: "partners", Shown: "default", Partners: partners(lang)}
					if after {
						app.URL = "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
						fr.Figures = []protocol.CustomFigureInfo{mochi}
					}
					app.Receive(fr)
					return app
				}
				tester := func(app *App, w, h int) *ui.Tester {
					tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(400 * time.Millisecond)
					}
					return tt
				}
				for _, width := range []int{1000, 1400} {
					a := app()
					a.SwitchPartner("p2")
					tt := tester(a, width, 820)
					name := fmt.Sprintf("%s/mac-conv-%d-%s-%s", phase, width, lang, mode)
					shotTester(t, tt, name)
					kit2Crop(t, tt, width, 0, 0, 460, 260, name+"-corner@2x")
					a = app()
					a.Receive(settingsFrame())
					a.openTab(TabPartner)
					a.partners.editing = "p2"
					a.partners.editName, a.partners.editAbout = partners(lang)[1].Name, partners(lang)[1].About
					tt = tester(a, width, 1300)
					shotTester(t, tt, fmt.Sprintf("%s/mac-settings-%d-%s-%s", phase, width, lang, mode))
				}
				// The six states side by side, the bar's 44-point face: the bun built in, then the folder.
				a := app()
				tt := ui.NewTesterWith(func(c *ui.Context) {
					ui.Column(c).Size(520, 200).Background(a.T.Bg).Padding(24).Gap(24).Children(func() {
						for _, wear := range []string{theme.Wear("butter", "bun"), theme.Wear("sage", "mochi")} {
							ui.Row(c.Key(wear)).Gap(28).AlignItems(ui.End).Children(func() {
								for _, p := range theme.Presences {
									ui.Box(c.Key(string(p))).Size(52, 52).Justify(ui.End).Children(func() {
										a.faceOf(c, wear+string(p), wear, "Mochi", p, 44, 0)
									})
								}
							})
						}
					})
				}, 520, 200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.Frame()
				shotTester(t, tt, fmt.Sprintf("%s/mac-states-%s-%s", phase, lang, mode))
			}
		}
	}
}

// mintFrame is a clay master recoloured to a pastel mint (its shading kept:
// the channels turned and lifted toward white), 512 px, as PNG.
func mintFrame(t *testing.T, path string) []byte {
	t.Helper()
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	src, err := png.Decode(f)
	if err != nil {
		t.Fatal(err)
	}
	n := image.NewNRGBA(src.Bounds())
	draw.Draw(n, n.Bounds(), src, src.Bounds().Min, draw.Src)
	for i := 0; i+3 < len(n.Pix); i += 4 {
		r, g, b := n.Pix[i], n.Pix[i+1], n.Pix[i+2]
		lift := func(v uint8) uint8 { return uint8(float32(v)*0.62 + 255*0.38) }
		n.Pix[i], n.Pix[i+1], n.Pix[i+2] = lift(g), lift(r), lift(b)
	}
	out := image.NewNRGBA(image.Rect(0, 0, 512, 512))
	xdraw.CatmullRom.Scale(out, out.Bounds(), n, n.Bounds(), xdraw.Src, nil)
	var buf bytes.Buffer
	if err := png.Encode(&buf, out); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// kit2Crop writes a w × h point crop of the tester's image at (x, y), at
// its scale, beside the shots.
func kit2Crop(t *testing.T, tt *ui.Tester, width int, x, y, w, h int, name string) {
	t.Helper()
	if os.Getenv("DUCTER_SHOTS") == "" {
		return
	}
	src := tt.Image()
	sc := float64(src.Bounds().Dx()) / float64(width)
	r := image.Rect(int(float64(x)*sc), int(float64(y)*sc), int(float64(x+w)*sc), int(float64(y+h)*sc))
	out := image.NewRGBA(image.Rect(0, 0, r.Dx(), r.Dy()))
	draw.Draw(out, out.Bounds(), src, r.Min, draw.Src)
	p := filepath.Join(shotsDir(t), name+".png")
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	fh, err := os.Create(p)
	if err != nil {
		t.Fatal(err)
	}
	defer fh.Close()
	if err := png.Encode(fh, out); err != nil {
		t.Fatal(err)
	}
}
