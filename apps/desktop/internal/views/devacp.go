package views

// D-PENDING (supersedes D769's placement): a person's own ACP agents live on a computer, so they
// are found, added, turned on and off and removed on that computer's card (Your devices › a
// device): the 再登录一个 panel gains "ACP agents on {device}" (each found one with its exact
// command and 添加 / Add, then 用命令添加 / Add by its command, a folder or git address as a quiet
// second way), and an added one is a tile in the agents tray whose detail is D763's sheet in the
// panel's own look: what it runs, where, the variables it gets, how it speaks, then 打开 / Turn on.
// Finding runs nothing; nothing runs before the Go. The web's devacp.tsx.

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// acpDevState is the ACP part's own: the add part on one computer, removal asked in place, a new
// tile to open once its computer's frame lists it, and the computers already asked.
type acpDevState struct {
	add      *acpAddState
	removing string            // "device|id" whose 删掉 asked once
	sel      string            // "device|id" to open once the tray shows it
	asked    map[string]string // what was last asked of each computer ("find" while its panel is open)
}

// acpAddState is the add part on one computer: the words typed, the one add in flight (a found
// key, or "typed"), and why the last one didn't take, said under the part it came from.
type acpAddState struct {
	device             string
	open, fromSource   bool
	name, line, source string
	busy               string
	errAt, err         string
}

// acpDevice is the id a computer's agents frames carry ("local" is the home).
func acpDevice(dv *protocol.DeviceView) string { return dv.ID }

// acpInit reads an add's answer: the new tile opens on its own detail (D763's Go; the rows came
// first), or the add part says why under the part it came from.
func (a *App) acpInit() {
	s := &a.dev.acp
	ans := a.S.AgentAdded
	if ans == nil {
		return
	}
	a.S.AgentAdded = nil
	d := ans.Device
	if d == "" {
		d = "local"
	}
	ad := s.add
	if ad == nil || ad.device != d {
		return
	}
	if ans.OK && ans.ID != "" {
		s.add = nil
		s.sel = coinKey(d, ans.ID)
		return
	}
	ad.errAt = "typed"
	if ad.busy != "" && ad.busy != "typed" {
		ad.errAt = "found"
	}
	ad.err = a.acpAddCant(ans.Error, ans.Detail)
	ad.busy = ""
}

// acpAddCant is why an add didn't take, in the person's words (the web's addCant).
func (a *App) acpAddCant(code, detail string) string {
	if code == "" {
		code = "failed"
	}
	if code == "away" || code == "old" {
		return a.L.T("acp.dev." + code + ".short")
	}
	k := "acp.dev.cant." + code
	if code == "no_command" {
		return a.L.T(k, detail)
	}
	if w := a.L.T(k); w != k {
		return w
	}
	if detail == "" {
		detail = code
	}
	return a.L.T("acp.dev.cant.failed", detail)
}

// acpAsk sends one ask to a computer once per state of its panel (find while the socket is open,
// agents while an ACP tile is), never every frame.
func (a *App) acpAsk(dv *protocol.DeviceView, what string) {
	s := &a.dev.acp
	if s.asked == nil {
		s.asked = map[string]string{}
	}
	if s.asked[dv.ID] == what {
		return
	}
	s.asked[dv.ID] = what
	switch {
	case what == "find":
		// What was found last stays until the new answer replaces it: no flash of "looking".
		a.send(protocol.AgentsFindReq{T: "agents_find", Device: acpDevice(dv)})
	case strings.HasPrefix(what, "agents"):
		a.send(protocol.AgentsReq{T: "agents", Device: acpDevice(dv)})
	}
}

// acpRun is the exact command, as the file it runs and its arguments, in the mono chip.
func (a *App) acpRun(c *ui.Context, key, command string, args []string, onSurface ui.Color) {
	t := a.T
	run := command
	if len(args) > 0 {
		run += " " + strings.Join(args, " ")
	}
	ui.Row(c.Key(key)).Children(func() {
		uiText(c.Key("mono"), run).Font(t.Mono).FontSize(t.XS).LineHeight(1.5).Padding(1, 6).Radius(6).Background(onSurface).TextColor(t.InkSoft).Selectable().MinWidth(0)
	})
}

