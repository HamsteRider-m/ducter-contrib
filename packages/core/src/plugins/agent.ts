// A person's own local ACP agent as a Ducter plugin (issue #343; supersedes D749). This module is
// the plugin's own half: the manifest a folder carries (`ducter-plugin/1`, kind `agent`), the
// literal consent the person gives before it can run anything, and the installed record the
// runner launches from. The wire itself is packages/runner/src/acp.ts.
//
// Trust rules, all enforced here:
//   - a manifest with no command is refused, and an unconsented or modified plugin never launches;
//   - the child gets nothing from the host: only a base PATH/HOME/TMPDIR and the variables the
//     person granted, whose values come from Ducter's own key store (<dataDir>/keys.env, D102);
//   - nothing is executed at install: the folder is read, hashed and recorded, and the agent runs
//     only as a task's session;
//   - an MCP server is a name the person grants and the negotiated version advertises, not a
//     transport merely because the plugin named it.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { isVersion } from "@ducter/protocol/src/version.ts";
import { DUCTER_VERSION } from "@ducter/protocol/src/version.ts";
import { readKeys } from "@ducter/protocol/src/keys.ts";
import type { AcpAgentManifest, AcpPref, AgentGrant } from "@ducter/protocol/src/acp.ts";
import { ACP_V1_VERSION, ACP_V2_VERSION } from "@ducter/protocol/src/acp.ts";
import type { PluginName } from "@ducter/protocol/src/plugins.ts";
import { contentHash, hostRangeOk, looksGit, splitRef, type GitExec, gitRunner } from "../imports/plugins.ts";
import { readInstalledLedger, writeInstalledKind, type InstalledRecord } from "./ledger.ts";
import { slugFor } from "./acp-known.ts";
import { HARNESS_IDS } from "@ducter/protocol/src/harnesses.ts";

export const AGENT_PLUGIN_KIND = "agent";
export const AGENT_KEYS = new Set(["format", "id", "kind", "version", "name", "summary", "icon", "author", "license", "repo", "ducter", "agent"]);
const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const ENV_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const COMMAND_RE = /^[A-Za-z0-9_./+@-]+$/;

export class AgentPluginError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const strings = (v: unknown, what: string, max: number, required = false): string[] => {
  const arr = Array.isArray(v) ? v : undefined;
  if (arr === undefined) {
    if (required) throw new AgentPluginError("bad_manifest", `${what} is a list`);
    return [];
  }
  if (arr.some((x) => typeof x !== "string" || !x.trim())) throw new AgentPluginError("bad_manifest", `${what} is a list of strings`);
  const out = arr.map((x) => (x as string).trim());
  if (out.length > max) throw new AgentPluginError("bad_manifest", `${what} is too long`);
  return out;
};
const name = (v: unknown, what: string): PluginName => {
  const o = isObj(v) ? v : {};
  const en = str(o.en);
  if (!en) throw new AgentPluginError("bad_manifest", `${what}.en is needed`);
  const zh = str(o.zh);
  const out: PluginName = { en };
  if (zh) out.zh = zh;
  return out;
};

/** A manifest's `acp` object: which version to offer first, and whether a v1 answer may fall back. */
export function parseAcpPref(v: unknown): AcpPref {
  const o = isObj(v) ? v : {};
  const prefer = str(o.prefer);
  if (prefer !== "v2" && prefer !== "v1") throw new AgentPluginError("bad_manifest", 'acp.prefer is "v2" or "v1"');
  if (o.fallback !== undefined && typeof o.fallback !== "boolean") throw new AgentPluginError("bad_manifest", "acp.fallback is true or false");
  return { prefer: prefer === "v2" ? "v2" : "v1", fallback: o.fallback === true };
}

