//go:build windows

package update

import (
	"errors"
	"path/filepath"
	"strings"
	"syscall"
)

// pidAlive: a process with that id runs (access denied: it does, as another user).
func pidAlive(pid int) bool {
	const queryLimited = 0x1000 // PROCESS_QUERY_LIMITED_INFORMATION
	h, err := syscall.OpenProcess(queryLimited, false, uint32(pid))
	if err != nil {
		return errors.Is(err, syscall.ERROR_ACCESS_DENIED)
	}
	defer syscall.CloseHandle(h)
	var code uint32
	if syscall.GetExitCodeProcess(h, &code) != nil {
		return false
	}
	return code == 259 // STILL_ACTIVE
}

// writable: the bundle swap is a /bin/sh script for a Mac .app; a Windows
// app has no swap yet (research/256), so an update there stays ready and is
// never half-done.
func writable(string) bool { return false }

func sameVolume(a, b string) bool {
	va, vb := filepath.VolumeName(a), filepath.VolumeName(b)
	return va != "" && strings.EqualFold(va, vb)
}

// detached: its own process group, so a console Ctrl+C to the app doesn't reach it.
func detached() *syscall.SysProcAttr {
	return &syscall.SysProcAttr{CreationFlags: syscall.CREATE_NEW_PROCESS_GROUP}
}
