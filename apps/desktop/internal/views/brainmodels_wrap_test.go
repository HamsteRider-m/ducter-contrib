package views

import (
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// TestPartnerModelsInOnePillWhenMany: the author's 0.0.91 shot — Codex's real list
// (five models and more) beside the title squeezed the title column to one
// character, "用哪个模型" stacked a glyph a line. With more than three models the
// title keeps its row; D445: the chosen model is one pill at its right edge,
// the rest in its list, every one on screen once it opens.
func TestPartnerModelsInOnePillWhenMany(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			app, _ := iaApp(t, lang)
			f := settingsFrame()
			f.BrainNow = &protocol.BrainNow{Brain: protocol.Brain{Harness: "codex"}, Auto: true, Why: "only_codex", Models: []protocol.BrainModel{
				{ID: "gpt-6.2-sol", Label: "GPT-6.2-Sol", Default: true},
				{ID: "gpt-6.2-astra", Label: "GPT-6.2-Astra"},
				{ID: "gpt-6.1-terra", Label: "GPT-6.1 Terra"},
				{ID: "gpt-6.1-sol", Label: "GPT-6.1-Sol"},
				{ID: "gpt-6-astra", Label: "GPT-6-Astra"},
				{ID: "gpt-6-luna", Label: "GPT-6-Luna"},
			}}
			app.Receive(f)
			app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{{ID: "dev_home", Name: "test-home", Kind: "server", Home: true, State: protocol.DeviceAwake,
				Harnesses: []protocol.DeviceHarness{{Harness: "codex", Installed: true, LoggedIn: true, CanBePartner: true}}}}})
			app.OpenPartner()
			tt := ui.NewTesterWith(app.View, w, 1100, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.Frame()
			tt.Frame()
			// Batch B: the thinks card rests collapsed on its state line; open it.
			state := app.L.T("loadout.brain.line", harnessName("codex"), f.BrainNow.Models[0].Label)
			if err := tt.Click(state); err != nil {
				t.Fatalf("%s %d: open the thinks card: %v in %q", lang, w, err, tt.Texts())
			}
			tt.Frame()
			if dir := os.Getenv("DUCTER_SHOTS_DIR"); dir != "" && w == 1000 {
				if f, err := os.Create(filepath.Join(dir, "brain-models-many-"+string(lang)+".png")); err == nil {
					_ = png.Encode(f, tt.Image())
					f.Close()
				}
			}
			title := app.L.T("loadout.brain.model")
			r, ok := tt.Find(title)
			if !ok {
				t.Fatalf("%s %d: no %q in %q", lang, w, title, tt.Texts())
			}
			if r.H > 40 || r.W < 40 {
				t.Errorf("%s %d: the title %q is squeezed: %+v", lang, w, title, r)
			}
			// D445: the chosen one is a pill at the row's right edge, on the title's line; the
			// rest are in its list, every one on screen once it opens.
			chosen := f.BrainNow.Models[0].Label
			p, ok := tt.Find(chosen)
			if !ok {
				t.Fatalf("%s %d: no pill %q in %q", lang, w, chosen, tt.Texts())
			}
			if p.Y > r.Y+r.H+30 {
				t.Errorf("%s %d: the pill %+v isn't on the title's row %+v", lang, w, p, r)
			}
			if _, ok := tt.Find(f.BrainNow.Models[5].Label); ok {
				t.Errorf("%s %d: the list shows before the pill is pressed", lang, w)
			}
			if err := tt.Click(chosen); err != nil {
				t.Fatal(err)
			}
			tt.Frame()
			for _, m := range f.BrainNow.Models {
				b, ok := tt.Find(m.Label)
				if !ok {
					t.Errorf("%s %d: no %q", lang, w, m.Label)
					continue
				}
				if b.X+b.W > float32(w) || b.H > 40 {
					t.Errorf("%s %d: %q off screen or broken: %+v", lang, w, m.Label, b)
				}
			}
		}
	}
}
