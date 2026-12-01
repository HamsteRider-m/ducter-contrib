// issue #343 (supersedes D749): the `agent` plugin kind's own half — a manifest with a command,
// the person's literal Go before it may run, and the launch shape with no value of a secret in it.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { createAgentPlugins, parseAgentManifest } from "../src/plugins/agent.ts";
import { createPluginRuntime } from "../src/imports/plugins.ts";
import { readInstalledLedger } from "../src/plugins/ledger.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "agent-plugin-"));
const MANIFEST = (o: Record<string, unknown> = {}) => ({
  format: "ducter-plugin/1",
  id: "acme-agent",
  kind: "agent",
  version: "0.1.0",
  name: { en: "Acme Agent", zh: "Acme Agent" },
  author: { name: "Acme" },
  ducter: "^0.1",
  agent: {
    command: "acme-agent",
    args: ["acp"],
    cwd: "task",
    env: ["ACME_TOKEN", "ACME_REGION"],
    secrets: ["ACME_TOKEN"],
    mcp: ["ducter"],
    acp: { prefer: "v2", fallback: true },
  },
  ...o,
});

function folder(manifest: unknown = MANIFEST()): string {
  const dir = mkdtempSync(join(tmpdir(), "agent-folder-"));
  writeFileSync(join(dir, "ducter-plugin.json"), JSON.stringify(manifest, null, 2));
  return dir;
}

describe("the agent manifest", () => {
  test("a command is required: an unconfigured one never installs", () => {
    const noCommand = MANIFEST();
    (noCommand.agent as Record<string, unknown>).command = "";
    expect(() => parseAgentManifest(noCommand)).toThrow(/command/);
    const missing = MANIFEST();
    delete (missing.agent as Record<string, unknown>).command;
    expect(() => parseAgentManifest(missing)).toThrow(/command/);
  });

  test("a secret must also be a variable the agent is allowed, and an unknown key is refused", () => {
    const m = MANIFEST();
    (m.agent as Record<string, unknown>).secrets = ["NOT_DECLARED"];
    expect(() => parseAgentManifest(m)).toThrow(/agent.env/);
    const typo = MANIFEST();
    (typo.agent as Record<string, unknown>).commands = "x";
    expect(() => parseAgentManifest(typo)).toThrow(/unknown agent key/);
  });

  test("the ACP preference is read, never assumed", () => {
    expect(parseAgentManifest(MANIFEST()).agent.acp).toEqual({ prefer: "v2", fallback: true });
    const v1 = MANIFEST();
    (v1.agent as Record<string, unknown>).acp = { prefer: "v1" };
    expect(parseAgentManifest(v1).agent.acp).toEqual({ prefer: "v1", fallback: false });
    const bad = MANIFEST();
    (bad.agent as Record<string, unknown>).acp = { prefer: "v3" };
    expect(() => parseAgentManifest(bad)).toThrow(/prefer/);
  });
});

describe("the agent plugin runtime", () => {
  test("install records it; it cannot launch until the person's Go; then only granted names, values from the key store", async () => {
    const dataDir = tmp();
    const dir = folder();
    const keys = { ACME_TOKEN: "t0ken", ACME_REGION: "eu" };
    const agents = createAgentPlugins({ dataDir, keys: () => keys });
    const a = await agents.install(dir);
    expect(a.ok).toBe(true);
    expect(a.needsConsent).toBe(true);
    expect(readInstalledLedger(dataDir)["acme-agent"]?.pluginKind).toBe("agent");
    // No Go yet: nothing runs.
    const refused = agents.launch("acme-agent");
    expect("error" in refused && refused.error.code).toBe("no_consent");
    // The Go names only what the manifest declared.
    expect(agents.consent("acme-agent", { env: ["ACME_TOKEN", "ACME_REGION"], secrets: ["ACME_TOKEN"], mcp: ["ducter"] }).ok).toBe(true);
    const launch = agents.launch("acme-agent");
    if ("error" in launch) throw new Error(launch.error.message);
    expect(launch.command).toBe("acme-agent");
    expect(launch.args).toEqual(["acp"]);
    expect(launch.env).toEqual(["ACME_TOKEN", "ACME_REGION"]);
    expect(launch.values).toEqual({ ACME_TOKEN: "t0ken", ACME_REGION: "eu" });
    expect(launch.mcp).toEqual(["ducter"]);
    expect(launch.acp).toEqual({ prefer: "v2", fallback: true });
    expect(launch.name.en).toBe("Acme Agent");
  });

  test("a missing granted value refuses the launch (never an inherited env)", async () => {
    const dataDir = tmp();
    const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
    await agents.install(folder());
    agents.consent("acme-agent", { env: ["ACME_TOKEN", "ACME_REGION"], secrets: ["ACME_TOKEN"], mcp: [] });
    const launch = agents.launch("acme-agent");
    expect("error" in launch && launch.error.code).toBe("missing_secrets");
    expect("error" in launch && launch.error.message).toContain("ACME_TOKEN");
  });

  test("a grant wider than the manifest is refused, and edited files never run", async () => {
    const dataDir = tmp();
    const dir = folder();
    const agents = createAgentPlugins({ dataDir, keys: () => ({ ACME_TOKEN: "t", ACME_REGION: "eu" }) });
    await agents.install(dir);
    const wide = agents.consent("acme-agent", { env: ["ACME_TOKEN", "ACME_REGION", "PATH"], mcp: [] });
    expect(wide.ok).toBe(false);
    agents.consent("acme-agent", { env: ["ACME_TOKEN", "ACME_REGION"], mcp: [] });
    writeFileSync(join(dir, "extra.txt"), "changed after the pin");
    const launch = agents.launch("acme-agent");
    expect("error" in launch && launch.error.code).toBe("hash_mismatch");
  });

  test("an agent never leaks into the importer shelf (one ledger, three kinds)", async () => {
    const dataDir = tmp();
    const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
    await agents.install(folder());
    const importers = createPluginRuntime({ dataDir });
    expect(importers.list()).toEqual([]);
  });

  test("remove forgets it; a folder author keeps their folder", async () => {
    const dataDir = tmp();
    const dir = folder();
    const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
    await agents.install(dir);
    const r = agents.remove("acme-agent");
    expect(r.ok).toBe(true);
    expect(r.deletedFolder).toBe(false);
    expect(readInstalledLedger(dataDir)["acme-agent"]).toBeUndefined();
  });
});