/** Checks one agent object and returns only the fields Ducter keeps. */
export function parseAgentObject(v: unknown): AcpAgentManifest {
  if (!isObj(v)) throw new AgentPluginError("bad_manifest", "an agent plugin has an agent object");
  const known = new Set(["command", "args", "cwd", "env", "secrets", "mcp", "acp"]);
  for (const k of Object.keys(v)) if (!known.has(k)) throw new AgentPluginError("bad_manifest", `unknown agent key "${k}"`);
  const command = str(v.command);
  if (!command) throw new AgentPluginError("bad_manifest", "agent.command is the program to run");
  if (command.length > 1024 || /[\0\r\n]/.test(command)) throw new AgentPluginError("bad_manifest", "agent.command is one program name or path");
  if (command.startsWith("-") || !COMMAND_RE.test(command)) throw new AgentPluginError("bad_manifest", "agent.command is a program name or path, not flags");
  const args = strings(v.args, "agent.args", 32);
  const cwd = v.cwd === undefined ? "task" : str(v.cwd);
  if (cwd !== "task" && cwd !== "plugin") throw new AgentPluginError("bad_manifest", 'agent.cwd is "task" or "plugin"');
  const env = strings(v.env, "agent.env", 32);
  for (const e of env) if (!ENV_RE.test(e)) throw new AgentPluginError("bad_manifest", `agent.env "${e}" is a variable name`);
  const secrets = strings(v.secrets, "agent.secrets", 32);
  for (const s of secrets) {
    if (!ENV_RE.test(s)) throw new AgentPluginError("bad_manifest", `agent.secrets "${s}" is a variable name`);
    if (!env.includes(s)) throw new AgentPluginError("bad_manifest", `agent.secrets "${s}" is also named in agent.env`);
  }
  const mcp = strings(v.mcp, "agent.mcp", 8);
  const acp = parseAcpPref(v.acp);
  return { command, args, cwd: cwd as "task" | "plugin", env, secrets, mcp, acp };
}

/** Checks one `ducter-plugin/1` manifest of kind `agent`. */
export function parseAgentManifest(raw: unknown): AgentManifest {
  if (!isObj(raw)) throw new AgentPluginError("bad_manifest", "the manifest must be a JSON object");
  for (const k of Object.keys(raw)) if (!AGENT_KEYS.has(k)) throw new AgentPluginError("bad_manifest", `unknown manifest key "${k}"`);
  if (raw.kind !== AGENT_PLUGIN_KIND) throw new AgentPluginError("bad_manifest", `kind must be ${AGENT_PLUGIN_KIND}`);
  const id = str(raw.id);
  if (!ID_RE.test(id)) throw new AgentPluginError("bad_manifest", "id must be lower-case letters, digits and -");
  const version = str(raw.version);
  if (!isVersion(version)) throw new AgentPluginError("bad_manifest", "version must be a version");
  const author = isObj(raw.author) ? raw.author : {};
  const authorName = str(author.name);
  if (!authorName) throw new AgentPluginError("bad_manifest", "author.name says who made it");
  const ducter = str(raw.ducter);
  if (!ducter) throw new AgentPluginError("bad_manifest", "ducter is the Ducter range it needs");
  const agent = parseAgentObject(raw.agent);
  return {
    format: "ducter-plugin/1",
    id,
    kind: AGENT_PLUGIN_KIND,
    version,
    name: name(raw.name, "name"),
    author: { name: authorName, ...(str(author.url) ? { url: str(author.url) } : {}) },
    ducter,
    agent,
  };
}

export interface AgentManifest {
  format: "ducter-plugin/1";
  id: string;
  kind: typeof AGENT_PLUGIN_KIND;
  version: string;
  name: PluginName;
  author: { name: string; url?: string };
  ducter: string;
  agent: AcpAgentManifest;
}

