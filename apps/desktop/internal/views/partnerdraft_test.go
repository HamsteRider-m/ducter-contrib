package views

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D-PENDING (#374, D800 (6)): a partner drawn by another, on its one card
// in the conversation. The figure is a fixture made from the repo's clay
// masters (the bun's idle, working and done, recoloured to a pastel mint the
// draft keeps as its own; no other pose), served the way a home serves a
// draft's frames, so three states stand as they will: idle wearing the mark.

const pdraftSlug = "draft-0123456789abcdef"

var pdraftFig = protocol.CustomFigureInfo{Slug: pdraftSlug, Name: "Mochi", Air: "软乎乎的", Tint: "none", Poses: []string{"idle", "working", "done"}, Format: "png"}

// pdraftHome serves the draft's frames (and nothing else) as a home does.
func pdraftHome(t *testing.T) *httptest.Server {
	t.Helper()
	frames := map[string][]byte{}
	for _, pose := range pdraftFig.Poses {
		frames[pose] = mintFrame(t, "../../../../design/art/assets/alpha/bun_"+pose+".png")
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		pose := strings.TrimSuffix(r.URL.Path[strings.LastIndexByte(r.URL.Path, '/')+1:], ".png")
		if !strings.HasPrefix(r.URL.Path, "/app/art/custom-fig/"+pdraftSlug+"/") || frames[pose] == nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("content-type", "image/png")
		w.Write(frames[pose])
	}))
	t.Cleanup(srv.Close)
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	return srv
}

func pdraftName(lang i18n.Lang) string { return appWords(lang, "糯米", "Mochi") }

func pdraftDecision(lang i18n.Lang) protocol.Decision {
	return protocol.Decision{
		DecisionID: "d_draft", Question: fmt.Sprintf(appWords(lang, "%s 做好了，要加进来吗？", "%s is ready. Add it?"), pdraftName(lang)),
		GoLabel: appWords(lang, "加进来", "Add it"), HoldLabel: appWords(lang, "先不要", "Not now"), DefaultOption: "hold",
		PartnerDraft: &protocol.PartnerDraftAsk{
			TaskID: "t_draw", Name: pdraftName(lang), Look: "sage", Figure: pdraftFig,
			About: appWords(lang, "研究资料、读论文、整理笔记", "Research, papers and notes"),
			Style: appWords(lang, "安静，条理清楚，先说结论", "Quiet and orderly; it leads with the answer."),
		},
	}
}

// pdraftEvents is the conversation: the ask, the partner's line, the drawing task's done, the card.
func pdraftEvents(lang i18n.Lang) []protocol.LogEvent {
	ts := protocol.TaskStream("t_draw")
	return []protocol.LogEvent{
		mev(1, 12*time.Minute, "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: appWords(lang, "给我做一个管研究的伙伴，样子是一只薄荷色的泥塑小团子", "Make me a research partner that looks like a little mint clay dumpling")}),
		mev(2, 12*time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: appWords(lang, "好，我让人画一只薄荷色的小团子，画好了给你看。", "On it: I'm having a little mint dumpling drawn, and you'll see it before it joins."), ReplyTo: 1}),
		mev(3, 12*time.Minute, ts, protocol.OriginSystem, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t_draw", Title: appWords(lang, "画一个伙伴：一只薄荷色的泥塑小团子", "Draw a partner: a little mint clay dumpling"), Harness: "codex", Place: protocol.Place{Kind: "none"}}),
		mev(4, 2*time.Minute, ts, protocol.OriginTask, protocol.KindReport, protocol.Report{TaskID: "t_draw", State: "done", Summary: appWords(lang, "画好了：糯米，一只薄荷色的泥塑小团子", "Drawn: Mochi, a little mint clay dumpling")}),
		mev(5, 2*time.Minute, "channel", protocol.OriginSystem, protocol.KindDecision, pdraftDecision(lang)),
	}
}

func pdraftPartners(n int) []protocol.PartnerInfo {
	ps := []protocol.PartnerInfo{{ID: "default", Name: "Ducter", Look: "sand"}, {ID: "p2", Name: "小家", Look: "sky", Figure: "cloud"}}
	for i := 3; len(ps) < n; i++ {
		ps = append(ps, protocol.PartnerInfo{ID: fmt.Sprintf("p%d", i), Name: fmt.Sprintf("伙伴%d", i), Look: "plum", Figure: "cube"})
	}
	return ps
}

func pdraftApp(t *testing.T, lang i18n.Lang, partners int) (*App, *[]any) {
	t.Helper()
	srv := pdraftHome(t)
	app, sent := iaApp(t, lang)
	app.LocaleFixed = true
	app.URL = "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: pdraftPartners(partners)})
	app.Receive(protocol.ServerFrame{T: "events", Events: pdraftEvents(lang)})
	return app, sent
}

func pdraftTester(app *App, w, h int, dark bool) *ui.Tester {
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.SetDark(dark)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	for i := 0; i < 6; i++ {
		tt.Frame()
		tt.Advance(400 * time.Millisecond)
		time.Sleep(30 * time.Millisecond) // the frames' fetch runs off the frame
	}
	return tt
}

// TestPartnerDraftCard: the card says its question, stands the figure in
// its six states (each heard by its state), says what it looks after and
// how it talks, and offers Add it and Not now. Add it is the person's Go,
// and the partner it adds walks into its own conversation. The draft's
// figure is drawn, never offered among the person's own figures.
func TestPartnerDraftCard(t *testing.T) {
	app, sent := pdraftApp(t, i18n.ZH, 2)
	tt := pdraftTester(app, 1150, 1000, false)
	name := pdraftName(i18n.ZH)
	for _, want := range []string{
		app.L.T("pdraft.q", name), app.L.T("partners.about.shown", "研究资料、读论文、整理笔记"),
		app.L.T("pdraft.talk", "安静，条理清楚，先说结论"), app.L.T("pdraft.go"), app.L.T("pdraft.hold"),
	} {
		if !hasText(tt, autospace(want)) && !hasText(tt, want) {
			t.Errorf("no %q in %q", want, tt.Texts())
		}
	}
	for _, p := range draftStage {
		if _, ok := tt.Access(app.L.T(faceLabelKey(p), name)); !ok {
			t.Errorf("no face for %s", p)
		}
	}
	if !theme.IsCustomFigure(pdraftSlug) {
		t.Errorf("the draft's frames were not fetched and drawn")
	}
	for _, f := range app.yourFigures() {
		if f.Slug == pdraftSlug {
			t.Errorf("the draft is offered among the person's own figures")
		}
	}
	*sent = nil
	if err := tt.Click(spoken(app.L, app.L.T("pdraft.go"), name)); err != nil {
		t.Fatalf("Add it: %v (%q)", err, tt.Texts())
	}
	tt.Frame()
	went := false
	for _, f := range *sent {
		if d, ok := f.(protocol.Decide); ok && d.DecisionID == "d_draft" && d.Option == "go" {
			went = true
		}
	}
	if !went {
		t.Fatalf("Add it sent no Go: %+v", *sent)
	}
	ps := append(pdraftPartners(2), protocol.PartnerInfo{ID: "p9", Name: name, Look: "sage", Figure: "mochi"})
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps})
	if app.shownPartnerID() != "p9" || app.partners.meetID != "p9" {
		t.Errorf("the partner added doesn't walk into its own conversation: shown %q, meet %q", app.shownPartnerID(), app.partners.meetID)
	}
}

