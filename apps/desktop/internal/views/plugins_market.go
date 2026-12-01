// D678 (D677 part 4, research/249): Settings › 插件 / Plugins as a clay marketplace, with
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
	installing map[string]time.Time
	remove     string
	err        map[string]string
	// sheet is the importer whose consent sheet is open; online its second, explicit tick.
	sheet  *protocol.ImportAvailable
	online bool
	// issue #343: the agent sheet open, the agent asked to remove, and one removed (its row is
	// gone from the next frame; the partner's one word waits for it).
	agentSheet   *protocol.AcpAgentRow
	agentRemove  string
	agentRemoved *struct{ id, name string }
	// agentAdd (D769) is 添加 ACP agent / Add an ACP agent while its sheet is open.
	agentAdd *agentAddState
	try      *tryOn
	// removed waits for the frame that no longer lists it, then the partner says so (D296).
	removed *struct{ id, name, shelf string }
}

// agentAddState is the Add sheet's own (D769): the words typed (a name and a command line, or
// a folder or git address), the one add in flight (a found key, or "typed"), and why the last one
// didn't take, said under the part it came from.
type agentAddState struct {
	name, line, source string
	fromSource         bool
	busy               string
	errAt, err         string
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
		if ans.Op == "rollback" {
			a.backAnswer(ans.ID, ans.OK, ans.Error, ans.Version, true)
			continue
		}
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
		if ans.Op == "rollback" {
			a.backAnswer(ans.ID, ans.OK, ans.Error, ans.Version, false)
			continue
		}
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
	if r := m.agentRemoved; r != nil && !a.agentInstalled(r.id) {
		a.say("plugins-agents", a.L.T("plugins.agent.removed", r.name))
		m.agentRemoved = nil
	}
	if m.agentSheet != nil && !a.agentInstalled(m.agentSheet.ID) {
		m.agentSheet = nil
	}
	// D769: an add's answer: the new agent's own sheet opens (D763's Go; the rows came first),
	// or the add sheet says why it didn't take.
	if ans := a.S.AgentAdded; ans != nil {
		a.S.AgentAdded = nil
		if ad := m.agentAdd; ad != nil {
			if ans.OK && ans.ID != "" {
				m.agentAdd = nil
				if v := a.S.Agents; v != nil {
					for _, ag := range v.Agents {
						if ag.ID == ans.ID {
							cp := ag
							m.agentSheet = &cp
						}
					}
				}
			} else {
				ad.errAt = "typed"
				if ad.busy != "" && ad.busy != "typed" {
					ad.errAt = "found"
				}
				ad.err = a.agentAddCant(ans.Error, ans.Detail)
				ad.busy = ""
			}
		}
	}
}

// agentAddCant is why an add didn't take, in the person's words (the web's addCant).
func (a *App) agentAddCant(code, detail string) string {
	if code == "" {
		code = "failed"
	}
	k := "plugins.agent.cant." + code
	if code == "no_command" {
		return a.L.T(k, detail)
	}
	if w := a.L.T(k); w != k {
		return w
	}
	if detail == "" {
		detail = code
	}
	return a.L.T("plugins.agent.cant.failed", detail)
}

// backKey is one plugin's 回到上一个版本 in the D715 book (D742, research/257 #3).
func backKey(id string) string { return "plugback:" + id }

// goBack is 回到上一个版本 / Go back to the previous version: busy in the frame it lands in, until
// the answer, a no with its why, or the wait's gentle line (D715). A second tap sends nothing.
func (a *App) goBack(id string, look bool) {
	if _, ok := a.actStart(backKey(id)); !ok {
		return
	}
	if look {
		a.send(protocol.ThemeRollbackReq{T: "theme_rollback", ID: id})
	} else {
		a.send(protocol.ImportRollbackReq{T: "import_rollback", ID: id})
	}
}

