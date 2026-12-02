package theme

// #374, D790, D791, D-PENDING: a partner's own figure, a figure folder the
// person (or their agent) added on the home (<dataDir>/figures/<slug>/).
// The Mac gets its frames from the home (GET app/art/custom-fig/…, the
// same files the web shows; views/customfigs.go fetches them) and hands
// them here; from then on its slug is a figure like the built-ins: a
// wear "slug/look" draws it, and every place that draws a partner's face
// (the bar, the list of partners, Settings › 伙伴, On hand) draws it at
// the sizes it draws the built-ins, through the same Face/Art functions.
//
// How it stands is the web's rule (apps/web/src/custom-figures.ts):
//
//   - A PNG frame is cut to its own outline (the alpha's box, the home's
//     ALPHA_ON) as a built-in's tight crop is, and stands on its feet at
//     the pebble's height: its optical size is the idle's height rule
//     (formOf in packages/core/src/partner-kit.ts), every pose by the
//     idle's. idle_closed is cut by the idle's box, so a blink never jumps.
//   - A WebP frame isn't measured (the home checks its header only): it is
//     drawn whole, scaled by figure.json's optical.
//   - A pose the pack has no frame for: its idle stands in. Resting
//     (napping) it is faded as anything down is (D374); in any other state
//     the view draws that state's drawn mark on its shoulder (StandsIn).
//   - tint "none": the figure keeps its own colours (no look recolours it).
//   - A slug the Mac has no frames for (not fetched yet, or the pack can't
//     be used) is not a known figure: the pebble stands in.

import (
	"fmt"
	"image"
	"image/draw"
	"math"
	"strings"
	"sync"

	xdraw "golang.org/x/image/draw"

	"github.com/egoist/mygo/ui"
)

// CustomFigure is what the Mac needs of a figure folder (the partners
// frame's CustomFigureInfo).
type CustomFigure struct {
	Slug string
	// Tint "none": the figure keeps its own colours.
	Tint string
	// Measured: a PNG pack, cut to its outline and stood at the pebble's
	// height; else (WebP) drawn whole at Optical.
	Measured bool
	Optical  float32
}

// AlphaOn is the alpha a pixel needs to count as drawn (ALPHA_ON in
// packages/core/src/figure-image.ts).
const AlphaOn = 12

// The pebble's height rule (partner-kit.ts): a figure stands as tall as
// the pebble's idle, 0.9 of its larger side, within 0.85..1.12.
const (
	pebbleIdleHeight = 0.9
	opticalMin       = 0.85
	opticalMax       = 1.12
)

// customFig is a registered figure: its frames by pose ("idle_closed" too)
// and each one cut to stand.
type customFig struct {
	CustomFigure
	crop map[Presence]*image.NRGBA
	form float32
}

var (
	customMu sync.RWMutex
	customs  = map[string]*customFig{}
)

// SetCustomFigure registers a figure's frames (by pose name: idle,
// working, needsyou, done, napping, waiting, idle_closed) and returns an
// error, leaving it unknown (the pebble stands in), when there is no idle
// or a frame is empty. Registering again replaces it.
func SetCustomFigure(f CustomFigure, frames map[string]image.Image) error {
	idle := frames[string(Idle)]
	if idle == nil {
		return fmt.Errorf("custom figure %s: no idle frame", f.Slug)
	}
	cf := &customFig{CustomFigure: f, crop: map[Presence]*image.NRGBA{}, form: 1}
	idleBox := idle.Bounds()
	if f.Measured {
		b, ok := AlphaBox(idle)
		if !ok {
			return fmt.Errorf("custom figure %s: idle has nothing drawn", f.Slug)
		}
		idleBox = b
		cf.form = FormOf(b)
	} else if f.Optical > 0 {
		cf.form = f.Optical
	}
	for name, img := range frames {
		if img == nil {
			continue
		}
		box := img.Bounds()
		switch {
		case name == "idle_closed":
			box = idleBox
		case f.Measured:
			b, ok := AlphaBox(img)
			if !ok {
				continue // nothing drawn: the idle stands in for it
			}
			box = b
		}
		cf.crop[Presence(name)] = cropTo(img, box)
	}
	customMu.Lock()
	customs[f.Slug] = cf
	customMu.Unlock()
	forgetCustomArt(f.Slug)
	return nil
}

// DropCustomFigures forgets every registered figure not in keep (a folder
// the home no longer lists).
func DropCustomFigures(keep map[string]bool) {
	customMu.Lock()
	var gone []string
	for s := range customs {
		if !keep[s] {
			delete(customs, s)
			gone = append(gone, s)
		}
	}
	customMu.Unlock()
	for _, s := range gone {
		forgetCustomArt(s)
	}
}

// IsCustomFigure reports whether slug is a registered figure folder.
func IsCustomFigure(slug string) bool { return customOf(slug) != nil }

func customOf(slug string) *customFig {
	if slug == "" {
		return nil
	}
	customMu.RLock()
	defer customMu.RUnlock()
	return customs[slug]
}

// KeepsOwnColours reports whether a figure keeps its own colours (a figure
// folder's tint "none"): Settings shows no colour for it (D791 (e)).
func KeepsOwnColours(figure string) bool {
	cf := customOf(figure)
	return cf != nil && cf.Tint == "none"
}

// StandsIn reports whether a wear's figure has no frame for p, so its idle
// stands in: resting it is drawn faded; in any other state the view puts
// that state's drawn mark on its shoulder (D791 (b)). Never for a built-in.
func StandsIn(wear string, p Presence) bool {
	f, _ := splitWear(wear)
	cf := customOf(f)
	if cf == nil || p == Idle {
		return false
	}
	_, ok := cf.crop[p]
	return !ok
}

