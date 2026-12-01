// issue #343 (supersedes D749): a person's own local ACP agents (plugins, kind "agent"), as
// Settings › 插件 / Plugins shows them. The frames and rows mirror packages/protocol/src/agents.ts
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
}

// AcpAgentsFrame is the answer to `agents`.
type AcpAgentsFrame struct {
	T      string        `json:"t"` // "agents"
	Agents []AcpAgentRow `json:"agents"`
}

// AgentsReq asks for the installed ACP agents (the Plugins pane's shelf).
type AgentsReq struct {
	T string `json:"t"` // "agents"
}

// AgentConsentReq is the person's Go on the agent's sheet: names only, checked against the
// manifest's own declarations.
type AgentConsentReq struct {
	T       string   `json:"t"` // "agent_consent"
	ID      string   `json:"id"`
	Env     []string `json:"env"`
	Secrets []string `json:"secrets"`
	Mcp     []string `json:"mcp"`
}

// AgentRemoveReq forgets an installed ACP agent.
type AgentRemoveReq struct {
	T  string `json:"t"` // "agent_remove"
	ID string `json:"id"`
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
