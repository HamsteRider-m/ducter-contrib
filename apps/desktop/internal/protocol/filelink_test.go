package protocol

import "testing"

// D356, #283: FileLinkPath is the same function as fileLinkPath in
// packages/protocol/src/media.ts, so a link names the same path on every
// client. This table mirrors the TypeScript cases one for one — the TS side
// is pinned in apps/web/test/file-link.test.ts and the issue's quoted
// behavior — including a Windows worker's link shapes: file:///C:/… (the
// URL's own leading slash dropped), bare C:/… and C:\…, ~\… and \\… UNC.

func TestFileLinkPath(t *testing.T) {
	for _, c := range []struct{ in, want string }{
		// POSIX paths, as the web's TS cases
		{"/root/.ducter/scratch/swj3zc4w/review-10419-restart-round59.md", "/root/.ducter/scratch/swj3zc4w/review-10419-restart-round59.md"},
		{"file:///root/.ducter/scratch/swj3zc4w/review-10419-restart-round59.md", "/root/.ducter/scratch/swj3zc4w/review-10419-restart-round59.md"},
		{"file:///tmp/a%20b.md#L3", "/tmp/a b.md"},
		{"file://localhost/tmp/x.md", "/tmp/x.md"},
		{"file:///tmp/a%2Fb.md", "/tmp/a/b.md"},
		{"/tmp/a%zz.md", "/tmp/a%zz.md"}, // a bad escape stays raw, as decodeURIComponent's catch
		{"file:///tmp/a%00b.md", ""},     // a decoded NUL is never a path
		{"~/notes/x.md", "~/notes/x.md"},
		// A Windows worker's links (#283); all are file links on the Mac too
		{"C:\\Users\\u\\report.md", "C:\\Users\\u\\report.md"},
		{"C:/Users/u/report.md", "C:/Users/u/report.md"},
		{"c:\\users\\u\\REPORT.md", "c:\\users\\u\\REPORT.md"},
		{"C:/", "C:/"},
		{"C:\\", "C:\\"},
		{"C:", ""}, // a drive letter alone is not a path
		{"~\\notes\\x.md", "~\\notes\\x.md"},
		{"file:///C:/Users/u/x.md", "C:/Users/u/x.md"}, // the URL's own leading slash
		{"file:///C:/Users/u/my%20report.md", "C:/Users/u/my report.md"},
		{"file://C:/Users/u/x.md", "C:/Users/u/x.md"},
		{"file:C:/Users/u/x.md", "C:/Users/u/x.md"},
		{"file://localhost/C:/Users/u/x.md", "C:/Users/u/x.md"},
		{"\\\\server\\share\\a.md", "\\\\server\\share\\a.md"}, // a UNC share is absolute on Windows
		{"file://\\\\server\\share\\a.md", "\\\\server\\share\\a.md"},
		{"file:////server/share/x.md", ""}, // four slashes: a protocol-relative address
		{"//cdn.example.com/x.js", ""},
		// Not a file link
		{"https://example.com/a.md", ""},
		{"mailto:a@b.c", ""},
		{"#install", ""},
		{"review.md", ""},
		{"/", ""},
		{"~/", ""},
		{"~\\", ""},
		{"", ""},
	} {
		if got := FileLinkPath(c.in); got != c.want {
			t.Errorf("FileLinkPath(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}

// FileLinkName mirrors fileLinkName in media.ts: the last segment on either
// separator, trailing separators trimmed first, the path itself when nothing
// is left.
func TestFileLinkName(t *testing.T) {
	for _, c := range []struct{ in, want string }{
		{"C:\\Users\\u\\report.md", "report.md"},
		{"C:/Users/u/report.md", "report.md"},
		{"C:\\Users\\u\\", "u"},
		{"/root/.ducter/scratch/swj3zc4w/review-10419-restart-round59.md", "review-10419-restart-round59.md"},
		{"~/notes/x.md", "x.md"},
		{"report.md", "report.md"},
		{"a/b/", "b"},
		{"C:\\", "C:"},
		{"/", "/"},
		{"\\", "\\"},
		{"", ""},
	} {
		if got := FileLinkName(c.in); got != c.want {
			t.Errorf("FileLinkName(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}
