package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// #295 phase 3: the hand-over's note carries the same @ and / as New task.
// Its / reads the chosen Who on the chosen Where and lists skills only (a
// note becomes briefs, where no command could run); a picked skill is a
// reference, and Go carries what is still in the note's words as noteRefs.
//
// HAND295_SHOTS=1 also writes the Mac's shots (zh/en, light/dark, 1400 and
// 1000) to $DUCTER_SHOTS_DIR/issue295.
func TestHandNoteMentions(t *testing.T) {
	type look struct {
		dark bool
		w    int
	}
	looks := []look{{false, 1400}}
	if os.Getenv("HAND295_SHOTS") != "" {
		looks = []look{{false, 1400}, {true, 1400}, {false, 1000}, {true, 1000}}
	}
	for _, lk := range looks {
		for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
			handNoteMentions(t, lang, lk.w, lk.dark)
		}
	}
}

func handNoteMentions(t *testing.T, lang i18n.Lang, width int, dark bool) {
	{
		app, sent, tt := handApp(t, lang, width, 1000, "")
		tt.SetDark(dark)
		tt.Frame()
		shoot := func(state string) {
			if os.Getenv("HAND295_SHOTS") == "" {
				return
			}
			dir := filepath.Join(shotsDir(t), "issue295")
			_ = os.MkdirAll(dir, 0o755)
			paper := "light"
			if dark {
				paper = "dark"
			}
			f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%s-%d-%s-%s.png", state, width, lang, paper)))
			if err != nil {
				t.Fatal(err)
			}
			_ = png.Encode(f, tt.Image())
			f.Close()
		}
		mp := app.handMentionPlace()
		if mp.where != handWords || !mp.skillsOnly || mp.harness != "codex" || mp.device != "w-haswell" {
			t.Fatalf("%s: the note's place is %+v", lang, mp)
		}
		*sent = nil
		// The note's box sits right under its heading.
		hr, ok := tt.Find(app.L.T("hand.note", app.personaName()))
		if !ok {
			t.Fatalf("%s: no note heading", lang)
		}
		tt.ClickAt(hr.X+20, hr.Y+hr.H+40)
		tt.Frame()
		tt.Type("/")
		tt.Frame()
		tt.Frame()
		sf, ok := lastFrame[protocol.SlashFind](sent)
		if !ok || sf.TaskID != "" || sf.Harness != "codex" || sf.Device != "w-haswell" {
			t.Fatalf("%s: the note's / ask is %+v (%v) note=%q pops=%+v", lang, sf, *sent, app.ho.note, app.mn().pops["ho-note"])
		}
		key := store.SlashKey("new", sf.Harness, sf.Device, sf.Cwd) // any agent without a task
		app.Receive(protocol.ServerFrame{T: "slash_list", Slash: &protocol.SlashList{ID: sf.ID, Harness: sf.Harness, Device: sf.Device, Entries: []protocol.SlashEntry{
			{Name: "compact", Group: "native", Insert: "/compact"},
			{Name: "review-pr", Group: "skills", About: "Review a pull request before it opens", Ref: &protocol.Ref{Kind: "skill", ID: "review-pr", Label: "review-pr"}},
		}}})
		tt.Frame()
		tt.Frame()
		if app.S.Mentions.Slash[key] == nil {
			t.Fatalf("%s: the answer didn't land under %q", lang, key)
		}
		if !hasText(tt, "review-pr") || hasText(tt, "/compact") {
			t.Fatalf("%s: the note's / list isn't skills only: %q", lang, tt.Texts())
		}
		shoot("note-slash")
		tt.Key(0, ui.KeyEnter)
		tt.Frame()
		tt.Frame()
		if !strings.Contains(app.ho.note, "review-pr ") || strings.Contains(app.ho.note, "/review-pr") {
			t.Fatalf("%s: the picked skill isn't in the note as a reference: %q", lang, app.ho.note)
		}
		tt.Type("看一遍再开 PR")
		tt.Frame()
		tt.Frame()
		shoot("note-picked")
		tt.Key(ui.Cmd, ui.KeyEnter)
		tt.Frame()
		r, ok := lastSent[protocol.PileHandReq](*sent)
		if !ok {
			t.Fatalf("%s: no pile_hand: %v", lang, *sent)
		}
		if len(r.NoteRefs) != 1 || r.NoteRefs[0].Kind != "skill" || r.NoteRefs[0].ID != "review-pr" || !strings.Contains(r.Note, "review-pr") {
			t.Fatalf("%s: pile_hand's noteRefs: %+v (note %q)", lang, r.NoteRefs, r.Note)
		}
		if len(app.mn().refs[handWords]) != 0 {
			t.Fatalf("%s: the note's references outlived the Go", lang)
		}
	}
}
