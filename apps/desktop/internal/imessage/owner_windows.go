//go:build windows

package imessage

import "os"

// fileOwner can't tell on Windows (iMessage is a Mac thing).
func fileOwner(os.FileInfo) (int, bool) { return 0, false }
