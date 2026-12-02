package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// memPlaceTester is Settings › Memory with Mem connected, at a width.
func memPlaceTester(t *testing.T, lang i18n.Lang, w int, p *protocol.MemFilesPlace) (*App, *[]any, *ui.Tester) {
	t.Helper()
	app, sent := memApp(t, lang, "on")
	app.S.Mem.FilesPlace = p
	app.openTab(TabMemory)
	tt := ui.NewTesterWith(app.View, w, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	tt.Frame()
	return app, sent, tt
}

var everyone = protocol.MemFileShared{Label: "Everyone", Readers: 10, Personal: true}

// D-PENDING (D575 (c)): 文件存到哪 / Where files are kept says where files go
// from now on by Mem's own name; 换个地方 opens D575's own question (the same
// words and answers as under a file); a change sends one frame and the
// partner's one line says files already kept stay where they are.
func TestMemFilesPlaceChange(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		p := &protocol.MemFilesPlace{State: "here", Label: "Only me", Readers: 1, Mine: true, Choice: &protocol.MemPlaceChoice{MemFileShared: everyone, Pick: "personal"}}
		app, sent, tt := memPlaceTester(t, lang, 1150, p)
		L := app.L
		if !hasText(tt, L.T("memfile.place.row")) || !hasText(tt, L.T("memfile.place.mine", "Only me")) {
			t.Fatalf("%s: no place row or its line: %q", lang, tt.Texts())
		}
		mine, shared := L.T("memfile.pick.personal"), L.T("memfile.pick.shared", "Everyone")
		if hasText(tt, shared) {
			t.Fatalf("%s: the question is open before Switch place", lang)
		}
		click(t, tt, L.T("memfile.place.change"))
		if !hasText(tt, L.T("memfile.shared", "Everyone", "10")) || !hasText(tt, mine) || !hasText(tt, shared) {
			t.Fatalf("%s: Switch place doesn't open D575's question: %q", lang, tt.Texts())
		}
		a, okA := tt.Find(mine)
		b, okB := tt.Find(shared)
		if !okA || !okB || a.X >= b.X {
			t.Fatalf("%s: Only me isn't first: %v %v", lang, a, b)
		}
		click(t, tt, shared)
		if f, ok := lastFrame[protocol.MemFilesPlaceReq](sent); !ok || f.T != "mem_files_place" || f.Pick != "shared" {
			t.Fatalf("%s: Put it in Everyone sent %+v", lang, f)
		}
		if !hasText(tt, L.T("said.memplace.shared", "Everyone")) {
			t.Fatalf("%s: no line saying files already kept stay: %q", lang, tt.Texts())
		}
		if hasText(tt, L.T("memfile.shared", "Everyone", "10")) {
			t.Fatalf("%s: the question stays open after the answer", lang)
		}
		// The current one, tapped, changes nothing.
		n := len(*sent)
		click(t, tt, L.T("memfile.place.change"))
		click(t, tt, mine)
		if len(*sent) != n {
			t.Fatalf("%s: the current answer sent a frame", lang)
		}
	}
}

// Before the first answer the row is the question itself, open; Mem's own
// personal target, the persona's Space and Mem with no Spaces offer nothing
// to change; Mem not read says so with 再试一次, a read-only read again.
func TestMemFilesPlaceStates(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent, tt := memPlaceTester(t, lang, 1150, &protocol.MemFilesPlace{State: "ask", Choice: &protocol.MemPlaceChoice{MemFileShared: everyone}})
		L := app.L
		if !hasText(tt, L.T("memfile.shared", "Everyone", "10")) || !hasText(tt, L.T("memfile.pick.personal")) {
			t.Fatalf("%s: the ask isn't open: %q", lang, tt.Texts())
		}
		click(t, tt, L.T("memfile.pick.personal"))
		if f, ok := lastFrame[protocol.MemFilesPlaceReq](sent); !ok || f.Pick != "personal" {
			t.Fatalf("%s: Only me sent %+v", lang, f)
		}
		if !hasText(tt, L.T("said.memplace.mine")) {
			t.Fatalf("%s: no said line: %q", lang, tt.Texts())
		}
		for _, c := range []struct {
			p    protocol.MemFilesPlace
			line string
		}{
			{protocol.MemFilesPlace{State: "here", Label: "Only me", Readers: 1, Mine: true}, L.T("memfile.place.mine", "Only me")},
			{protocol.MemFilesPlace{State: "here", Readers: 1, Mine: true}, L.T("memfile.place.mine.nameless")},
			{protocol.MemFilesPlace{State: "here", Label: "Research", Bound: true}, L.T("memfile.place.bound", "Research")},
			{protocol.MemFilesPlace{State: "here", Label: "Everyone", Choice: &protocol.MemPlaceChoice{MemFileShared: protocol.MemFileShared{Label: "Everyone"}, Pick: "shared"}}, L.T("memfile.place.shared.some", "Everyone")},
			{protocol.MemFilesPlace{State: "default"}, L.T("memfile.place.default")},
			{protocol.MemFilesPlace{State: "reading"}, L.T("memfile.place.reading")},
		} {
			app.S.Mem.FilesPlace = &c.p
			tt.Frame()
			tt.Frame()
			if !hasText(tt, c.line) {
				t.Fatalf("%s: %s: no %q: %q", lang, c.p.State, c.line, tt.Texts())
			}
			if hasText(tt, L.T("memfile.place.change")) || hasText(tt, L.T("memfile.pick.shared", "Everyone")) {
				t.Fatalf("%s: %+v offers a change with nowhere else to go", lang, c.p)
			}
		}
		app.S.Mem.FilesPlace = &protocol.MemFilesPlace{State: "unread", Why: "signed_out"}
		tt.Frame()
		tt.Frame()
		if !hasText(tt, L.T("memfile.place.unread", L.T("memfile.why.signed_out"))) {
			t.Fatalf("%s: unread isn't said: %q", lang, tt.Texts())
		}
		click(t, tt, L.T("memfile.retry"))
		if f, ok := lastFrame[protocol.MemFilesPlaceReq](sent); !ok || f.Pick != "" {
			t.Fatalf("%s: Try again sent %+v", lang, f)
		}
		// Nothing in play: no row at all.
		app.S.Mem.FilesPlace = nil
		tt.Frame()
		tt.Frame()
		if hasText(tt, L.T("memfile.place.row")) {
			t.Fatalf("%s: the row shows with no file in play", lang)
		}
	}
}