export interface AgentEntry {
  id: string;
  version: string;
  name: PluginName;
  author: string;
  dir: string;
  hash: string;
  installedAt: string;
  agent: AcpAgentManifest;
  /** The person's Go for this exact declaration; absent: it may not run. */
  grant?: AgentGrant;
  /** A manifest that can't be read now (a hand-edited folder), said on its row. */
  problem?: "broken" | "needs_newer" | "hash_mismatch";
  detail?: string;
  /** D769: Ducter wrote this manifest from the Add sheet (found here, or a typed command). */
  made?: "found" | "typed";
}

/** D769: what the Add sheet hands `make`: a name and an argv already resolved to a file. */
export interface AgentMake {
  name: PluginName;
  command: string;
  args: string[];
  made: "found" | "typed";
}

export interface AgentAnswer {
  ok: boolean;
  id?: string;
  name?: string;
  version?: string;
  hash?: string;
  needsConsent?: boolean;
  error?: string;
  detail?: string;
}

/** The runner's launch shape for one consented agent, with no secret value in it. */
export interface AgentLaunch {
  id: string;
  name: PluginName;
  command: string;
  args: string[];
  cwd: "task" | "plugin";
  /** Absolute path the plugin's `cwd: "plugin"` sessions use. */
  dir: string;
  /** Only these variables may enter the child; `values` holds the granted ones (never logged). */
  env: string[];
  values: Record<string, string>;
  mcp: string[];
  acp: AcpPref;
}

export interface AgentPluginOptions {
  dataDir: string;
  now?: () => number;
  git?: GitExec;
  hostVersion?: string;
  /** Reads the key store; injected in tests. Default <dataDir>/keys.env, D102. */
  keys?: () => Record<string, string>;
}

export interface AgentPluginRuntime {
  list(): AgentEntry[];
  get(id: string): AgentEntry | undefined;
  /** Reads a folder (author's copy in place) or a git URL and records it; never runs it. */
  install(input: string): Promise<AgentAnswer>;
  /**
   * D769: writes a `ducter-plugin/1` manifest of kind `agent` into Ducter's own plugins
   * folder for a command the Add sheet resolved, and records it like a folder install. Never runs
   * it; it waits for the same sheet and Go as any other agent plugin. The id avoids every
   * installed plugin's and every built-in agent's.
   */
  make(o: AgentMake): AgentAnswer;
  /** The person's Go: names only, checked against the manifest's own declarations. */
  consent(id: string, granted: { env?: string[]; secrets?: string[]; mcp?: string[] }): AgentAnswer;
  consented(id: string): boolean;
  /** D-PENDING: 关掉 / Turn off: the Go withdrawn; the agent stays, and runs again only after a new Go. */
  revoke(id: string): AgentAnswer;
  remove(id: string): { ok: boolean; deletedFolder: boolean; error?: string };
  /** The launch shape of a consented, still-matching plugin, or why it can't run (never throws). */
  launch(id: string): AgentLaunch | { error: AgentPluginError };
  onChange(fn: () => void): () => void;
}

function readAgentManifest(dir: string): AgentManifest {
  const file = join(dir, "ducter-plugin.json");
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new AgentPluginError("bad_manifest", "no readable ducter-plugin.json");
  }
  return parseAgentManifest(raw);
}

/** Every declared name must be granted, and nothing not declared may be granted. */
function sameNames(said: string[], now: string[]): boolean {
  return now.every((x) => said.includes(x));
}

