// D-PENDING (D677 part 4, research/249): Settings › 插件 / Plugins as a clay marketplace, with
// Import's available list folded in. The head says what is installed and what the official
// repository has; 全部 / 装了的 / 可以装的; a shelf per kind (外观 / Looks, 带进来 / Importers, and
// 页面 / Pages and 连接 / Connectors still coming); art-first cards with a trust mark and a literal line
// of what each touches; 试试 / Try it wears a look on the whole window for 10 s before anything is
// installed; anything that reads or runs asks on a 它会 / 它不会 sheet first. The web's plugins.tsx.
package views

import (
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// tryLen is how long 试试 / Try it wears a look before it goes back by itself.
const tryLen = 10 * time.Second

// marketState is Plugins' own: the segment, installs in flight, the card asking to remove, the
// consent sheet, a try, and what failed.
type marketState struct {
	seg        int
	installing map[string]time.Time
	remove     string
	err        map[string]string
	// sheet is the importer whose consent sheet is open; online its second, explicit tick.
	sheet  *protocol.ImportAvailable
	online bool
	try    *tryOn
	// removed waits for the frame that no longer lists it, then the partner says so (D296).
	removed *struct{ id, name, shelf string }
}

// tryOn is a look worn for a moment: its tokens over the whole window, nothing installed.
type tryOn struct {
	id, name  string
	tokens    protocol.ThemeTokens
	source    string // the repository it would install from ("" when installed)
	installed bool
	consented bool
	until     time.Time
	// kept: 留着 was pressed; the look stays worn until the home's frame wears it.
	kept bool
}

func (a *App) marketInit() {
	m := &a.market
	if m.installing == nil {
		m.installing = map[string]time.Time{}
	}
	if m.err == nil {
		m.err = map[string]string{}
	}
	for _, ans := range a.S.ThemeAnswers {
		if ans.Op == "install" {
			delete(m.installing, ans.ID)
			if !ans.OK {
				m.err[ans.ID] = a.plugCant(ans.Error)
				if m.try != nil && m.try.id == ans.ID {
					m.try = nil
				}
			} else {
				delete(m.err, ans.ID)
			}
		}
	}
	for _, ans := range a.S.ImportAnswers {
		if _, ok := m.installing[ans.ID]; ok && (ans.Op == "consent" || ans.Op == "install") {
			delete(m.installing, ans.ID)
			if !ans.OK && ans.Error != "" && !a.importerInstalled(ans.ID) {
				m.err[ans.ID] = a.plugCant(ans.Error)
			}
		}
	}
	// An install is done when the frame lists it installed.
	for id := range m.installing {
		if a.lookInstalled(id) || a.importerInstalled(id) {
			delete(m.installing, id)
		}
	}
	if r := m.removed; r != nil && !a.lookInstalled(r.id) && !a.importerInstalled(r.id) {
		a.say("plugins-"+r.shelf, a.L.T("plugins.removed", r.name))
		m.removed = nil
	}
}

func (a *App) lookInstalled(id string) bool {
	if v := a.S.Themes; v != nil {
		for _, r := range v.Themes {
			if r.ID == id {
				return true
			}
		}
	}
	return false
}

func (a *App) importerInstalled(id string) bool {
	if v := a.S.Imports; v != nil {
		for _, s := range v.Sources {
			if s.ID == id {
				return true
			}
		}
	}
	return false
}

// plugCant is 装不了：{why} in the person's words.
func (a *App) plugCant(code string) string {
	switch code {
	case "contrast", "needs_newer", "broken", "sandbox_unavailable":
		return a.L.T("plugins.cant", a.L.T("plugins.cant."+code))
	case "hash_mismatch":
		return a.L.T("plugins.locked")
	}
	return a.L.T("plugins.cant", a.L.T("plugins.cant.failed"))
}

// officialRepo is Ducter's official repository as the imports frame knows it.
func (a *App) officialRepo() *protocol.ImportRepository {
	if v := a.S.Imports; v != nil {
		for i := range v.Repositories {
			if v.Repositories[i].Official {
				return &v.Repositories[i]
			}
		}
	}
	return nil
}

// pluginsSay is what is true on Plugins now (D475: the head is the state): how many are installed
// and how many more the official repository has, or that it can't be reached.
func (a *App) pluginsSay() string {
	th, im := a.S.Themes, a.S.Imports
	if th == nil && im == nil {
		return ""
	}
	n := 0
	if th != nil {
		n += len(th.Themes)
	}
	if im != nil {
		n += len(im.Sources)
	}
	off := a.officialRepo()
	if off != nil && off.State == "failed" {
		return a.L.T("say.plugins.market.offline")
	}
	if im == nil || off == nil || off.State == "looking" || off.Plugins == nil {
		if n == 0 {
			return a.L.T("say.plugins.none")
		}
		return a.L.T("say.plugins.market.looking", fmt.Sprint(n))
	}
	k := 0
	for _, l := range im.Looks {
		if l.Official && l.Problem == "" {
			k++
		}
	}
	for _, p := range im.Available {
		if p.Official && p.Problem == "" {
			k++
		}
	}
	switch {
	case n == 0:
		return a.L.T("say.plugins.market.none", fmt.Sprint(k))
	case k == 0:
		return a.L.T("say.plugins.market.all", fmt.Sprint(n))
	}
	return a.L.T("say.plugins.market", fmt.Sprint(n), fmt.Sprint(k))
}

// plugGrid is the shelves' grid: how many cards stand side by side and each one's width, from the
// pane's own width (about 220 each; three at 1000, four at 1400).
func (a *App) plugGrid(c *ui.Context) (cols int, cw float32) {
	w, _ := c.Size()
	if w <= 0 {
		w = a.winW
	}
	return a.plugGridW(w)
}

// plugGridW is plugGrid for a window w wide.
func (a *App) plugGridW(w float32) (cols int, cw float32) {
	t := a.T
	avail := min(float32(820), w-railW-2*t.S6) - 1
	gap := t.S4
	cols = max(1, int((avail+gap)/(190+gap)))
	cw = float32(math.Floor(float64((avail - gap*float32(cols-1)) / float32(cols))))
	return cols, cw
}

// shelf is one kind's title and note, then its cards in the grid.
func (a *App) plugShelf(c *ui.Context, key, title, note string, cw float32, cards []plugCard) {
	if len(cards) == 0 {
		return
	}
	t := a.T
	ui.Column(c.Key("shelf:" + key)).Gap(t.S2).Children(func() {
		a.sectionHead(c, title, note)
		ui.Row(c.Key("grid:" + key)).Gap(t.S4).Wrap().AlignItems(ui.Stretch).Children(func() {
			for _, p := range cards {
				a.pluginCard(c, cw, p)
			}
		})
		a.saidLine(c, "plugins-"+key)
	})
}

// pluginsPanel is Settings › 插件 / Plugins.
func (a *App) pluginsPanel(c *ui.Context) {
	a.marketInit()
	a.themesInit()
	a.importsInit()
	t := a.T
	m := &a.market
	a.panelHead(c, TabPlugins, a.L.T("plugins.lede"))
	a.ledeNote(c, "plugins-note", a.L.T("plugins.lede"))
	if a.S.Themes == nil && a.S.Imports == nil {
		a.paneWait(c, "plugins", a.L.T("imports.state.looking"))
		return
	}
	segs := []string{a.L.T("plugins.seg.all"), a.L.T("plugins.seg.installed"), a.L.T("plugins.seg.available")}
	ui.Row(c.Key("plugins-seg")).Padding(0, t.S5).Children(func() {
		if i := a.choices(c, "plugins-seg", a.L.T("plugins.seg.label"), segs, m.seg); i >= 0 {
			m.seg = i
		}
	})
	_, cw := a.plugGrid(c)
	inst, avail := m.seg != 2, m.seg != 1
	var looks, importers []plugCard
	if inst {
		looks = append(looks, a.pebbleCard(c))
		if v := a.S.Themes; v != nil {
			for _, r := range v.Themes {
				looks = append(looks, a.installedLookCard(c, r))
			}
		}
		if v := a.S.Imports; v != nil {
			for _, s := range v.Sources {
				importers = append(importers, a.installedImporterCard(c, s))
			}
		}
	}
	if avail {
		if v := a.S.Imports; v != nil {
			for _, l := range v.Looks {
				looks = append(looks, a.availableLookCard(c, l))
			}
			for _, p := range v.Available {
				importers = append(importers, a.availableImporterCard(c, p))
			}
		}
	}
	if len(looks)+len(importers) == 0 {
		none := a.L.T("plugins.seg.none.available")
		if m.seg == 1 {
			none = a.L.T("plugins.seg.none.installed")
		}
		uiText(c.Key("plugins-none"), none).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted).Padding(0, t.S5)
	}
	a.plugShelf(c, "looks", a.L.T("plugins.shelf.looks"), a.L.T("plugins.shelf.looks.note"), cw, looks)
	a.plugShelf(c, "importers", a.L.T("plugins.shelf.importers"), a.L.T("plugins.shelf.importers.note"), cw, importers)
	if m.seg == 0 {
		// 页面 / Pages and 连接 / Connectors: still being made, one ghost each, side by side.
		ui.Row(c.Key("plugins-coming")).Gap(t.S4).Wrap().Children(func() {
			for _, g := range []string{"pages", "connectors"} {
				ui.Column(c.Key("coming:" + g)).Gap(t.S2).Width(cw).Children(func() {
					a.sectionHead(c, a.L.T("plugins.shelf."+g), "")
					a.pluginCard(c, cw, a.ghostCard(c, g))
				})
			}
		})
	}
	if a.S.Imports != nil {
		a.importRepositories(c)
	}
}