// The row and its open question stay inside the pane at 1000 and 1400.
func TestMemFilesPlaceGeometry(t *testing.T) {
	for _, w := range []int{1000, 1400} {
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			p := &protocol.MemFilesPlace{State: "here", Label: "Everyone", Readers: 10, Choice: &protocol.MemPlaceChoice{MemFileShared: everyone, Pick: "shared"}}
			app, _, tt := memPlaceTester(t, lang, w, p)
			L := app.L
			click(t, tt, L.T("memfile.place.change"))
			row, ok := tt.Find(L.T("memfile.place.row"))
			if !ok {
				t.Fatalf("%s %v: no row", lang, w)
			}
			for _, s := range []string{L.T("memfile.place.shared", "Everyone", "10"), L.T("memfile.shared", "Everyone", "10"), L.T("memfile.pick.personal"), L.T("memfile.pick.shared", "Everyone")} {
				r, ok := tt.Find(s)
				if !ok {
					t.Fatalf("%s %v: no %q", lang, w, s)
				}
				if r.X+r.W > float32(w-8) || r.Y < row.Y {
					t.Fatalf("%s %v: %q out of place: %v (row %v)", lang, w, s, r, row)
				}
			}
			// The question's sentence and its first answer share the row's text edge.
			q, _ := tt.Find(L.T("memfile.shared", "Everyone", "10"))
			if d := q.X - row.X; d < -1 || d > 1 {
				t.Fatalf("%s %v: the question starts %v off the row's text edge", lang, w, d)
			}
		}
	}
}

// Shots: DUCTER_MEMPLACE_SHOTS=<dir> go test ./internal/views -run TestMemFilesPlaceShots
// (headless: the Tester draws offscreen; nothing opens a window).
func TestMemFilesPlaceShots(t *testing.T) {
	dir := os.Getenv("DUCTER_MEMPLACE_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_MEMPLACE_SHOTS not set")
	}
	os.MkdirAll(dir, 0o755)
	save := func(img image.Image, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		png.Encode(f, img)
	}
	mine := func() *protocol.MemFilesPlace {
		return &protocol.MemFilesPlace{State: "here", Label: "Only me", Readers: 1, Mine: true, Choice: &protocol.MemPlaceChoice{MemFileShared: everyone, Pick: "personal"}}
	}
	states := []struct {
		name string
		p    *protocol.MemFilesPlace
		open bool
	}{
		{"0-before", nil, false},
		{"1-mine", mine(), false},
		{"2-mine-open", mine(), true},
		{"3-ask", &protocol.MemFilesPlace{State: "ask", Choice: &protocol.MemPlaceChoice{MemFileShared: everyone}}, false},
		{"4-unread", &protocol.MemFilesPlace{State: "unread", Why: "signed_out"}, false},
		{"5-only-shared", &protocol.MemFilesPlace{State: "here", Label: "Everyone", Readers: 10, Choice: &protocol.MemPlaceChoice{MemFileShared: protocol.MemFileShared{Label: "Everyone", Readers: 10}, Pick: "shared"}}, false},
	}
	for _, w := range []int{1000, 1400} {
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			for _, dark := range []bool{false, true} {
				theme := map[bool]string{false: "light", true: "dark"}[dark]
				for _, s := range states {
					app, _ := memApp(t, lang, "on")
					app.S.Mem.FilesPlace = s.p
					app.open["memplace"] = s.open
					app.openTab(TabMemory)
					tt := ui.NewTesterWith(app.View, w, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					for i := 0; i < 12; i++ {
						tt.Advance(150 * time.Millisecond)
						tt.Frame()
					}
					name := fmt.Sprintf("mac-%s-%s-%d-%s", s.name, lang, w, theme)
					img := tt.Image()
					save(img, name)
					if row, ok := tt.Find(app.L.T("memfile.row")); ok {
						r := image.Rect(int((row.X-120)*2), int((row.Y-30)*2), int((row.X+float32(w)-370)*2), int((row.Y+330)*2))
						save(img.SubImage(r), name+"-2x")
					}
				}
			}
		}
	}
}
