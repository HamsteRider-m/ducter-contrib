// D-PENDING: Settings › 插件 / Plugins › 添加 ACP agent / Add an ACP agent. Two ways in, both ending
// on the very sheet and Go D763 built (nothing runs before 打开 / Turn on):
//   - found on this computer: the ACP agents Ducter knows, by their command on this home's PATH.
//     Finding one never runs it: the command is only resolved to a file (and, where another
//     program shares the name, told apart by where that file lives);
//   - a command line the person types (a name and a program with its arguments).
// Either way Ducter writes a `ducter-plugin/1` manifest of kind `agent` into its own plugins
// folder and records it exactly like a folder install (plugins/agent.ts `make`).
//
// The registry below is FACTS, each with its source (research/259-acp-agents-on-path.md). Agents
// Ducter already runs natively (Claude Code, Codex, Kimi Code, OpenCode, Cursor, Devin,
// Antigravity, pi, DeepSeek Harness, Dim) are never offered here: their ACP form would be the same
// agent with less (no steer, no models, no partner isolation), next to the full one.
import { realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import type { PluginName } from "@ducter/protocol/src/plugins.ts";

export interface KnownAcpAgent {
  /** The registry key, and the base of the plugin id Ducter writes. */
  key: string;
  /** The product's own name. */
  name: PluginName;
  /** Its executable names on PATH, first wins. */
  bins: string[];
  /** The exact arguments that start it as an ACP agent on stdio. */
  args: string[];
  /** A resolved file whose real path matches this is another program with the same name. */
  notIf?: RegExp;
  /** Where the invocation was read (research/259 has the quote and the tag). */
  source: string;
}

/** research/259: VERIFIED in each agent's own docs or source, read 2026-12-01. */
export const KNOWN_ACP_AGENTS: readonly KnownAcpAgent[] = [
  { key: "gemini-cli", name: { en: "Gemini CLI" }, bins: ["gemini"], args: ["--acp"], source: "https://github.com/google-gemini/gemini-cli/blob/main/packages/cli/src/config/config.ts" },
  {
    key: "goose",
    name: { en: "goose" },
    bins: ["goose"],
    args: ["acp"],
    // Homebrew's `goose` formula is another program (a database migration tool); Block's agent is
    // the `block-goose-cli` formula or its own installer's copy.
    notIf: /\/Cellar\/goose\//,
    source: "https://github.com/block/goose/blob/main/documentation/docs/guides/goose-cli-commands.md",
  },
  { key: "qwen-code", name: { en: "Qwen Code" }, bins: ["qwen"], args: ["--acp"], source: "https://github.com/QwenLM/qwen-code/blob/main/docs/users/integration-zed.md" },
  { key: "copilot-cli", name: { en: "GitHub Copilot CLI" }, bins: ["copilot"], args: ["--acp"], source: "https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server" },
  { key: "auggie", name: { en: "Auggie" }, bins: ["auggie"], args: ["--acp"], source: "https://docs.augmentcode.com/cli/acp" },
  { key: "cline", name: { en: "Cline" }, bins: ["cline"], args: ["--acp"], source: "https://docs.cline.bot" },
  { key: "kiro-cli", name: { en: "Kiro CLI" }, bins: ["kiro-cli"], args: ["acp"], source: "https://kiro.dev/docs/cli/acp/" },
  { key: "mistral-vibe", name: { en: "Mistral Vibe" }, bins: ["vibe-acp"], args: [], source: "https://github.com/mistralai/mistral-vibe/blob/main/docs/acp-setup.md" },
  { key: "openhands", name: { en: "OpenHands" }, bins: ["openhands"], args: ["acp"], source: "https://docs.openhands.dev" },
];

/** One known ACP agent found on this computer: what the person sees before anything is written. */
export interface FoundAcpAgent {
  key: string;
  name: PluginName;
  /** The file the command resolved to (shown verbatim, and what the manifest will run). */
  command: string;
  args: string[];
}

/** Resolves each known agent's command on PATH. Never runs anything. */
export function findKnownAcpAgents(o: { which: (cmd: string) => string | null; realpath?: (p: string) => string; known?: readonly KnownAcpAgent[] }): FoundAcpAgent[] {
  const real =
    o.realpath ??
    ((p: string) => {
      try {
        return realpathSync(p);
      } catch {
        return p;
      }
    });
  const out: FoundAcpAgent[] = [];
  for (const k of o.known ?? KNOWN_ACP_AGENTS) {
    for (const bin of k.bins) {
      const at = o.which(bin);
      if (!at) continue;
      if (k.notIf && k.notIf.test(real(at))) continue;
      out.push({ key: k.key, name: k.name, command: at, args: [...k.args] });
      break;
    }
  }
  return out;
}

/**
 * A command line as argv: words split on spaces, "double" and 'single' quotes keep spaces, a
 * backslash keeps the next character. No shell runs it: a pipe or a `$` is just a character, so a
 * line that needs a shell is refused rather than half-understood.
 */
export function splitCommandLine(line: string): string[] | { error: string } {
  const out: string[] = [];
  let cur = "";
  let had = false;
  let quote: '"' | "'" | undefined;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quote) {
      if (ch === quote) quote = undefined;
      else if (ch === "\\" && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      had = true;
      continue;
    }
    if (ch === "\\" && i + 1 < line.length) {
      cur += line[++i];
      had = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (had || cur) out.push(cur);
      cur = "";
      had = false;
      continue;
    }
    if ("|&;<>`$(){}".includes(ch)) return { error: "shell" };
    cur += ch;
    had = true;
  }
  if (quote) return { error: "quote" };
  if (had || cur) out.push(cur);
  if (!out.length) return { error: "empty" };
  return out;
}

/** A plugin id from a name (or the command's own name when the name has no latin letters). */
export function slugFor(name: string, command: string): string {
  const s = (x: string) =>
    x
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);
  const a = s(name);
  if (a.length >= 2) return a;
  const b = s(basename(command));
  return b.length >= 2 ? b : "acp-agent";
}

/**
 * A typed command's program as a file on this home: a bare name is looked up on the agent PATH; a
 * path (`~/…` or absolute) must be a file there. Undefined: there is no such program here, and
 * nothing is written. The manifest runs this file; its folder joins the child's fixed PATH (an npm
 * agent's `node` sits beside it).
 */
export function resolveAgentCommand(cmd: string, which: (cmd: string) => string | null, o: { home?: string; isFile?: (p: string) => boolean } = {}): string | undefined {
  const home = o.home ?? homedir();
  const isFile =
    o.isFile ??
    ((p: string) => {
      try {
        return statSync(p).isFile();
      } catch {
        return false;
      }
    });
  const c = cmd.trim();
  if (!c || c.startsWith("-")) return undefined;
  if (c === "~" || c.startsWith("~/")) {
    const p = join(home, c.slice(2));
    return isFile(p) ? p : undefined;
  }
  if (c.includes("/")) return isAbsolute(c) && isFile(c) ? c : undefined;
  return which(c) ?? undefined;
}
