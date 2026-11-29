package protocol

import (
	"net/url"
	"regexp"
	"strings"
)

// D356: a link in a task's or the partner's words to a file on the home or
// a worker. The same rules as fileLinkPath in packages/protocol/src/media.ts,
// so a link names the same path on every client (#283: a Windows worker's
// file:///C:/… links — and bare C:/…, C:\…, ~\… paths — are file links on the
// macOS client too, never pages).

// FileOpenReq asks the home for the file a link names; the answer is a
// file_open frame with the same ID (File, or WbError and Message).
type FileOpenReq struct {
	T      string `json:"t"` // "file_open"
	ID     string `json:"id"`
	Path   string `json:"path"`
	TaskID string `json:"taskId,omitempty"`
}

var fileScheme = regexp.MustCompile(`(?i)^file:(//(localhost)?)?`)

// driveSlash is the URL's own leading slash before a Windows drive in a
// file: link (file:///C:/x): the drive letter makes the slash the URL's,
// not the path's, so it is dropped exactly as fileLinkPath does.
var driveSlash = regexp.MustCompile(`^/[A-Za-z]:[\\/]`)

// winAbs mirrors isAbs(s, "win32") as fileLinkPath consults it: a Windows
// drive path (C:/…, C:\…) or a UNC share (\\…) is absolute on Windows.
func winAbs(s string) bool {
	if len(s) >= 2 && s[0] == '\\' && s[1] == '\\' {
		return true
	}
	return len(s) >= 3 && isDriveLetter(s[0]) && s[1] == ':' && (s[2] == '/' || s[2] == '\\')
}

func isDriveLetter(c byte) bool {
	return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z'
}

// FileLinkPath is the path a link names when it points at a file rather
// than a page: /abs/path, file:///abs/path, ~/path, ~\path or a Windows
// drive path (escapes decoded, a #fragment or ?query dropped); "" for a web
// address, mail, #a-heading or a relative name.
func FileLinkPath(href string) string {
	s := strings.TrimSpace(href)
	if s == "" || len(s) > 4096 {
		return ""
	}
	if strings.HasPrefix(strings.ToLower(s), "file:") {
		s = fileScheme.ReplaceAllString(s, "")
		// file:///C:/x is a Windows drive with the URL's own leading slash.
		if driveSlash.MatchString(s) {
			s = s[1:]
		}
		if !strings.HasPrefix(s, "/") && !winAbs(s) {
			return ""
		}
	} else if !strings.HasPrefix(s, "/") && !strings.HasPrefix(s, "~/") && !strings.HasPrefix(s, "~\\") && !winAbs(s) {
		return ""
	}
	if strings.HasPrefix(s, "//") {
		return ""
	}
	if i := strings.IndexAny(s, "?#"); i >= 0 {
		s = s[:i]
	}
	if d, err := url.PathUnescape(s); err == nil {
		s = d
	}
	if strings.ContainsRune(s, 0) || s == "/" || s == "~/" || s == "~\\" {
		return ""
	}
	return s
}

// FileLinkName is the name a linked file goes by before the home answers
// (its last segment on either separator, as fileLinkName in media.ts).
func FileLinkName(path string) string {
	p := strings.TrimRight(path, "/\\")
	if i := strings.LastIndexAny(p, `/\`); i >= 0 && i < len(p)-1 {
		return p[i+1:]
	}
	if p == "" {
		return path
	}
	return p
}
