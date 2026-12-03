package views

import (
	"fmt"
	"image"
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

// Settings leftovers (D-PENDING): the look tiles' arrows as the web's; a refused move said from its
// reason code, never the runner's English; 文件存到哪 / Where files are kept found by Find a setting,
// landing on the Mem group's heading while its row isn't drawn. (The look section's one title is
// held from the web's side, apps/web/test/settings-leftovers.test.ts, over both tables.)

func TestLookTilesArrowsMoveTheFocus(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.S.Themes = midnightFrame(t, "midnight")
	tt := renderLook(t, app, "light")
	// A click on the look in use focuses it and wears nothing.
	if err := tt.Click("午夜"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if !tt.Focused("午夜") {
		t.Fatalf("the look in use is not focused after a click")
	}
	step := func(k ui.Key) {
		tt.Key(0, k)
		tt.Frame()
		tt.Frame()
	}
	step(ui.KeyLeft)
	if !tt.Focused("Pebble") {
		t.Fatalf("Left did not move the focus to Pebble")
	}
	step(ui.KeyLeft) // wraps
	if !tt.Focused("午夜") {
		t.Fatalf("Left at the first tile did not wrap to the last")
	}
	step(ui.KeyRight) // wraps
	if !tt.Focused("Pebble") {
		t.Fatalf("Right at the last tile did not wrap to the first")
	}
	step(ui.KeyDown) // one row: the next tile, as a radio group's Down
	if !tt.Focused("午夜") {
		t.Fatalf("Down on one row did not move to the next tile")
	}
	step(ui.KeyUp)
	if !tt.Focused("Pebble") {
		t.Fatalf("Up on one row did not move to the previous tile")
	}
	for _, f := range *sent {
		if _, ok := f.(protocol.ThemeSetReq); ok {
			t.Fatalf("an arrow wore a look")
		}
	}
	// Space wears the focused one; VoiceOver's words are unchanged.
	if !lookTileSays(tt, "换回 Pebble", false) {
		t.Fatalf("Pebble's tile no longer says 换回 Pebble")
	}
	step(ui.KeySpace)
	worn := false
	for _, f := range *sent {
		if r, ok := f.(protocol.ThemeSetReq); ok && r.ID == "pebble" {
			worn = true
		}
	}
	if !worn {
		t.Fatalf("Space on Pebble wore nothing: %v", *sent)
	}
}

func TestLookRowStepByRow(t *testing.T) {
	// Wrapped tiles (as the web's test): 0 1 2 / 3 4 / and one row of three.
	grid := []ui.Rect{{X: 0, Y: 0}, {X: 160, Y: 0}, {X: 320, Y: 0}, {X: 0, Y: 130}, {X: 160, Y: 130}}
	for _, c := range []struct{ i, dir, want int }{{1, 1, 4}, {2, 1, 4}, {4, -1, 1}, {3, -1, 0}, {4, 1, -1}, {0, -1, -1}} {
		if got := lookRowStep(grid, c.i, c.dir); got != c.want {
			t.Fatalf("grid: from %d by %d got %d, want %d", c.i, c.dir, got, c.want)
		}
	}
	row := []ui.Rect{{X: 0, Y: 0}, {X: 160, Y: 0}, {X: 320, Y: 0}}
	for _, c := range []struct{ i, dir, want int }{{0, 1, 1}, {0, -1, 2}, {2, 1, 0}} {
		if got := lookRowStep(row, c.i, c.dir); got != c.want {
			t.Fatalf("one row: from %d by %d got %d, want %d", c.i, c.dir, got, c.want)
		}
	}
}

func TestMoveRefusedSaidFromItsCode(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _, tt := newTaskApp(t, lang)
		app.Now = tt.Now
		app.OpenTask("t_asc")
		app.openSwitch("t_asc")
		tt.Frame()
		english := "The folder on MacBook Pro M3 couldn't take it: not a git repository: /Users/w/dev/app. Nothing moved: it stays on hel, as it was."
		app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch", Message: english,
			MoveRefused: &protocol.MoveRefused{Why: "no_repo", To: "MacBook Pro M3", From: "hel"}})
		tt.Frame()
		want := map[i18n.Lang]string{
			i18n.ZH: "没能更换：MacBook Pro M3 上没有它的代码。它还在 hel 上，原样没动。",
			i18n.EN: "Didn't switch: MacBook Pro M3 has no copy of its code. It stays on hel, as it was.",
		}[lang]
		if !hasText(tt, want) {
			t.Fatalf("%s: the switch line is not the code's words %q: %q", lang, want, tt.Texts())
		}
		if hasText(tt, "not a git repository") {
			t.Fatalf("%s: the runner's English is on the sheet", lang)
		}
		// Each code has its words; one from a newer home is said as the steps saying why.
		for _, why := range []string{"no_repo", "other_origin", "no_origin", "diverged", "unreachable", "older", "not_here", "other"} {
			w := app.moveRefusedWords(protocol.MoveRefused{Why: why, To: "haswell", From: "hel"})
			if strings.Contains(w, "move.") || !strings.Contains(w, "hel") {
				t.Fatalf("%s: %s has no words: %q", lang, why, w)
			}
		}
		if got, other := app.moveRefusedWords(protocol.MoveRefused{Why: "later_one", To: "haswell", From: "hel"}), app.moveRefusedWords(protocol.MoveRefused{Why: "other", To: "haswell", From: "hel"}); got != other {
			t.Fatalf("%s: an unknown code is not said as other: %q", lang, got)
		}
		// No code (an older home): its message, as before.
		app.openSwitch("t_asc")
		app.openSwitch("t_asc")
		app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch", Message: "Codex can't take this task here."})
		tt.Frame()
		if !hasText(tt, "Codex can't take this task here.") {
			t.Fatalf("%s: a refusal with no code lost its message", lang)
		}
	}
}