// AlphaBox is the box of what is drawn in img (alpha ≥ AlphaOn), as the
// home measures it; ok false when nothing is.
func AlphaBox(img image.Image) (image.Rectangle, bool) {
	n, ok := img.(*image.NRGBA)
	if !ok {
		n = image.NewNRGBA(img.Bounds())
		draw.Draw(n, n.Bounds(), img, img.Bounds().Min, draw.Src)
	}
	b := n.Bounds()
	x0, y0, x1, y1 := b.Max.X, b.Max.Y, b.Min.X, b.Min.Y
	for y := b.Min.Y; y < b.Max.Y; y++ {
		row := n.Pix[(y-b.Min.Y)*n.Stride:]
		for x := b.Min.X; x < b.Max.X; x++ {
			if row[(x-b.Min.X)*4+3] >= AlphaOn {
				x0, y0 = min(x0, x), min(y0, y)
				x1, y1 = max(x1, x+1), max(y1, y+1)
			}
		}
	}
	if x1 <= x0 || y1 <= y0 {
		return image.Rectangle{}, false
	}
	return image.Rect(x0, y0, x1, y1), true
}

// FormOf is a measured figure's optical size from its idle's box: as tall
// as the pebble, within 0.85..1.12, to three places (formOf on the home).
func FormOf(box image.Rectangle) float32 {
	w, h := float64(box.Dx()), float64(box.Dy())
	o := math.Min(opticalMax, math.Max(opticalMin, pebbleIdleHeight/(h/math.Max(w, h))))
	return float32(math.Round(o*1000) / 1000)
}

func cropTo(img image.Image, box image.Rectangle) *image.NRGBA {
	out := image.NewNRGBA(image.Rect(0, 0, box.Dx(), box.Dy()))
	draw.Draw(out, out.Bounds(), img, box.Min, draw.Src)
	return out
}

// customArt is a frame of a registered figure for a wear: cut to its
// outline (face) or stood in the square the built-ins' square art uses
// (square), at size, in the wear's look unless it keeps its own colours.
// A pose with no frame is the idle's (faded when resting); idle_closed
// with no frame is nil (the figure doesn't blink).
func customArt(cf *customFig, wear string, pose Presence, size int, square bool) *ui.Bitmap {
	_, look := splitWear(wear)
	src, ok := cf.crop[pose]
	fade := false
	if !ok {
		if pose == "idle_closed" {
			return nil
		}
		src, fade = cf.crop[Idle], pose == Napping
	}
	if src == nil {
		return nil
	}
	tinted := cf.Tint != "none" && !plain(look)
	if !tinted {
		look = ""
	}
	dark := fade && artDark.Load()
	key := fmt.Sprintf("custom:%s:%s:%d:%v:%s:%v:%v", cf.Slug, pose, size, square, look, fade, dark)
	artMu.Lock()
	if b, ok := artCache[key]; ok {
		artMu.Unlock()
		return b
	}
	artMu.Unlock()
	var img *image.NRGBA
	if square {
		img = standInSquare(src, size, cf.form)
	} else {
		img = scaleLong(src, size)
	}
	if tinted {
		img = recolour(img, LookClay[look])
	}
	if fade {
		t := restTokens()[0]
		if dark {
			t = restTokens()[1]
		}
		img = Grey(img, t.Faded)
	}
	b := ui.NewBitmap(img)
	artMu.Lock()
	artCache[key] = b
	artMu.Unlock()
	return b
}

// forgetCustomArt drops a figure's made bitmaps (its frames changed).
func forgetCustomArt(slug string) {
	pre := "custom:" + slug + ":"
	artMu.Lock()
	for k := range artCache {
		if strings.HasPrefix(k, pre) {
			delete(artCache, k)
		}
	}
	artMu.Unlock()
}

// scaleLong is img scaled so its longer side is n (never up).
func scaleLong(img *image.NRGBA, n int) *image.NRGBA {
	w, h := img.Bounds().Dx(), img.Bounds().Dy()
	if w <= n && h <= n {
		return img
	}
	s := float64(n) / float64(max(w, h))
	out := image.NewNRGBA(image.Rect(0, 0, max(1, int(math.Round(float64(w)*s))), max(1, int(math.Round(float64(h)*s)))))
	xdraw.CatmullRom.Scale(out, out.Bounds(), img, img.Bounds(), xdraw.Src, nil)
	return out
}

// The pebble's cut-out idle in its square art (IdleSquareContent): its
// width, its centre and its feet, as fractions of the square. A custom
// figure stands where a built-in figure's square art puts it
// (figures_gen.go's figureSquare): its larger side the pebble's width
// times its optical size, centred on the pebble, on the pebble's feet.
var (
	squareSide = IdleSquareContent.W
	squareMid  = IdleSquareContent.X + IdleSquareContent.W/2
	squareFeet = IdleSquareContent.Y + IdleSquareContent.H
)

// standInSquare is a cut frame stood in an n-pixel square.
func standInSquare(crop *image.NRGBA, n int, form float32) *image.NRGBA {
	out := image.NewNRGBA(image.Rect(0, 0, n, n))
	w, h := float32(crop.Bounds().Dx()), float32(crop.Bounds().Dy())
	s := squareSide * form * float32(n) / max(w, h)
	dw, dh := w*s, h*s
	x := squareMid*float32(n) - dw/2
	y := squareFeet*float32(n) - dh
	r := image.Rect(int(math.Round(float64(x))), int(math.Round(float64(y))), int(math.Round(float64(x+dw))), int(math.Round(float64(y+dh))))
	xdraw.CatmullRom.Scale(out, r, crop, crop.Bounds(), xdraw.Over, nil)
	return out
}