// acpAddPart is the ACP part of a computer's 再登录一个 panel: what was found on it, then 用命令添加 /
// Add by its command (a folder or git address the quiet second way). A computer that can't answer
// says so plainly, never another computer's agents.
func (a *App) acpAddPart(c *ui.Context, dv *protocol.DeviceView, rule bool) {
	t := a.T
	s := &a.dev.acp
	a.acpAsk(dv, "find")
	name := a.deviceNameIn(dv)
	var found *protocol.AcpAgentsFoundFrame
	if a.S.AcpFound != nil {
		found = a.S.AcpFound[dv.ID]
	}
	ad := s.add
	if ad != nil && ad.device != dv.ID {
		ad = nil
	}
	ui.Column(c.Key("acp-part:"+dv.ID)).Gap(2).Children(func() {
		if rule {
			ui.Box(c.Key("rule")).Height(1).Background(t.Line).Margin(t.S3, 0, t.S3, 0)
		}
		if found != nil && found.Cant != "" {
			uiText(c.Key("cant"), a.L.T("acp.dev."+found.Cant, name)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(1.5)
			return
		}
		uiText(c.Key("h"), a.L.T("acp.dev.found", name)).FontSize(t.MD).FontWeight(800).Role(ui.RoleHeading).Margin(0, 0, t.S1, 0)
		switch {
		case found == nil:
			ui.Row(c.Key("looking")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				ui.Box(c.Key("spin")).Size(12, 12).Shrink(0).Center().AccessHidden(true).Children(func() { ui.Spinner(c).Size(11, 11) })
				uiText(c, a.L.T("acp.dev.looking", name)).FontSize(t.SM).TextColor(t.InkMuted).Role(ui.RoleStatus)
			})
		case len(found.Found) == 0:
			uiText(c.Key("none"), a.L.T("acp.dev.none", name)).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(1.5)
		default:
			for i, x := range found.Found {
				fname := a.pluginName(x.Name)
				ui.Column(c.Key("f:"+x.Key)).Gap(0).Children(func() {
					if i > 0 {
						ui.Box(c.Key("rule")).Height(1).Background(t.Line)
					}
					ui.Row(c.Key("row")).Gap(t.S3).AlignItems(ui.Center).MinHeight(t.ControlMD).Padding(t.S2, 0).Children(func() {
						a.coinBox(c, "acp-found:"+dv.ID+":"+x.Key, "acp", 36, false, coinStill)
						ui.Column(c.Key("t")).Gap(2).Grow(1).Basis(0).MinWidth(0).Children(func() {
							uiText(c.Key("name"), fname).FontSize(t.MD).FontWeight(800)
							a.acpRun(c, "run", x.Command, x.Args, t.Sunken)
						})
						switch {
						case x.Added != "":
							uiText(c.Key("added"), a.L.T("acp.dev.added")).FontSize(t.XS).TextColor(t.InkMuted)
						case ad != nil && ad.busy == x.Key:
							a.busyButton(c, a.L.T("acp.dev.add"), fname, t.ControlSM, t.Surface)
						default:
							if a.buttonFor(c, a.L.T("acp.dev.add"), fname, btnSecondary, t.ControlSM, t.Surface) && (ad == nil || ad.busy == "") {
								if ad == nil {
									ad = &acpAddState{device: dv.ID}
									s.add = ad
								}
								ad.busy, ad.err, ad.errAt = x.Key, "", ""
								a.send(protocol.AgentAddReq{T: "agent_add", Device: acpDevice(dv), Key: x.Key})
							}
						}
					})
				})
			}
		}
		if ad != nil && ad.errAt == "found" && ad.err != "" {
			uiText(c.Key("err-found"), ad.err).FontSize(t.SM).LineHeight(1.5).TextColor(t.Failed.Ink).Role(ui.RoleStatus)
		}
		if ad == nil || !ad.open {
			ui.Row(c.Key("typed-open")).Margin(t.S1, 0, 0, 0).Children(func() {
				if a.quietButton(c, "acp-typed:"+dv.ID, a.L.T("acp.dev.typed"), name, false, 0) {
					if ad == nil {
						s.add = &acpAddState{device: dv.ID}
						ad = s.add
					}
					ad.open = true
				}
			})
			return
		}
		a.acpTyped(c, dv, ad)
	})
}

