package views

import (
	"context"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
	"github.com/wey-gu/ducter/apps/desktop/internal/update"
)

// homeHere is the home's device when the home runs on this Mac and the app
// updates itself: one Ducter, so Updates and about says one check (D337).
func (a *App) homeHere() *protocol.DeviceView {
	if a.Updates == nil || !a.onThisMac() {
		return nil
	}
	for i := range a.S.Devices {
		if a.S.Devices[i].Home {
			return &a.S.Devices[i]
		}
	}
	return nil
}

// homeAnswerNewer (D337): a failed read of the app's own feed gives way to
// the home's answer on the same Mac when that answer came after it; the
// latest check is the one Settings says.
func homeAnswerNewer(st update.Status, hu *protocol.DeviceUpdate) bool {
	if hu == nil || hu.Latest == "" || hu.Phase != "" || hu.Available || st.State != update.Failed || st.Reason != update.ReasonFeed && st.Reason != update.ReasonNetwork {
		return false
	}
	tried := st.TriedAt
	if tried.IsZero() {
		tried = st.CheckedAt
	}
	at := store.ParseTime(hu.CheckedAt)
	return !at.IsZero() && at.After(tried)
}

// appUpdateSection is the update block of Settings › Updates and about (D72):
// this version and where the next one stands, Check now, Restart to update
// a ready one, and install on quit. The About tab places it first, then
// D148's updateSection (every computer's version, devupdate.go): each is a
// self-contained slot.
func (a *App) appUpdateSection(c *ui.Context) {
	t := a.T
	u := a.Updates
	if u == nil {
		return // the version is in the About card
	}
	ss := &a.settings
	// The home's answer to this page's Check ends its 在检查… here too: the
	// Devices card isn't drawn, so nothing else reads it (research/124).
	a.drainDeviceResults()
	st := u.Status()
	line, why := a.L.T("settings.update.version", firstNonEmpty(st.Current, a.versionText())), ""
	switch st.State {
	case update.Idle:
		if st.Installed != "" {
			line = a.L.T("update.installed", st.Installed)
		}
	case update.UpToDate:
		line = a.L.T("update.uptodate", st.Current)
	case update.Checking:
		line = a.L.T("menu.update.checking")
	case update.Downloading:
		line = a.L.T("menu.update.downloading", st.Version)
	case update.Ready:
		line, why = a.L.T("update.line.ready", st.Version), a.L.T("update.ready.body")
	case update.Available:
		if st.Reason == update.ReasonCopy { // issue #324: an old copy says so, and where the installed one is
			line, why = a.L.T("update.copy.line"), a.L.T("update.reason.copy.none")
			if st.Home != "" {
				why = a.L.T("update.reason.copy", tildePath(st.Home))
			}
			break
		}
		line, why = a.L.T("update.line.available", st.Version), a.L.T("update.reason."+string(st.Reason))
	case update.Failed:
		line, why = a.L.T("update.failed"), a.L.T("update.reason."+string(st.Reason))
		if st.Reason == update.ReasonFeed {
			line = a.L.T("update.unread") // nothing was tried, so nothing "didn't update" (D187)
		}
	case update.NoFeed:
		line, why = a.L.T("update.nofeed"), a.L.T("update.nofeed.body")
	}
	home := a.homeHere()
	var hu *protocol.DeviceUpdate
	if home != nil {
		hu = home.Update
	}
	busy := ss.updating || st.State == update.Checking || st.State == update.Downloading || home != nil && a.devState().card.checking
	if busy {
		c.After(500 * time.Millisecond)
	}
	if st.State == update.Ready && st.Reason == update.ReasonOwner {
		why = a.L.T("update.reason.owner")
	}
	if !(why != "" && st.Reason != update.ReasonNone || st.State == update.Ready || st.State == update.NoFeed) {
		why = ""
	}
	merged := homeAnswerNewer(st, hu)
	if merged {
		line, why = a.upToDate(hu)
	}
	help := why
	answered := st.CheckedAt
	if hu != nil { // D337: the last answer either of them got
		if at := store.ParseTime(hu.CheckedAt); at.After(answered) {
			answered = at
		}
	}
	if !answered.IsZero() && !merged {
		checked := a.L.T("update.checked", a.agoLong(answered.UTC().Format(time.RFC3339)))
		if help == "" {
			help = checked
		} else {
			help += " " + checked
		}
	}
	a.group(c, "update", a.L.T("settings.update.title"), "", func() {
		if st.Reason == update.ReasonCopy {
			// Issue #324: an old copy checks nothing and installs nothing; its one
			// action opens the installed Ducter (and this copy goes).
			a.row(c, "update", line, why, func() {
				if st.Home != "" && a.button(c, a.L.T("update.copy.open"), btnPrimary, t.ControlMD, t.Surface) {
					a.openLink(st.Home)
					if a.Quit != nil {
						a.Quit()
					}
				}
			})
			return
		}
		a.row(c, "update", line, help, func() {
			if busy {
				a.sideStatus(c, a.L.T("settings.data.checking"), sideMuted)
				return
			}
			if a.button(c, a.L.T("update.checknow"), btnSecondary, t.ControlMD, t.Surface) {
				ss.updating = true
				a.async(func() { u.CheckNow(context.Background()) }, func() { ss.updating = false })
				if home != nil { // the one button reads both: the app's feed and the home's (D337)
					a.devState().card.checking = true
					a.send(protocol.DeviceUpdateReq{T: "device_update", Device: home.ID, Check: true})
				}
			}
		})
		if v, ch := a.toggleRow(c, "oninquit", a.L.T("update.oninquit"), a.L.T("settings.update.auto.help"), st.InstallOnQuit); ch {
			u.SetInstallOnQuit(v)
		}
		switch {
		case st.State == update.Ready && a.RestartToUpdate != nil:
			a.actions(c, "update", nil, func() {
				if a.button(c, a.L.T("update.restart"), btnPrimary, t.ControlMD, t.Surface) {
					a.restartClicked = a.Now()
					a.RestartToUpdate()
				}
				a.notesLink(c, "app", st.Version) // D344: the version's full notes
			})
		case st.State == update.Available && st.Page != "":
			a.actions(c, "update", nil, func() {
				if a.button(c, a.L.T("update.download"), btnPrimary, t.ControlMD, t.Surface) {
					a.openLink(st.Page)
				}
				a.notesLink(c, "app", st.Version) // D344: the version's full notes
			})
		}
	})
}

