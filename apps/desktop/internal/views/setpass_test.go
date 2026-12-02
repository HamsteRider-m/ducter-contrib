package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The 0.1.111 Settings pass (D697): the empty states and the one update per act, on the
// shared pieces. The web's settings-pass-276.test.ts holds the same rules.

func TestImportEmptyPaneExplains(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			app, tt := setPolish3Tester(t, lg, w, func(t *testing.T, app *App) {
				app.S.Imports = &protocol.ImportsFrame{}
			}, TabImport)
			for _, s := range []string{app.L.T("imports.empty.title"), app.L.T("imports.empty.line"), app.L.T("imports.more.plugins.go")} {
				if !hasText(tt, s) {
					t.Fatalf("%s %d: the empty Import pane does not say %q", lg, w, s)
				}
			}
			// The card carries the one way there; the paper line below it would say it again.
			if hasText(tt, app.L.T("imports.more.plugins")) {
				t.Fatalf("%s %d: the empty pane repeats the Plugins line", lg, w)
			}
		}
	}
}

func TestUsesEmptyIsANote(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1150, func(t *testing.T, app *App) {
			app.S.Saved = &protocol.ServerFrame{T: "saved", SavedItems: []protocol.SavedView{{Kind: "signin", Site: "united.com", Username: "ada@example.com"}}}
		}, TabAutofill)
		// Batch E: the group's note under its title, no card with an empty tile column.
		for _, s := range []string{app.L.T("af.uses"), app.L.T("af.uses.none")} {
			if !hasText(tt, s) {
				t.Fatalf("%s: the use list's empty state does not say %q", lg, s)
			}
		}
		if exactText(tt, app.L.T("af.uses.none.title")) != 0 {
			t.Fatalf("%s: the empty use history is still a card row", lg)
		}
	}
}

func TestPartnerRowWithNoUsableAgent(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1150, func(t *testing.T, app *App) {
			app.S.Devices = []protocol.DeviceView{{
				ID: "local", Name: "Ada's MacBook Air", Kind: "laptop", Home: true, State: protocol.DeviceAwake,
				Harnesses: []protocol.DeviceHarness{{Harness: "claude-code", Installed: true, LoggedIn: false, CanBePartner: true}},
			}}
			app.S.Partners = []protocol.PartnerInfo{{ID: protocol.DefaultPartner, Name: "Ducter"}}
		}, TabPartner)
		if !hasText(tt, app.L.T("partners.thinks.notsigned")) {
			t.Fatalf("%s: the partner row still claims an agent that is not signed in", lg)
		}
	}
}

func TestMemoryHeadWhenNothingIsKeptYet(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1150, func(t *testing.T, app *App) {
			app.S.Settings.Memory = true
			app.S.Mem = &protocol.MemView{State: "connected", Glance: &protocol.MemGlance{}}
		}, TabMemory)
		if !hasText(tt, app.L.T("say.memory.empty")) {
			t.Fatalf("%s: a connected Mem with nothing kept says it kept everything", lg)
		}
		if hasText(tt, app.L.T("say.memory.on")) {
			t.Fatalf("%s: the old claim is still on the page", lg)
		}
	}
}

func TestMemoryPluginUpdateIsOneAct(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.S.Devices = []protocol.DeviceView{{
		ID: "local", Name: "Ada's MacBook Air", Kind: "laptop", Home: true, State: protocol.DeviceAwake,
		Harnesses: []protocol.DeviceHarness{{Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true,
			Mem: &protocol.MemPluginView{State: "update", Version: "0.7.34", Available: "0.7.37"}}},
	}}
	app.S.Settings = &protocol.Settings{Name: "小鸭", Memory: true}
	app.S.Mem = &protocol.MemView{State: "connected", Glance: &protocol.MemGlance{}}
	app.S.Bridge = nil
	n := app.setNeeds()
	var got *setNeed
	for i := range n {
		if n[i].row {
			got = &n[i]
		}
	}
	if got == nil {
		t.Fatal("no plugin update need")
	}
	if got.goLabel != app.L.T("memp.btn.update") || got.tab != TabMemory {
		t.Fatalf("the need is not a way to Memory: %q %q", got.goLabel, got.tab)
	}
}
