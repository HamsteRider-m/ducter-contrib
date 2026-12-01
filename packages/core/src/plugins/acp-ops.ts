// D-PENDING (supersedes D769's placement): one computer's ACP agents, answered on that computer.
// The home answers for itself; a worker answers the same ops for its own disk over its socket
// (the worker op `acp`, packages/cli/src/worker.ts), so Your devices › a device finds, adds, turns
// on and off and removes the agents of exactly that computer. Finding runs nothing: commands are
// only resolved to files on that computer's PATH (acp-known.ts).
import { homedir } from "node:os";
import type { AcpAgentRow, AcpFoundRow } from "@ducter/protocol";
import { expandTilde } from "@ducter/protocol/src/os-env.ts";
import { whichNow } from "@ducter/protocol/src/which.ts";
import { findKnownAcpAgents, resolveAgentCommand, splitCommandLine } from "./acp-known.ts";
import type { AgentPluginRuntime } from "./agent.ts";

/** One op on a computer's ACP agents (the client frames, without `device`). */
export type AcpOp =
  | { t: "agents" }
  | { t: "agents_find" }
  | { t: "agent_add"; key?: string; name?: string; line?: string; source?: string }
  | { t: "agent_consent"; id: string; env?: string[]; secrets?: string[]; mcp?: string[] }
  | { t: "agent_off"; id: string }
  | { t: "agent_remove"; id: string };

/** The answer: the rows as they stand after the op, and what the op itself said. */
export interface AcpOpAnswer {
  agents: AcpAgentRow[];
  found?: AcpFoundRow[];
  added?: { ok: boolean; id?: string; error?: string; detail?: string };
  /** A consent, turn-off or removal that didn't take: why (the rows are still the truth). */
  error?: string;
}

export const ACP_OPS = new Set(["agents", "agents_find", "agent_add", "agent_consent", "agent_off", "agent_remove"]);

/** The rows a client shows: each agent's declaration plus the person's Go (names only). */
export function acpRows(ap: AgentPluginRuntime): AcpAgentRow[] {
  return ap.list().map((e) => ({
    id: e.id,
    name: e.name,
    version: e.version,
    author: e.author,
    command: e.agent.command,
    args: e.agent.args ?? [],
    cwd: e.agent.cwd,
    env: e.agent.env,
    secrets: e.agent.secrets,
    mcp: e.agent.mcp,
    acp: e.agent.acp,
    ...(e.grant ? { granted: e.grant } : {}),
    ...(e.problem ? { problem: e.problem } : {}),
    ...(e.detail ? { detail: e.detail } : {}),
    ...(e.made ? { made: e.made } : {}),
  }));
}

const names = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Runs one op on this computer. Never throws: a failure is said in the answer. */
export async function acpOp(ap: AgentPluginRuntime, f: AcpOp, o: { which?: (cmd: string) => string | null; home?: string } = {}): Promise<AcpOpAnswer> {
  const which = o.which ?? ((cmd: string) => whichNow(cmd));
  const rows = () => acpRows(ap);
  switch (f.t) {
    case "agents":
      return { agents: rows() };
    case "agents_find": {
      const have = ap.list();
      const found = findKnownAcpAgents({ which }).map((x) => {
        const same = have.find((e) => e.agent.command === x.command && JSON.stringify(e.agent.args ?? []) === JSON.stringify(x.args));
        return { ...x, ...(same ? { added: same.id } : {}) };
      });
      return { agents: rows(), found };
    }
    case "agent_add": {
      const answer = async (): Promise<{ ok: boolean; id?: string; error?: string; detail?: string }> => {
        if (typeof f.key === "string") {
          const x = findKnownAcpAgents({ which }).find((k) => k.key === f.key);
          if (!x) return { ok: false, error: "not_here" };
          return ap.make({ name: x.name, command: x.command, args: x.args, made: "found" });
        }
        if (typeof f.source === "string") {
          const src = f.source.trim();
          if (!src) return { ok: false, error: "empty" };
          return ap.install(src.startsWith("~") ? expandTilde(src, o.home ?? homedir()) : src);
        }
        const name = typeof f.name === "string" ? f.name.trim().slice(0, 64) : "";
        const line = typeof f.line === "string" ? f.line.trim() : "";
        if (!name) return { ok: false, error: "no_name" };
        const argv = splitCommandLine(line);
        if (!Array.isArray(argv)) return { ok: false, error: `line_${argv.error}` };
        const [cmd, ...args] = argv;
        const command = resolveAgentCommand(cmd!, which, o.home ? { home: o.home } : {});
        if (!command) return { ok: false, error: "no_command", detail: cmd };
        return ap.make({ name: { en: name }, command, args, made: "typed" });
      };
      const a: { ok: boolean; id?: string; error?: string; detail?: string } = await answer().catch((e: Error) => ({ ok: false, error: "failed", detail: e.message }));
      return { agents: rows(), added: { ok: a.ok, ...(a.id ? { id: a.id } : {}), ...(a.error ? { error: a.error } : {}), ...(a.detail ? { detail: a.detail } : {}) } };
    }
    case "agent_consent": {
      const r = ap.consent(String(f.id ?? ""), { env: names(f.env), secrets: names(f.secrets), mcp: names(f.mcp) });
      return { agents: rows(), ...(r.ok ? {} : { error: r.detail ?? r.error ?? "failed" }) };
    }
    case "agent_off": {
      const r = ap.revoke(String(f.id ?? ""));
      return { agents: rows(), ...(r.ok ? {} : { error: r.error ?? "failed" }) };
    }
    case "agent_remove": {
      const r = ap.remove(String(f.id ?? ""));
      return { agents: rows(), ...(r.ok ? {} : { error: r.error ?? "failed" }) };
    }
  }
}
