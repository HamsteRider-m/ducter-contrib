//go:build windows

package update

import "os/exec"

// The Mac app updater doesn't run on Windows; these keep the desktop
// client compiling there (the swap is a macOS sh script).

func pidAlive(int) bool           { return false }
func detach(*exec.Cmd)            {}
func writable(string) bool        { return false }
func sameVolume(_, _ string) bool { return false }