// backAnswer is a rollback's answer: the shelf says where the plugin is now, or the card says why
// it couldn't go back.
func (a *App) backAnswer(id string, ok bool, code, version string, look bool) {
	if ok {
		a.actDone(backKey(id))
		name, shelf := id, "importers"
		if look {
			shelf = "looks"
			if v := a.S.Themes; v != nil {
				for _, r := range v.Themes {
					if r.ID == id {
						name = a.pick(r.Name)
					}
				}
			}
		} else if v := a.S.Imports; v != nil {
			for _, s := range v.Sources {
				if s.ID == id {
					name = s.App
				}
			}
		}
		a.say("plugins-"+shelf, a.L.T("plugins.rolledBack", name, version))
		return
	}
	why := a.L.T("plugins.rollback.why.failed")
	if code == "hash_mismatch" {
		why = a.L.T("plugins.rollback.why.hash_mismatch")
	}
	a.actFail(backKey(id), a.L.T("plugins.rollback.failed", why))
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

// pluginsSay is what is true on Plugins now (D475: the head is the state): the look in use, then
// how many looks and importers can still be installed (D731), or that the official repository
// can't be reached, or that everything on offer is installed. Each fact is its own sentence.
func (a *App) pluginsSay() string {
	th, im := a.S.Themes, a.S.Imports
	if th == nil && im == nil {
		return ""
	}
	wearing := a.L.T("say.plugins.wearing", a.wornName())
	off := a.officialRepo()
	if off != nil && off.State == "failed" {
		return a.L.T("say.plugins.two", wearing, a.L.T("say.plugins.market.offline"))
	}
	if im == nil || off == nil || off.State == "looking" || off.Plugins == nil {
		if im == nil {
			return wearing
		}
		return a.L.T("say.plugins.two", wearing, a.L.T("say.plugins.looking"))
	}
	looks, importers := a.canInstall()
	return a.L.T("say.plugins.two", wearing, a.canWords(looks, importers))
}

// wornName is the look in use, in this language (Pebble when none is installed).
func (a *App) wornName() string {
	if v := a.S.Themes; v != nil && v.Active != "" && v.Active != "pebble" {
		for _, r := range v.Themes {
			if r.ID == v.Active {
				return a.pick(r.Name)
			}
		}
	}
	return "Pebble"
}

// canInstall counts what the repositories offer that can be installed now (never a locked one).
func (a *App) canInstall() (looks, importers int) {
	if v := a.S.Imports; v != nil {
		for _, l := range v.Looks {
			if l.Problem == "" {
				looks++
			}
		}
		for _, p := range v.Available {
			if p.Problem == "" && p.Detected {
				importers++
			}
		}
	}
	return looks, importers
}

// canWords is 还有 1 套外观、2 个导入能装。 from the two counts, each its own phrase.
func (a *App) canWords(looks, importers int) string {
	n := func(key string, k int) string {
		if k == 1 {
			return a.L.T(key + ".one")
		}
		return a.L.T(key, fmt.Sprint(k))
	}
	switch {
	case looks > 0 && importers > 0:
		return a.L.T("say.plugins.can.two", n("plugins.n.looks", looks), n("plugins.n.importers", importers))
	case looks > 0:
		return a.L.T("say.plugins.can.one", n("plugins.n.looks", looks))
	case importers > 0:
		return a.L.T("say.plugins.can.one", n("plugins.n.importers", importers))
	}
	return a.L.T("say.plugins.can.none")
}

// plugCardMin is the least width of a look's card (D731): the grid fills the pane with as many
// as fit at this width, and a shelf of two never leaves a third of the pane empty.
const plugCardMin = 260

// plugGrid is a shelf's grid for n cards: how many stand side by side and each one's width, from
// the pane's own width.
func (a *App) plugGrid(c *ui.Context, n int) (cols int, cw float32) {
	w, _ := c.Size()
	if w <= 0 {
		w = a.winW
	}
	return a.plugGridW(w, n)
}

// plugGridW is plugGrid for a window w wide: auto-fill at plugCardMin, and with fewer cards than
// columns (two or more) the cards share the whole width.
func (a *App) plugGridW(w float32, n int) (cols int, cw float32) {
	t := a.T
	avail := min(float32(820), w-railW-2*t.S6) - 1
	gap := t.S4
	cols = max(1, int((avail+gap)/(plugCardMin+gap)))
	if n >= 2 && n < cols {
		cols = n
	}
	cw = float32(math.Floor(float64((avail - gap*float32(cols-1)) / float32(cols))))
	return cols, cw
}

// plugShelf is the looks' title and note, then their cards in the grid.
func (a *App) plugShelf(c *ui.Context, key, title, note string, cards []plugCard, lead ...func()) {
	if len(cards) == 0 {
		return
	}
	t := a.T
	_, cw := a.plugGrid(c, len(cards))
	ui.Column(c.Key("shelf:" + key)).Gap(t.S2).Children(func() {
		a.sectionHead(c, title, note)
		for _, l := range lead {
			l()
		}
		ui.Row(c.Key("grid:" + key)).Gap(t.S4).Wrap().AlignItems(ui.Stretch).Children(func() {
			for _, p := range cards {
				a.pluginCard(c, cw, p)
			}
		})
		a.saidLine(c, "plugins-"+key)
	})
}

// pluginsPanel is Settings › 插件 / Plugins: the looks as cards, the importers as rows, the
// repositories at the foot (D731).
func (a *App) pluginsPanel(c *ui.Context) {
	a.marketInit()
	a.themesInit()
	a.importsInit()
	t := a.T
	a.panelHead(c, TabPlugins, "")
	if a.S.Themes == nil && a.S.Imports == nil {
		a.paneWait(c, "plugins", a.L.T("imports.state.looking"))
		return
	}
	looks := []plugCard{a.pebbleCard(c)}
	if v := a.S.Themes; v != nil {
		for _, r := range v.Themes {
			if r.Dev {
				continue // D741: the dev look is one line above the looks, never a card
			}
			looks = append(looks, a.installedLookCard(c, r))
		}
	}
	if v := a.S.Imports; v != nil {
		for _, l := range v.Looks {
			looks = append(looks, a.availableLookCard(c, l))
		}
	}
	a.plugShelf(c, "looks", a.L.T("plugins.shelf.looks"), a.L.T("plugins.shelf.looks.note"), looks, func() { a.devLine(c) })
	if v := a.S.Imports; v != nil && len(v.Sources)+len(v.Available) > 0 {
		ui.Column(c.Key("shelf:importers")).Gap(t.S2).Children(func() {
			a.group(c, "importers", a.L.T("plugins.shelf.importers"), a.L.T("plugins.shelf.importers.note"), func() {
				for _, s := range v.Sources {
					a.installedImporterRow(c, s)
				}
				for _, p := range v.Available {
					a.availableImporterRow(c, p)
				}
			})
			a.saidLine(c, "plugins-importers")
		})
	}
	a.agentsShelf(c)
	a.paperNote(c, a.L.T("plugins.coming.note"))
	if a.S.Imports != nil {
		a.importRepositories(c)
	}
}

// ---------- issue #343: the person's own local ACP agents ----------

// agentInstalled: the home still lists this agent plugin on this computer.
func (a *App) agentInstalled(id string) bool {
	v := a.S.Agents
	if v == nil {
		return true // the frame hasn't come back yet: never call a removal done unseen
	}
	for _, ag := range v.Agents {
		if ag.ID == id {
			return true
		}
	}
	return false
}

// agentName is a plugin agent's own name in this language (never its id).
func (a *App) acpAgentName(ag protocol.AcpAgentRow) string {
	return a.pluginName(ag.Name)
}

// agentVia is how the agent says it will speak, from its manifest's own preference.
func (a *App) agentVia(ag protocol.AcpAgentRow) string {
	key := "plugins.agent.sheet.via.v1"
	if ag.Acp.Prefer == "v2" {
		key = "plugins.agent.sheet.via.v2"
	}
	if !ag.Acp.Fallback {
		key += ".only"
	}
	return a.L.T(key)
}

// agentsShelf is ACP agent / ACP agents: one row each, named by its plugin, 打开 / Turn on until
// the person's Go. D769: always there (its note says what it is), with 添加 ACP agent / Add an
// ACP agent as its last row, the group's shared add row.
func (a *App) agentsShelf(c *ui.Context) {
	t := a.T
	var rows []protocol.AcpAgentRow
	if v := a.S.Agents; v != nil {
		rows = v.Agents
	}
	ui.Column(c.Key("shelf:agents")).Gap(t.S2).Children(func() {
		a.group(c, "agents", a.L.T("plugins.shelf.agents"), a.L.T("plugins.shelf.agents.note"), func() {
			for _, ag := range rows {
				a.acpAgentRow(c, ag)
			}
			help := ""
			if len(rows) == 0 {
				help = a.L.T("plugins.agent.add.help")
			}
			if a.addRow(c, "agent-add", a.L.T("plugins.agent.add"), help) {
				a.market.agentAdd = &agentAddState{}
				a.S.AgentsFound = nil
				a.send(protocol.AgentsFindReq{T: "agents_find"})
			}
		})
		a.saidLine(c, "plugins-agents")
	})
}

// agentRow is one installed ACP agent: its coin, its own name, one fact, and 打开 or 已打开.
func (a *App) acpAgentRow(c *ui.Context, ag protocol.AcpAgentRow) {
	t := a.T
	m := &a.market
	fact, tone := a.L.T("plugins.agent.off"), sideMuted
	if ag.Granted != nil {
		via := a.L.T("acp.v1")
		if ag.Acp.Prefer == "v2" {
			via = a.L.T("acp.v2")
		}
		fact = a.L.T("plugins.agent.line", ag.Version, via)
		if ag.Made != "" {
			fact = a.L.T("plugins.agent.line.made", via)
		}
	}
	if ag.Problem != "" {
		fact, tone = a.plugCant(ag.Problem), sideFailed
	}
	if e := m.err[ag.ID]; e != "" {
		fact, tone = e, sideFailed
	}
	name := a.acpAgentName(ag)
	a.tileRowTone(c, "agent:"+ag.ID, func() {
		a.coinBox(c, "agent:"+ag.ID, ag.ID, 26, ag.Granted == nil, coinStill)
	}, name, fact, tone, func() {
		ui.Row(c.Key("agent-acts:" + ag.ID)).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			if m.agentRemove == ag.ID {
				if a.quietButton(c, "agent-rm-no:"+ag.ID, a.L.T("plugins.remove.no"), name, false, 0) {
					m.agentRemove = ""
				}
				if a.dangerText(c, "agent-rm-yes:"+ag.ID, a.L.T("plugins.remove"), name) {
					m.agentRemove = ""
					m.agentRemoved = &struct{ id, name string }{ag.ID, name}
					a.send(protocol.AgentRemoveReq{T: "agent_remove", ID: ag.ID})
				}
				return
			}
			if ag.Granted != nil {
				uiText(c.Key("agent-on"), a.L.T("plugins.agent.on")).FontSize(t.XS).TextColor(t.InkMuted)
			} else if ag.Problem == "" && a.buttonFor(c, a.L.T("plugins.agent.turnon"), name, btnSecondary, t.ControlSM, t.Surface) {
				cp := ag
				m.agentSheet = &cp
			}
			if a.moreButton(c, "agent-more:"+ag.ID, name, m.agentRemove == ag.ID) {
				m.agentRemove = ag.ID
			}
		})
	})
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