// A computer's name filled into the refused move's line never breaks inside itself: as drawn, its
// spaces are no-break, at the narrow widths where "MacBook Pro / M3" once split (zh at 1000).
func TestMoveRefusedKeepsEachNameWhole(t *testing.T) {
	names := []string{"MacBook Pro M3", "Wey's Mac mini"}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{760, 1000, 1400} {
			app, _, _ := newTaskApp(t, lang)
			tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			app.Now = tt.Now
			app.OpenTask("t_asc")
			app.openSwitch("t_asc")
			tt.Frame()
			app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch",
				MoveRefused: &protocol.MoveRefused{Why: "no_origin", To: names[1], From: names[0]}})
			// The text as drawn (a text's accessible name has its no-break spaces said as spaces).
			drawn := ""
			onDrawn = func(s string) {
				if strings.Contains(asSaid(s), names[0]) {
					drawn = s
				}
			}
			tt.Frame()
			onDrawn = nil
			if drawn == "" {
				t.Fatalf("%s %d: the line is not drawn: %q", lang, w, tt.Texts())
			}
			for _, n := range names {
				if strings.Contains(drawn, n) {
					t.Fatalf("%s %d: %q can break inside itself in %q", lang, w, n, drawn)
				}
				if !strings.Contains(drawn, strings.ReplaceAll(n, " ", " ")) {
					t.Fatalf("%s %d: %q is not kept whole in %q", lang, w, n, drawn)
				}
			}
		}
	}
}

func TestSetFindWhereFilesAreKept(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := homeApp(t, lang, false)
		for _, q := range []string{"文件存到哪", "where files", "Space"} {
			found := false
			for _, h := range app.setFind(q) {
				if h.e.id == "memplace" {
					found = true
				}
			}
			if !found {
				t.Fatalf("%s: %q does not find 文件存到哪", lang, q)
			}
		}
		for _, e := range setIndex {
			if e.id != "memplace" {
				continue
			}
			app.setJump(e)
			l := app.sf.land
			if l == nil || l.tab != TabMemory || l.near != sfNorm("Nowledge Mem") {
				t.Fatalf("%s: the jump does not land on Memory's Nowledge Mem heading: %+v", lang, l)
			}
			app.sf.land = nil
		}
	}
}

