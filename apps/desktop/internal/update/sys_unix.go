//go:build !windows

package update

import (
	"errors"
	"os/exec"
	"syscall"
)

// pidAlive: a process with that id runs (EPERM: it does, as another user).
func pidAlive(pid int) bool {
	err := syscall.Kill(pid, 0)
	return err == nil || errors.Is(err, syscall.EPERM)
}

// detach puts the swap in its own process group, so it outlives the app.
func detach(cmd *exec.Cmd) { cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true} }

// writable reports whether the person may rename the bundle away: moving a
// folder to another parent needs write access to the folder itself.
func writable(app string) bool { return syscall.Access(app, 2 /* W_OK */) == nil }

func sameVolume(a, b string) bool {
	var sa, sb syscall.Stat_t
	if syscall.Stat(a, &sa) != nil || syscall.Stat(b, &sb) != nil {
		return false
	}
	return sa.Dev == sb.Dev
}