// pick is a {en, zh} name in this language.
func (a *App) pick(n protocol.ThemeName) string {
	byLang := map[string]string{"en": n.En}
	if n.Zh != "" {
		byLang["zh"] = n.Zh
	}
	return i18n.Pick(a.L, byLang)
}

// lookTokens is a look's own paper in the window's light or dark: Pebble with its colours over it.
func (a *App) lookTokens(m *protocol.ThemeManifest) *theme.Tokens {
	base := theme.For(a.T.Dark)
	if m == nil {
		return base
	}
	if a.T.Dark {
		return theme.OverlayTheme(base, m.Tokens.Dark)
	}
	return theme.OverlayTheme(base, m.Tokens.Light)
}

// trustWord is the card's trust mark: 官方, Ducter 查过, 你加的仓库, or 你自己加的 (never stars).
func (a *App) trustWord(official, reviewed, repo bool) string {
	switch {
	case official:
		return a.L.T("plugins.trust.official")
	case reviewed:
		return a.L.T("plugins.trust.reviewed")
	case repo:
		return a.L.T("plugins.trust.yours")
	}
	return a.L.T("plugins.trust.added")
}

// touchesWords is the literal line of what an importer touches, from its declared reads.
func (a *App) touchesWords(reads []string, online bool) string {
	var paths []string
	for _, r := range reads {
		r = strings.TrimSuffix(strings.TrimSuffix(r, "/**"), "/*")
		if r != "" {
			paths = append(paths, r)
		}
	}
	where := ""
	if len(paths) > 0 {
		where = paths[0]
		if len(paths) > 1 {
			where = a.L.T("plugins.touch.more", paths[0], fmt.Sprint(len(paths)-1))
		}
	}
	if online {
		return a.L.T("plugins.touch.read.online", where)
	}
	return a.L.T("plugins.touch.read", where)
}

