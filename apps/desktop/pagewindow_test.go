package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// #395: the page's scheme answers its document only under the policy and
// the sandbox, and nothing for a token it doesn't hold.
func TestServePageHeaders(t *testing.T) {
	pagesMu.Lock()
	pages["ptest"] = []byte("<!doctype html><p>coverage</p>")
	pagesMu.Unlock()
	t.Cleanup(func() {
		pagesMu.Lock()
		delete(pages, "ptest")
		pagesMu.Unlock()
	})
	for _, c := range []struct {
		url    string
		method string
		code   int
	}{
		{"ducter-page://ptest/", http.MethodGet, 200},
		{"ducter-page://ptest/other.html", http.MethodGet, 404},
		{"ducter-page://nope/", http.MethodGet, 404},
		{"ducter-page://ptest/", http.MethodPost, 404},
	} {
		w := httptest.NewRecorder()
		servePage(w, httptest.NewRequest(c.method, c.url, nil))
		if w.Code != c.code {
			t.Errorf("%s %s: %d, want %d", c.method, c.url, w.Code, c.code)
		}
		csp := w.Header().Get("Content-Security-Policy")
		if !strings.Contains(csp, "sandbox allow-scripts") || strings.Contains(csp, "allow-same-origin") || !strings.Contains(csp, "connect-src 'none'") {
			t.Errorf("%s: policy %q", c.url, csp)
		}
		if w.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: no nosniff", c.url)
		}
	}
}
