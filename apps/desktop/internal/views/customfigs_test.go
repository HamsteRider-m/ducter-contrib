package views

import (
	"image"
	"image/color"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// blobFrame is a square frame of side n, clear but for a w × h block of
// col standing on the frame's bottom row, centred.
func blobFrame(n, w, h int, col color.NRGBA) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, n, n))
	x0, y0 := (n-w)/2, n-h-n/10
	for y := y0; y < y0+h; y++ {
		for x := x0; x < x0+w; x++ {
			img.SetNRGBA(x, y, col)
		}
	}
	return img
}

// The poses' own colours: which frame a bitmap came from shows in its middle.
var (
	owlIdle    = color.NRGBA{200, 160, 90, 255}
	owlWorking = color.NRGBA{90, 140, 200, 255}
)

// middle is the colour of a bitmap drawn whole in a 100-point box, at its
// centre a little above its feet.
func middle(t *testing.T, b *ui.Bitmap) color.NRGBA {
	t.Helper()
	if b == nil {
		t.Fatal("no bitmap")
	}
	tt := ui.NewTesterWith(func(c *ui.Context) {
		ui.Box(c).Size(100, 100).Draw(func(p *ui.Painter, r ui.Rect) { p.Image(b, r, ui.Contain) })
	}, 100, 100, ui.TesterOptions{})
	tt.Frame()
	img := tt.Image()
	r := img.Bounds()
	return color.NRGBAModel.Convert(img.At(r.Min.X+r.Dx()/2, r.Min.Y+r.Dy()*2/3)).(color.NRGBA)
}

func nrgba(c ui.Color) color.NRGBA { return color.NRGBA{c.R, c.G, c.B, c.A} }

func near(a, b color.NRGBA) bool {
	d := func(x, y uint8) int {
		if x > y {
			return int(x - y)
		}
		return int(y - x)
	}
	return d(a.R, b.R) <= 6 && d(a.G, b.G) <= 6 && d(a.B, b.B) <= 6
}

// owlPack registers "owl": an idle and a working frame (no needsyou, done,
// waiting, napping), measured, in the tint given.
func owlPack(t *testing.T, tint string) {
	t.Helper()
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	err := theme.SetCustomFigure(theme.CustomFigure{Slug: "owl", Tint: tint, Measured: true}, map[string]image.Image{
		"idle":    blobFrame(256, 160, 120, owlIdle),
		"working": blobFrame(256, 160, 120, owlWorking),
	})
	if err != nil {
		t.Fatal(err)
	}
}

// TestCustomFigurePoses (#374, D791 (b)): a state with its own frame shows
// it; a state with none shows the idle, and the view puts the state's mark
// on it; resting shows the idle faded; a built-in figure never stands in.
func TestCustomFigurePoses(t *testing.T) {
	owlPack(t, "none")
	wear := theme.Wear("sky", "owl")
	if wear != "owl/sky" || theme.FigureOf(wear) != "owl" {
		t.Fatalf("wear: %q", wear)
	}
	if got := middle(t, theme.FaceAs(wear, theme.Working, 96)); !near(got, owlWorking) {
		t.Errorf("working: its own frame, got %v", got)
	}
	for _, p := range []theme.Presence{theme.NeedsYou, theme.Done, theme.Waiting} {
		if got := middle(t, theme.FaceAs(wear, p, 96)); !near(got, owlIdle) {
			t.Errorf("%s: the idle stands in, got %v", p, got)
		}
		if !theme.StandsIn(wear, p) {
			t.Errorf("%s: StandsIn false: no mark would say the state", p)
		}
		if theme.ArtAs(wear, p, 96) == nil {
			t.Errorf("%s: no square art", p)
		}
	}
	for _, p := range []theme.Presence{theme.Idle, theme.Working} {
		if theme.StandsIn(wear, p) {
			t.Errorf("%s has its frame: no mark", p)
		}
	}
	// Resting: the idle, grey (faded, D374), never a mark.
	nap := middle(t, theme.FaceAs(wear, theme.Napping, 96))
	if nap.R != nap.G || nap.G != nap.B {
		t.Errorf("napping: the idle faded to grey, got %v", nap)
	}
	if !theme.StandsIn(wear, theme.Napping) {
		t.Errorf("napping stands in")
	}
	for _, f := range protocol.PartnerFigures {
		if theme.StandsIn(theme.Wear("sky", f), theme.NeedsYou) {
			t.Errorf("built-in %s stands in", f)
		}
	}
	// No idle_closed: it doesn't blink, and no lids of the pebble's sit on it.
	if theme.FaceClosedAs(wear, 96) != nil || len(theme.LidsOf(wear)) != 0 || len(theme.SquareLidsOf(wear)) != 0 {
		t.Errorf("a figure folder with no idle_closed blinks or wears the pebble's lids")
	}
}