// lookArt is a look's own mini-window, drawn in its tokens in the current paper: its title bar, the
// partner's pebble and bubble, the person's bubble, a knob and a decision's chip. Never swatches.
func (a *App) lookArt(c *ui.Context, lt *theme.Tokens) func(w, h float32) {
	return func(w, h float32) {
		pad := float32(14)
		ui.Column(c.Key("mini")).Absolute().Left(pad).Top(pad).Right(pad).Bottom(0).Radius(10).Background(lt.Surface).
			Border(1, lt.LineSoft).Shadow(0, 6, 16, 0, ui.Hex("#000000").Alpha(0.10)).Clip().Children(func() {
			ui.Row(c.Key("bar")).Height(18).Gap(4).Padding(0, 8).AlignItems(ui.Center).Background(lt.Chrome).Children(func() {
				for i := 0; i < 3; i++ {
					ui.Box(c.Key(fmt.Sprint("d", i))).Size(6, 6).Radius(3).Background(lt.Line2)
				}
			})
			ui.Column(c.Key("body")).Grow(1).Gap(6).Padding(8, 10).Background(lt.Bg).Children(func() {
				ui.Row(c.Key("them")).Gap(6).AlignItems(ui.End).Children(func() {
					ui.Box(c.Key("fig")).Size(20, 20).Shrink(0).Draw(func(p *ui.Painter, r ui.Rect) {
						cx, cy := r.X+10, r.Y+11
						clayDot(p, cx, cy, 8.5, lt.Accent, lt.PressAccent.Color, lt.Surface.Alpha(0.55))
						var e1, e2 ui.Path
						e1.Circle(cx-2.8, cy-0.5, 1.3)
						e2.Circle(cx+2.8, cy-0.5, 1.3)
						p.FillPath(&e1, lt.OnAccent)
						p.FillPath(&e2, lt.OnAccent)
					})
					ui.Column(c.Key("pb")).Gap(4).Padding(7, 9).Radius(10).Background(lt.PartnerBubble).Border(1, lt.LineSoft).Width(w * 0.46).Children(func() {
						ui.Box(c.Key("l1")).Height(4).WidthPercent(90).Radius(2).Background(lt.OnPartnerBubble.Alpha(0.55))
						ui.Box(c.Key("l2")).Height(4).WidthPercent(55).Radius(2).Background(lt.OnPartnerBubble.Alpha(0.35))
					})
				})
				ui.Row(c.Key("me")).Justify(ui.End).Children(func() {
					ui.Column(c.Key("ub")).Gap(4).Padding(7, 9).Radius(10).Background(lt.UserBubble).Width(w * 0.38).Children(func() {
						ui.Box(c.Key("l1")).Height(4).WidthPercent(80).Radius(2).Background(lt.OnUserBubble.Alpha(0.7))
					})
				})
				ui.Row(c.Key("knobs")).Gap(6).AlignItems(ui.Center).Children(func() {
					ui.Box(c.Key("knob")).Size(40, 14).Radius(7).Background(lt.Accent).Shadow(0, 2, 0, 0, lt.PressAccent.Color)
					ui.Row(c.Key("chip")).Gap(3).Height(14).Padding(0, 6).Radius(7).Background(lt.NeedsYou.Surface).AlignItems(ui.Center).Children(func() {
						ui.Box(c.Key("dot")).Size(5, 5).Radius(3).Background(lt.NeedsYou.Dot)
						ui.Box(c.Key("w")).Size(14, 3).Radius(2).Background(lt.NeedsYou.Ink.Alpha(0.6))
					})
				})
			})
		})
	}
}

