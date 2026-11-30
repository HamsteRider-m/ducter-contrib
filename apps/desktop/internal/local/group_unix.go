//go:build !windows

package local

import (
	"os/exec"
	"syscall"
)

// ownGroup starts cmd in its own process group, so killGroup stops it and
// everything it started.
func ownGroup(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{Setpgid: true} }

// killGroup signals the process group led by pid (hard: SIGKILL, else SIGTERM).
func killGroup(pid int, hard bool) {
	sig := syscall.SIGTERM
	if hard {
		sig = syscall.SIGKILL
	}
	_ = syscall.Kill(-pid, sig)
}
