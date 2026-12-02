// (private research, 2026-11-28) phase 1 (D673): Settings › 外观和声音 / Look and sound lists the installed
// themes with a live preview tile each and 换回 Pebble / Back to Pebble always one tap away;
// Settings › 插件 / Plugins lists them as plugin rows. The consent card says the host's own
// literal lines, one fact each (D291). A theme is data, so its row has no ⋯ beyond 删掉这个主题.
package views

import (
	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// themeState is Look and sound's and Plugins' open card and in-flight taps.
type themeState struct {
	// consent is the theme whose consent card is open.
	consent string
	busy    map[string]bool
	err     map[string]string
}

func (a *App) themesInit() {
	s := &a.themes
	if s.busy == nil {
		s.busy = map[string]bool{}
	}
	if s.err == nil {
		s.err = map[string]string{}
	}
	for _, ans := range a.S.ThemeAnswers {
		delete(s.busy, ans.ID)
		if ans.OK {
			delete(s.err, ans.ID)
			if ans.Op == "consent" {
				s.consent = ""
			}
		} else {
			s.err[ans.ID] = a.L.T("theme.contrast")
		}
	}
	a.S.ThemeAnswers = nil
}

// lookTokensOf is a look's own paper in the window's current light or dark: Pebble's is always
// Pebble and an installed look's always that look, whichever is in use (nil: not on this computer).
func (a *App) lookTokensOf(id string) *theme.Tokens {
	if id == "pebble" {
		return theme.For(a.T.Dark)
	}
	if a.S == nil || a.S.Themes == nil {
		return nil
	}
	for i := range a.S.Themes.Themes {
		if r := &a.S.Themes.Themes[i]; r.ID == id && r.Theme != nil {
			return a.lookTokens(r.Theme)
		}
	}
	return nil
}

// themeConsentCard is the card under an unconsented theme's row.
func (a *App) themeConsentCard(c *ui.Context, r protocol.ThemeRow) {
	t := a.T
	ui.Column(c).Gap(t.S2).Padding(t.S3, t.S4, t.S3, t.S4).Background(t.SurfaceSunken).Radius(t.RadiusSM).Children(func() {
		uiText(c, a.L.T("theme.consent.look")).FontSize(t.SM).LineHeight(a.leading(1.5))
		uiText(c, a.L.T("theme.consent.layout")).FontSize(t.SM).LineHeight(a.leading(1.5))
		uiText(c, a.L.T("theme.consent.made", r.Author)).FontSize(t.SM).LineHeight(a.leading(1.5))
		if r.Reviewed {
			uiText(c, a.L.T("theme.reviewed")).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5))
		} else {
			uiText(c, a.L.T("theme.unreviewed")).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5))
		}
		ui.Row(c).Gap(t.S2).Padding(0, t.S2, 0, 0).Children(func() {
			if a.button(c, a.L.T("theme.install"), btnSecondary, t.ControlSM, t.Surface) {
				a.themes.busy[r.ID] = true
				a.send(protocol.ThemeConsentReq{T: "theme_consent", ID: r.ID})
			}
			if a.button(c, a.L.T("theme.notnow"), btnText, t.ControlSM, t.Surface) {
				a.themes.consent = ""
			}
		})
	})
}

// themeList is Look and sound's looks (D-PENDING): one row of tiles, Pebble first and every
// installed look after it, each its own window in miniature with the one in use ringed (lookTiles);
// a look not yet agreed to opens its consent card under the row; 更多外观 opens Plugins.
func (a *App) themeList(c *ui.Context) {
	a.themesInit()
	v := a.S.Themes
	active := "pebble"
	var rows []protocol.ThemeRow
	if v != nil {
		active = v.Active
		rows = v.Themes
	}
	looks := []lookChoice{{id: "pebble", name: "Pebble", lt: a.lookTokensOf("pebble"), on: active == "pebble"}}
	if active != "pebble" {
		looks[0].spoken = a.L.T("settings.look.back") // the one tap that comes back
	}
	byID := map[string]protocol.ThemeRow{}
	for _, r := range rows {
		if r.Dev || r.Theme == nil {
			continue // D741: a look `ducter plugin dev` wears for now is not an installed look
		}
		byID[r.ID] = r
		l := lookChoice{id: r.ID, name: a.pick(r.Name), lt: a.lookTokens(r.Theme), on: r.ID == active}
		switch r.Problem {
		case "broken":
			l.line = a.L.T("theme.broken")
		case "needs_newer":
			l.line = a.L.T("theme.needsNewer")
		}
		if e := a.themes.err[r.ID]; e != "" && l.line == "" {
			l.line = e
		}
		looks = append(looks, l)
	}
	a.rowBlock(c, "looks", func() {
		hit := a.lookTiles(c, "look", looks)
		switch r, ok := byID[hit]; {
		case hit == "pebble":
			a.themes.consent = ""
			a.send(protocol.ThemeSetReq{T: "theme_set", ID: "pebble"})
			a.cheer()
		case !ok || r.Problem != "" || a.themes.busy[r.ID]:
		case !r.Consented:
			if a.themes.consent == r.ID {
				a.themes.consent = ""
			} else {
				a.themes.consent = r.ID
			}
		default:
			a.themes.busy[r.ID] = true
			a.send(protocol.ThemeSetReq{T: "theme_set", ID: r.ID})
			a.cheer()
		}
		if r, ok := byID[a.themes.consent]; ok && !r.Consented {
			a.themeConsentCard(c, r)
		}
	})
	// Batch E: choosing a look stays in Look; Plugins is the shelf for more.
	if a.addRow(c, "look-more", a.L.T("settings.look.more"), "") {
		a.openTab(TabPlugins)
	}
}