// TestCustomFigureTint (#374, D791 (e)): tint "none" keeps the figure's own
// colours in every look and Settings has no colour row for it; without it
// the partner's look recolours the figure as it does a built-in.
func TestCustomFigureTint(t *testing.T) {
	owlPack(t, "none")
	if got := middle(t, theme.FaceAs(theme.Wear("plum", "owl"), theme.Idle, 96)); !near(got, owlIdle) {
		t.Errorf("tint none in plum: recoloured to %v", got)
	}
	if !theme.KeepsOwnColours("owl") || theme.KeepsOwnColours("bun") || theme.KeepsOwnColours("") {
		t.Errorf("KeepsOwnColours: only a figure folder with tint none")
	}
	owlPack(t, "")
	if got := middle(t, theme.FaceAs(theme.Wear("plum", "owl"), theme.Idle, 96)); near(got, owlIdle) {
		t.Errorf("no tint in plum: not recoloured (%v)", got)
	}
	if got := middle(t, theme.FaceAs(theme.Wear("sand", "owl"), theme.Idle, 96)); !near(got, owlIdle) {
		t.Errorf("no tint in sand: the art as drawn, got %v", got)
	}
	if theme.KeepsOwnColours("owl") {
		t.Errorf("no tint: it has a colour to pick")
	}
}

// TestCustomFigureSize (#374, D791 (c)): a PNG figure is cut to its outline
// and stands at the pebble's height rule, the home's formOf: a wide, low
// figure is clamped to 1.12, a tall one to 0.85, one as tall as the pebble 1.
func TestCustomFigureSize(t *testing.T) {
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	for _, c := range []struct {
		w, h int
		want float32
	}{{160, 120, 1.12}, {100, 100, 0.9}, {200, 180, 1}, {90, 200, 0.9}, {200, 100, 1.12}} {
		theme.SetCustomFigure(theme.CustomFigure{Slug: "owl", Measured: true}, map[string]image.Image{"idle": blobFrame(256, c.w, c.h, owlIdle)})
		if got := theme.OpticalOf(theme.Wear("sand", "owl")); got != c.want && !(c.want == 0.9 && got == 0.9) {
			t.Errorf("%d × %d: optical %v, want %v", c.w, c.h, got, c.want)
		}
		// Cut to its outline: the face is the figure's own box.
		b := theme.FaceAs(theme.Wear("sand", "owl"), theme.Idle, 400)
		if w, h := b.Size(); w != c.w || h != c.h {
			t.Errorf("%d × %d: cut to %v × %v", c.w, c.h, w, h)
		}
	}
	// A WebP frame is drawn whole at figure.json's optical.
	theme.SetCustomFigure(theme.CustomFigure{Slug: "owl", Optical: 0.95}, map[string]image.Image{"idle": blobFrame(256, 100, 80, owlIdle)})
	if got := theme.OpticalOf(theme.Wear("sand", "owl")); got != 0.95 {
		t.Errorf("webp: optical %v", got)
	}
	if w, h := theme.FaceAs(theme.Wear("sand", "owl"), theme.Idle, 400).Size(); w != 256 || h != 256 {
		t.Errorf("webp: cut to %v × %v, want whole", w, h)
	}
	if theme.FormOf(image.Rect(0, 0, 360, 324)) != 1 {
		t.Errorf("the pebble's own idle box: optical %v", theme.FormOf(image.Rect(0, 0, 360, 324)))
	}
}

// figServer serves a figure folder's frames as the home does (GET
// app/art/custom-fig/<slug>/<pose>.png), counting requests.
func figServer(t *testing.T, frames map[string][]byte) (*httptest.Server, *atomic.Int32) {
	t.Helper()
	var n atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n.Add(1)
		name := r.URL.Path[strings.LastIndexByte(r.URL.Path, '/')+1:]
		pose := strings.TrimSuffix(name, ".png")
		if !strings.HasPrefix(r.URL.Path, "/app/art/custom-fig/owl/") || frames[pose] == nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("content-type", "image/png")
		w.Write(frames[pose])
	}))
	t.Cleanup(srv.Close)
	return srv, &n
}

