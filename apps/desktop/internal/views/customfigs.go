package views

// #374, D790, D791, D800: a partner's own figure on the Mac. The home
// lists the figure folders it checked on the partners frame (Figures); the
// Mac fetches each one's frames over the home's own address (GET
// app/art/custom-fig/<slug>/<pose>.<format>, the files the web shows,
// public as the web's art is), decodes them once and hands them to the
// theme, which draws the slug like a built-in figure from then on
// (theme/custom.go). Until its frames are here, or when they can't be
// used, the pebble stands in. A pose the pack has no frame for is its
// idle wearing the state's drawn mark on its shoulder (standMark, the
// web's .pose-mark), or faded while resting.

import (
	"context"
	"encoding/json"
	"fmt"
	"image"
	"log"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/media"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// customFrameMax is a frame's largest size (the home refuses more than
// 512 KB a frame).
const customFrameMax = 512*1024 + 1

// figState is what the Mac has of the home's figure folders: each slug's
// listing as last fetched (its JSON), and when a fetch last failed.
type figState struct {
	have   map[string]string
	failed map[string]time.Time
	busy   map[string]bool
	// drafts (D-PENDING): drawn partners' figures on their cards, fetched
	// and drawn the same way, never listed among the person's own figures.
	drafts map[string]protocol.CustomFigureInfo
}

// figuresToHave is every figure whose frames the Mac keeps: the home's
// folders, then the drafts on cards.
func (a *App) figuresToHave() []protocol.CustomFigureInfo {
	out := append([]protocol.CustomFigureInfo(nil), a.S.Figures...)
	for _, f := range a.figFolders.drafts {
		out = append(out, f)
	}
	return out
}

// figHome is where a figure's frames come from: the media hands' home (its
// address and token), else the socket's own address.
func (a *App) figHome() (media.Home, bool) {
	if a.Media != nil {
		if h := a.Media.Home(); h.Base != "" {
			return h, true
		}
	}
	if a.URL != "" {
		if b := media.HTTPBase(a.URL); b != "" {
			return media.Home{Base: b, HTTP: nil}, true
		}
	}
	return media.Home{}, false
}

// syncFigures fetches each figure folder the home lists whose listing
// changed, and forgets those it no longer lists. A failed fetch is tried
// again on a later partners frame, at most once a minute.
func (a *App) syncFigures() {
	fs := &a.figFolders
	if fs.have == nil {
		fs.have, fs.failed, fs.busy = map[string]string{}, map[string]time.Time{}, map[string]bool{}
	}
	keep := map[string]bool{}
	for _, f := range a.figuresToHave() {
		keep[f.Slug] = true
	}
	for s := range fs.have {
		if !keep[s] {
			delete(fs.have, s)
		}
	}
	theme.DropCustomFigures(keep)
	home, ok := a.figHome()
	if !ok {
		return
	}
	for _, f := range a.figuresToHave() {
		sig, _ := json.Marshal(f)
		if fs.have[f.Slug] == string(sig) || fs.busy[f.Slug] {
			continue
		}
		if at, bad := fs.failed[f.Slug+string(sig)]; bad && a.Now().Sub(at) < time.Minute {
			continue
		}
		f := f
		fs.busy[f.Slug] = true
		var frames map[string]image.Image
		var err error
		a.later(func() { frames, err = fetchFigure(home, f) }, func() {
			delete(fs.busy, f.Slug)
			if err == nil {
				err = theme.SetCustomFigure(customOf(f), frames)
			}
			if err != nil {
				// The pebble stands in; the CLI's `ducter partner figures` says why.
				log.Printf("ducter: figure %s: %v", f.Slug, err)
				fs.failed[f.Slug+string(sig)] = a.Now()
				return
			}
			fs.have[f.Slug] = string(sig)
		})
	}
}

// customOf is the theme's view of a listing.
func customOf(f protocol.CustomFigureInfo) theme.CustomFigure {
	return theme.CustomFigure{Slug: f.Slug, Tint: f.Tint, Measured: f.Format == "png", Optical: float32(f.Optical)}
}

// figurePoses are the frames a listing says it has: idle, its poses, and
// idle_closed.
func figurePoses(f protocol.CustomFigureInfo) []string {
	poses := []string{string(theme.Idle)}
	for _, p := range f.Poses {
		if p != string(theme.Idle) {
			poses = append(poses, p)
		}
	}
	if f.HasClosed {
		poses = append(poses, "idle_closed")
	}
	return poses
}

// fetchFigure gets and decodes a listing's frames. The idle must come; a
// pose that doesn't is left out (its idle stands in).
func fetchFigure(home media.Home, f protocol.CustomFigureInfo) (map[string]image.Image, error) {
	if f.Format != "png" && f.Format != "webp" {
		return nil, fmt.Errorf("format %q", f.Format)
	}
	out := map[string]image.Image{}
	for _, pose := range figurePoses(f) {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		data, err := home.FetchHead(ctx, fmt.Sprintf("app/art/custom-fig/%s/%s.%s", f.Slug, pose, f.Format), customFrameMax)
		cancel()
		if err == nil && len(data) >= customFrameMax {
			err = fmt.Errorf("over 512 KB")
		}
		var img image.Image
		if err == nil {
			img, err = media.Decode(data)
		}
		if err != nil {
			if pose == string(theme.Idle) {
				return nil, fmt.Errorf("idle: %w", err)
			}
			continue
		}
		out[pose] = img
	}
	return out, nil
}

// standMark is the drawn mark a partner's own figure wears on its shoulder
// when it has no frame for the state it shows (D791 (b), ui.md "Shared
// controls"; the web's .pose-mark): a clay pebble in the state's own
// surface and ink, ringed in the ground it sits on, on its ledge, at the
// top right of the figure's box r, where the count pebble sits (D517).
// Nothing for idle, resting (the idle is faded instead) or a figure with
// the pose.
func (a *App) standMark(p *ui.Painter, r ui.Rect, wear string, pose theme.Presence, ground ui.Color) {
	drawStandMark(p, a.T, r, wear, pose, ground)
}

// standMarkOn is standMark where no App is at hand (a still row face): in
// the window's appearance now, ringed in the card's surface.
func standMarkOn(p *ui.Painter, r ui.Rect, wear string, pose theme.Presence) {
	t := theme.For(theme.ArtIsDark())
	drawStandMark(p, t, r, wear, pose, t.Surface)
}

func drawStandMark(p *ui.Painter, t *theme.Tokens, r ui.Rect, wear string, pose theme.Presence, ground ui.Color) {
	if pose == theme.Napping || !theme.StandsIn(wear, pose) {
		return
	}
	st, glyph := t.Working, drawArrow
	switch pose {
	case theme.NeedsYou:
		st, glyph = t.NeedsYou, drawAsk
	case theme.Waiting:
		st, glyph = t.Waiting, drawClock
	case theme.Done:
		st, glyph = t.Done, drawCheck
	}
	d := max(14, r.W*0.32)
	cx, cy := r.X+r.W*1.04-d/2, r.Y+d/2
	rad := d / 2
	p.FillPath(oval(cx, cy+2, rad+1.5, rad+1.5), ground)
	p.FillPath(oval(cx, cy, rad+1.5, rad+1.5), ground)
	p.FillPath(oval(cx, cy+2, rad, rad), st.Ledge)
	p.FillPath(oval(cx, cy, rad, rad), st.Surface)
	// The glyphs are drawn for a 16-point box, about 13 across: 62% of the pebble.
	k := d * 0.62 / 13
	p.Transform(ui.Scaling(k, k), cx, cy, func() {
		glyph(st.Ink)(p, ui.Rect{X: cx - 8, Y: cy - 8, W: 16, H: 16})
	})
}
