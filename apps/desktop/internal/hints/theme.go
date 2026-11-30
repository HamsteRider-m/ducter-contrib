package hints

import (
	"strings"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// LastTheme is the installed look this Mac last wore (D673): its id and both papers' colours, as
// the home's themes frame carried them. D262: a launch's first frame is the settled one, so the
// window starts in it instead of drawing Pebble until the home answers and then fading (#302).
// The home's frame stays the truth: a different one overwrites this, Back to Pebble clears it.
type LastTheme struct {
	ID    string                   `json:"id"`
	Light protocol.ThemeModeTokens `json:"light"`
	Dark  protocol.ThemeModeTokens `json:"dark"`
}

// LastTheme is the look last worn here, or nil (none yet, Pebble, or a cache whose tokens are
// not the whole set the home sent: a corrupted desktop.json never reaches a frame).
func (l *Local) LastTheme() *LastTheme {
	if l == nil || l.st.Theme == nil || l.st.Theme.ID == "" || l.st.Theme.ID == "pebble" {
		return nil
	}
	if !l.st.Theme.valid() {
		return nil
	}
	return l.st.Theme
}

// SetLastTheme remembers the look worn now; nil (or Pebble) forgets it. Written only on a change.
// It reports whether the cache changed, so followAppearance knows a themes frame carried new
// tokens even when the look's id stayed the same.
func (l *Local) SetLastTheme(t *LastTheme) bool {
	if l == nil {
		return false
	}
	if t != nil && (t.ID == "" || t.ID == "pebble") {
		t = nil
	}
	if t == nil && l.st.Theme == nil {
		return false
	}
	if t != nil && l.st.Theme != nil && *t == *l.st.Theme {
		return false
	}
	if t != nil {
		c := *t
		t = &c
	}
	l.st.Theme = t
	l.save()
	return true
}

// WindowBackground is the window's ground before its first frame paints, as macOS's
// light-dark(): the last worn look's two papers, each falling back to light or dark (Pebble's).
func (l *Local) WindowBackground(light, dark string) string {
	if t := l.LastTheme(); t != nil {
		if isHex(t.Light.Bg) {
			light = t.Light.Bg
		}
		if isHex(t.Dark.Bg) {
			dark = t.Dark.Bg
		}
	}
	return "light-dark(" + light + ", " + dark + ")"
}

// isHex is a #RGB, #RRGGBB or #RRGGBBAA colour (anything else would break the CSS-like value).
func isHex(s string) bool {
	if !strings.HasPrefix(s, "#") {
		return false
	}
	switch len(s) {
	case 4, 7, 9:
	default:
		return false
	}
	for _, r := range s[1:] {
		if !(r >= '0' && r <= '9' || r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F') {
			return false
		}
	}
	return true
}

// valid is the cache's own gate: both papers keep their ground, and every token the home filled
// is a plain hex colour (empty tokens are allowed, as OverlayTheme falls back for them).
func (t *LastTheme) valid() bool {
	return validMode(t.Light) && validMode(t.Dark)
}

func validMode(m protocol.ThemeModeTokens) bool {
	if !isHex(m.Bg) {
		return false
	}
	for _, c := range []string{
		m.Bg, m.Surface, m.SurfaceRaised, m.Ink, m.InkMuted, m.Accent, m.OnAccent, m.Line,
		m.UserBubble, m.OnUserBubble, m.PartnerBubble, m.OnPartnerBubble,
	} {
		if c != "" && !isHex(c) {
			return false
		}
	}
	for _, s := range []protocol.ThemeStateColors{m.Decide, m.Progress, m.Wait, m.Ok, m.Fail} {
		for _, c := range []string{s.Dot, s.Surface, s.Ink} {
			if c != "" && !isHex(c) {
				return false
			}
		}
	}
	return true
}
