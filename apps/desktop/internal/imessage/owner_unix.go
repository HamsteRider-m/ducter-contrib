//go:build !windows

package imessage

import (
	"os"
	"syscall"
)

// fileOwner is the uid that owns fi (ok false: can't tell).
func fileOwner(fi os.FileInfo) (int, bool) {
	st, ok := fi.Sys().(*syscall.Stat_t)
	if !ok {
		return 0, false
	}
	return int(st.Uid), true
}