// importerArt is an importer's app icon on its white tile meeting Ducter's clay tile (a page of
// lines, things carried in).
func (a *App) importerArt(c *ui.Context, app, icon string) func(w, h float32) {
	t := a.T
	return func(w, h float32) {
		s := min(h*0.5, 72)
		ui.Row(c.Key("meet")).Absolute().Left(0).Top(0).Right(0).Bottom(0).Justify(ui.Center).AlignItems(ui.Center).Children(func() {
			ui.Box(c.Key("app")).Size(s, s).Radius(s*0.24).Background(t.Surface).Rotate(-7).ZIndex(1).
				Shadow(0, 3, 0, 0, t.Line).Shadow(0, 8, 18, 0, ui.Hex("#000000").Alpha(0.10)).Justify(ui.Center).AlignItems(ui.Center).Children(func() {
				if img := a.importIcon(icon); img != nil {
					ui.Image(c.Key("icon"), img).Size(s*0.72, s*0.72).Radius(s * 0.16).AccessHidden(true)
				} else {
					uiText(c.Key("letter"), strings.ToUpper(string([]rune(app)[:1]))).FontSize(s * 0.4).FontWeight(800).TextColor(t.InkSoft)
				}
			})
			ui.Box(c.Key("ducter")).Size(s, s).Radius(s*0.24).Background(t.Bg).Rotate(6).Margin(0, 0, 0, -s*0.18).
				Shadow(0, 3, 0, 0, t.Line).Shadow(0, 8, 18, 0, ui.Hex("#000000").Alpha(0.10)).Justify(ui.Center).AlignItems(ui.Center).Children(func() {
				if bmp := theme.Clay(importsArt); bmp != nil {
					ui.Image(c.Key("clay"), bmp).Size(s*0.7, s*0.7).AccessHidden(true)
				}
			})
		})
	}
}

// ghostArt is a kind still being made: a dashed page, or two dashed rings that will join.
func (a *App) ghostArt(c *ui.Context, kind string) func(w, h float32) {
	t := a.T
	return func(w, h float32) {
		ui.Row(c.Key("ghost")).Absolute().Left(0).Top(0).Right(0).Bottom(0).Justify(ui.Center).AlignItems(ui.Center).Gap(-10).Children(func() {
			if kind == "pages" {
				ui.Box(c.Key("page")).Size(h*0.42, h*0.54).Radius(8).Border(2, t.Faint).BorderStyle(ui.BorderDashed)
				return
			}
			ui.Box(c.Key("a")).Size(h*0.36, h*0.36).Radius(h).Border(2, t.Faint).BorderStyle(ui.BorderDashed)
			ui.Box(c.Key("b")).Size(h*0.36, h*0.36).Radius(h).Border(2, t.Faint).BorderStyle(ui.BorderDashed)
		})
	}
}

func (a *App) ghostCard(c *ui.Context, kind string) plugCard {
	t := a.T
	return plugCard{
		key: "ghost:" + kind, name: a.L.T("plugins.ghost." + kind), does: a.L.T("plugins.ghost." + kind + ".line"),
		stage: t.SurfaceSunken, art: a.ghostArt(c, kind), ghost: true,
		foot: func() { a.tag(c, "coming:"+kind, a.L.T("plugins.coming"), tagPlain) },
	}
}

// pebbleCard is the look Ducter ships: always first, always here (the way back).
func (a *App) pebbleCard(c *ui.Context) plugCard {
	t := a.T
	on := a.activeThemeID() == "pebble" || (a.market.try != nil && (a.S.Themes == nil || a.S.Themes.Active == "pebble"))
	return plugCard{
		key: "pebble", name: "Pebble", does: a.L.T("plugins.does.pebble"), trust: a.L.T("plugins.trust.builtin"), touches: a.L.T("plugins.touch.look"),
		stage: theme.For(t.Dark).Bg.Mix(theme.For(t.Dark).Ink, 0.06), art: a.lookArt(c, theme.For(t.Dark)),
		foot: func() {
			if on {
				a.plugOn(c, "pebble", a.L.T("plugins.on"))
				return
			}
			if a.buttonFor(c, a.L.T("plugins.wear"), "Pebble", btnSecondary, t.ControlSM, t.Surface) {
				a.market.try = nil
				a.send(protocol.ThemeSetReq{T: "theme_set", ID: "pebble"})
			}
		},
	}
}

