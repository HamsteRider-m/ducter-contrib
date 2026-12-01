// Ducter's own ACP (Agent Client Protocol) client: the wire is JSON-RPC 2.0 over the agent's
// stdio (packages/runner/src/acp.ts). This file holds the negotiated shapes both sides read.
//
// V2 is pinned to ONE preview of the spec: the `2.0` protocol in the schema shipped with
// @agentclientprotocol/sdk 1.9.0 (the schema's `protocol/v2/schema.unstable.json`), which is the
// surface this build was written and tested against. The wire version number stays the integer 2;
// the pin is recorded in the decision (D763 onward) and the task card.
//
//   initialize: the client offers `protocolVersion` (2 or 1); the agent answers the version it
//     supports, or its latest. A v2 answer is taken as V2; a v1 answer while the manifest allows
//     fallback restarts initialize on V1; a version the client did not offer with fallback off
//     refuses the session.
//   session/new → session/prompt → streamed `session/update` notifications → v2 `state_update`
//     idle (v1: the prompt response's stopReason) ends the turn.
//   session/cancel stops the running turn; `session/request_permission` is a protocol event the
//     runner holds for Ducter's Go/Hold — never answered by code.
//   resume: v2 `session/resume` with replay only when the agent's capabilities advertise it; v1
//     `session/load` only when `loadSession` is advertised.
import type { PluginName } from "./plugins.ts";

/** The wire version integers the client offers and accepts. */
export const ACP_V1_VERSION = 1;
export const ACP_V2_VERSION = 2;
/**
 * The one v2 preview this build implements (D763): the `2.0` schema shipped with
 * @agentclientprotocol/sdk 1.9.0 (2026-11). A newer spec release is a deliberate upgrade, never
 * assumed.
 */
export const ACP_V2_SPEC = "agentclientprotocol 2.0 (Preview) — the schema of @agentclientprotocol/sdk 1.9.0";
export type AcpVersion = typeof ACP_V1_VERSION | typeof ACP_V2_VERSION;

/** The manifest's `acp` object: which version the agent is asked for first, and whether a v1
 *  answer may fall back. An unconfigured command never runs; an unanswered initialize never does. */
export interface AcpPref {
  prefer: "v2" | "v1";
  fallback: boolean;
}

/** An installed ACP agent's launch shape, as the manifest declared it and the person consented. */
export interface AcpAgentManifest {
  /** The command to start; an absolute path or a name found on a limited PATH. Never empty. */
  command: string;
  args?: string[];
  /** Where a session works: `task` (the task's folder) or `plugin` (the plugin's own folder). */
  cwd: "task" | "plugin";
  /** The only environment variables the agent may see; nothing is inherited from the host. */
  env: string[];
  /** Names of granted secrets (values stay in Ducter's key store, <dataDir>/keys.env). */
  secrets: string[];
  /** MCP servers by the names Ducter offers; transport must be advertised by the agent. */
  mcp: string[];
  acp: AcpPref;
}

/**
 * What was observed about one ACP session, never assumed from the version name: recorded at
 * initialize and session open, and what the task card's degraded line is built from.
 */
export interface AcpCapabilities {
  /** The negotiated wire version. */
  version: AcpVersion;
  /** The v2 spec this build pinned V2 to (ACP_V2_SPEC); only on a V2 negotiation. */
  spec?: string;
  /** The agent streams agent_message_chunk / agent_thought_chunk and tool updates. */
  streaming: boolean;
  /** Tool calls were reported (tool_call_update / tool_call). */
  tools: boolean;
  /** The agent advertises history replay: v2 session/resume, v1 loadSession. */
  resume: boolean;
  /** A session/request_permission arrived and was held for the person. */
  permission: boolean;
  /** Permission option kinds observed (v2 `kind` / v1 `kind`: edit, multi_edit, bash, save, web, mcp_input, …). */
  permissionModes: string[];
  /** MCP transports the agent advertised accepting (stdio, http, sse, acp). */
  mcp: string[];
  /** Picture input was advertised (promptCapabilities.image / v2 prompt.image). */
  images: boolean;
  /** True only when the negotiated version and capabilities really allow mid-turn steering.
   *  Phase 1 sends no prompt while a turn runs, so this is always false; the task card says so. */
  steer: false;
  /**
   * The stable keys the task card's degraded line is built from (clients translate them):
   *  "steer" — cannot take words mid-turn; "resume" — no replay; "tools" — no tool events;
   *  "streaming" — no streamed output; "permission" — no permission requests;
   *  "images" — cannot see pictures; "mcp" — no MCP servers were accepted.
   */
  degraded: string[];
}

/** What the person granted at install: only names; the values stay in Ducter's own key store. */
export interface AgentGrant {
  env: string[];
  secrets: string[];
  mcp: string[];
  at: string;
}

/** The installed record an ACP agent keeps: the manifest's launch shape plus its names. */
export interface AcpInstalled extends AcpAgentManifest {
  name: PluginName;
}

/** One of the agent's permission options, verbatim (never logged, never auto-chosen). */
export interface AcpPermissionOption {
  id: string;
  name: string;
  kind: string;
}

/** A held permission request waiting for Ducter's Go/Hold. */
export interface AcpPermission {
  title: string;
  description?: string;
  options: AcpPermissionOption[];
}