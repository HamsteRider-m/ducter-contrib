package local

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/update"
)

// Host is everything Ducter.app does on this Mac for the window
// (views.Backend): the supervisor, Terminal for fixes, and the link that
// puts `ducter` on PATH.
type Host struct {
	*Supervisor
	// LoginPath is the PATH a new Terminal window gets.
	LoginPath string
	// Scratch is where fix scripts for Terminal are written.
	Scratch string
	// After is what Terminal says once a fix ran.
	After string
	// Jobs are the fixes the app runs itself (installers, sign-ins).
	Jobs Jobs
	// App is the app's bundle id (notification settings link).
	App string
	// AppPath is the running .app (moved to the Trash last by Uninstall).
	AppPath string
	// Trash moves a path to the Trash (mygo's Shell.TrashItem); nil leaves
	// the app where it is.
	Trash func(path string) error
}

// Run starts a fix in the background (one per id).
func (h *Host) Run(id, cmd string) (*Job, error) { return h.Jobs.Run(id, cmd) }

// Job is the latest background fix under id.
func (h *Host) Job(id string) *Job { return h.Jobs.Job(id) }

// Cua looks at cua-driver (withTools: also whether it can browse).
func (h *Host) Cua(withTools bool) CuaState { return ProbeCua(withTools) }

// OpenSettings opens a System Settings pane.
func (h *Host) OpenSettings(link string) error { return OpenSettings(link) }

// BundleID is the app's bundle id.
func (h *Host) BundleID() string { return h.App }

// DataDir is Ducter's data folder.
func (h *Host) DataDir() string { return h.Supervisor.DataDir }

// RunInTerminal opens Terminal on one fix.
func (h *Host) RunInTerminal(id, cmd string) error {
	dir := h.Scratch
	if dir == "" {
		dir = filepath.Join(os.TempDir(), "ducter-fix")
	}
	return RunInTerminal(dir, "ducter-"+id, cmd, h.After)
}

// OpenURL opens a page in the browser.
func (h *Host) OpenURL(u string) error { return OpenURL(u) }

// CLIState is what ~/.local/bin/ducter is. An app still on the disk
// image, or run from a read-only copy macOS made (App Translocation, for
// an app opened where it was downloaded), would leave a link that breaks:
// those count as "other", so nothing is offered until it's in Applications.
func (h *Host) CLIState() CLIState {
	if !Settled(h.CLI) {
		return CLIOther
	}
	return CLIStatus(LinkDir(), h.CLI)
}

// Settled reports whether p (the app, or a path inside it such as its
// helper) is the installed Ducter.app: not a mounted disk image, not a
// translocated copy, and (issue #324) not an old or second copy: the build
// an update kept, a staging folder, one in Application Support or the
// Trash, or another copy while the installed one is in Applications. Only
// the installed copy writes the LaunchAgent, links the CLI and updates.
func Settled(p string) bool { return settledIn(p, update.AppDirs()) }

func settledIn(p string, appDirs []string) bool {
	w, _, _ := update.Locate(enclosingApp(p), appDirs)
	return w == update.Installed
}

// InstalledHome is the installed Ducter.app when p is in another copy of
// it ("" when p is the installed one, or none was found).
func InstalledHome(p string, appDirs []string) string {
	_, _, home := update.Locate(enclosingApp(p), appDirs)
	return home
}

// enclosingApp is the .app bundle p is in (p itself when none).
func enclosingApp(p string) string {
	for q := filepath.Clean(p); q != "/" && q != "." && q != filepath.Dir(q); q = filepath.Dir(q) {
		if strings.HasSuffix(q, ".app") {
			return q
		}
	}
	return p
}

// ClearQuarantine takes the download flag off the app's own helper, as
// install.sh does, so running it never stops at a Gatekeeper dialog of its
// own. Best effort: a read-only copy keeps it.
func ClearQuarantine(path string) {
	_ = exec.Command("/usr/bin/xattr", "-d", "com.apple.quarantine", path).Run()
}

// LinkCLI links ~/.local/bin/ducter to this app's CLI.
func (h *Host) LinkCLI() error { return LinkCLI(LinkDir(), h.CLI) }

// CLIOnPath reports whether ~/.local/bin is on a new Terminal's PATH.
func (h *Host) CLIOnPath() bool { return OnPath(LinkDir(), h.LoginPath) }

// StopChild stops a Ducter that runs as the app's child (the agent, if
// any, is left alone).
func (h *Host) StopChild() { h.Supervisor.Stop(8 * time.Second) }
