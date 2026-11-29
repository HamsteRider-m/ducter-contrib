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

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D698 (#289): the model step in New task, and the one clear line when
// a model is refused, shot on the Mac at 1180 (the Mac's wide), zh and en,
// light and dark:
//   - mac-newtask-{closed,model-open,effort-open,unread}: Codex chosen, the
//     step closed (its two pills under Who), its model list open (推荐/默认
//     tags), the effort list open after a pick (你选的, 下次还用它), and the
//     list that couldn't be read (the tier table + the quiet line, no effort).
//   - mac-task-refused: an opened task whose head says agent + model + effort,
//     and the refused-model line (note.model_refused) in its transcript, plus
//     its 2x crop.
//
// DUCTER_MODELPICK_SHOTS=<dir> go test ./internal/views -run TestModelPickShots
func TestModelPickShots(t *testing.T) {
	dir := os.Getenv("DUCTER_MODELPICK_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_MODELPICK_SHOTS=<dir> to write the shots")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			theme := "light"
			if dark {
				theme = "dark"
			}
			card := func(places []protocol.PlaceChoice, cands []protocol.Candidate, models []protocol.AgentModels) (*App, *ui.Tester) {
				app, _, tt := tuneAppUI(t, lang, places, cands)
				app.nt.words = map[i18n.Lang]string{i18n.ZH: "把登录页的闪退修掉", i18n.EN: "Fix the login page crash"}[lang]
				app.Receive(protocol.ServerFrame{T: "task_new_options", Places: places, Candidates: cands, Models: models})
				tt.SetDark(dark)
				tt.SetSize(1180, 900)
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(150 * time.Millisecond)
				}
				return app, tt
			}
			writeShot := func(app *App, tt *ui.Tester, base string) {
				t.Helper()
				for i := 0; i < 3; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
				mpPNG(t, tt, dir, base, -1, -1, -1, -1)
				// A 2x crop of the step: the model pill's row, or the open list under it.
				for _, s := range []string{"GPT-6.1 Terra", "GPT-6-Luna", "GPT-6.2-Sol", app.L.T("newtask.model")} {
					if r, ok := tt.Find(s); ok {
						mpPNG(t, tt, dir, base+"-crop2x", r.X-170, r.Y-70, 660, 240)
						break
					}
				}
			}
			// Closed: the step's two pills right under Who.
			appC, ttC := card([]protocol.PlaceChoice{tuneHelRepo, tuneNone}, tuneCandsAtHel()[:1], tuneModels())
			writeShot(appC, ttC, fmt.Sprintf("mac-newtask-closed-%s-%s", lang, theme))
			// Its model list open.
			app, ttM := card([]protocol.PlaceChoice{tuneHelRepo, tuneNone}, tuneCandsAtHel()[:1], tuneModels())
			cd, _ := app.chosenCandidate(app.S.NewTaskOptions.Candidates)
			clickTunePill(t, ttM, app.L, "model", "GPT-6.1 Terra")
			writeShot(app, ttM, fmt.Sprintf("mac-newtask-model-open-%s-%s", lang, theme))
			// A pick, then the effort list open: 你选的 and 下次还用它, and the levels.
			if !hasText(ttM, "GPT-6-Luna") {
				t.Fatalf("%s %s: no model list rows: %q", lang, theme, ttM.Texts())
			}
			click(t, ttM, "GPT-6-Luna")
			if tu := app.ntTune(cd); tu.model == nil || tu.model.ID != "gpt-6-luna" || tu.effort != "medium" {
				t.Fatalf("%s %s: Luna picked with its own default effort: %+v", lang, theme, tu)
			}
			// Luna's own default effort is 中 / Medium.
			clickTunePill(t, ttM, app.L, "effort", app.L.T("effort.medium"))
			writeShot(app, ttM, fmt.Sprintf("mac-newtask-effort-open-%s-%s", lang, theme))
			// The list that couldn't be read: tier table, no effort row, the quiet line.
			appU, ttU := card([]protocol.PlaceChoice{tuneHelRepo, tuneNone}, tuneCandsAtHel()[:1], []protocol.AgentModels{
				{Harness: "codex", Device: "local", From: "tiers", Models: []protocol.ModelChoice{
					{ID: "gpt-6.2-sol", Label: "GPT-6.2-Sol", Suggested: true},
					{ID: "gpt-6.2-astra", Label: "GPT-6.2-Astra"},
				}},
			})
			writeShot(appU, ttU, fmt.Sprintf("mac-newtask-unread-%s-%s", lang, theme))
		}
	}
	// The opened task: the head says agent + model + effort, and a model the
	// harness kept instead of the one asked for is one clear line (never a
	// silent substitute; note.model_refused).
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			theme := "light"
			if dark {
				theme = "dark"
			}
			app, _ := iaApp(t, lang)
			app.Status = client.Connected
			app.LocaleFixed = true
			app.S.Welcomed = true
			f := &v2Fixture{ascFixture: ascFixture{app: app}, zh: lang == i18n.ZH}
			id, ts := "t_ref", protocol.TaskStream("t_ref")
			s := time.Second
			title := f.w("修复登录页的闪退", "Fix the login page crash")
			evs := []protocol.LogEvent{
				f.at(300*s, ts, protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{
					TaskID: id, Title: title, Harness: "codex", Model: "gpt-6.2-astra", Project: "ducter",
					Place: protocol.Place{Kind: "repo", Device: "local", RepoPath: "/Users/someone/dev/ducter", Branch: "ducter/login-crash", BaseBranch: "main"},
					Brief: f.w("登录页在手机上闪退，找到原因修好。", "The login page crashes on the phone: find why and fix it.")}),
				f.state(id, 40*s, protocol.Failed),
				f.at(30*s, ts, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{
					TaskID: id, Role: "system", From: "runner",
					Text: "failed to start: codex thread/start kept model gpt-6.2-sol although gpt-6.2-astra was requested",
					Raw:  []byte(`{"cant":{"why":"agent"},"modelRefused":{"asked":"gpt-6.2-astra","reported":"gpt-6.2-sol"}}`)}),
			}
			app.Receive(protocol.ServerFrame{T: "events", Events: evs})
			app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{
				{TaskID: id, Persona: "default", Title: title, Harness: "codex", Model: "gpt-6.2-astra", Attention: protocol.Failed, OpenedAt: time.Now().Add(-5 * time.Minute).UTC().Format(time.RFC3339Nano), UpdatedAt: time.Now().UTC().Format(time.RFC3339Nano)},
			}}})
			tt := ui.NewTesterWith(app.View, 1180, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			tt.SetDark(dark)
			app.Now = tt.Now
			app.OpenTask(id)
			tt.Frame()
			app.Receive(protocol.ServerFrame{T: "task_new_options", Models: codex062()})
			for i := 0; i < 4; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
			base := fmt.Sprintf("mac-task-refused-%s-%s", lang, theme)
			mpPNG(t, tt, dir, base, -1, -1, -1, -1)
			// The refused-model line, 2x.
			for _, x := range tt.Texts() {
				if r, ok := tt.Find(x); ok && r.Y > 120 && (strings.Contains(x, "没接下") || strings.Contains(x, "didn't take")) {
					mpPNG(t, tt, dir, base+"-line-crop2x", r.X-60, r.Y-40, 760, 110)
					break
				}
			}
			// The head's who facts (agent + model + effort), 2x.
			if r, ok := tt.Find(app.L.T("who.switch")); ok {
				mpPNG(t, tt, dir, base+"-head-crop2x", r.X-560, r.Y-110, 620, 150)
			}
		}
	}
}

// mpPNG writes the tester's frame; x0/y0/w/h >= 0 crop at 2x.
func mpPNG(t *testing.T, tt *ui.Tester, dir, name string, x0, y0, w, h float32) {
	t.Helper()
	var img image.Image
	if x0 < 0 || y0 < 0 || w < 0 || h < 0 {
		img = tt.Image()
	} else {
		tt.SetScale(2)
		tt.Frame()
		tt.Frame()
		img = tt.Image()
		xx, yy := int(x0*2), int(y0*2)
		img = img.(interface {
			SubImage(r image.Rectangle) image.Image
		}).SubImage(image.Rect(xx, yy, xx+int(w*2), yy+int(h*2)))
		tt.SetScale(1)
		tt.Frame()
	}
	fh, err := os.Create(filepath.Join(dir, name+".png"))
	if err != nil {
		t.Fatal(err)
	}
	defer fh.Close()
	if err := png.Encode(fh, img); err != nil {
		t.Fatal(err)
	}
}

func clickTunePill(t *testing.T, tt *ui.Tester, L *i18n.Strings, part, value string) {
	t.Helper()
	key := "newtask.model"
	if part == "effort" {
		key = "newtask.effort"
	}
	click(t, tt, spoken(L, L.T(key), value))
}
