package views

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING: Settings › Plugins › 网站 / Sites, the public places Ducter itself reads for the
// partner and routines (connectors.md §18.8; the web's SiteRow in market.tsx). One row each: its
// mark, its name, the one line of what it may do (read public pages, never sign in or post), and
// 安装 (no sheet: that line is the whole consent), or 已装 with 删掉 behind its ⋯.

// siteMarks are the sites' own colours and letter, by id; any other site its first letter on the
// clay tile (brandTile's fallback).
var siteMarks = map[string]struct{ bg, ink, letter string }{
	"hackernews": {"#FF6600", "#FFFFFF", "Y"},
}

func (a *App) siteTile(c *ui.Context, id, name string) func() {
	t := a.T
	m, ok := siteMarks[id]
	if !ok {
		return a.brandTile(c, name, false)
	}
	return func() {
		ui.Row(c.Key("sitetile:"+id)).Size(40, 40).Radius(t.RadiusSM).Background(ui.Hex(m.bg)).
			Shadow(0, 2, 0, 0, t.Line).Justify(ui.Center).AlignItems(ui.Center).AccessHidden(true).Children(func() {
			uiText(c, m.letter).Font(t.Display).FontSize(t.LG).FontWeight(800).TextColor(ui.Hex(m.ink)).LineHeight(1)
		})
	}
}

// sitesInit reads the answers the home sent since the last frame (and drops them).
func (a *App) sitesInit() {
	m := &a.market
	for _, ans := range a.S.SourcePluginAnswers {
		delete(m.installing, "site:"+ans.ID)
		if !ans.OK {
			m.err["site:"+ans.ID] = a.plugCant(ans.Error)
			continue
		}
		delete(m.err, "site:"+ans.ID)
		if ans.Op == "install" {
			a.say("plugins-sites", a.L.T("plugins.site.added", a.siteName(ans.ID)))
		}
	}
	a.S.SourcePluginAnswers = nil
	if r := m.removed; r != nil && r.shelf == "sites" && !a.siteInstalled(r.id) {
		a.say("plugins-sites", a.L.T("plugins.removed", r.name))
		m.removed = nil
	}
}

func (a *App) siteName(id string) string {
	if v := a.S.SourcePlugins; v != nil {
		for _, r := range v.Rows {
			if r.ID == id {
				return r.Name.En
			}
		}
	}
	return id
}

func (a *App) siteInstalled(id string) bool {
	if v := a.S.SourcePlugins; v != nil {
		for _, r := range v.Rows {
			if r.ID == id {
				return r.Installed
			}
		}
	}
	return false
}

// sitesCanInstall counts the sites not installed yet (for the head's 还有…能装).
func (a *App) sitesCanInstall() int {
	n := 0
	if v := a.S.SourcePlugins; v != nil {
		for _, r := range v.Rows {
			if !r.Installed {
				n++
			}
		}
	}
	return n
}

// sitesShelf is the Sites group: nothing when the home lists none.
func (a *App) sitesShelf(c *ui.Context) {
	v := a.S.SourcePlugins
	if v == nil || len(v.Rows) == 0 {
		return
	}
	t := a.T
	ui.Column(c.Key("shelf:sites")).Gap(t.S2).Children(func() {
		a.group(c, "sites", a.L.T("plugins.shelf.sites"), a.L.T("plugins.shelf.sites.note"), func() {
			for _, r := range v.Rows {
				a.sitePluginRow(c, r)
			}
		})
		a.saidLine(c, "plugins-sites")
	})
}

func (a *App) sitePluginRow(c *ui.Context, r protocol.SourcePluginRow) {
	t := a.T
	m := &a.market
	name := r.Name.En
	key := "site:" + r.ID
	line, tone := a.L.T("plugins.site.line", name), sideMuted
	if e := m.err[key]; e != "" {
		line, tone = e, sideFailed
	}
	var control func()
	if m.remove == key {
		line, tone = a.L.T("plugins.site.remove.ask", name), sideMuted
		control = a.removeAsk(c, r.ID, name, "sites", func() {
			a.send(protocol.SourcePluginReq{T: "source_plugin_remove", ID: r.ID})
		})
	} else {
		control = func() {
			ui.Row(c.Key("site-acts:" + r.ID)).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				if since, busy := m.installing[key]; busy {
					a.fillButton(c, a.L.T("plugins.installing"), name, since)
					return
				}
				if !r.Installed {
					if a.buttonFor(c, a.L.T("plugins.install"), name, btnSecondary, t.ControlSM, t.Surface) {
						m.installing[key] = a.Now()
						delete(m.err, key)
						a.send(protocol.SourcePluginReq{T: "source_plugin_install", ID: r.ID})
					}
					return
				}
				uiText(c.Key("installed:"+r.ID), a.L.T("plugins.installed")).FontSize(t.SM).FontWeight(600).TextColor(t.InkMuted).SingleLine()
				a.menuDots(c, "plugmore:site:"+r.ID, a.L.T("plugins.more"), func(mn *ui.Menu) {
					mn.Item(strings.TrimSpace(r.Host)).Disabled(true)
					mn.Separator()
					if mn.Item(a.L.T("plugins.remove")).Danger().Chosen() {
						m.remove = key
					}
				})
			})
		}
	}
	a.tileRowTone(c, key, a.siteTile(c, r.ID, name), name, line, tone, control)
}