// trustWord is the quiet fact for a look or importer from outside Ducter's official repository:
// Ducter 查过, 你加的仓库 or 你自己加的. Official and built-in say nothing (D731: the mark is
// shown only when it tells the person something).
func (a *App) trustWord(official, reviewed, repo bool) string {
	switch {
	case official:
		return ""
	case reviewed:
		return a.L.T("plugins.trust.reviewed")
	case repo:
		return a.L.T("plugins.trust.yours")
	}
	return a.L.T("plugins.trust.added")
}

// lookChar is a look's character in a word or two, measured from its own light paper and accent,
// never its author's prose: 深色 when even its light paper is dark, 素色 when its accent has
// little colour, else 暖色 or 冷色 by the accent's hue (D731).
func lookChar(lightBg, accent ui.Color) string {
	lum := func(c ui.Color) float64 {
		return (0.2126*float64(c.R) + 0.7152*float64(c.G) + 0.0722*float64(c.B)) / 255
	}
	if lum(lightBg) < 0.35 {
		return "dark"
	}
	r, g, b := float64(accent.R)/255, float64(accent.G)/255, float64(accent.B)/255
	mx, mn := math.Max(r, math.Max(g, b)), math.Min(r, math.Min(g, b))
	if mx-mn < 0.15 {
		return "plain"
	}
	var h float64
	switch mx {
	case r:
		h = math.Mod((g-b)/(mx-mn), 6)
	case g:
		h = (b-r)/(mx-mn) + 2
	default:
		h = (r-g)/(mx-mn) + 4
	}
	h *= 60
	if h < 0 {
		h += 360
	}
	if h < 90 || h >= 330 {
		return "warm"
	}
	return "cool"
}

// lookCharWords is lookChar in this language, for a manifest (nil: Pebble).
func (a *App) lookCharWords(m *protocol.ThemeManifest) string {
	if m == nil {
		pb := theme.For(false)
		return a.L.T("plugins.char.default", a.L.T("plugins.char."+lookChar(pb.Bg, pb.Accent)))
	}
	return a.L.T("plugins.char." + lookChar(ui.Hex(m.Tokens.Light.Bg), ui.Hex(m.Tokens.Light.Accent)))
}