// installedLookCard is a look on this computer: in use, or 试试 and 换上; an update; or locked.
func (a *App) installedLookCard(c *ui.Context, r protocol.ThemeRow) plugCard {
	t := a.T
	m := &a.market
	name := a.pick(r.Name)
	lt := a.lookTokens(r.Theme)
	does := a.L.T("plugins.does.look")
	if r.Summary != nil {
		does = a.pick(*r.Summary)
	}
	p := plugCard{
		key: "look:" + r.ID, name: name, does: does, trust: a.trustWord(r.Official, r.Reviewed, r.RepoID != ""),
		touches: a.L.T("plugins.touch.look"), stage: lt.Bg.Mix(lt.Ink, 0.06), art: a.lookArt(c, lt),
	}
	upd := ""
	if v := a.S.Imports; v != nil {
		upd = v.LookUpdates[r.ID]
	}
	switch {
	case r.Problem == "hash_mismatch":
		p.locked, p.line, p.lineTone = true, a.L.T("plugins.locked"), sideFailed
	case r.Problem != "":
		p.line, p.lineTone = a.plugCant(r.Problem), sideFailed
	case a.withdrawn(r.ID):
		p.line, p.lineTone = a.L.T("plugins.withdrawn"), sideMuted
	}
	if e := m.err[r.ID]; e != "" && p.line == "" {
		p.line, p.lineTone = e, sideFailed
	}
	if m.remove == r.ID {
		ask := a.L.T("plugins.remove.look", name)
		if r.Active {
			ask = a.L.T("plugins.remove.look.on", name)
		}
		p.foot = a.removeAsk(c, r.ID, name, "looks", ask, func() { a.send(protocol.ThemeRemoveReq{T: "theme_remove", ID: r.ID}) })
	} else {
		p.foot = func() {
			if since, ok := m.installing[r.ID]; ok {
				a.fillButton(c, a.L.T("plugins.installing"), name, since)
				return
			}
			if r.Problem != "" {
				return
			}
			trying := m.try != nil && m.try.id == r.ID
			if trying {
				a.tag(c, "trying:"+r.ID, a.L.T("plugins.try.on", name), tagWorking)
			}
			if r.Active && !trying {
				a.plugOn(c, r.ID, a.L.T("plugins.on"))
			} else if !trying {
				if a.buttonFor(c, a.L.T("plugins.try"), name, btnText, t.ControlSM, t.Surface) && r.Theme != nil {
					m.try = &tryOn{id: r.ID, name: name, tokens: r.Theme.Tokens, installed: true, consented: r.Consented, until: a.Now().Add(tryLen)}
				}
				if a.buttonFor(c, a.L.T("plugins.wear"), name, btnSecondary, t.ControlSM, t.Surface) {
					a.wearInstalled(r.ID, r.Consented)
				}
			}
			if upd != "" {
				a.tag(c, "newer:"+r.ID, a.L.T("plugins.newer"), tagNeeds)
				if a.buttonFor(c, a.L.T("plugins.update"), name, btnSecondary, t.ControlSM, t.Surface) {
					m.installing[r.ID] = a.Now()
					a.send(protocol.ThemeInstallReq{T: "theme_install", Source: r.RepoID, ID: r.ID})
				}
			}
		}
	}
	p.more = func(mn *ui.Menu) {
		if mn.Item(a.L.T("plugins.remove")).Danger().Chosen() {
			m.remove = r.ID
		}
	}
	return p
}

func (a *App) wearInstalled(id string, consented bool) {
	if consented {
		a.send(protocol.ThemeSetReq{T: "theme_set", ID: id})
	} else {
		a.send(protocol.ThemeConsentReq{T: "theme_consent", ID: id})
	}
}

func (a *App) withdrawn(id string) bool {
	if v := a.S.Imports; v != nil {
		for _, w := range v.Withdrawn {
			if w == id {
				return true
			}
		}
	}
	return false
}

// removeAsk is a card's foot asking in place before a removal: the ask, 先不 and 删掉.
func (a *App) removeAsk(c *ui.Context, id, name, shelf, ask string, do func()) func() {
	t := a.T
	return func() {
		ui.Column(c.Key("ask:" + id)).Gap(t.S1).Grow(1).Basis(0).MinWidth(0).Children(func() {
			uiText(c.Key("ask"), ask).FontSize(t.SM).LineHeight(a.leading(1.45)).TextColor(t.Ink)
			ui.Row(c.Key("acts")).Gap(t.S3).AlignItems(ui.Center).Children(func() {
				if a.quietButton(c, "rm-no:"+id, a.L.T("plugins.remove.no"), name, false, 0) {
					a.market.remove = ""
				}
				if a.dangerText(c, "rm-yes:"+id, a.L.T("plugins.remove"), name) {
					a.market.remove = ""
					a.market.removed = &struct{ id, name, shelf string }{id, name, shelf}
					do()
				}
			})
		})
	}
}