// puttingInView is the window between Restart to update and the relaunch:
// the clay partner at work and one calm line, while the copy is checked
// again; then the window goes away at once (lifecycle.go, runRestart).
// Nothing in it can be clicked: there is nothing to decide.
func (a *App) puttingInView(c *ui.Context) {
	t := a.T
	v := ""
	if a.Updates != nil {
		v = a.Updates.Status().Version
	}
	a.bareChrome(c)
	ui.Column(c).Grow(1).MinHeight(0).Justify(ui.Center).AlignItems(ui.Center).Padding(8, 32, 8+ChromeH, 32).Children(func() {
		card := ui.Column(c.Key("putting")).Width(600).MaxWidthPercent(100).Padding(t.S6, t.S7, t.S6, t.S7).Gap(t.S4).
			Radius(t.RadiusXL).Background(t.Surface).Shadow(0, t.Raised.Y, t.Raised.Blur, 0, t.Raised.Color)
		a.enter(c, card)
		card.Children(func() {
			a.setupWaiting(c, theme.Working, a.L.T("update.putting"), a.L.T("update.putting.body", v))
		})
	})
}

// UpdateFailed is Restart to update when the copy failed its check: back
// from the putting-in screen to Settings' update card, which says why.
//
// Only after the person's own Restart to update here (D408): a restart
// asked from the phone (D187) or by an Update all plan finishing minutes
// later never moves the window to another page; its update card and the
// bar's 更新 still say why.
func (a *App) UpdateFailed() {
	a.PuttingIn = false
	if !a.restartClicked.IsZero() && a.Now().Sub(a.restartClicked) < restartOwn {
		a.restartClicked = time.Time{}
		a.openTab(TabAbout)
	}
}

// restartOwn is how long a failed restart is still the answer to the
// person's own click: the password, the check and the calm screen.
const restartOwn = 2 * time.Minute

// sayInstalled says once, quietly, which version the last swap put in: as
// a toast, once a place is on screen (D527), so its few seconds aren't
// spent under the title or the connecting screen.
func (a *App) sayInstalled(c *ui.Context) {
	if a.installedSaid || a.Updates == nil {
		return
	}
	if !a.S.Welcomed || a.PuttingIn || a.title.on || a.Unauthorized || a.conn.open {
		return
	}
	a.installedSaid = true
	if st := a.Updates.Status(); st.Reason == update.ReasonCopy && st.Home != "" {
		c.Toast(a.L.T("update.copy.toast")) // issue #324: said once, plainly
		return
	}
	if v := a.Updates.Status().Installed; v != "" {
		c.Toast(a.L.T("update.installed", v))
	}
}