// lookArt is a look's card as the Look pane's own conversation, in that look's tokens (Batch E):
// the partner's clay stone, the person's line, the reply and what it noted. The miniature is inset
// evenly on all four sides of the stage, so it is whole (never cropped) and centred in both clients.
func (a *App) lookArt(c *ui.Context, lt *theme.Tokens) func(w, h float32) {
	return func(float32, float32) {
		ui.Row(c.Key("mini")).Absolute().Left(a.T.S3).Top(a.T.S3).Right(a.T.S3).Bottom(a.T.S3).
			Background(lt.Bg).Radius(a.T.RadiusSM).Border(1, lt.LineSoft).Shadow(0, 6, 16, 0, ui.Hex("#000000").Alpha(0.10)).Clip().
			Padding(a.T.S3).Gap(a.T.S2).AlignItems(ui.Center).Children(func() {
			// The shared stone art, small: the partner's own clay, never a generic dot face.
			a.stone(c, "preview", a.shownLook(), 34).AlignSelf(ui.End)
			ui.Column(c.Key("talk")).Grow(1).MinWidth(0).Gap(a.T.S1).Justify(ui.Center).Children(func() {
				ui.Row(c.Key("me")).Justify(ui.End).Children(func() {
					uiText(c.Key("you"), a.L.T("settings.preview.user")).FontSize(a.T.XS).TextColor(lt.OnUserBubble).SingleLine().
						Padding(3, 6).Radius(7).Background(lt.UserBubble)
				})
				ui.Row(c.Key("them")).Children(func() {
					uiText(c.Key("reply"), a.L.T("settings.preview.reply")).FontSize(a.T.XS).TextColor(lt.OnPartnerBubble).SingleLine().
						Padding(3, 6).Radius(7).Background(lt.PartnerBubble).Border(1, lt.LineSoft).MaxWidthPercent(100)
				})
				ui.Row(c.Key("noted")).Gap(a.T.S1).AlignItems(ui.Center).MinWidth(0).Children(func() {
					a.glyph(c, 12, drawCheck(lt.InkMuted))
					uiText(c.Key("noted-text"), a.L.T("settings.preview.noted")).FontSize(a.T.XXS).TextColor(lt.InkMuted).SingleLine().Grow(1).Basis(0).MinWidth(0)
				})
			})
		})
	}
}

// lookStage is a look's ground on its card: its own paper, a shade toward its ink.
func lookStage(lt *theme.Tokens) ui.Color { return lt.Bg.Mix(lt.Ink, 0.06) }

