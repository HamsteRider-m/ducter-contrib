package protocol

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

// #395: the Mac's page policy is the shared one, its sandbox never the
// page's own origin, and a page's link goes only to the web or mail.
func TestPageCSPIsTheShared(t *testing.T) {
	src, err := os.ReadFile("../../../../packages/protocol/src/page-view.ts")
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`(?s)export const PAGE_CSP = \[(.*?)\]\.join\("; "\);`).FindSubmatch(src)
	if m == nil {
		t.Fatal("PAGE_CSP not found in page-view.ts")
	}
	var parts []string
	for _, q := range regexp.MustCompile(`"([^"]*)"`).FindAllSubmatch(m[1], -1) {
		parts = append(parts, string(q[1]))
	}
	if want := strings.Join(parts, "; "); PageCSP != want {
		t.Fatalf("PageCSP = %q\nPAGE_CSP = %q", PageCSP, want)
	}
	for _, no := range []string{"allow-same-origin", "allow-top-navigation", "allow-forms", "allow-downloads", "allow-popups-to-escape-sandbox", "allow-modals"} {
		if strings.Contains(PageSandbox, no) {
			t.Fatalf("PageSandbox has %s", no)
		}
	}
	if !strings.Contains(PageCSP, "connect-src 'none'") || !strings.HasPrefix(PageCSP, "default-src 'none'") {
		t.Fatal("the page may reach out")
	}
}

func TestPageOutside(t *testing.T) {
	for in, want := range map[string]string{
		"https://github.com/wey-gu/ducter/issues/395": "https://github.com/wey-gu/ducter/issues/395",
		"mailto:team@example.org":                     "mailto:team@example.org",
		"http://example.org/a?b=1#c":                  "http://example.org/a?b=1#c",
		"javascript:alert(1)":                         "",
		"file:///etc/passwd":                          "",
		"ducter://app/a1":                             "",
		"ducter-page://p1/":                           "",
		"https://u:p@example.org/":                    "",
		"https:///nohost":                             "",
		"":                                            "",
		"https://x.org/" + strings.Repeat("a", 2100):  "",
	} {
		if got := PageOutside(in); got != want {
			t.Errorf("PageOutside(%.40q) = %q, want %q", in, got, want)
		}
	}
}

func TestPageReachesOut(t *testing.T) {
	for in, want := range map[string]bool{
		`<style>body{}</style><script>var a=1</script><img src="data:image/png;base64,AA">`: false,
		`<link rel="canonical" href="https://example.org/r">`:                               false,
		`<a href="https://example.org">read more</a>`:                                       false,
		`<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>`:                     true,
		`<link href="base.css" rel="stylesheet">`:                                           true,
		`<img src="//example.org/a.png">`:                                                   true,
		`<style>@import url("x.css");</style>`:                                              true,
	} {
		if got := PageReachesOut(in); got != want {
			t.Errorf("PageReachesOut(%q) = %v, want %v", in, got, want)
		}
	}
}
