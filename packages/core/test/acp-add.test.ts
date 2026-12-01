// D-PENDING: Plugins › Add an ACP agent. Finding resolves known commands and runs nothing; adding
// writes a `ducter-plugin/1` manifest Ducter owns, which waits for the same sheet and Go as any
// agent plugin (D763).
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { findKnownAcpAgents, KNOWN_ACP_AGENTS, resolveAgentCommand, slugFor, splitCommandLine } from "../src/plugins/acp-known.ts";
import { createAgentPlugins, parseAgentManifest } from "../src/plugins/agent.ts";
import { readInstalledLedger } from "../src/plugins/ledger.ts";
import { HARNESS_IDS } from "@ducter/protocol/src/harnesses.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "acp-add-"));

describe("found on this computer", () => {
  test("only known agents whose command resolves; the file is shown verbatim; nothing is run", () => {
    const bins: Record<string, string> = { gemini: "/opt/homebrew/bin/gemini", qwen: "/Users/kestrel/.nvm/versions/node/v22.11.0/bin/qwen" };
    const found = findKnownAcpAgents({ which: (c) => bins[c] ?? null, realpath: (p) => p });
    expect(found.map((f) => [f.key, f.command, f.args.join(" ")])).toEqual([
      ["gemini-cli", "/opt/homebrew/bin/gemini", "--acp"],
      ["qwen-code", "/Users/kestrel/.nvm/versions/node/v22.11.0/bin/qwen", "--acp"],
    ]);
  });

  test("another program with the same name is told apart by where its file lives (Homebrew's goose)", () => {
    const which = (c: string) => (c === "goose" ? "/opt/homebrew/bin/goose" : null);
    expect(findKnownAcpAgents({ which, realpath: () => "/opt/homebrew/Cellar/goose/3.24.0/bin/goose" })).toEqual([]);
    expect(findKnownAcpAgents({ which, realpath: () => "/opt/homebrew/Cellar/block-goose-cli/1.20.0/bin/goose" }).map((f) => f.key)).toEqual(["goose"]);
  });

  test("the registry never offers an agent Ducter already runs natively", () => {
    const native = new Set(["claude", "codex", "kimi", "opencode", "cursor-agent", "devin", "agy", "pi", "dsh", "dima", "claude-agent-acp", "codex-acp", "pi-acp"]);
    for (const k of KNOWN_ACP_AGENTS) {
      for (const b of k.bins) expect(native.has(b)).toBe(false);
      expect((HARNESS_IDS as readonly string[]).includes(k.key)).toBe(false);
      expect(k.source).toMatch(/^https:\/\//);
    }
  });
});

describe("a typed command line", () => {
  test("split like argv, quotes kept; a line that needs a shell is refused, never half-understood", () => {
    expect(splitCommandLine("kestrel --acp")).toEqual(["kestrel", "--acp"]);
    expect(splitCommandLine(`kestrel --config "My Agents/k.toml" ''`)).toEqual(["kestrel", "--config", "My Agents/k.toml", ""]);
    expect(splitCommandLine("kestrel --acp | tee log")).toEqual({ error: "shell" });
    expect(splitCommandLine("kestrel $HOME")).toEqual({ error: "shell" });
    expect(splitCommandLine(`kestrel "open`)).toEqual({ error: "quote" });
    expect(splitCommandLine("   ")).toEqual({ error: "empty" });
  });

  test("the program is a file on this home: a name on PATH, an absolute path or ~/…; else nothing is written", () => {
    const which = (c: string) => (c === "kestrel" ? "/usr/local/bin/kestrel" : null);
    const isFile = (p: string) => p === "/Users/k/bin/kestrel" || p === "/opt/kestrel/kestrel";
    expect(resolveAgentCommand("kestrel", which, { isFile })).toBe("/usr/local/bin/kestrel");
    expect(resolveAgentCommand("~/bin/kestrel", which, { home: "/Users/k", isFile })).toBe("/Users/k/bin/kestrel");
    expect(resolveAgentCommand("/opt/kestrel/kestrel", which, { isFile })).toBe("/opt/kestrel/kestrel");
    expect(resolveAgentCommand("osprey", which, { isFile })).toBeUndefined();
    expect(resolveAgentCommand("bin/kestrel", which, { isFile })).toBeUndefined();
    expect(resolveAgentCommand("--acp", which, { isFile })).toBeUndefined();
  });

  test("an id from the name, or from the command when the name has no latin letters", () => {
    expect(slugFor("Kestrel Agent", "/x/kestrel")).toBe("kestrel-agent");
    expect(slugFor("红隼", "/x/kestrel")).toBe("kestrel");
  });
});

describe("make: a manifest Ducter writes", () => {
  test("written into Ducter's own plugins folder, recorded, and it cannot run before the person's Go", () => {
    const dataDir = tmp();
    const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
    const a = agents.make({ name: { en: "Gemini CLI" }, command: "/opt/homebrew/bin/gemini", args: ["--acp"], made: "found" });
    expect(a).toMatchObject({ ok: true, id: "gemini-cli", needsConsent: true });
    const file = join(dataDir, "plugins", "gemini-cli", "ducter-plugin.json");
    const m = parseAgentManifest(JSON.parse(readFileSync(file, "utf8")));
    expect(m.agent).toEqual({ command: "/opt/homebrew/bin/gemini", args: ["--acp"], cwd: "task", env: [], secrets: [], mcp: [], acp: { prefer: "v1", fallback: false } });
    expect(readInstalledLedger(dataDir)["gemini-cli"]).toMatchObject({ pluginKind: "agent", made: "found" });
    expect(agents.get("gemini-cli")?.made).toBe("found");
    const refused = agents.launch("gemini-cli");
    expect("error" in refused && refused.error.code).toBe("no_consent");
    expect(agents.consent("gemini-cli", {}).ok).toBe(true);
    const ok = agents.launch("gemini-cli");
    expect("error" in ok).toBe(false);
    expect(!("error" in ok) && ok.values).toEqual({});
  });

  test("the same command twice is one agent; an id never takes a built-in agent's or another plugin's", () => {
    const dataDir = tmp();
    const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
    agents.make({ name: { en: "Kestrel" }, command: "/usr/local/bin/kestrel", args: ["--acp"], made: "typed" });
    expect(agents.make({ name: { en: "Kestrel again" }, command: "/usr/local/bin/kestrel", args: ["--acp"], made: "typed" })).toMatchObject({ ok: false, error: "already_installed", id: "kestrel" });
    expect(agents.make({ name: { en: "Kestrel" }, command: "/usr/local/bin/kestrel", args: ["acp", "--fast"], made: "typed" }).id).toBe("kestrel-2");
    expect(agents.make({ name: { en: "Codex" }, command: "/usr/local/bin/osprey", args: [], made: "typed" }).id).toBe("codex-2");
  });

  test("a command that is flags or carries a newline is refused by the manifest's own rules", () => {
    const agents = createAgentPlugins({ dataDir: tmp(), keys: () => ({}) });
    expect(agents.make({ name: { en: "Bad" }, command: "--acp", args: [], made: "typed" }).ok).toBe(false);
    expect(agents.make({ name: { en: "Bad" }, command: "/bin/a\nb", args: [], made: "typed" }).ok).toBe(false);
  });

  test("removing one Ducter wrote takes its folder with it", () => {
    const dataDir = tmp();
    const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
    agents.make({ name: { en: "Kestrel" }, command: "/usr/local/bin/kestrel", args: [], made: "typed" });
    expect(existsSync(join(dataDir, "plugins", "kestrel"))).toBe(true);
    expect(agents.remove("kestrel")).toEqual({ ok: true, deletedFolder: true });
    expect(existsSync(join(dataDir, "plugins", "kestrel"))).toBe(false);
  });
});
