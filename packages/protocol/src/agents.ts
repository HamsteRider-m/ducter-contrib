// issue #343 (supersedes D749): the person's own local ACP agents, as Settings › Plugins shows
// them. The plugin's manifest declares exactly what it runs and gets; the row here is that
// declaration plus the person's Go (granted names only — values never leave Ducter's key store).
import type { AcpPref, AgentGrant } from "./acp.ts";
import type { PluginName } from "./plugins.ts";

export interface AcpAgentRow {
  id: string;
  /** The plugin's own name, both languages. */
  name: PluginName;
  version: string;
  author: string;
  /** The program the person sees, verbatim, and its arguments. */
  command: string;
  args: string[];
  /** Where a session works: the task's folder, or the plugin's own. */
  cwd: "task" | "plugin";
  /** The only environment variables it may see; the values are in Ducter's key store. */
  env: string[];
  /** Which of those are secrets (said on the sheet; granted the same way). */
  secrets: string[];
  mcp: string[];
  acp: AcpPref;
  /** The person's Go; absent = it is installed but may not run. */
  granted?: AgentGrant;
  /** A manifest that can't be read now, or needs a newer Ducter; said on its row. */
  problem?: "broken" | "needs_newer" | "hash_mismatch";
  detail?: string;
}

/** The agent plugins as they stand now (answered to `agents`). */
export type AgentsServerFrame = { t: "agents"; agents: AcpAgentRow[] };

export type AgentsClientFrame =
  | { t: "agents" }
  // The person's Go: names only, checked against the manifest's own declarations.
  | { t: "agent_consent"; id: string; env: string[]; secrets: string[]; mcp: string[] }
  | { t: "agent_remove"; id: string };