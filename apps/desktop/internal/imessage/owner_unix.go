//go:build !windows

package imessage

import (
	"os"
	"syscall"
)

// ownedByMe: the file's owner is the user running this app (a console
// owned by someone else means another person is at the Mac).
func ownedByMe(fi os.FileInfo) bool {
	st, ok := fi.Sys().(*syscall.Stat_t)
	if !ok {
		return true
	}
	return int(st.Uid) == os.Getuid()
}