// acpTyped is 用命令添加 / Add by its command: a name and the command line; or a folder or git address.
func (a *App) acpTyped(c *ui.Context, dv *protocol.DeviceView, ad *acpAddState) {
	t := a.T
	name := a.deviceNameIn(dv)
	typed := func() bool {
		if ad.fromSource {
			return strings.TrimSpace(ad.source) != ""
		}
		return strings.TrimSpace(ad.name) != "" && strings.TrimSpace(ad.line) != ""
	}
	submit := func() {
		if !typed() || ad.busy != "" {
			return
		}
		ad.busy, ad.err, ad.errAt = "typed", "", ""
		req := protocol.AgentAddReq{T: "agent_add", Device: acpDevice(dv)}
		if ad.fromSource {
			req.Source = strings.TrimSpace(ad.source)
		} else {
			req.Name, req.Line = strings.TrimSpace(ad.name), strings.TrimSpace(ad.line)
		}
		a.send(req)
	}
	title := a.L.T("acp.dev.typed")
	if ad.fromSource {
		title = a.L.T("acp.dev.from.source")
	}
	ui.Column(c.Key("acp-typed:"+dv.ID)).Gap(t.S2).Margin(t.S2, 0, 0, 0).Role(ui.RoleGroup).Label(title).Children(func() {
		uiText(c.Key("h"), title).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading)
		if !ad.fromSource {
			uiText(c.Key("name-l"), a.L.T("acp.dev.name")).FontSize(t.SM).TextColor(t.InkSoft)
			a.lineFieldW(c, "acp-name:"+dv.ID, a.L.T("acp.dev.name"), &ad.name, "Kestrel", false, 0, submit)
			uiText(c.Key("line-l"), a.L.T("acp.dev.line")).FontSize(t.SM).TextColor(t.InkSoft)
			a.lineFieldW(c, "acp-line:"+dv.ID, a.L.T("acp.dev.line"), &ad.line, "kestrel --acp", false, 0, submit).Font(t.Mono)
			uiText(c.Key("line-n"), a.L.T("acp.dev.line.note", name)).FontSize(t.XS).LineHeight(1.5).TextColor(t.InkMuted)
		} else {
			uiText(c.Key("src-l"), a.L.T("acp.dev.source")).FontSize(t.SM).TextColor(t.InkSoft)
			a.lineFieldW(c, "acp-src:"+dv.ID, a.L.T("acp.dev.source"), &ad.source, "~/agents/kestrel", false, 0, submit).Font(t.Mono)
			uiText(c.Key("src-n"), a.L.T("acp.dev.source.note")).FontSize(t.XS).LineHeight(1.5).TextColor(t.InkMuted)
		}
		if ad.errAt == "typed" && ad.err != "" {
			uiText(c.Key("err-typed"), ad.err).FontSize(t.SM).LineHeight(1.5).TextColor(t.Failed.Ink).Role(ui.RoleStatus)
		}
		ui.Row(c.Key("acts")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			swap := "acp.dev.from.source"
			if ad.fromSource {
				swap = "acp.dev.from.line"
			}
			if a.quietButton(c, "acp-swap:"+dv.ID, a.L.T(swap), name, false, 0) {
				ad.fromSource = !ad.fromSource
				ad.err, ad.errAt = "", ""
			}
			ui.Box(c.Key("gap")).Grow(1)
			switch {
			case ad.busy == "typed":
				a.busyButton(c, a.L.T("acp.dev.go"), title, t.ControlSM, t.Surface)
			case typed():
				if a.buttonFor(c, a.L.T("acp.dev.go"), title, btnPrimary, t.ControlSM, t.Surface) {
					submit()
				}
			}
		})
	})
}

