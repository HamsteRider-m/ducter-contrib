package views

// D677 (research/249): a ＋ on a project row opens the New task card there, with the agent last
// used there; the overview's cards have one row grid: the mark, the time and the actions on the
// title's first line, the actions ending on the card's right edge, the reason under the title.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=../../../../.shots/taskhead go test ./internal/views -run D677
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
)

func d677Shot(t *testing.T, tt *ui.Tester, name string) {
	t.Helper()
	if os.Getenv("DUCTER_SHOTS") == "" {
		return
	}
	f, err := os.Create(filepath.Join(shotsDir(t), name+".png"))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, tt.Image()); err != nil {
		t.Fatal(err)
	}
}

func TestD677ProjectPlusOpensNewTaskThere(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		app := projectApp(t)
		if lang == i18n.ZH {
			app.L = i18n.New(i18n.ZH)
		}
		// The latest task in mem: Codex on haswell, off a feature branch.
		m2 := app.S.Task("m2")
		m2.Card.Harness = "codex"
		m2.Card.UpdatedAt = "2026-11-28T10:00:00Z"
		m2.Card.Place.BaseBranch = "feat/identity"
		g := groupOf(app.lensGroups(app.S.Board()), "github.com/nowledge-co/mem")
		at, who := projectStart(g)
		if at == nil || at.Device != "haswell" || at.RepoPath != "/home/w/dev/mem-identity" || at.BaseBranch != "" || who != "codex" {
			t.Fatalf("the ＋ starts at %+v with %q, want haswell's checkout on its default branch with codex", at, who)
		}
		for _, w := range []int{1000, 1400} {
			tt := ui.NewTesterWith(app.View, w, 820, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.Frame()
			tt.Frame()
			plus := app.tp("onhand.project.new", "mem")
			if w >= 1400 {
				// The column: the ＋ comes in under the pointer, in the count's place.
				row, ok := rowNamed(tt, "mem")
				if !ok {
					t.Fatalf("%s %d: no mem row in %v", lang, w, tt.Texts())
				}
				tt.Move(row.Bounds.X+row.Bounds.W/2, row.Bounds.Y+row.Bounds.H/2)
				tt.Frame()
				tt.Frame()
			} else {
				app.Local.SetLens("github.com/nowledge-co/mem") // the tabs: the chosen project's tab carries it
				tt.Frame()
				tt.Frame()
			}
			b, ok := tt.Find(plus)
			if !ok {
				var names []string
				for _, a := range tt.AccessAll() {
					if a.Role == ui.RoleButton {
						names = append(names, a.Name)
					}
				}
				d677Shot(t, tt, fmt.Sprintf("plus-mac-fail-%s-%d", lang, w))
				t.Fatalf("%s %d: no %q button in %q", lang, w, plus, names)
			}
			d677Shot(t, tt, fmt.Sprintf("plus-mac-%s-%d", lang, w))
			tt.ClickAt(b.X+b.W/2, b.Y+b.H/2)
			tt.Frame()
			if !app.nt.open || app.nt.prefill == nil || app.nt.prefill.RepoPath != "/home/w/dev/mem-identity" || app.nt.pick != "codex" || app.nt.branch != "" {
				t.Fatalf("%s %d: the card opened with %+v pick %q branch %q", lang, w, app.nt.prefill, app.nt.pick, app.nt.branch)
			}
			cands := []protocol.Candidate{{Harness: "claude-code", Device: "haswell"}, {Harness: "codex", Device: "haswell"}}
			if c, _ := app.chosenCandidate(cands); c == nil || c.Harness != "codex" {
				t.Fatalf("the agent last used there is not picked: %+v", c)
			}
			app.nt.open = false
			app.Local.SetLens("")
		}
	}
}

// rowNamed is the project column's row whose spoken name starts with name.
func rowNamed(tt *ui.Tester, name string) (ui.AccessInfo, bool) {
	for _, a := range tt.AccessAll() {
		if a.Role == ui.RoleButton && (a.Name == name || strings.HasPrefix(a.Name, name+",") || strings.HasPrefix(a.Name, name+"，")) {
			return a, true
		}
	}
	return ui.AccessInfo{}, false
}

func gridApp(t *testing.T, lang i18n.Lang) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	at := "2026-11-28T09:00:00Z"
	repo := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/home/w/ducter/projects/mem"}
	title := "Take over the Mem settings PR #11389 and follow it to Tide's merge, a long title that takes two lines"
	if lang == i18n.ZH {
		title = "接手 Mem 设置页 PR #11389 并跟到 Tide 合并，一个要占两行才说得完的长标题，看它的按钮站在哪儿"
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{
		Tasks: []protocol.TaskCard{
			{TaskID: "f1", Title: title, Persona: "default", ProjectKey: "github.com/nowledge-co/mem", ProjectName: "mem", Place: repo, Harness: "claude-code", Attention: protocol.Failed, OpenedAt: at, UpdatedAt: at},
			{TaskID: "f2", Title: "Fix the 403 on Mem's first connect", Persona: "default", ProjectKey: "github.com/nowledge-co/mem", ProjectName: "mem", Place: repo, Harness: "claude-code", Attention: protocol.Failed, OpenedAt: at, UpdatedAt: at},
		},
		Counts: protocol.Counts{NeedsYou: 2},
		Keeps:  []protocol.KeepSheet{{ID: "k1", Title: "Nowledge Mem PR Babysitter", Persona: "default", Life: "on", Run: "same", RoundsRun: 3, Items: []protocol.KeepItem{}, TaskIDs: []string{}}},
	}})
	app.Route = RouteOnHand
	return app
}

func TestD677OverviewOneRowGrid(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		for _, w := range []int{1000, 1400} {
			app := gridApp(t, lang)
			tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.Frame()
			tt.Frame()
			d677Shot(t, tt, fmt.Sprintf("grid-mac-%s-%d", lang, w))
			card, ok := tt.Find(app.S.Task("f1").Title())
			see, ok2 := tt.Find(app.L.T("away.why"))
			again, ok3 := tt.Find(app.L.T("away.retry"))
			if !ok || !ok2 || !ok3 {
				t.Fatalf("%s %d: card %v, buttons %v %v in %v", lang, w, ok, ok2, ok3, tt.Texts())
			}
			// The title's first line: the card's top, its 12 padding and half a line (15 × 1.4).
			first := card.Y + 12 + 15*1.4/2
			if d := see.Y + see.H/2 - first; d > 2 || d < -2 {
				t.Errorf("%s %d: the action stands %.1f off its title's first line (card %v, button %v)", lang, w, d, card, see)
			}
			// The actions end on the card's right edge (inside its 12 padding, after the room its ⋯
			// comes into on hover, D529: 36 and a 4 gap), never mid-card.
			if d := card.X + card.W - 12 - 40 - (again.X + again.W); d > 2 || d < -2 {
				t.Errorf("%s %d: the actions end %.1f short of the card's edge (card %v, last %v)", lang, w, d, card, again)
			}
		}
	}
}
