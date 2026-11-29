package views

// D685 (9): a done task's outcome shows its PR once — the shots for the lead, Mac.
// The merged PR's outcome keeps the report's bare PR link as its ONE control (a merged PR offers no
// local action), so the outcome block above the transcript reads: the result, then 「PR ›」, once.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=../../../../.shots/onepr go test ./internal/views -run TestOneprOutcomeShots

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// oneprOutcomeApp is the sidebyside fixture's merged task, opened: its report's evidence names the
// PR, which the outcome's proof line draws as the one bare link.
func oneprOutcomeApp(t *testing.T, lang i18n.Lang) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status = 2
	now := "2026-11-29T10:00:00Z"
	one := 4
	remote := true
	title, summary := "修 Mem 首次连接的 403", "修好了：#11302 已合并，首次连接不再 403。"
	if lang == i18n.EN {
		title, summary = "Fix the 403 on Mem's first connect", "Fixed: #11302 merged; first connect no longer 403s."
	}
	url := "https://github.com/nowledge-co/mem/pull/11302"
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{
		TaskID: "tC", Title: title, Persona: "default", Project: "mem",
		Place:   protocol.Place{Kind: "repo", Device: "local", RepoPath: "/Users/weyl/dev/nowledge-mem", Branch: "ducter/11302-403", BaseBranch: "main", HasRemote: &remote},
		Harness: "claude-code", Attention: protocol.Done, OpenedAt: now, UpdatedAt: now,
		PRs: []protocol.TaskPR{{PR: "nowledge-co/mem#11302", URL: url, State: "merged", At: now}},
		LastReport: &protocol.Report{State: "done", Summary: summary, Branch: &protocol.BranchChanges{Commits: 2, Files: &one},
			Evidence: []protocol.EvidenceRef{{Kind: "url", Label: "PR", Ref: url}}},
	}}}})
	app.OpenTask("tC")
	return app
}

func TestOneprOutcomeShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("set DUCTER_SHOTS=1 to write the shots")
	}
	dir := shotsDir(t)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			app := oneprOutcomeApp(t, lang)
			if dark {
				app.Local.SetAppearance("dark")
			}
			tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			tt.SetScale(2)
			tt.Frame()
			tt.Frame()
			name := fmt.Sprintf("mac-1400-%s-%s", lang, map[bool]string{true: "dark", false: "light"}[dark])
			full := tt.Image()
			// The outcome block: the report's first line through the PR link it draws (one control),
			// with the title above it.
			link, ok := tt.Find("PR")
			if !ok {
				t.Fatalf("%s: no PR link in the outcome: %v", lang, tt.Texts())
			}
			sc := float32(2) // the tester was set to scale 2 above
			// From the title above the result to just under the PR link: the outcome block, with the
			// meta row below it left out.
			b := full.Bounds()
			x0 := int(max(0, link.X-56) * sc)
			y0 := int(max(0, link.Y-108) * sc)
			x1 := min(b.Dx(), int((link.X+700)*sc))
			y1 := min(b.Dy(), int((link.Y+link.H+8)*sc))
			saveShot(t, filepath.Join(dir, name+"-outcome.png"), cropShot(full, image.Rect(x0, y0, x1, y1)))
			t.Logf("%s %s: link %+v -> crop %d,%d %d,%d", lang, name, link, x0, y0, x1, y1)
		}
	}
}

func saveShot(t *testing.T, file string, img image.Image) {
	t.Helper()
	f, err := os.Create(file)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, img); err != nil {
		t.Fatal(err)
	}
}
