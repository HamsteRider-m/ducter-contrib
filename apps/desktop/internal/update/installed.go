package update

import (
	"os"
	"path/filepath"
	"strings"
)

// Where a running Ducter.app is, for what it may do on this Mac (issue #324).
type Where int

const (
	// Installed: the one copy that is Ducter on this Mac. Only it writes the
	// LaunchAgent, links the CLI, stages updates and swaps.
	Installed Where = iota
	// Mounted: still on its disk image, or a read-only copy macOS made (App
	// Translocation). It runs Ducter as its child and offers the download.
	Mounted
	// Copy: an old or second copy (a build Ducter kept, a staging folder,
	// the Trash, another folder while the installed one is in
	// Applications). It changes nothing and points at the installed one.
	Copy
)

// AppDirs are where an installed Ducter.app lives: /Applications and
// ~/Applications.
func AppDirs() []string {
	dirs := []string{"/Applications"}
	if h, err := os.UserHomeDir(); err == nil {
		dirs = append(dirs, filepath.Join(h, "Applications"))
	}
	return dirs
}

// defaultAppDirs is AppDirs unless a test makes it hermetic.
var defaultAppDirs = AppDirs

// Locate says where app is. appDirs are the folders an installed copy lives
// in (AppDirs); stores are Ducter's own folders (the updates folder) that
// never hold the installed copy. why says it for the log; home is the
// installed copy when app is another one and the installed one was found.
func Locate(app string, appDirs []string, stores ...string) (where Where, why, home string) {
	app = filepath.Clean(app)
	if strings.HasPrefix(app, "/Volumes/") || strings.Contains(app, "/AppTranslocation/") {
		return Mounted, "runs from " + app, ""
	}
	id := ""
	if in, err := ReadInfo(app); err == nil {
		id = in.ID
	}
	for _, d := range appDirs {
		cand := filepath.Join(d, filepath.Base(app))
		if cand == app {
			return Installed, "", ""
		}
		if home == "" && id != "" {
			if in, err := ReadInfo(cand); err == nil && in.ID == id {
				home = cand
			}
		}
	}
	for _, s := range stores {
		if s != "" && within(app, s) {
			return Copy, app + " is inside Ducter's updates folder", home
		}
	}
	switch {
	case strings.Contains(app, "/Library/Application Support/"):
		return Copy, app + " is inside an Application Support folder", home
	case strings.Contains(app, "/.Trash/"):
		return Copy, app + " is in the Trash", home
	case strings.HasPrefix(filepath.Base(filepath.Dir(app)), "."):
		return Copy, app + " is in a hidden folder (an update being put in)", home
	case home != "":
		return Copy, "the installed copy is " + home, home
	}
	return Installed, "", ""
}

// within reports whether p is dir or inside it.
func within(p, dir string) bool {
	p, dir = filepath.Clean(p), filepath.Clean(dir)
	return p == dir || strings.HasPrefix(p, dir+string(filepath.Separator))
}
