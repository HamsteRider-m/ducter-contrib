//go:build windows

package local

import (
	"os"
	"os/exec"
)

// ownGroup: no process groups to set up on Windows.
func ownGroup(*exec.Cmd) {}

// killGroup stops the process itself (its children are not reached).
func killGroup(pid int, _ bool) {
	if p, err := os.FindProcess(pid); err == nil {
		_ = p.Kill()
	}
}