// availableLookCard is a look a repository lists: 试试 and 装上, or locked / can't install.
func (a *App) availableLookCard(c *ui.Context, l protocol.ImportAvailableLook) plugCard {
	t := a.T
	m := &a.market
	name := a.pick(l.Name)
	lt := a.lookTokens(l.Theme)
	does := a.L.T("plugins.does.look")
	if l.Summary != nil {
		does = a.pick(*l.Summary)
	}
	p := plugCard{
		key: "look:" + l.ID, name: name, does: does, trust: a.trustWord(l.Official, l.Reviewed, true),
		touches: a.L.T("plugins.touch.look"), stage: lt.Bg.Mix(lt.Ink, 0.06), art: a.lookArt(c, lt),
	}
	switch {
	case l.Problem == "hash_mismatch":
		p.locked, p.line, p.lineTone = true, a.L.T("plugins.locked"), sideFailed
		p.stage = t.SurfaceSunken
		p.art = a.lookArt(c, theme.For(t.Dark))
	case l.Problem != "":
		p.line, p.lineTone = a.plugCant(l.Problem), sideFailed
	}
	if e := m.err[l.ID]; e != "" && p.line == "" {
		p.line, p.lineTone = e, sideFailed
	}
	p.foot = func() {
		if since, ok := m.installing[l.ID]; ok {
			a.fillButton(c, a.L.T("plugins.installing"), name, since)
			return
		}
		if l.Problem != "" {
			return
		}
		if m.try != nil && m.try.id == l.ID {
			a.tag(c, "trying:"+l.ID, a.L.T("plugins.try.on", name), tagWorking)
			return
		}
		if a.buttonFor(c, a.L.T("plugins.try"), name, btnText, t.ControlSM, t.Surface) && l.Theme != nil {
			m.try = &tryOn{id: l.ID, name: name, tokens: l.Theme.Tokens, source: l.Source, until: a.Now().Add(tryLen)}
		}
		if a.buttonFor(c, a.L.T("plugins.install"), name, btnSecondary, t.ControlSM, t.Surface) {
			m.installing[l.ID] = a.Now()
			delete(m.err, l.ID)
			a.send(protocol.ThemeInstallReq{T: "theme_install", Source: l.Source, ID: l.ID})
		}
	}
	return p
}

// installedImporterCard is an importer on this computer: in use, installed, an update, can't run.
func (a *App) installedImporterCard(c *ui.Context, s protocol.ImportSourceRow) plugCard {
	t := a.T
	m := &a.market
	p := plugCard{
		key: "imp:" + s.ID, name: s.App, does: a.L.T("plugins.does.importer", s.App),
		trust:   a.trustWord(s.Official, s.Reviewed, strings.Contains(s.Repo, "://") || strings.HasPrefix(s.Repo, "git@")),
		touches: a.touchesWords(s.Reads, s.Online), stage: t.SurfaceSunken, art: a.importerArt(c, s.App, s.Icon),
	}
	switch {
	case s.Problem == "hash_mismatch":
		p.locked, p.line, p.lineTone = true, a.L.T("plugins.locked"), sideFailed
	case s.Problem == "sandbox_unavailable" || s.Problem == "needs_newer" || s.Problem == "broken":
		p.line, p.lineTone = a.plugCant(s.Problem), sideFailed
	case a.withdrawn(s.ID):
		p.line, p.lineTone = a.L.T("plugins.withdrawn"), sideMuted
	}
	if m.remove == s.ID {
		ask := a.L.T("imports.remove.ask.none")
		switch {
		case s.Imported == 1:
			ask = a.L.T("imports.remove.ask.one")
		case s.Imported > 1:
			ask = a.L.T("imports.remove.ask", fmt.Sprint(s.Imported))
		}
		p.foot = a.removeAsk(c, s.ID, s.App, "importers", ask, func() { a.send(protocol.ImportRemoveReq{T: "import_remove", ID: s.ID}) })
	} else {
		p.foot = func() {
			if since, ok := m.installing[s.ID]; ok {
				a.fillButton(c, a.L.T("plugins.installing"), s.App, since)
				return
			}
			if p.locked || p.lineTone == sideFailed {
				return
			}
			if s.Consented {
				a.plugOn(c, s.ID, a.L.T("plugins.on"))
			} else {
				a.tag(c, "installed:"+s.ID, a.L.T("plugins.installed"), tagPlain)
			}
			if s.Update != nil {
				a.tag(c, "newer:"+s.ID, a.L.T("plugins.newer"), tagNeeds)
				if a.buttonFor(c, a.L.T("plugins.update"), s.App, btnSecondary, t.ControlSM, t.Surface) {
					a.imports.updating[s.ID] = true
					a.send(protocol.ImportUpdateReq{T: "import_update", ID: s.ID})
				}
			}
		}
	}
	p.more = func(mn *ui.Menu) {
		if s.Repo != "" {
			mn.Item(s.Repo).Disabled(true)
			mn.Separator()
		}
		if mn.Item(a.L.T("plugins.open.import")).Chosen() {
			a.openTab(TabImport)
		}
		mn.Separator()
		if mn.Item(a.L.T("plugins.remove")).Danger().Chosen() {
			m.remove = s.ID
		}
	}
	return p
}

