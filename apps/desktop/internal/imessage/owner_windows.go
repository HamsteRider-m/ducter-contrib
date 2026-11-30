//go:build windows

package imessage

import "os"

// ownedByMe: there is no Messages on Windows and no /dev/console to read;
// can't tell, so don't warn (research/256).
func ownedByMe(os.FileInfo) bool { return true }
