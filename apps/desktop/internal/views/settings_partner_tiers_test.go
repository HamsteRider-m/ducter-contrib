package views

// Settings Batch B (design/reviews/2026-12-01-settings.md, "Batch B") on the Mac: the
// Partner pane in three tiers. Top, everyone: the partner, 伙伴们, 回你用的语言. Thinks and
// does: one card each, collapsed to its state line, the row the act; the quota is said
// once, on 做事的's row (the thinks card says only the model). 更多: one openRow group for
// the agent-only rows, hidden until an agent is signed in. The web's
// settings-partner-tiers.test.ts holds the phone's half of the same rules.

import (
	"math"
	"os"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The quota, said once: the thinks card's own code never draws an allowance
// (额度还剩 / 留了 10% 回你的消息 / 恢复了), which lives on 做事的's row.
func TestPartnerThinksSaysOnlyTheModel(t *testing.T) {
	b, err := os.ReadFile("loadout.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(b)
	thinks := src[strings.Index(src, "func (a *App) thinksGroup"):strings.Index(src, "func (a *App) tasksGroup")]
	for _, k := range []string{"loadout.left", "loadout.left.kept", "loadout.left.back", "a.limitWords("} {
		if strings.Contains(thinks, k) {
			t.Errorf("the thinks card still draws %s (the quota is said once, on 做事的's row)", k)
		}
	}
	if !strings.Contains(thinks, `a.L.T("loadout.brain.line"`) {
		t.Errorf("the thinks card's collapsed state line is not model-only")
	}
	tasks := src[strings.Index(src, "func (a *App) tasksGroup"):strings.Index(src, "func (a *App) rulesRows")]
	if !strings.Contains(tasks, "a.limitWords(") {
		t.Errorf("做事的's row no longer says the quota")
	}
}

// 更多 stays hidden until an agent is signed in: a fresh home meets none of the
// agent-only rows (the review's "things with no subject").
func TestPartnerMoreHiddenForAFreshHome(t *testing.T) {
	L := i18n.New(i18n.ZH)
	app, _ := iaApp(t, i18n.ZH)
	app.OpenPartner()
	app.Receive(settingsFrame())
	tt := ui.NewTesterWith(app.View, 1280, 2200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	tt.Frame()
	for _, not := range []string{
		L.T("partner.more"), L.T("loadout.rules.title"), L.T("handoff.title"), L.T("records.title"), L.T("partner.trust.title"), L.T("peers.invite"),
	} {
		if hasText(tt, not) {
			t.Errorf("a fresh home meets %q: %q", not, tt.Texts())
		}
	}
	// The same home with one agent signed in: 更多 is there, with the rows.
	app.Receive(readyFrame())
	app.Receive(protocol.ServerFrame{T: "first_screen", First: &protocol.FirstScreen{Visit: "returning"}})
	tt.Frame()
	tt.Frame()
	if !hasText(tt, L.T("partner.more")) {
		t.Errorf("no 更多 for a home with an agent: %q", tt.Texts())
	}
	for _, want := range []string{L.T("loadout.rules.title"), L.T("handoff.title"), L.T("records.title"), L.T("partner.trust.title"), L.T("peers.invite")} {
		if !hasText(tt, want) {
			t.Errorf("no %q in 更多: %q", want, tt.Texts())
		}
	}
}

// The lead's review of Batch B: 伙伴们's rows are one normal row each (the whole row opens
// its edit; 正在聊 and the chevron at the trailing edge), and 更多 keeps one left edge
// (no-art rows on the card's text edge; opened notes and lists on the row title's edge).
func TestPartnerRowIsOneNormalRowAndMoreKeepsOneEdge(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, _ := iaApp(t, lang)
		app.OpenPartner()
		app.Receive(settingsFrame())
		app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: d513Partners(lang)})
		dev := readyFrame()
		dev.Devices[0].Harnesses = append(dev.Devices[0].Harnesses,
			protocol.DeviceHarness{Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true})
		app.Receive(dev)
		app.Receive(protocol.ServerFrame{T: "first_screen", First: &protocol.FirstScreen{Visit: "returning"}})
		tt := ui.NewTesterWith(app.View, 1180, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		for i := 0; i < 4; i++ {
			tt.Frame()
		}
		if err := tt.Click(L.T("partner.trust.title")); err != nil {
			t.Fatalf("%s: open 要不要先问: %v", lang, err)
		}
		for i := 0; i < 3; i++ {
			tt.Frame()
		}
		// 伙伴们's rows: each the height of a normal row (one line of words, or two).
		// The default's name is the pane hero's too: the other three rows are the pitch.
		var ys []float32
		for _, p := range d513Partners(lang)[1:] {
			r, ok := tt.Find(p.Name)
			if !ok {
				t.Fatalf("%s: no row for %q: %q", lang, p.Name, tt.Texts())
			}
			ys = append(ys, r.Y)
		}
		n1, ok := tt.Find(L.T("handoff.title"))
		if !ok {
			t.Fatalf("%s: no 额度用完的时候 row: %q", lang, tt.Texts())
		}
		n2, ok := tt.Find(L.T("partner.trust.title"))
		if !ok {
			t.Fatalf("%s: no 要不要先问 row: %q", lang, tt.Texts())
		}
		normal := n2.Y - n1.Y
		for i := 1; i < len(ys); i++ {
			if d := ys[i] - ys[i-1]; math.Abs(float64(d-normal)) > 1 {
				t.Errorf("%s: partner row %d is %.1f tall, a normal row is %.1f", lang, i, d, normal)
			}
		}
		// More's one edge: a no-art row, the note and both lists start where the row title does.
		title, ok := tt.Find(L.T("loadout.rules.title"))
		if !ok {
			t.Fatalf("%s: no 做事的规则 row: %q", lang, tt.Texts())
		}
		for _, want := range []string{L.T("newtasks.title"), L.T("partner.trust.note"), L.T("partner.trust.own"), L.T("partner.trust.asks")} {
			r, ok := tt.Find(want)
			if !ok {
				t.Fatalf("%s: no %q: %q", lang, want, tt.Texts())
			}
			if math.Abs(float64(r.X-title.X)) > 1 {
				t.Errorf("%s: %q starts at %.1f, the row title at %.1f", lang, want, r.X, title.X)
			}
		}
	}
}

// The source side of the same review: no separate 修改 line on a resting partner row, the
// trailing tag and chevron, no about line, and 更多's no-art rows bare.
func TestPartnerRowSourceShapes(t *testing.T) {
	b, err := os.ReadFile("partners.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(b)
	rest := src[strings.Index(src, "// Batch B: a resting row"):strings.Index(src, "if len(a.S.Partners) >= 4")]
	if !strings.Contains(rest, "a.actRow(") || !strings.Contains(rest, "a.L.T(\"partners.change\")") {
		t.Errorf("the resting partner row is not the shared actRow opening its edit")
	}
	if strings.Contains(rest, "partners.about.shown") {
		t.Errorf("the resting row still carries a second about line")
	}
	if !strings.Contains(rest, "drawChevron") || !strings.Contains(rest, "partners.talking") {
		t.Errorf("the resting row has no trailing 正在聊 and chevron")
	}
	m, err := os.ReadFile("partner.go")
	if err != nil {
		t.Fatal(err)
	}
	more := string(m[strings.Index(string(m), "func (a *App) moreGroup"):])
	for _, key := range []string{"more-rules", "more-newtasks", "more-records", "more-handoff", "more-trust"} {
		if !strings.Contains(more, "openRowOn(c, \""+key+"\", nil, true") {
			t.Errorf("%s is not a bare openRow (an empty art gutter)", key)
		}
	}
	trust := string(m[strings.Index(string(m), "func (a *App) trustRows"):strings.Index(string(m), "func (a *App) moreGroup")])
	if strings.Contains(trust, "t.NeedsYou") {
		t.Errorf("要不要先问's rows still use the needs colour")
	}
	// Both lists in the quiet ink: a check for what it does itself, a speech bubble for what it
	// asks first (a check there read as "allowed").
	if !strings.Contains(trust, "glyph(t.InkMuted)") || !strings.Contains(trust, `"partner.trust.own.", drawCheck`) || !strings.Contains(trust, `"partner.trust.asks.", drawAsk`) {
		t.Errorf("要不要先问's rows are not a quiet check and a quiet speech bubble")
	}
}
