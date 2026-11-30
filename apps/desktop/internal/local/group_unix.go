//go:build !windows

package local

import "syscall"

// ownGroup: the job in its own process group, so a cancel stops
// `curl | bash` and everything under it.
func ownGroup() *syscall.SysProcAttr { return &syscall.SysProcAttr{Setpgid: true} }

// stopGroup signals the job's whole process group: SIGTERM, or SIGKILL when hard.
func stopGroup(pid int, hard bool) {
	sig := syscall.SIGTERM
	if hard {
		sig = syscall.SIGKILL
	}
	_ = syscall.Kill(-pid, sig)
}
