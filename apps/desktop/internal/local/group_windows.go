//go:build windows

package local

import (
	"os/exec"
	"strconv"
	"syscall"
)

// ownGroup: the job in its own process group (no Ctrl+C from the app's console).
func ownGroup() *syscall.SysProcAttr {
	return &syscall.SysProcAttr{CreationFlags: syscall.CREATE_NEW_PROCESS_GROUP}
}

// stopGroup ends the job and everything it started: taskkill /T walks the
// tree; /F when hard (a console program ignores the polite close).
func stopGroup(pid int, hard bool) {
	args := []string{"/T", "/PID", strconv.Itoa(pid)}
	if hard {
		args = append([]string{"/F"}, args...)
	}
	_ = exec.Command("taskkill", args...).Run()
}
