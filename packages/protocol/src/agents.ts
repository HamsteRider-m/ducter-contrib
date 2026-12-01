// issue #343 (supersedes D749): the person's own local ACP agents. D-PENDING: an agent lives on a
// computer, so each frame is about one device (Your devices › a device's agents), never Plugins. The plugin's manifest declares exactly what it runs and gets; the row here is that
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
  /** D769: Ducter wrote this manifest from the Add sheet: for an agent found on this computer,
   *  or from a command line the person typed (its row says so instead of a version and author). */
  made?: "found" | "typed";
}

/** D769: one ACP agent Ducter knows, found on the home by its command (never run to find it). */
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

/** The agent plugins on one computer as they stand now (answered to `agents`); what was found on it
 *  (answered to `agents_find`); and an Add's answer (`agent_add`), whose id the client selects the
 *  new tile for. D-PENDING: every answer names its computer (`device`, as the client asked; absent
 *  = the home), and a computer that can't answer now says why (`cant`). */
export type AgentsServerFrame =
  | { t: "agents"; device?: string; agents: AcpAgentRow[]; cant?: AcpDeviceCant }
  | { t: "agents_found"; device?: string; found: AcpFoundRow[]; cant?: AcpDeviceCant }
  | { t: "agent_added"; device?: string; ok: boolean; id?: string; error?: string; detail?: string };

/** D-PENDING: why a computer can't answer about its ACP agents now: it isn't connected (`away`),
 *  or its Ducter is from before a worker kept ACP agents (`old`: update it there). */
export type AcpDeviceCant = "away" | "old";

/** D-PENDING: every frame names the computer (`device`, a DeviceView id; absent = the home). */
export type AgentsClientFrame =
  | { t: "agents"; device?: string }
  // D769, D-PENDING: Your devices › a device › 再登录一个. Find only resolves commands on that
  // computer; Add writes a manifest there (found: by its key; typed: a name and a command line) or
  // installs a folder or a git address (the `ducter plugin add` path). Nothing runs before the Go.
  | { t: "agents_find"; device?: string }
  //   one of: key (found), name + line (typed), source (a folder or git address)
  | { t: "agent_add"; device?: string; key?: string; name?: string; line?: string; source?: string }
  // The person's Go: names only, checked against the manifest's own declarations.
  | { t: "agent_consent"; device?: string; id: string; env: string[]; secrets: string[]; mcp: string[] }
  // D-PENDING: 关掉 / Turn off: the Go withdrawn; it stays on that computer, off until turned on again.
  | { t: "agent_off"; device?: string; id: string }
  | { t: "agent_remove"; device?: string; id: string };