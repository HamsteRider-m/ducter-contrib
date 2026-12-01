// mem#11928 (#284), Ducter's half: core's per-Space Context discovery must never reselect a
// Context while one of its Local sends has an unknown outcome — a reselected Context refuses the
// exact replay and hides the original (D730) — and it never selects a Context name blind when
// `agents context show` can't say what it is. When it must wait it waits, and says nothing new.
// A fake nmem only: nothing here reaches Mem.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BRIDGE_CONNECTION_FILE, createBridgeLink, type BridgeConnectionRecord, type NmemCall } from "../src/bridge-link.ts";
import { tempDir } from "./helpers.ts";

setDefaultTimeout(30_000);

const HOST = "https://mem.example.com/remote-api";
const SELF_HOSTED = { status: "healthy", mode: "remote", backend: "local", api_url: HOST };
const PERSONAL = { id: "p1", label: "Only me", kind: "personal" };
const TEAM = { id: "ws-team", label: "dev team", kind: "team" };
const NOTES = { id: "ws-notes", label: "Notes", kind: "team" };

/** A connect answer in the Local CLI's shape (mem#11743): backend local, an lc1: id, this-device scope. */
function localConnect(ctx: string, spaceId: string, agent: string, id: string) {
  return JSON.stringify({
    schema_version: 1,
    backend: "local",
    state: "connected",
    agent_context: ctx,
    selection: { scope: { space_id: spaceId }, address: { agent_id: agent } },
    device_label_scope: "not_registered",
    connection: { connection_id: id, backend: "local", revoke_scope: "this_device_context", state: "active", agent_id: agent, space_id: spaceId, context: ctx, client_label: ctx },
  });
}

let dirs: (() => void)[] = [];
afterEach(async () => {
  for (const c of dirs) c();
  dirs = [];
});
function freshDir() {
  const t = tempDir();
  dirs.push(t.cleanup);
  const data = join(t.dir, "data");
  mkdirSync(data);
  return data;
}

/** A Local Bridge home: one place, the Spaces the person reads, and this device's Contexts. */
function rig(opts: { spaces?: () => { id: string; label: string; kind: string }[]; showFails?: (name: string) => boolean } = {}) {
  const data = freshDir();
  const calls: string[][] = [];
  const contexts = new Map<string, { space: string; agent: string }>();
  let made: { connection_id: string; agent_id: string; state: string; client_label: string; space_id: string }[] = [];
  const spaces = opts.spaces ?? (() => [PERSONAL, TEAM]);
  const run: NmemCall = async (args) => {
    calls.push([...args]);
    const a = args.join(" ");
    const val = (f: string) => (args.indexOf(f) >= 0 ? args[args.indexOf(f) + 1] : undefined);
    if (args[0] === "--version") return { code: 0, out: "nmem 0.10.126", err: "" };
    if (a === "bridge connections --help") return { code: 0, out: "", err: "" };
    if (args[0] === "status") return { code: 0, out: JSON.stringify(SELF_HOSTED), err: "" };
    // D755's read-only read: no write target.
    if (args[0] === "context") return { code: 0, out: "{}", err: "" };
    if (a === "bridge setup") return { code: 0, out: JSON.stringify({ state: "selection_needed", backend: "local", candidates: spaces().map((x) => ({ ...x, readers: x.kind === "personal" ? 1 : 5, write_default: x.kind === "personal" })) }), err: "" };
    if (args[0] === "agents" && args[1] === "context" && args[2] === "show") {
      const name = val("--name")!;
      if (opts.showFails?.(name)) return { code: 1, out: "", err: "nmem: the context could not be read" };
      const c = contexts.get(name);
      if (!c) return { code: 0, out: JSON.stringify({ state: "selection_required", configured: false, name }), err: "" };
      return { code: 0, out: JSON.stringify({ state: "unverified", configured: true, name, revision: `rev-${name}`, selection: { scope: { space_id: c.space }, address: { custodian_id: "owner", agent_id: c.agent } } }), err: "" };
    }
    if (args[0] === "agents" && args[1] === "context" && args[2] === "select") {
      const name = val("--name")!;
      const agent = val("--agent-id")!;
      const space = val("--space-id")!;
      contexts.set(name, { space, agent });
      return { code: 0, out: JSON.stringify({ state: "selected", name, revision: `rev-${name}`, selection: { scope: { space_id: space }, address: { agent_id: agent } } }), err: "" };
    }
    if (a.startsWith("bridge connections list --help")) return { code: 0, out: "Options:\n      --include-activity", err: "" };
    if (a.startsWith("bridge connections list")) return { code: 0, out: JSON.stringify({ schema_version: 1, backend: "local", connections: made, next_connection_id: null }), err: "" };
    if (a.startsWith("bridge connections connect")) {
      const ctx = val("--context")!;
      const agent = val("--agent-id")!;
      const space = val("--space-id")!;
      const row = { connection_id: `lc1:${ctx}`, agent_id: agent, state: "active", client_label: ctx, space_id: space };
      made = [...made.filter((r) => r.client_label !== ctx), row];
      contexts.set(ctx, { space, agent });
      return { code: 0, out: localConnect(ctx, space, agent, row.connection_id), err: "" };
    }
    if (args[0] === "--agent-context" && a.includes("bridge setup")) {
      const c = contexts.get(val("--agent-context")!);
      return { code: 0, out: JSON.stringify({ state: "ready", backend: "local", endpoint: { scope: { space_id: c?.space }, address: { agent_id: c?.agent ?? "ducter", custodian_id: "owner" } }, registration_verified: true }), err: "" };
    }
    return { code: 0, out: "{}", err: "" };
  };
  const read = (): BridgeConnectionRecord | undefined => (existsSync(join(data, BRIDGE_CONNECTION_FILE)) ? (JSON.parse(readFileSync(join(data, BRIDGE_CONNECTION_FILE), "utf8")) as BridgeConnectionRecord) : undefined);
  return { data, calls, read, link: createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run, env: { PATH: "" } }) };
}

