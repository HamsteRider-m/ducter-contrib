package protocol

import (
	"net/url"
	"regexp"
	"strings"
)

// #395: an HTML file read as the page it is (packages/protocol/src/page-view.ts).

// FilePage is an HTML file, read as its page in a sandbox.
const FilePage = "page"

// PageCSP is the policy a page runs under on every client (PAGE_CSP):
// its own inline scripts and styles, pictures, fonts and sounds inside
// the file; nothing fetched, no form sent, no frame, worker or plug-in.
const PageCSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; manifest-src 'none'"

// PageSandbox is the sandbox the page's document is in on the Mac, as a
// header: scripts, and popups only so that a link meant for a new window
// reaches the window-open handler, which opens it in the browser and
// never as a window here. Never allow-same-origin.
const PageSandbox = "allow-scripts allow-popups"

// PageOutside is the address a link a person clicked in a page goes to,
// outside Ducter: http, https or mailto, no credentials in it, at most
// 2048 bytes; "" for anything else.
func PageOutside(raw string) string {
	if len(raw) == 0 || len(raw) > 2048 {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || u.User != nil {
		return ""
	}
	switch strings.ToLower(u.Scheme) {
	case "http", "https":
		if u.Host == "" {
			return ""
		}
	case "mailto":
	default:
		return ""
	}
	return u.String()
}

var (
	pageRef    = regexp.MustCompile(`(?i)<(script|img|link|iframe|video|audio|source|embed)\b[^>]*?\s(?:src|href)\s*=\s*["']?\s*([^"'\s>]+)`)
	pageRel    = regexp.MustCompile(`(?i)\brel\s*=\s*["']?[^"'>]*\b(stylesheet|preload|modulepreload)\b`)
	pageInline = regexp.MustCompile(`(?i)^(data:|blob:|#|javascript:|about:)`)
	pageCSSURL = regexp.MustCompile(`(?i)@import\s|url\(\s*["']?(https?:)?//`)
)

// PageReachesOut reports whether a page loads parts of itself from
// elsewhere (a CDN's script, a picture on the web, a file beside it):
// those don't load here, and the viewer says so (pageReachesOut).
func PageReachesOut(html string) bool {
	s := html
	if len(s) > FileViewBytes {
		s = s[:FileViewBytes]
	}
	for _, m := range pageRef.FindAllStringSubmatchIndex(s, -1) {
		tag := strings.ToLower(s[m[2]:m[3]])
		v := s[m[4]:m[5]]
		if tag == "link" {
			end := strings.IndexByte(s[m[0]:], '>')
			whole := s[m[0]:]
			if end >= 0 {
				whole = s[m[0] : m[0]+end+1]
			}
			if !pageRel.MatchString(whole) {
				continue
			}
		}
		if pageInline.MatchString(v) {
			continue
		}
		return true
	}
	return pageCSSURL.MatchString(s)
}