// TestCustomFigureFetch (#374, D-PENDING): the Mac fetches the frames the
// partners frame lists from the home and draws the partner's own figure;
// until then, or when its frames can't be had, the pebble stands in; a
// folder the home stops listing is forgotten; an unchanged listing is not
// fetched again.
func TestCustomFigureFetch(t *testing.T) {
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	srv, hits := figServer(t, map[string][]byte{
		"idle":    pngBytes(blobFrame(256, 160, 120, owlIdle)),
		"working": pngBytes(blobFrame(256, 160, 120, owlWorking)),
	})
	app, _ := iaApp(t, i18n.EN)
	app.URL = "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
	owl := protocol.CustomFigureInfo{Slug: "owl", Name: "Owl", Tint: "none", Poses: []string{"idle", "working"}, Format: "png"}
	ps := []protocol.PartnerInfo{{ID: "default", Name: "Ducter", Look: "sand"}, {ID: "p2", Name: "Hoot", Look: "sky", Figure: "owl"}}
	if theme.Wear("sky", "owl") != "sky" {
		t.Fatalf("before its frames came: not the pebble")
	}
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps, Figures: []protocol.CustomFigureInfo{owl}})
	if !theme.IsCustomFigure("owl") || app.wearOf(&ps[1]) != "owl/sky" {
		t.Fatalf("after the partners frame: the owl not drawn (%q)", app.wearOf(&ps[1]))
	}
	if got := middle(t, theme.FaceAs(app.wearOf(&ps[1]), theme.Working, 96)); !near(got, owlWorking) {
		t.Errorf("working frame from the home: %v", got)
	}
	if hits.Load() != 2 {
		t.Errorf("fetched %d frames, want 2 (idle, working)", hits.Load())
	}
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps, Figures: []protocol.CustomFigureInfo{owl}})
	if hits.Load() != 2 {
		t.Errorf("an unchanged listing fetched again (%d)", hits.Load())
	}
	// The home stops listing it (the folder was removed): the pebble.
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps})
	if theme.IsCustomFigure("owl") || app.wearOf(&ps[1]) != "sky" {
		t.Errorf("a folder the home no longer lists is still drawn")
	}
	// A listing whose idle the home can't give: the pebble stands in.
	bad := owl
	bad.Slug = "lark"
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps, Figures: []protocol.CustomFigureInfo{bad}})
	if theme.IsCustomFigure("lark") || theme.Wear("sky", "lark") != "sky" {
		t.Errorf("a folder with no idle is drawn")
	}
}

// TestCustomFigureMarkAndColourRow (#374, D791 (b), (e)): the bar's face of
// a partner whose figure has no frame for needs you wears the needs-you
// pebble on its shoulder; Settings › 伙伴's open row for it has no colour
// row when it keeps its own colours.
func TestCustomFigureMarkAndColourRow(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.LocaleFixed = true
	ps := []protocol.PartnerInfo{{ID: "default", Name: "Ducter", Look: "sand"}, {ID: "p2", Name: "咕咕", Look: "sky", Figure: "owl"}}
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps})
	owlPack(t, "none") // as if fetched (a partners frame that lists no folders forgets it)
	// The shoulder of a 44-point face: the needs-you surface there, and not without the mark.
	shoulder := func(p theme.Presence) color.NRGBA {
		tt := ui.NewTesterWith(func(c *ui.Context) {
			ui.Box(c).Size(80, 80).Background(app.T.Bg).Padding(18).Children(func() {
				app.faceOf(c, "t", "owl/sky", "咕咕", p, 44, 0)
			})
		}, 80, 80, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		img := tt.Image()
		sc := float32(img.Bounds().Dx()) / 80
		x, y := int((18+44*1.04-14/2)*sc), int((18+44*0.32/2)*sc)
		return color.NRGBAModel.Convert(img.At(x, y)).(color.NRGBA)
	}
	if got := shoulder(theme.NeedsYou); !near(got, nrgba(app.T.NeedsYou.Surface)) {
		t.Errorf("needs you: the shoulder is %v, want the needs-you pebble", got)
	}
	if got := shoulder(theme.Working); near(got, nrgba(app.T.NeedsYou.Surface)) || near(got, nrgba(app.T.Working.Surface)) {
		t.Errorf("working has its own frame: a mark on it (%v)", got)
	}
	// Settings › 伙伴: the owl's row opened has its figure but no colour row.
	app.Receive(settingsFrame())
	app.openTab(TabPartner)
	tt := ui.NewTesterWith(app.View, 1150, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	d513Frames(tt)
	app.partners.editing = "p2"
	d513Frames(tt)
	if !hasText(tt, app.L.T("partners.figure")) {
		t.Fatalf("the owl's row isn't open: %q", tt.Texts())
	}
	if hasText(tt, app.L.T("partners.look")) {
		t.Errorf("a colour row for a figure that keeps its own colours")
	}
	app.partners.editing = "default"
	d513Frames(tt)
	if !hasText(tt, app.L.T("partners.look")) {
		t.Errorf("the default's row lost its colours")
	}
}