// pebbleCard is the look Ducter ships: always first, always here (the way back).
func (a *App) pebbleCard(c *ui.Context) plugCard {
	t := a.T
	on := a.activeThemeID() == "pebble" || (a.market.try != nil && (a.S.Themes == nil || a.S.Themes.Active == "pebble"))
	pb := theme.For(t.Dark)
	return plugCard{
		key: "pebble", name: "Pebble", char: a.lookCharWords(nil), on: on,
		stage: lookStage(pb), art: a.lookArt(c, pb),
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
	p := plugCard{
		key: "look:" + r.ID, name: name, char: a.lookCharWords(r.Theme), trust: a.trustWord(r.Official, r.Reviewed, r.RepoID != ""),
		stage: lookStage(lt), art: a.lookArt(c, lt), on: r.Active,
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
	if e := a.actErr(backKey(r.ID)); e != "" && r.Problem == "" {
		p.line, p.lineTone = e, sideFailed
	}
	if a.actBusy(backKey(r.ID)) {
		p.foot = func() { a.busyButton(c, a.L.T("plugins.rollback.busy"), name, t.ControlSM, t.Surface) }
	} else if m.remove == r.ID {
		ask := a.L.T("plugins.remove.look", name)
		if r.Active {
			ask = a.L.T("plugins.remove.look.on", name)
		}
		p.line, p.lineTone = ask, sideMuted
		p.foot = a.removeAsk(c, r.ID, name, "looks", func() { a.send(protocol.ThemeRemoveReq{T: "theme_remove", ID: r.ID}) })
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
				a.textRow(c, t.ControlSM).Gap(t.S1).Children(func() {
					if a.buttonFor(c, a.L.T("plugins.try"), name, btnText, t.ControlSM, t.Surface) && r.Theme != nil {
						m.try = &tryOn{id: r.ID, name: name, tokens: r.Theme.Tokens, installed: true, consented: r.Consented, until: a.Now().Add(tryLen)}
					}
					if upd == "" && a.buttonFor(c, a.L.T("plugins.wear"), name, btnSecondary, t.ControlSM, t.Surface) {
						a.wearInstalled(r.ID, r.Consented)
					}
				})
			}
			if upd != "" {
				ui.Spacer(c)
				if a.buttonFor(c, a.L.T("plugins.update"), name, btnSecondary, t.ControlSM, t.Surface) {
					m.installing[r.ID] = a.Now()
					a.send(protocol.ThemeInstallReq{T: "theme_install", Source: r.RepoID, ID: r.ID})
				}
			}
		}
		if upd != "" && p.line == "" {
			p.line, p.lineTone = a.L.T("plugins.newer"), sideMuted
		}
	}
	p.more = func(mn *ui.Menu) {
		if r.Previous != nil {
			if mn.Item(a.L.T("plugins.rollback")).Disabled(a.actBusy(backKey(r.ID))).Chosen() {
				a.goBack(r.ID, true)
			}
			mn.Separator()
		}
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

// removeAsk is the two answers to a removal asked in place (the ask itself is the card's or the
// row's line): 先不 and 删掉.
func (a *App) removeAsk(c *ui.Context, id, name, shelf string, do func()) func() {
	t := a.T
	return func() {
		a.textRow(c, t.ControlSM).Gap(t.S3).Children(func() {
			if a.quietButton(c, "rm-no:"+id, a.L.T("plugins.remove.no"), name, false, 0) {
				a.market.remove = ""
			}
			if a.dangerText(c, "rm-yes:"+id, a.L.T("plugins.remove"), name) {
				a.market.remove = ""
				a.market.removed = &struct{ id, name, shelf string }{id, name, shelf}
				do()
			}
		})
	}
}

// availableLookCard is a look a repository lists: 试试 and 装上, or locked / can't install.
func (a *App) availableLookCard(c *ui.Context, l protocol.ImportAvailableLook) plugCard {
	t := a.T
	m := &a.market
	name := a.pick(l.Name)
	lt := a.lookTokens(l.Theme)
	p := plugCard{
		key: "look:" + l.ID, name: name, char: a.lookCharWords(l.Theme), trust: a.trustWord(l.Official, l.Reviewed, true),
		stage: lookStage(lt), art: a.lookArt(c, lt),
	}
	if l.Theme == nil {
		p.char = ""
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
		a.textRow(c, t.ControlSM).Gap(t.S1).Children(func() {
			if a.buttonFor(c, a.L.T("plugins.try"), name, btnText, t.ControlSM, t.Surface) && l.Theme != nil {
				m.try = &tryOn{id: l.ID, name: name, tokens: l.Theme.Tokens, source: l.Source, until: a.Now().Add(tryLen)}
			}
			if a.buttonFor(c, a.L.T("plugins.install"), name, btnSecondary, t.ControlSM, t.Surface) {
				m.installing[l.ID] = a.Now()
				delete(m.err, l.ID)
				a.send(protocol.ThemeInstallReq{T: "theme_install", Source: l.Source, ID: l.ID})
			}
		})
	}
	return p
}

// importerFact is an installed importer's one fact: how many conversations it brought in, or that
// it hasn't yet; a fault or the repository's withdrawal in its place.
func (a *App) importerFact(s protocol.ImportSourceRow) (string, sideTone) {
	switch {
	case s.Problem == "hash_mismatch":
		return a.L.T("plugins.locked"), sideFailed
	case a.actErr(backKey(s.ID)) != "":
		return a.actErr(backKey(s.ID)), sideFailed
	// D742 (research/257 #3): the new version's first run didn't work; the way back is the
	// row's action.
	case s.FirstRunFailed && s.Previous != nil:
		return a.L.T("plugins.newFailed"), sideFailed
	case s.Problem == "sandbox_unavailable" || s.Problem == "needs_newer" || s.Problem == "broken":
		return a.plugCant(s.Problem), sideFailed
	case a.withdrawn(s.ID):
		return a.L.T("plugins.withdrawn"), sideMuted
	case s.Update != nil:
		return a.L.T("plugins.newer"), sideMuted
	case !s.Consented || s.Imported == 0:
		return a.L.T("plugins.imp.none"), sideMuted
	case s.Imported == 1:
		return a.L.T("plugins.imp.count.one"), sideMuted
	}
	return a.L.T("plugins.imp.count", fmt.Sprint(s.Imported)), sideMuted
}

// installedImporterRow is an importer on this computer as one row of the importers' card: its app's
// mark, its name, one fact, and 已装 (or 更新, or 带进来) with its ⋯.
func (a *App) installedImporterRow(c *ui.Context, s protocol.ImportSourceRow) {
	t := a.T
	m := &a.market
	fact, tone := a.importerFact(s)
	bad := tone == sideFailed
	var control func()
	if m.remove == s.ID {
		fact, tone = a.L.T("imports.remove.ask.none"), sideMuted
		switch {
		case s.Imported == 1:
			fact = a.L.T("imports.remove.ask.one")
		case s.Imported > 1:
			fact = a.L.T("imports.remove.ask", fmt.Sprint(s.Imported))
		}
		control = a.removeAsk(c, s.ID, s.App, "importers", func() { a.send(protocol.ImportRemoveReq{T: "import_remove", ID: s.ID}) })
	} else {
		control = func() {
			ui.Row(c.Key("imp-acts:" + s.ID)).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				if tw := a.trustWord(s.Official, s.Reviewed, strings.Contains(s.Repo, "://") || strings.HasPrefix(s.Repo, "git@")); tw != "" {
					a.tag(c, "trust:"+s.ID, tw, tagPlain)
				}
				since, busy := m.installing[s.ID]
				switch {
				case a.actBusy(backKey(s.ID)):
					a.busyButton(c, a.L.T("plugins.rollback.busy"), s.App, t.ControlSM, t.Surface)
				case s.FirstRunFailed && s.Previous != nil:
					if a.buttonFor(c, a.L.T("plugins.rollback"), s.App, btnSecondary, t.ControlSM, t.Surface) {
						a.goBack(s.ID, false)
					}
				case busy:
					a.fillButton(c, a.L.T("plugins.installing"), s.App, since)
				case bad:
				case s.Update != nil:
					if a.buttonFor(c, a.L.T("plugins.update"), s.App, btnSecondary, t.ControlSM, t.Surface) {
						a.imports.updating[s.ID] = true
						a.send(protocol.ImportUpdateReq{T: "import_update", ID: s.ID})
					}
				case !s.Consented:
					if a.buttonFor(c, a.L.T("plugins.imp.bring"), s.App, btnSecondary, t.ControlSM, t.Surface) {
						a.landOn(TabImport, s.App) // D-PENDING: on its own row there
					}
				default:
					uiText(c.Key("installed:"+s.ID), a.L.T("plugins.installed")).FontSize(t.SM).FontWeight(600).TextColor(t.InkMuted).SingleLine()
				}
				a.menuDots(c, "plugmore:imp:"+s.ID, a.L.T("plugins.more"), func(mn *ui.Menu) {
					if s.Repo != "" {
						mn.Item(s.Repo).Disabled(true)
						mn.Separator()
					}
					if mn.Item(a.L.T("plugins.open.import")).Chosen() {
						a.landOn(TabImport, s.App)
					}
					if s.Previous != nil {
						if mn.Item(a.L.T("plugins.rollback")).Disabled(a.actBusy(backKey(s.ID))).Chosen() {
							a.goBack(s.ID, false)
						}
					}
					mn.Separator()
					if mn.Item(a.L.T("plugins.remove")).Danger().Chosen() {
						m.remove = s.ID
					}
				})
			})
		}
	}
	a.tileRowTone(c, "imp:"+s.ID, a.importTile(c, s.App, s.Icon, tone == sideFailed), s.App, fact, tone, control)
}