/** Every `agents context select --space-id <id>` this home ran. */
const selected = (calls: string[][], space: string) => calls.filter((c) => c.includes("context") && c.includes("select") && c.includes("--space-id") && c[c.indexOf("--space-id") + 1] === space);

describe("mem#11928: a Local Bridge's per-Space Contexts", () => {
  test("one Context per readable Space at connect; a known one is never selected again", async () => {
    const r = rig();
    await r.link.connect();
    expect(selected(r.calls, "ws-team")).toHaveLength(1);
    expect(r.read()?.places).toMatchObject([{ spaceId: "ws-team", spaceLabel: "dev team" }]);
    await r.link.recheck();
    expect(selected(r.calls, "ws-team")).toHaveLength(1);
  });

  test("an unknown Local send holds the selection: the recheck waits and says nothing new, then adds it", async () => {
    let spaces = [PERSONAL, TEAM];
    const r = rig({ spaces: () => spaces });
    await r.link.connect();
    expect(selected(r.calls, "ws-team")).toHaveLength(1);
    spaces = [...spaces, NOTES];
    // The partner's bridge client sets this when a Local send's outcome is unknown (mem#11928).
    r.link.holdSelect!(true);
    await r.link.recheck();
    expect(selected(r.calls, "ws-notes")).toHaveLength(0);
    expect(r.read()?.places).toHaveLength(1); // nothing new while it waits
    r.link.holdSelect!(false);
    await r.link.recheck();
    expect(selected(r.calls, "ws-notes")).toHaveLength(1);
    expect(r.read()?.places).toHaveLength(2);
  });

  test("a Context whose state can't be read is never selected blind (it waits, and says nothing new)", async () => {
    const r = rig({ spaces: () => [PERSONAL, TEAM], showFails: (name) => name.includes("dev-team") });
    await r.link.connect();
    expect(selected(r.calls, "ws-team")).toHaveLength(0);
    expect(r.read()?.places ?? []).toHaveLength(0);
    expect(r.read()?.unread ?? []).toHaveLength(0);
  });
});