// TestPartnerDraftFull: at the cap the card says so and offers no Add;
// answered, it says what came of it.
func TestPartnerDraftFull(t *testing.T) {
	app, _ := pdraftApp(t, i18n.EN, protocol.PartnersMax)
	tt := pdraftTester(app, 1150, 1000, false)
	if !hasText(tt, app.L.T("pdraft.full", protocol.PartnersMax)) {
		t.Errorf("no cap line: %q", tt.Texts())
	}
	btn := func(key string) bool { _, ok := tt.Access(spoken(app.L, app.L.T(key), pdraftName(i18n.EN))); return ok }
	if btn("pdraft.go") {
		t.Errorf("Add it offered at the cap")
	}
	if !btn("pdraft.hold") {
		t.Errorf("no Not now at the cap")
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{mev(6, time.Minute, "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_draft", Option: "hold", By: "user"})}})
	tt = pdraftTester(app, 1150, 1000, false)
	if _, still := tt.Access(spoken(app.L, app.L.T("pdraft.hold"), pdraftName(i18n.EN))); !hasText(tt, app.L.T("pdraft.kept")) || still {
		t.Errorf("Not now not settled: %q", tt.Texts())
	}
}

// TestPartnerDraftShots writes the card in the conversation at 1000 and
// 1400, zh and en, light and dark, its 2x crops, the cap, the card answered,
// and the fixture figure folder the web's shots use.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/partner-makes-partner go test ./internal/views -run PartnerDraftShots
func TestPartnerDraftShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	// The fixture folder for the web's shots (DEMO_PARTNER_DRAFT).
	fix := filepath.Join(shotsDir(t), "fixture", "figure")
	if err := os.MkdirAll(fix, 0o755); err != nil {
		t.Fatal(err)
	}
	os.WriteFile(filepath.Join(fix, "figure.json"), []byte(`{"name":"Mochi","air":"软乎乎的","tint":"none"}`), 0o644)
	for _, pose := range pdraftFig.Poses {
		os.WriteFile(filepath.Join(fix, pose+".png"), mintFrame(t, "../../../../design/art/assets/alpha/bun_"+pose+".png"), 0o644)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, width := range []int{1000, 1400} {
				app, _ := pdraftApp(t, lang, 2)
				tt := pdraftTester(app, width, 900, dark)
				name := fmt.Sprintf("mac-card-%d-%s-%s", width, lang, mode)
				shotTester(t, tt, name)
				// The card's corner and its tray, 2x.
				if r, ok := tt.Find(app.L.T("pdraft.stage", pdraftName(lang))); ok {
					kit2Crop(t, tt, width, int(r.X)-24, int(r.Y)-80, int(r.W)+48, int(r.H)+200, name+"-card@2x")
				}
			}
			app, _ := pdraftApp(t, lang, protocol.PartnersMax)
			shotTester(t, pdraftTester(app, 1000, 900, dark), fmt.Sprintf("mac-card-full-1000-%s-%s", lang, mode))
			app, _ = pdraftApp(t, lang, 2)
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{mev(6, time.Minute, "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_draft", Option: "go", By: "user"})}})
			shotTester(t, pdraftTester(app, 1000, 900, dark), fmt.Sprintf("mac-card-added-1000-%s-%s", lang, mode))
		}
	}
}