// acpVia is how the agent says it will speak, from its manifest's own preference.
func (a *App) acpVia(ag protocol.AcpAgentRow) string {
	key := "acp.dev.via.v1"
	if ag.Acp.Prefer == "v2" {
		key = "acp.dev.via.v2"
	}
	if !ag.Acp.Fallback {
		key += ".only"
	}
	return a.L.T(key)
}

// acpRow is a computer's own row for an ACP agent, from its last agents frame.
func (a *App) acpRow(dv *protocol.DeviceView, id string) *protocol.AcpAgentsFrame {
	if a.S.AcpAgents == nil {
		return nil
	}
	return a.S.AcpAgents[dv.ID]
}

// acpCoinDetail is an ACP agent's tile, opened: D763's sheet in the panel's own look. Off: exactly
// what it will run and get, what it won't do, who wrote it, then 打开 / Turn on (the person's Go) and
// 删掉 / Remove. On: what it runs and how it speaks, then 关掉 / Turn off and 删掉 / Remove.
func (a *App) acpCoinDetail(c *ui.Context, dv *protocol.DeviceView, h protocol.DeviceHarness, idx int, ws []float32) {
	t := a.T
	s := &a.dev.acp
	a.acpAsk(dv, "agents:"+h.Harness)
	key := coinKey(dv.ID, h.Harness)
	var ag *protocol.AcpAgentRow
	cant := ""
	if f := a.acpRow(dv, h.Harness); f != nil {
		cant = f.Cant
		for i := range f.Agents {
			if f.Agents[i].ID == h.Harness {
				ag = &f.Agents[i]
			}
		}
	}
	name := harnessName(h.Harness)
	if ag != nil {
		name = a.pluginName(ag.Name)
	}
	awake := dv.State == protocol.DeviceAwake
	a.detailBox(c, key, name, idx, ws, func() {
		on := ag != nil && ag.Granted != nil
		ui.Row(c.Key("head")).Gap(t.S2).AlignItems(ui.Baseline).Wrap().Children(func() {
			uiText(c, name).FontSize(t.MD).FontWeight(800)
			switch {
			case ag == nil:
			case ag.Problem != "":
				uiText(c, a.plugCant(ag.Problem)).FontSize(t.SM).TextColor(t.Failed.Ink)
			case on:
				uiText(c, a.L.T("acp.dev.on")).FontSize(t.SM).TextColor(t.Done.Ink)
			default:
				uiText(c, a.L.T("acp.dev.off")).FontSize(t.SM).TextColor(t.InkMuted)
			}
		})
		if ag == nil {
			w := "acp.dev.reading"
			if cant != "" {
				w = "acp.dev." + cant
			}
			uiText(c.Key("reading"), a.L.T(w, a.deviceNameIn(dv))).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(1.5).Role(ui.RoleStatus)
			return
		}
		line := func(k, w string, ink ui.Color) {
			uiText(c.Key(k), w).FontSize(t.SM).LineHeight(1.5).TextColor(ink)
		}
		if on {
			line("runs", a.L.T("acp.dev.runs.now"), t.InkSoft)
			a.acpRun(c, "run", ag.Command, ag.Args, t.Sunken)
			line("on", a.L.T("acp.dev.on.line", a.acpVia(*ag)), t.InkMuted)
		} else {
			ui.Column(c.Key("will")).Gap(2).Margin(t.S1, 0, 0, 0).Role(ui.RoleGroup).Label(a.L.T("acp.dev.will")).Children(func() {
				uiText(c.Key("h"), a.L.T("acp.dev.will")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading)
				line("runs", "• "+a.L.T("acp.dev.runs"), t.Ink)
				ui.Row(c.Key("run-in")).Padding(0, 0, 0, t.S3).Children(func() { a.acpRun(c, "run", ag.Command, ag.Args, t.Sunken) })
				where := "acp.dev.where.task"
				if ag.Cwd == "plugin" {
					where = "acp.dev.where.plugin"
				}
				line("where", "• "+a.L.T(where), t.Ink)
				if len(ag.Env) > 0 {
					secrets := map[string]bool{}
					for _, v := range ag.Secrets {
						secrets[v] = true
					}
					line("vars", "• "+a.L.T("acp.dev.vars"), t.Ink)
					for _, v := range ag.Env {
						word := v
						if secrets[v] {
							word += " (" + a.L.T("acp.dev.secret") + ")"
						}
						ui.Row(c.Key("v:"+v)).Padding(0, 0, 0, t.S3).Children(func() { a.acpRun(c, "m", word, nil, t.Sunken) })
					}
					ui.Row(c.Key("vars-n")).Padding(0, 0, 0, t.S3).Children(func() {
						uiText(c, a.L.T("acp.dev.vars.note")).FontSize(t.XS).LineHeight(1.5).TextColor(t.InkMuted)
					})
				}
				if len(ag.Mcp) > 0 {
					line("mcp", "• "+a.L.T("acp.dev.mcp")+" "+strings.Join(ag.Mcp, ", "), t.Ink)
				}
				line("via", "• "+a.L.T("acp.dev.speaks", a.acpVia(*ag)), t.Ink)
				uiText(c.Key("wh"), a.L.T("acp.dev.wont")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Role(ui.RoleHeading).Margin(t.S2, 0, 0, 0)
				for _, k := range []string{"env", "auto", "yes"} {
					line("w:"+k, "• "+a.L.T("acp.dev.wont."+k), t.Ink)
				}
			})
			if ag.Made != "" {
				uiText(c.Key("made"), a.L.T("acp.dev.made."+ag.Made, a.deviceNameIn(dv))).FontSize(t.XS).LineHeight(1.5).TextColor(t.InkMuted).Margin(t.S2, 0, 0, 0)
			} else {
				a.facts(c, t.XS, t.InkMuted, a.L.T("plugins.sheet.version", ag.Version), ag.Author)
			}
			if ag.Problem == "" {
				uiText(c.Key("note"), a.L.T("acp.dev.turnon.note")).FontSize(t.XS).LineHeight(1.5).TextColor(t.InkMuted)
			}
		}
		ui.Row(c.Key("acts")).Gap(t.S2).AlignItems(ui.Center).Margin(t.S2, 0, 0, 0).Children(func() {
			if s.removing == key {
				ui.Box(c.Key("gap")).Grow(1)
				uiText(c.Key("ask"), a.L.T("acp.dev.remove.ask", name)).FontSize(t.SM).TextColor(t.InkSoft)
				if a.quietButton(c, "acp-rm-no:"+key, a.L.T("acp.dev.remove.no"), name, false, 0) {
					s.removing = ""
				}
				if a.dangerText(c, "acp-rm-yes:"+key, a.L.T("acp.dev.remove"), name) {
					s.removing = ""
					a.send(protocol.AgentRemoveReq{T: "agent_remove", Device: acpDevice(dv), ID: h.Harness})
				}
				return
			}
			if awake && a.quietButton(c, "acp-rm:"+key, a.L.T("acp.dev.remove"), name, false, 0) {
				s.removing = key
			}
			ui.Box(c.Key("gap")).Grow(1)
			if !awake {
				return
			}
			if on {
				if a.buttonFor(c, a.L.T("acp.dev.turnoff"), name, btnText, t.ControlSM, t.Surface) {
					a.send(protocol.AgentOffReq{T: "agent_off", Device: acpDevice(dv), ID: h.Harness})
				}
			} else if ag.Problem == "" && a.buttonFor(c, a.L.T("acp.dev.turnon"), name, btnPrimary, t.ControlSM, t.Surface) {
				a.send(protocol.AgentConsentReq{T: "agent_consent", Device: acpDevice(dv), ID: ag.ID, Env: ag.Env, Secrets: ag.Secrets, Mcp: ag.Mcp})
			}
		})
	})
}