// availableImporterCard is an importer a repository lists: 装上 opens the 它会 / 它不会 sheet.
func (a *App) availableImporterCard(c *ui.Context, av protocol.ImportAvailable) plugCard {
	t := a.T
	m := &a.market
	p := plugCard{
		key: "imp:" + av.ID, name: av.App, does: a.L.T("plugins.does.importer", av.App),
		trust: a.trustWord(av.Official, av.Reviewed, true), touches: a.touchesWords(av.Reads, av.Online),
		stage: t.SurfaceSunken, art: a.importerArt(c, av.App, av.Icon),
	}
	if av.Problem == "hash_mismatch" {
		p.locked, p.line, p.lineTone = true, a.L.T("plugins.locked"), sideFailed
	}
	if e := m.err[av.ID]; e != "" && p.line == "" {
		p.line, p.lineTone = e, sideFailed
	}
	p.foot = func() {
		if since, ok := m.installing[av.ID]; ok {
			a.fillButton(c, a.L.T("plugins.installing"), av.App, since)
			return
		}
		if p.locked {
			return
		}
		if a.buttonFor(c, a.L.T("plugins.install"), av.App, btnSecondary, t.ControlSM, t.Surface) {
			cp := av
			m.sheet = &cp
			m.online = false
		}
	}
	p.more = func(mn *ui.Menu) {
		mn.Item(av.SourceURL).Disabled(true)
	}
	return p
}

// ---------- 试试 / Try it ----------

// tryTokens is the try's own paper in the window's light or dark, or nil while nothing is tried.
func (a *App) tryTokens(dark bool) *protocol.ThemeModeTokens {
	tr := a.market.try
	if tr == nil {
		return nil
	}
	if dark {
		return &tr.tokens.Dark
	}
	return &tr.tokens.Light
}

// tryBarSlot draws the try bar over everything while a look is tried, and ends the try when its
// time is up, when Plugins is left, on Esc, or when the home wears the kept look.
func (a *App) tryBarSlot(c *ui.Context) {
	m := &a.market
	tr := m.try
	if tr == nil {
		return
	}
	t := a.T
	now := a.Now()
	if tr.kept {
		if (a.S.Themes != nil && a.S.Themes.Active == tr.id) || now.After(tr.until) {
			m.try = nil
		}
		c.After(200 * time.Millisecond)
		return
	}
	if now.After(tr.until) || (a.Route != RouteSettings && a.Route != RoutePartner) || a.settingsTab() != TabPlugins || c.Shortcut(0, ui.KeyEscape) {
		m.try = nil
		return
	}
	left := float32(tr.until.Sub(now)) / float32(tryLen)
	secs := int(math.Ceil(tr.until.Sub(now).Seconds()))
	still := c.Preferences().ReduceMotion
	if still {
		c.After(time.Second)
	} else {
		c.After(50 * time.Millisecond)
	}
	backTo := "Pebble"
	if v := a.S.Themes; v != nil && v.Active != "" && v.Active != "pebble" {
		for _, r := range v.Themes {
			if r.ID == v.Active {
				backTo = a.pick(r.Name)
			}
		}
	}
	mark := ui.Hex(tr.tokens.Light.Accent)
	if t.Dark {
		mark = ui.Hex(tr.tokens.Dark.Accent)
	}
	w := a.winW
	bw := min(w-2*t.S5, 560)
	ui.Row(c.Key("try-slot")).Absolute().Left((w - bw) / 2).Width(bw).Bottom(t.S5).ZIndex(1500).Justify(ui.Center).Children(func() {
		back, keep := a.tryBar(c, mark, a.L.T("plugins.try.on", tr.name), a.L.T("plugins.try.note"), a.L.T("plugins.try.back", backTo), a.L.T("plugins.try.keep"), left, secs, still)
		if back {
			m.try = nil
		}
		if keep {
			tr.kept = true
			tr.until = now.Add(8 * time.Second)
			if tr.installed {
				a.wearInstalled(tr.id, tr.consented)
			} else {
				m.installing[tr.id] = now
				a.send(protocol.ThemeInstallReq{T: "theme_install", Source: tr.source, ID: tr.id})
			}
		}
	})
}

// ---------- the consent sheet ----------