// availableImporterRow is an importer a repository lists: whether its app is on this computer, and
// 装上, which opens the 它会 / 它不会 sheet.
func (a *App) availableImporterRow(c *ui.Context, av protocol.ImportAvailable) {
	t := a.T
	m := &a.market
	fact, tone := a.L.T("imports.avail.away"), sideMuted
	if av.Detected {
		fact = a.L.T("imports.avail.detected")
	}
	canInstall := av.Detected && av.Problem == ""
	locked := av.Problem == "hash_mismatch"
	if locked {
		fact, tone = a.L.T("plugins.locked"), sideFailed
	} else if av.Problem != "" {
		fact, tone = a.plugCant(av.Problem), sideFailed
	}
	if e := m.err[av.ID]; e != "" {
		fact, tone = e, sideFailed
	}
	a.tileRowTone(c, "imp:"+av.ID, a.importTile(c, av.App, av.Icon, locked), av.App, fact, tone, func() {
		ui.Row(c.Key("imp-acts:" + av.ID)).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			if tw := a.trustWord(av.Official, av.Reviewed, true); tw != "" {
				a.tag(c, "trust:"+av.ID, tw, tagPlain)
			}
			if since, ok := m.installing[av.ID]; ok {
				a.fillButton(c, a.L.T("plugins.installing"), av.App, since)
				return
			}
			if !canInstall || locked || av.Problem != "" {
				return
			}
			if a.buttonFor(c, a.L.T("plugins.install"), av.App, btnSecondary, t.ControlSM, t.Surface) {
				cp := av
				m.sheet = &cp
				m.online = false
			}
		})
	})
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
	if m.agentSheet != nil {
		a.agentSheetView(c)
		return
	}
	if m.agentAdd != nil {
		a.agentAddView(c)
		return
	}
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
					if tw := a.trustWord(av.Official, av.Reviewed, true); tw != "" {
						a.tag(c, "sheet-trust", tw, tagPlain)
					}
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

// devLineText is the dev look's line in this language (D741): the local look's name, the look
// Stop goes back to. Not ok when `ducter plugin dev` isn't wearing anything. The web's devLineWords.
func (a *App) devLineText() (title, note string, ok bool) {
	v := a.S.Themes
	if v == nil || v.Dev == nil {
		return "", "", false
	}
	was := "Pebble"
	if v.Dev.Was != "" && v.Dev.Was != "pebble" {
		for _, r := range v.Themes {
			if r.ID == v.Dev.Was && !r.Dev {
				was = a.pick(r.Name)
			}
		}
	}
	return a.L.T("plugins.dev.on", a.pick(v.Dev.Name)), a.L.T("plugins.dev.note", was), true
}

// devLine is one quiet row above the looks while `ducter plugin dev` wears a local look, with
// 停止 / Stop (back to the look before). The dev look is never a card (D741).
func (a *App) devLine(c *ui.Context) {
	title, note, ok := a.devLineText()
	if !ok {
		return
	}
	t := a.T
	a.settings.rows = 0
	ui.Column(c.Key("card:plugdev")).Margin(0, 0, t.S2, 0).Radius(t.RadiusLG).Background(t.Surface).Clip().
		Shadow(0, t.Raised.Y, t.Raised.Blur, 0, t.Raised.Color).Role(ui.RoleGroup).Label(title).Children(func() {
		a.row(c, "plugdev", title, note, func() {
			if a.buttonFor(c, a.L.T("plugins.dev.stop"), title, btnSecondary, t.ControlSM, t.Surface) {
				a.send(protocol.ThemeDevStopReq{T: "theme_dev_stop"})
			}
		})
	})
}