export function createAgentPlugins(o: AgentPluginOptions): AgentPluginRuntime {
  const now = o.now ?? Date.now;
  const git = o.git ?? gitRunner("git");
  const hostVersion = o.hostVersion ?? DUCTER_VERSION;
  const keys = o.keys ?? (() => readKeys(o.dataDir));
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const fn of listeners) {
      try {
        fn();
      } catch {
        /* a listener never stops an install */
      }
    }
  };

  const records = (): Record<string, InstalledRecord> => {
    const all = readInstalledLedger(o.dataDir);
    return Object.fromEntries(Object.entries(all).filter(([, r]) => r.pluginKind === "agent"));
  };

  const entryOf = (r: InstalledRecord): AgentEntry => {
    let agent: AcpAgentManifest | undefined;
    let problem: AgentEntry["problem"];
    let detail: string | undefined;
    try {
      const m = readAgentManifest(r.dir);
      if (!hostRangeOk(m.ducter, hostVersion)) {
        problem = "needs_newer";
        detail = m.ducter;
      }
      agent = m.agent;
    } catch (e) {
      problem = "broken";
      detail = (e as Error).message;
    }
    return {
      id: r.id,
      version: r.version,
      name: (r.themeName as PluginName | undefined) ?? { en: r.name ?? r.id },
      author: r.author ?? "",
      dir: r.dir,
      hash: r.hash,
      installedAt: r.installedAt,
      agent: agent ?? { command: "", args: [], cwd: "task", env: [], secrets: [], mcp: [], acp: { prefer: "v2", fallback: false } },
      ...(r.agentGrant ? { grant: r.agentGrant } : {}),
      ...(problem ? { problem } : {}),
      ...(detail ? { detail } : {}),
      ...(r.made ? { made: r.made } : {}),
    };
  };

  const results = (r: InstalledRecord): AgentAnswer => ({ ok: true, id: r.id, name: r.name, version: r.version, hash: r.hash });

  const save = (all: Record<string, InstalledRecord>) => writeInstalledKind(o.dataDir, "agent", all);

  return {
    list() {
      return Object.values(records()).map(entryOf).sort((a, b) => a.id.localeCompare(b.id));
    },
    get(id) {
      const r = records()[id];
      return r ? entryOf(r) : undefined;
    },
    async install(input) {
      const raw = input.trim();
      if (!raw) return { ok: false, error: "not_found" };
      const local = !looksGit(raw) && existsSync(resolve(raw));
      const { url, ref } = looksGit(raw) ? splitRef(raw) : { url: raw, ref: undefined };
      if (ref?.startsWith("-")) return { ok: false, error: "bad_ref" };
      let dir: string;
      let kind: "git" | "folder";
      let commit: string | undefined;
      let staging: string | undefined;
      try {
        let manifest: AgentManifest;
        let hash: string;
        if (local) {
          kind = "folder";
          dir = resolve(url);
          if (!statSync(dir).isDirectory()) throw new AgentPluginError("not_found", "not a folder");
          manifest = readAgentManifest(dir);
          hash = contentHash(dir);
          const head = await git(["rev-parse", "HEAD"], { cwd: dir }).catch(() => undefined);
          if (head?.code === 0 && head.stdout.trim()) commit = head.stdout.trim();
        } else if (looksGit(raw)) {
          kind = "git";
          mkdirSync(o.dataDir, { recursive: true, mode: 0o700 });
          staging = join(o.dataDir, "plugin-clone-agent");
          if (existsSync(staging)) rmSync(staging, { recursive: true, force: true });
          const clone = await git(["clone", "--quiet", url, staging]);
          if (clone.code !== 0) throw new AgentPluginError("git_failed", clone.stderr.trim() || "git clone failed");
          if (ref) {
            const co = await git(["checkout", "--quiet", "--detach", ref], { cwd: staging });
            if (co.code !== 0) throw new AgentPluginError("git_failed", co.stderr.trim() || `git checkout ${ref} failed`);
          }
          const head = await git(["rev-parse", "HEAD"], { cwd: staging });
          if (head.code !== 0 || !head.stdout.trim()) throw new AgentPluginError("git_failed", head.stderr.trim() || "git rev-parse failed");
          commit = head.stdout.trim();
          manifest = readAgentManifest(staging);
          hash = contentHash(staging);
          dir = join(o.dataDir, "plugins", manifest.id);
        } else {
          return { ok: false, error: "not_found" };
        }
        const all = records();
        if (all[manifest.id]) throw new AgentPluginError("already_installed", "already installed");
        const record: InstalledRecord = {
          id: manifest.id,
          pluginKind: "agent",
          dir,
          kind,
          hash,
          version: manifest.version,
          installedAt: new Date(now()).toISOString(),
          name: manifest.name.en,
          author: manifest.author.name,
          themeName: manifest.name,
          ...(kind === "git" ? { source: url, ...(ref ? { ref } : {}), commit } : {}),
          agent: {
            command: manifest.agent.command,
            args: manifest.agent.args ?? [],
            cwd: manifest.agent.cwd,
            env: manifest.agent.env,
            secrets: manifest.agent.secrets,
            mcp: manifest.agent.mcp,
            acp: manifest.agent.acp,
          },
        };
        if (kind === "git") {
          // A git install is copied so the pinned commit is what runs; a folder stays where the
          // author edits it (its hash is checked at every launch, like an importer's).
          if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
          mkdirSync(dirname(dir), { recursive: true, mode: 0o700 });
          const cp = await git(["clone", "--quiet", url, dir]);
          if (cp.code !== 0) throw new AgentPluginError("git_failed", cp.stderr.trim() || "git clone failed");
          if (commit) await git(["checkout", "--quiet", "--detach", commit], { cwd: dir });
          hash = contentHash(dir);
        }
        all[manifest.id] = record;
        save(all);
        changed();
        return { ...results(record), needsConsent: true };
      } catch (err) {
        const p = err as AgentPluginError;
        return { ok: false, error: p.code || "failed", detail: p.message };
      } finally {
        if (staging) rmSync(staging, { recursive: true, force: true });
      }
    },
    make(m) {
      const all = readInstalledLedger(o.dataDir);
      const same = Object.values(all).find((r) => r.pluginKind === "agent" && r.agent?.command === m.command && JSON.stringify(r.agent?.args ?? []) === JSON.stringify(m.args));
      if (same) return { ok: false, error: "already_installed", id: same.id, detail: "already added" };
      const base = slugFor(m.name.en, m.command);
      const taken = (id: string) => !!all[id] || (HARNESS_IDS as readonly string[]).includes(id) || existsSync(join(o.dataDir, "plugins", id));
      let id = base;
      for (let n = 2; taken(id); n++) id = `${base.slice(0, 60)}-${n}`;
      const manifest = {
        format: "ducter-plugin/1",
        id,
        kind: AGENT_PLUGIN_KIND,
        version: "1.0.0",
        name: m.name,
        author: { name: "Ducter" },
        ducter: "*",
        // A command found or typed speaks the published protocol: ACP v1 (v2 is a Preview).
        agent: { command: m.command, args: m.args, cwd: "task", env: [], secrets: [], mcp: [], acp: { prefer: "v1", fallback: false } },
      };
      let parsed: AgentManifest;
      try {
        parsed = parseAgentManifest(manifest);
      } catch (e) {
        const p = e as AgentPluginError;
        return { ok: false, error: p.code || "bad_manifest", detail: p.message };
      }
      const dir = join(o.dataDir, "plugins", id);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      writeFileSync(join(dir, "ducter-plugin.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
      const record: InstalledRecord = {
        id,
        pluginKind: "agent",
        dir,
        kind: "folder",
        hash: contentHash(dir),
        version: parsed.version,
        installedAt: new Date(now()).toISOString(),
        name: parsed.name.en,
        author: parsed.author.name,
        themeName: parsed.name,
        made: m.made,
        agent: { ...parsed.agent, args: parsed.agent.args ?? [] },
      };
      const mine = records();
      mine[id] = record;
      save(mine);
      changed();
      return { ...results(record), needsConsent: true };
    },
    consent(id, granted) {
      const all = records();
      const r = all[id];
      if (!r) return { ok: false, error: "not_found" };
      let agent: AcpAgentManifest;
      try {
        agent = readAgentManifest(r.dir).agent;
        if (contentHash(r.dir) !== r.hash) return { ok: false, error: "hash_mismatch", detail: "the plugin's files changed since it was added" };
      } catch (e) {
        return { ok: false, error: "broken", detail: (e as Error).message };
      }
      const env = granted.env ?? [];
      const secrets = granted.secrets ?? agent.secrets;
      const mcp = granted.mcp ?? [];
      if (!sameNames(agent.env, env)) return { ok: false, error: "bad_grant", detail: "a granted variable is not declared by the manifest" };
      if (!sameNames(agent.secrets, secrets)) return { ok: false, error: "bad_grant", detail: "a granted secret is not declared by the manifest" };
      if (!sameNames(agent.mcp, mcp)) return { ok: false, error: "bad_grant", detail: "a granted MCP server is not declared by the manifest" };
      r.agentGrant = { env: [...env], secrets: [...secrets], mcp: [...mcp], at: new Date(now()).toISOString() };
      all[id] = r;
      save(all);
      changed();
      return results(r);
    },
    consented(id) {
      return !!records()[id]?.agentGrant;
    },
    revoke(id) {
      const all = records();
      const r = all[id];
      if (!r) return { ok: false, error: "not_found" };
      delete r.agentGrant;
      all[id] = r;
      save(all);
      changed();
      return results(r);
    },
    remove(id) {
      const all = records();
      const r = all[id];
      if (!r) return { ok: false, deletedFolder: false, error: "not_found" };
      delete all[id];
      save(all);
      let deletedFolder = false;
      // A folder install lives where its author keeps it; a copied one, or a manifest Ducter
      // wrote itself (D769), is Ducter's to remove.
      if ((r.kind === "git" || r.made) && r.dir === join(o.dataDir, "plugins", id) && existsSync(r.dir)) {
        rmSync(r.dir, { recursive: true, force: true });
        deletedFolder = true;
      }
      changed();
      return { ok: true, deletedFolder };
    },
    launch(id) {
      const r = records()[id];
      if (!r) return { error: new AgentPluginError("not_found", "no such agent") };
      let manifest: AgentManifest;
      try {
        manifest = readAgentManifest(r.dir);
        if (contentHash(r.dir) !== r.hash) return { error: new AgentPluginError("hash_mismatch", "the plugin's files changed since it was added") };
      } catch (e) {
        return { error: new AgentPluginError("broken", (e as Error).message) };
      }
      if (!hostRangeOk(manifest.ducter, hostVersion)) return { error: new AgentPluginError("needs_newer", `needs Ducter ${manifest.ducter}`) };
      if (!r.agentGrant) return { error: new AgentPluginError("no_consent", "the agent was added but never turned on") };
      const granted = r.agentGrant;
      if (!sameNames(manifest.agent.env, granted.env) || !sameNames(manifest.agent.secrets, granted.secrets) || !sameNames(manifest.agent.mcp, granted.mcp))
        return { error: new AgentPluginError("widened", "the agent now asks for more than it was granted") };
      const store = keys();
      const values: Record<string, string> = {};
      const missing: string[] = [];
      for (const name of granted.env) {
        const v = store[name];
        if (v === undefined || v === "") missing.push(name);
        else values[name] = v;
      }
      if (missing.length) return { error: new AgentPluginError("missing_secrets", `needs ${missing.join(", ")} in Ducter's key store`) };
      return {
        id: r.id,
        name: manifest.name,
        command: manifest.agent.command,
        args: manifest.agent.args ?? [],
        cwd: manifest.agent.cwd,
        dir: r.dir,
        env: [...granted.env],
        values,
        mcp: [...granted.mcp],
        acp: manifest.agent.acp,
      };
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** The version integers the client offers, for a manifest's `acp` preference. */
export const preferredVersion = (pref: AcpPref) => (pref.prefer === "v2" ? ACP_V2_VERSION : ACP_V1_VERSION);

/** Reads the agent manifest of one folder, for `ducter plugin add` and tests. */
export { readAgentManifest };