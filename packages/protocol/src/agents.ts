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
  /** D-PENDING: Ducter wrote this manifest from the Add sheet: for an agent found on this computer,
   *  or from a command line the person typed (its row says so instead of a version and author). */
  made?: "found" | "typed";
}

/** D-PENDING: one ACP agent Ducter knows, found on the home by its command (never run to find it). */
export interface AcpFoundRow {
  /** The registry key (core/src/plugins/acp-known.ts). */
  key: string;
  name: PluginName;
  /** The file its command resolved to, shown verbatim; what the manifest will run. */
  command: string;
  args: string[];
  /** Already added: that plugin's id (its row says so; no second copy). */
  added?: string;
}

/** The agent plugins as they stand now (answered to `agents`); what was found on the home (answered
 *  to `agents_find`); and an Add's answer (`agent_add`), whose id the client opens the sheet for. */
export type AgentsServerFrame =
  | { t: "agents"; agents: AcpAgentRow[] }
  | { t: "agents_found"; found: AcpFoundRow[] }
  | { t: "agent_added"; ok: boolean; id?: string; error?: string; detail?: string };

export type AgentsClientFrame =
  | { t: "agents" }
  // D-PENDING: Plugins › Add an ACP agent. Find only resolves commands on the home; Add writes a
  // manifest (found: by its key; typed: a name and a command line) or installs a folder or a git
  // address (the `ducter plugin add` path). Nothing runs before the sheet's Go.
  | { t: "agents_find" }
  //   one of: key (found), name + line (typed), source (a folder or git address)
  | { t: "agent_add"; key?: string; name?: string; line?: string; source?: string }
  // The person's Go: names only, checked against the manifest's own declarations.
  | { t: "agent_consent"; id: string; env: string[]; secrets: string[]; mcp: string[] }
  | { t: "agent_remove"; id: string };