// agentSheetView is the ACP agent's own sheet: exactly what it runs and gets — its command, where
// it works, the variables it may see (secrets marked; their values never leave Ducter's store),
// the MCP servers, how it speaks — then 打开 / Turn on, the person's Go. Nothing here runs before it.
func (a *App) agentSheetView(c *ui.Context) {
	m := &a.market
	ag := m.agentSheet
	if ag == nil {
		return
	}
	t := a.T
	w, h := c.Size()
	if w <= 0 {
		w, h = 1000, 760
	}
	name := a.acpAgentName(*ag)
	open := true
	a.dialogBase(c, &open, func(back, panel ui.Element) {
		back.Background(t.Scrim)
		panel.Width(min(w-2*t.S6, 460)).MaxHeight(sheetBack(c, back, h)).Padding(t.S4, t.S5, t.S5, t.S5).Gap(t.S3).Radius(t.RadiusXL).
			Background(t.Surface).Shadow(0, t.Floating.Y, t.Floating.Blur, 0, t.Floating.Color).Label(name)
		a.enter(c, panel)
		sw := min(w-2*t.S6, 460) - 2*t.S5
		ui.Box(c.Key("agent-sheet-stage")).Height(150).Radius(t.RadiusMD).Background(t.SurfaceSunken).Clip().AccessHidden(true).Children(func() {
			ui.Row(c.Key("agent-art")).Absolute().Left(0).Top(0).Right(0).Bottom(0).Justify(ui.Center).AlignItems(ui.Center).Children(func() {
				a.coinBox(c, "agent-sheet-art", ag.ID, min(sw*0.36, 96), false, coinStill)
			})
		})
		ui.Scroll(c.Key("agent-sheet-body")).Shrink(1).MinHeight(0).Children(func() {
			ui.Column(c).Gap(t.S3).Children(func() {
				ui.Row(c.Key("agent-sheet-head")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
					a.heading(c, name, t.XL)
					a.tag(c, "agent-trust", a.L.T("plugins.trust.added"), tagPlain)
				})
				ui.Column(c.Key("agent-will")).Gap(t.S1).Children(func() {
					uiText(c.Key("h"), a.L.T("plugins.sheet.will")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading)
					uiText(c.Key("runs-label"), a.L.T("plugins.agent.sheet.runs")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
					run := ag.Command
					if len(ag.Args) > 0 {
						run += " " + strings.Join(ag.Args, " ")
					}
					ui.Row(c.Key("run")).Children(func() {
						uiText(c.Key("run-mono"), run).Font(t.Mono).FontSize(t.XS).Padding(2, 6).Radius(6).Background(t.SurfaceSunken).TextColor(t.Ink).Selectable()
					})
					where := a.L.T("plugins.agent.sheet.where.task")
					if ag.Cwd == "plugin" {
						where = a.L.T("plugins.agent.sheet.where.plugin")
					}
					uiText(c.Key("where"), a.L.T("plugins.agent.sheet.where")+" "+where).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
					if len(ag.Env) > 0 {
						secrets := map[string]bool{}
						for _, s := range ag.Secrets {
							secrets[s] = true
						}
						uiText(c.Key("vars"), a.L.T("plugins.agent.sheet.vars")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
						for i, v := range ag.Env {
							word := v
							if secrets[v] {
								word = v + " (" + a.L.T("plugins.agent.sheet.secret") + ")"
							}
							ui.Row(c.Key(fmt.Sprint("v", i))).Children(func() {
								uiText(c, word).Font(t.Mono).FontSize(t.XS).Padding(2, 6).Radius(6).Background(t.SurfaceSunken).TextColor(t.Ink).Selectable()
							})
						}
						uiText(c.Key("vars-note"), a.L.T("plugins.agent.sheet.vars.note")).FontSize(t.XS).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
					}
					if len(ag.Mcp) > 0 {
						uiText(c.Key("mcp"), a.L.T("plugins.agent.sheet.mcp")+" "+strings.Join(ag.Mcp, ", ")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
					}
					uiText(c.Key("via"), a.L.T("plugins.agent.sheet.via")+" "+a.agentVia(*ag)).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
				})
				ui.Column(c.Key("agent-wont")).Gap(t.S1).Children(func() {
					uiText(c.Key("h"), a.L.T("plugins.sheet.wont")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading)
					for _, k := range []string{"env", "auto", "yes"} {
						uiText(c.Key("w:"+k), a.L.T("plugins.agent.wont."+k)).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Ink)
					}
				})
				if ag.Made != "" {
					uiText(c.Key("agent-made"), a.L.T("plugins.agent.made."+ag.Made)).FontSize(t.XS).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
				} else {
					a.facts(c, t.XS, t.InkMuted, a.L.T("plugins.sheet.version", ag.Version), ag.Author)
				}
				uiText(c.Key("agent-note"), a.L.T("plugins.agent.turnon.note")).FontSize(t.XS).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
			})
		})
		ui.Row(c.Key("agent-sheet-btns")).Gap(t.S2).AlignItems(ui.Center).Justify(ui.End).Children(func() {
			if a.buttonFor(c, a.L.T("plugins.agent.sheet.no"), name, btnText, t.ControlMD, t.Surface) {
				m.agentSheet = nil
			}
			if a.buttonFor(c, a.L.T("plugins.agent.sheet.go"), name, btnPrimary, t.ControlMD, t.Surface) {
				a.send(protocol.AgentConsentReq{T: "agent_consent", ID: ag.ID, Env: ag.Env, Secrets: ag.Secrets, Mcp: ag.Mcp})
				m.agentSheet = nil
			}
		})
	})
	if !open {
		m.agentSheet = nil
	}
}

// agentAddView is 添加 ACP agent / Add an ACP agent (D769): found on this computer first (each
// one tap: Ducter writes its manifest and the agent's own sheet opens), then one by its command (a
// name and the command line), or a folder or git address (the `ducter plugin add` path). Nothing
// runs here; the agent's sheet and its 打开 / Turn on are the Go. The web's AddAgentSheet.
func (a *App) agentAddView(c *ui.Context) {
	m := &a.market
	ad := m.agentAdd
	t := a.T
	w, h := c.Size()
	if w <= 0 {
		w, h = 1000, 760
	}
	title := a.L.T("plugins.agent.add")
	typed := func() bool {
		if ad.fromSource {
			return strings.TrimSpace(ad.source) != ""
		}
		return strings.TrimSpace(ad.name) != "" && strings.TrimSpace(ad.line) != ""
	}
	add := func(at string, req protocol.AgentAddReq) {
		ad.busy, ad.err, ad.errAt = at, "", ""
		req.T = "agent_add"
		a.send(req)
	}
	goTyped := func() {
		if !typed() || ad.busy != "" {
			return
		}
		if ad.fromSource {
			add("typed", protocol.AgentAddReq{Source: strings.TrimSpace(ad.source)})
		} else {
			add("typed", protocol.AgentAddReq{Name: strings.TrimSpace(ad.name), Line: strings.TrimSpace(ad.line)})
		}
	}
	errLine := func(at string) {
		if ad.errAt == at && ad.err != "" {
			uiText(c.Key("err:"+at), ad.err).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.Failed.Ink).Role(ui.RoleStatus)
		}
	}
	label := func(key, words string) {
		uiText(c.Key(key), words).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading)
	}
	open := true
	a.dialogBase(c, &open, func(back, panel ui.Element) {
		back.Background(t.Scrim)
		panel.Width(min(w-2*t.S6, 460)).MaxHeight(sheetBack(c, back, h)).Padding(t.S5, t.S5, t.S5, t.S5).Gap(t.S3).Radius(t.RadiusXL).
			Background(t.Surface).Shadow(0, t.Floating.Y, t.Floating.Blur, 0, t.Floating.Color).Label(title)
		a.enter(c, panel)
		a.heading(c, title, t.XL)
		ui.Scroll(c.Key("agent-add-body")).Shrink(1).MinHeight(0).Children(func() {
			ui.Column(c).Gap(t.S4).Children(func() {
				ui.Column(c.Key("found")).Gap(t.S2).Children(func() {
					label("found-h", a.L.T("plugins.agent.add.found"))
					f := a.S.AgentsFound
					switch {
					case f == nil:
						ui.Row(c.Key("looking")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
							ui.Box(c.Key("spin")).Size(12, 12).Shrink(0).Center().AccessHidden(true).Children(func() { ui.Spinner(c).Size(11, 11) })
							uiText(c, a.L.T("plugins.agent.add.looking")).FontSize(t.SM).TextColor(t.InkMuted).Role(ui.RoleStatus)
						})
					case len(f.Found) == 0:
						uiText(c.Key("none"), a.L.T("plugins.agent.add.none")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
					default:
						ui.Column(c.Key("found-card")).Radius(t.RadiusLG).Background(t.SurfaceSunken).Clip().Children(func() {
							for i, x := range f.Found {
								name := a.pluginName(x.Name)
								ui.Column(c.Key("f:"+x.Key)).Gap(t.S1).Padding(t.S3, t.S4).Children(func() {
									if i > 0 {
										ui.Box(c.Key("rule")).Height(1).Background(t.LineSoft).Margin(-t.S3, -t.S4, t.S2, -t.S4)
									}
									ui.Row(c.Key("row")).Gap(t.S3).AlignItems(ui.Center).Children(func() {
										a.coinBox(c, "found-coin:"+x.Key, "acp", 28, false, coinStill)
										uiText(c.Key("name"), name).FontSize(t.MD).FontWeight(700).Grow(1).Basis(0).MinWidth(0)
										if x.Added != "" {
											uiText(c.Key("added"), a.L.T("plugins.agent.add.added")).FontSize(t.XS).TextColor(t.InkMuted)
										} else if ad.busy == x.Key {
											a.busyButton(c, a.L.T("plugins.agent.add.one"), name, t.ControlSM, t.SurfaceSunken)
										} else if a.buttonFor(c, a.L.T("plugins.agent.add.one"), name, btnSecondary, t.ControlSM, t.SurfaceSunken) {
											add(x.Key, protocol.AgentAddReq{Key: x.Key})
										}
									})
									run := x.Command
									if len(x.Args) > 0 {
										run += " " + strings.Join(x.Args, " ")
									}
									ui.Row(c.Key("run")).Padding(0, 0, 0, 28+t.S3).Children(func() {
										uiText(c.Key("run-mono"), run).Font(t.Mono).FontSize(t.XS).Padding(2, 6).Radius(6).Background(t.Surface).TextColor(t.Ink).Selectable().MinWidth(0)
									})
								})
							}
						})
					}
					errLine("found")
				})
				ui.Column(c.Key("typed")).Gap(t.S2).Children(func() {
					label("typed-h", a.L.T("plugins.agent.add.typed"))
					if !ad.fromSource {
						uiText(c.Key("name-l"), a.L.T("plugins.agent.add.name")).FontSize(t.SM).TextColor(t.InkSoft)
						a.lineField(c, "agent-add-name", a.L.T("plugins.agent.add.name"), &ad.name, "Kestrel", false, goTyped)
						uiText(c.Key("line-l"), a.L.T("plugins.agent.add.line")).FontSize(t.SM).TextColor(t.InkSoft)
						a.lineField(c, "agent-add-line", a.L.T("plugins.agent.add.line"), &ad.line, "kestrel --acp", false, goTyped).Font(t.Mono)
						uiText(c.Key("line-n"), a.L.T("plugins.agent.add.line.note")).FontSize(t.XS).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
					} else {
						uiText(c.Key("src-l"), a.L.T("plugins.agent.add.source")).FontSize(t.SM).TextColor(t.InkSoft)
						a.lineField(c, "agent-add-src", a.L.T("plugins.agent.add.source"), &ad.source, "~/agents/kestrel", false, goTyped).Font(t.Mono)
						uiText(c.Key("src-n"), a.L.T("plugins.agent.add.source.note")).FontSize(t.XS).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
					}
					errLine("typed")
					swap := "plugins.agent.add.from.source"
					if ad.fromSource {
						swap = "plugins.agent.add.from.line"
					}
					if a.quietButton(c, "agent-add-swap", a.L.T(swap), title, false, 0) {
						ad.fromSource = !ad.fromSource
						ad.err, ad.errAt = "", ""
					}
				})
			})
		})
		ui.Row(c.Key("agent-add-btns")).Gap(t.S2).AlignItems(ui.Center).Justify(ui.End).Children(func() {
			if a.buttonFor(c, a.L.T("plugins.agent.add.close"), title, btnText, t.ControlMD, t.Surface) {
				m.agentAdd = nil
			}
			if ad.busy == "typed" {
				a.busyButton(c, a.L.T("plugins.agent.add.go"), title, t.ControlMD, t.Surface)
			} else if typed() {
				if a.buttonFor(c, a.L.T("plugins.agent.add.go"), title, btnPrimary, t.ControlMD, t.Surface) {
					goTyped()
				}
			}
		})
	})
	if !open {
		m.agentAdd = nil
	}
}

// pluginName is a plugin's own name in this language, its English one when it has no other (a
// manifest Ducter wrote, or an author's with only `en`): never an empty row.
func (a *App) pluginName(n protocol.Name) string {
	m := map[string]string{"en": n.En}
	if n.Zh != "" {
		m["zh"] = n.Zh
	}
	if w := i18n.Pick(a.L, m); w != "" {
		return w
	}
	return n.En
}
