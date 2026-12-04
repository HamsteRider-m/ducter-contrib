package protocol

import (
	"encoding/json"
	"strings"
)

// D-PENDING: picks, the places worth the person's own visit a task found
// (packages/protocol/src/picks.ts). Under the partner's words about the
// report; the message's Text ends with their plain form for chat apps.
type PicksView struct {
	TaskID string `json:"taskId"`
	Items  []Pick `json:"items"`
	Plain  string `json:"plain"`
}

// Pick is one place: a link, what is asked there, why it fits, its heat and
// age, and a draft the person may copy (never sent).
type Pick struct {
	URL     string `json:"url"`
	Place   string `json:"place"`
	Asked   string `json:"asked"`
	Why     string `json:"why"`
	Fit     int    `json:"fit"`
	Points  *int   `json:"points,omitempty"`
	Replies *int   `json:"replies,omitempty"`
	At      string `json:"at,omitempty"`
	Draft   string `json:"draft,omitempty"`
}

// PlaceNames are the known places' proper names (the same in every language).
var PlaceNames = map[string]string{"hn": "Hacker News", "x": "X", "reddit": "Reddit", "github": "GitHub"}

// PlaceName is a place's name: a known one's, else the host itself.
func PlaceName(place string) string {
	if n, ok := PlaceNames[place]; ok {
		return n
	}
	return place
}

// WithoutPicksPlain is a message's words without the plain form of its picks
// (the client draws them), as the TS withoutPicksPlain.
func WithoutPicksPlain(text string, p *PicksView) string {
	if p == nil || p.Plain == "" {
		return text
	}
	at := strings.LastIndex(text, p.Plain)
	if at < 0 {
		return text
	}
	return strings.TrimRight(text[:at]+text[at+len(p.Plain):], " \t\r\n")
}

// D-PENDING: Settings › Plugins › Sites, public places Ducter reads.

// SourcePluginRow is one public site on the Sites shelf.
type SourcePluginRow struct {
	ID        string    `json:"id"`
	Name      ThemeName `json:"name"`
	Host      string    `json:"host"`
	Installed bool      `json:"installed"`
	BuiltIn   bool      `json:"builtIn"`
}

// SourcePluginsFrame is what a source_plugins or source_plugin_answer frame carried.
type SourcePluginsFrame struct {
	Rows []SourcePluginRow `json:"rows"`
	// source_plugin_answer
	ID    string `json:"id,omitempty"`
	Op    string `json:"op,omitempty"`
	OK    bool   `json:"ok"`
	Error string `json:"error,omitempty"`
}

// SourcePluginsReq asks for the Sites shelf; SourcePluginReq installs or removes one.
type SourcePluginsReq struct {
	T string `json:"t"` // "source_plugins"
}

type SourcePluginReq struct {
	T  string `json:"t"` // "source_plugin_install" | "source_plugin_remove"
	ID string `json:"id"`
}

func decodeSourcePlugins(data []byte, f ServerFrame) (ServerFrame, error) {
	var raw SourcePluginsFrame
	if err := json.Unmarshal(data, &raw); err != nil {
		return f, err
	}
	f.SourcePlugins = &raw
	return f, nil
}