// TestSettingsLeftoversShots draws the after of each leftover on the Mac: the Look tiles with the
// keyboard's focus moved by an arrow, the Switch sheet's refused move, and Memory landed on by
// 文件存到哪; 1000 and 1400, zh and en, light and dark, 2x, with a 2x crop of each. Only with
// DUCTER_SHOTS_DIR set.
func TestSettingsLeftoversShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS_DIR") == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	dir := shotsDir(t)
	save := func(tt *ui.Tester, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		if err := png.Encode(f, tt.Image()); err != nil {
			t.Fatal(err)
		}
		f.Close()
	}
	settle := func(tt *ui.Tester) {
		for i := 0; i < 6; i++ {
			tt.Frame()
			tt.Advance(200 * time.Millisecond)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			paper := map[bool]string{false: "light", true: "dark"}[dark]
			for _, w := range []int{1000, 1400} {
				// The look tiles, the focus moved to Pebble by Left.
				app, _ := iaApp(t, lang)
				app.S.Themes = midnightFrame(t, "midnight")
				app.Local.SetAppearance(paper)
				app.openTab(TabLook)
				tt := ui.NewTesterWith(app.View, w, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetDark(dark)
				tt.SetScale(2)
				settle(tt)
				mid := map[i18n.Lang]string{i18n.ZH: "午夜", i18n.EN: "Midnight"}[lang]
				_ = tt.Click(mid)
				tt.Key(0, ui.KeyLeft)
				settle(tt)
				name := fmt.Sprintf("mac-%d-%s-%s-look-arrow", w, lang, paper)
				save(tt, name)
				if r, ok := tt.Find("Pebble"); ok {
					d539Crop(t, tt, w, image.Rect(267+16, int(r.Y)-150, min(w-16, 267+16+560), int(r.Y)+60), name+"-crop@2x")
				}

				// The Switch sheet's refused move.
				ta, _, tt2 := newTaskApp(t, lang)
				ta.Local.SetAppearance(paper)
				tt2 = ui.NewTesterWith(ta.View, w, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt2.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt2.SetDark(dark)
				tt2.SetScale(2)
				ta.Now = tt2.Now
				ta.OpenTask("t_asc")
				ta.openSwitch("t_asc")
				settle(tt2)
				ta.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch", Message: "x",
					MoveRefused: &protocol.MoveRefused{Why: "no_origin", To: "haswell", From: "MacBook Pro M3"}})
				tt2.Frame()
				tt2.Frame()
				name = fmt.Sprintf("mac-%d-%s-%s-move-refused", w, lang, paper)
				save(tt2, name)
				said := ta.L.T("who.failed", ta.moveRefusedWords(protocol.MoveRefused{Why: "no_origin", To: "haswell", From: "MacBook Pro M3"}))
				if r, ok := tt2.Find(asSaid(said)); ok {
					d539Crop(t, tt2, w, image.Rect(int(r.X)-60, int(r.Y)-40, min(w, int(r.X+r.W)+60), int(r.Y+r.H)+40), name+"-crop@2x")
				}

				// Memory, landed on by 文件存到哪 while the row isn't drawn (no file in play).
				ha, tt3 := homeApp(t, lang, false)
				ha.Local.SetAppearance(paper)
				tt3 = ui.NewTesterWith(ha.View, w, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt3.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt3.SetDark(dark)
				tt3.SetScale(2)
				for _, e := range setIndex {
					if e.id == "memplace" {
						ha.setJump(e)
					}
				}
				for i := 0; i < 12; i++ {
					tt3.Frame()
					tt3.Advance(150 * time.Millisecond)
				}
				name = fmt.Sprintf("mac-%d-%s-%s-find-memplace", w, lang, paper)
				save(tt3, name)
				if r, ok := tt3.Find("Nowledge Mem"); ok {
					d539Crop(t, tt3, w, image.Rect(267+16, int(r.Y)-60, w-16, int(r.Y)+140), name+"-crop@2x")
				}
			}
		}
	}
}