// plugSheet is 它会 / 它不会 for an importer before it is installed: its art, what it will do (every
// declared path, every command and the manifest's own sentence, where it lands), what it won't, where
// it comes from (the repository, the version, the pinned commit), who made it, and 装上 / 先不装.
func (a *App) plugSheet(c *ui.Context) {
	m := &a.market
	av := m.sheet
	if av == nil {
		return
	}
	t := a.T
	w, h := c.Size()
	if w <= 0 {
		w, h = 1000, 760
	}
	open := true
	a.dialogBase(c, &open, func(back, panel ui.Element) {
		back.Background(t.Scrim)
		panel.Width(min(w-2*t.S6, 460)).MaxHeight(sheetBack(c, back, h)).Padding(t.S4, t.S5, t.S5, t.S5).Gap(t.S3).Radius(t.RadiusXL).
			Background(t.Surface).Shadow(0, t.Floating.Y, t.Floating.Blur, 0, t.Floating.Color).Label(av.App)
		a.enter(c, panel)
		sw := min(w-2*t.S6, 460) - 2*t.S5
		ui.Box(c.Key("sheet-stage")).Height(150).Radius(t.RadiusMD).Background(t.SurfaceSunken).Clip().AccessHidden(true).Children(func() {
			a.importerArt(c, av.App, av.Icon)(sw, 150)
		})
		ui.Scroll(c.Key("sheet-body")).Shrink(1).MinHeight(0).Children(func() {
			ui.Column(c).Gap(t.S3).Children(func() {
				ui.Row(c.Key("sheet-head")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
					a.heading(c, av.App, t.XL)
					a.tag(c, "sheet-trust", a.trustWord(av.Official, av.Reviewed, true), tagPlain)
				})
				ui.Column(c.Key("will")).Gap(t.S1).Children(func() {
					uiText(c.Key("h"), a.L.T("plugins.sheet.will")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading)
					uiText(c.Key("reads"), a.L.T("plugins.sheet.reads")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
					for i, r := range av.Reads {
						ui.Row(c.Key(fmt.Sprint("p", i))).Children(func() {
							uiText(c, r).Font(t.Mono).FontSize(t.XS).Padding(2, 6).Radius(6).Background(t.SurfaceSunken).TextColor(t.Ink).Selectable()
						})
					}
					for i, u := range av.Uses {
						ui.Column(c.Key(fmt.Sprint("u", i))).Gap(2).Padding(t.S2, t.S3).Radius(t.RadiusSM).Background(t.SurfaceSunken).Children(func() {
							uiText(c.Key("cmd"), u.Command).Font(t.Mono).FontSize(t.XS).TextColor(t.Ink).Selectable()
							uiText(c.Key("why"), a.importWhy(u.Why)).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
						})
					}
					uiText(c.Key("past"), a.L.T("imports.consent.past")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
				})
				ui.Column(c.Key("wont")).Gap(t.S1).Children(func() {
					uiText(c.Key("h"), a.L.T("plugins.sheet.wont")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading)
					keys := []string{"talk", "change", "else"}
					if !av.Online {
						keys = append([]string{"net"}, keys...)
					}
					for _, k := range keys {
						uiText(c.Key("w:"+k), a.L.T("plugins.sheet.wont."+k)).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
					}
				})
				from := a.L.T("plugins.sheet.from.official")
				if !av.Official {
					from = a.L.T("plugins.sheet.from", av.SourceName)
				}
				commit := av.Commit
				if len(commit) > 7 {
					commit = commit[:7]
				}
				a.facts(c, t.XS, t.InkMuted, from, a.L.T("plugins.sheet.version", av.Version), a.L.T("plugins.sheet.pinned", commit))
				made := a.L.T("imports.consent.made.official")
				if !av.Official {
					made = a.L.T("imports.consent.made.plugin", "")
				}
				uiText(c.Key("made"), made).FontSize(t.XS).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
				if av.Online && !av.Reviewed {
					a.switchControl(c, "plug-online", a.L.T("imports.consent.online.unreviewed"), &m.online)
				}
			})
		})
		ui.Row(c.Key("sheet-btns")).Gap(t.S2).AlignItems(ui.Center).Justify(ui.End).Children(func() {
			if a.buttonFor(c, a.L.T("plugins.sheet.no"), av.App, btnText, t.ControlMD, t.Surface) {
				m.sheet = nil
			}
			ok := !av.Online || av.Reviewed || m.online
			if ok {
				if a.buttonFor(c, a.L.T("plugins.sheet.go"), av.App, btnPrimary, t.ControlMD, t.Surface) {
					m.installing[av.ID] = a.Now()
					delete(m.err, av.ID)
					a.send(protocol.ImportInstallReq{T: "import_install", Source: av.Source, ID: av.ID, Consent: true, Online: av.Online})
					m.sheet = nil
				}
			}
		})
	})
	if !open {
		m.sheet = nil
	}
}
