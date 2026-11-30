package update

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// lsregister is LaunchServices' own tool; DUCTER_LSREGISTER stands in for it in tests.
const lsregister = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"

// lsUnregister takes path out of LaunchServices, so it is never offered as
// an app (best effort).
func lsUnregister(path string) {
	ls := os.Getenv("DUCTER_LSREGISTER")
	if ls == "" {
		ls = lsregister
	}
	if fi, err := os.Stat(ls); err == nil && !fi.IsDir() {
		_ = exec.Command(ls, "-u", path).Run()
	}
}

// safeSwap refuses a swap whose paths overlap: the running copy kept onto
// itself or inside itself, the new copy inside the running one, or a
// running copy inside Ducter's updates folder (#324). swapScript checks the
// same before it moves anything.
func safeSwap(target, from, prev, store string) error {
	switch {
	case within(prev, target) || within(target, prev):
		return fmt.Errorf("refused: the running copy (%s) and where it would be kept (%s) are one place", target, prev)
	case within(from, target) || within(target, from):
		return fmt.Errorf("refused: the new copy (%s) and the running one (%s) are one place", from, target)
	case store != "" && within(target, store):
		return fmt.Errorf("refused: the running copy (%s) is inside Ducter's updates folder", target)
	}
	return nil
}

// heal (New, on the installed copy only) mends what older versions left in
// the updates folder (#324): the launchable updates/previous/Ducter.app is
// taken out of LaunchServices and kept in the new form (or dropped), and
// every staging folder that isn't the one ready now is listed for removal,
// with the old previous/ and rollback/ folders. It renames at once and
// returns what to remove, which New removes in the background (gigabytes
// at worst) and logs.
func (u *Updater) heal() []string {
	dir, name := u.cfg.Dir, filepath.Base(u.cfg.App)
	var gone []string
	legacy := filepath.Join(dir, "previous", name)
	if exists(legacy) {
		u.cfg.Unregister(legacy)
		kept := u.previousPath()
		in, err := ReadInfo(legacy)
		if err == nil && in.ID == u.info.ID && Compare(in.Version, u.info.Version) < 0 && !exists(kept) && within(kept, dir) {
			if os.MkdirAll(filepath.Dir(kept), 0o755) == nil && os.Rename(legacy, kept) == nil {
				u.cfg.Logf("ducter: update: kept %s %s as %s, no longer as an app", name, in.Version, kept)
			}
		}
	}
	for _, d := range []string{"previous", "rollback"} { // only older versions wrote these
		if p := filepath.Join(dir, d); exists(p) {
			gone = append(gone, p)
		}
	}
	if p := u.previousPath() + ".old"; exists(p) {
		gone = append(gone, p)
	}
	stagePrefix := "." + name + ".update-"
	staged := ""
	if s := u.saved.Staged; s != nil {
		staged = filepath.Dir(filepath.Clean(s.Path))
	}
	_ = filepath.WalkDir(dir, func(p string, d os.DirEntry, err error) error {
		if err != nil || !d.IsDir() || p == dir {
			return nil
		}
		base := d.Name()
		switch {
		case strings.HasPrefix(base, stagePrefix):
			gone = append(gone, p)
			return filepath.SkipDir
		case p == filepath.Join(dir, "previous") || p == filepath.Join(dir, "rollback"):
			return filepath.SkipDir // removed whole
		case strings.HasSuffix(base, ".noindex") || strings.HasSuffix(base, ".app") || strings.HasSuffix(base, ".kept"):
			return filepath.SkipDir // the kept build: never walked
		}
		return nil
	})
	// Staging folders next to the app other than the one ready now.
	if ents, err := os.ReadDir(filepath.Dir(u.cfg.App)); err == nil {
		for _, e := range ents {
			p := filepath.Join(filepath.Dir(u.cfg.App), e.Name())
			if e.IsDir() && strings.HasPrefix(e.Name(), stagePrefix) && p != staged {
				gone = append(gone, p)
			}
		}
	}
	return gone
}
