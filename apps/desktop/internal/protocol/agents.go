// issue #343 (supersedes D749): a person's own local ACP agents (plugins, kind "agent"). D-PENDING:
// an agent lives on a computer, so every frame is about one device (Your devices › a device). The frames and rows mirror packages/protocol/src/agents.ts
// (JSON is the wire format).
package protocol

import "encoding/json"

// Name is a plugin's own name in both languages (the client shows its own).
type Name struct {
	En string `json:"en"`
	Zh string `json:"zh,omitempty"`
}

// AcpPref is the manifest's `acp` object: which version is asked first, and whether a v1 answer
// may fall back.
type AcpPref struct {
	Prefer   string `json:"prefer"` // "v2" | "v1"
	Fallback bool   `json:"fallback"`
}

// AgentGrant is what the person said yes to: names only, never a value.
type AgentGrant struct {
	Env     []string `json:"env"`
	Secrets []string `json:"secrets"`
	Mcp     []string `json:"mcp"`
	At      string   `json:"at"`
}

// AcpAgentRow is one installed ACP agent's declaration plus the person's Go.
type AcpAgentRow struct {
	ID      string      `json:"id"`
	Name    Name        `json:"name"` // the plugin's own name, both languages
	Version string      `json:"version"`
	Author  string      `json:"author"`
	Command string      `json:"command"`
	Args    []string    `json:"args,omitempty"`
	Cwd     string      `json:"cwd"` // "task" | "plugin"
	Env     []string    `json:"env"`
	Secrets []string    `json:"secrets"`
	Mcp     []string    `json:"mcp,omitempty"`
	Acp     AcpPref     `json:"acp"`
	Granted *AgentGrant `json:"granted,omitempty"`
	Problem string      `json:"problem,omitempty"` // broken | needs_newer | hash_mismatch
	Detail  string      `json:"detail,omitempty"`
	// Made (D769): Ducter wrote this manifest from the Add sheet: "found" | "typed".
	Made string `json:"made,omitempty"`
}

// AcpFoundRow (D769) is one ACP agent Ducter knows, found on the home by its command (never
// run to find it): the file it resolved to and the arguments, and its id when already added.
type AcpFoundRow struct {
	Key     string   `json:"key"`
	Name    Name     `json:"name"`
	Command string   `json:"command"`
	Args    []string `json:"args,omitempty"`
	Added   string   `json:"added,omitempty"`
}

// AcpAgentsFoundFrame answers `agents_find` for one computer (Device; "" = the home). Cant:
// why that computer can't answer now (away | old).
type AcpAgentsFoundFrame struct {
	T      string        `json:"t"` // "agents_found"
	Device string        `json:"device,omitempty"`
	Found  []AcpFoundRow `json:"found"`
	Cant   string        `json:"cant,omitempty"`
}

// AcpAgentAddedFrame answers `agent_add`: the new agent's id (its sheet opens), or why not.
type AcpAgentAddedFrame struct {
	T      string `json:"t"` // "agent_added"
	Device string `json:"device,omitempty"`
	OK     bool   `json:"ok"`
	ID     string `json:"id,omitempty"`
	Error  string `json:"error,omitempty"`
	Detail string `json:"detail,omitempty"`
}

// AgentsFindReq asks the home which known ACP agents are on it (nothing runs to look).
type AgentsFindReq struct {
	T      string `json:"t"` // "agents_find"
	Device string `json:"device,omitempty"`
}

// AgentAddReq adds one ACP agent: Key (found), or Name and Line (a typed command line), or Source
// (a folder or git address, the `ducter plugin add` path). Nothing runs before the sheet's Go.
type AgentAddReq struct {
	T      string `json:"t"` // "agent_add"
	Device string `json:"device,omitempty"`
	Key    string `json:"key,omitempty"`
	Name   string `json:"name,omitempty"`
	Line   string `json:"line,omitempty"`
	Source string `json:"source,omitempty"`
}

// AcpAgentsFrame is the answer to `agents`.
type AcpAgentsFrame struct {
	T      string        `json:"t"` // "agents"
	Device string        `json:"device,omitempty"`
	Agents []AcpAgentRow `json:"agents"`
	Cant   string        `json:"cant,omitempty"`
}

// AgentsReq asks one computer for its ACP agents (its card's ACP tiles).
type AgentsReq struct {
	T      string `json:"t"` // "agents"
	Device string `json:"device,omitempty"`
}

// AgentConsentReq is the person's Go on the agent's sheet: names only, checked against the
// manifest's own declarations.
type AgentConsentReq struct {
	T       string   `json:"t"` // "agent_consent"
	Device  string   `json:"device,omitempty"`
	ID      string   `json:"id"`
	Env     []string `json:"env"`
	Secrets []string `json:"secrets"`
	Mcp     []string `json:"mcp"`
}

// AgentRemoveReq forgets an installed ACP agent.
type AgentRemoveReq struct {
	T      string `json:"t"` // "agent_remove"
	Device string `json:"device,omitempty"`
	ID     string `json:"id"`
}

// AgentOffReq (D-PENDING) is 关掉 / Turn off: the Go withdrawn; the agent stays on that computer.
type AgentOffReq struct {
	T      string `json:"t"` // "agent_off"
	Device string `json:"device,omitempty"`
	ID     string `json:"id"`
}

// decodeAgentsFound reads what the home found (D769).
func decodeAgentsFound(data []byte, f ServerFrame) (ServerFrame, error) {
	var raw AcpAgentsFoundFrame
	if err := json.Unmarshal(data, &raw); err != nil {
		return f, err
	}
	f.AgentsFound = &raw
	return f, nil
}

// decodeAgentAdded reads an add's answer (D769).
func decodeAgentAdded(data []byte, f ServerFrame) (ServerFrame, error) {
	var raw AcpAgentAddedFrame
	if err := json.Unmarshal(data, &raw); err != nil {
		return f, err
	}
	f.AgentAdded = &raw
	return f, nil
}

// decodeAgents reads the agents frame on its own (its rows are their own shape).
func decodeAgents(data []byte, f ServerFrame) (ServerFrame, error) {
	var raw AcpAgentsFrame
	if err := json.Unmarshal(data, &raw); err != nil {
		return f, err
	}
	f.Agents = &raw
	return f, nil
}
