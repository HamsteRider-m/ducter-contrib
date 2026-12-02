// issue 284 + nowledge-co/mem#11743: a self-hosted Mem with a Local Bridge. The CLI routing merged
// into nmem 0.10.126 (released on PyPI 2026-11-30), so Ducter gates the
// Local journey on `nmem >= 0.10.126` and says so when the CLI is older. On 0.10.126+ the Local
// backend is named truthfully ("your own server", Local Bridge), the connect uses that exact Space
// and no `--device-label`, the local connection list is this device's Contexts (never "another
// home"), and revoke clears only this device. All over a fake nmem: nothing reaches Mem.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { BRIDGE_CONNECTION_FILE, createBridgeLink, type NmemCall } from "../src/bridge-link.ts";
import { tempDir } from "./helpers.ts";

setDefaultTimeout(30_000);

const HOST = "https://mem.example.com/remote-api";
const SELF_HOSTED = { status: "healthy", mode: "remote", backend: "local", api_url: HOST };

const personal = (id: string, label: string, extra: Record<string, unknown> = {}) => ({ id, label, kind: "personal", readers: 1, write_default: false, ...extra });
const roster = (candidates: object[], state = "selection_needed") => ({ state, candidates });

/** A connect answer in the Local CLI's shape (mem#11743): backend local, an lc1: id, this-device scope. */
function localConnect(ctx: string, spaceId: string, agent: string, id = "lc1:0000000000000000000000000000000000000000000000000000000000000000") {
  return JSON.stringify({
    schema_version: 1,
    backend: "local",
    state: "connected",
    agent_context: ctx,
    selection: { scope: { space_id: spaceId }, address: { agent_id: agent } },
    device_label_scope: "not_registered",
    connection: { connection_id: id, backend: "local", revoke_scope: "this_device_context", state: "active", agent_id: agent, space_id: spaceId, context: ctx, client_label: ctx },
    detail: "This device uses the selected Local Agent Context. Disconnect clears this device's Context; it does not retire the server mailbox or another device's Context.",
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

function lance(opts: { version: string; status?: object; setup?: () => object; setupCtx?: () => object; setupCode?: number; setupErr?: string; setupOut?: string; data?: string; managed?: boolean; connect?: () => { code: number; out: string; err?: string } | undefined }) {
  const data = opts.data ?? freshDir();
  const calls: string[][] = [];
  let made: { connection_id: string; agent_id: string; state: string; client_label: string; space_id: string; home_id?: string; device_label?: string | null }[] = [];
  const run: NmemCall = async (args) => {
    calls.push(args);
    const a = args.join(" ");
    if (args[0] === "--version") return { code: 0, out: `nmem ${opts.version}`, err: "" };
    if (a === "bridge connections --help") return { code: 0, out: "", err: "" };
    if (args[0] === "status") return { code: 0, out: JSON.stringify(opts.status ?? SELF_HOSTED), err: "" };
    if (a === "bridge setup") {
      const s = opts.setup?.() ?? roster([personal("p1", "Only me", { write_default: true })]);
      return { code: opts.setupCode ?? 0, out: opts.setupOut ?? JSON.stringify(s), err: opts.setupErr ?? "" };
    }
    if (a.startsWith("--agent-context") && a.includes("bridge setup")) return { code: 0, out: JSON.stringify(opts.setupCtx?.() ?? { state: "ready", backend: "local", endpoint: { scope: { space_id: "p1" }, address: { agent_id: "ducter", custodian_id: "owner" } }, registration_verified: true, messaging_verified: false, receiving_verified: false }), err: "" };
    if (a === "bridge connections list --help") return { code: 0, out: "Options:\n      --include-activity", err: "" };
    if (a === "bridge connections connect --help") return { code: 0, out: opts.managed ? "Options:\n      --device-label <DEVICE_LABEL>" : "", err: "" };
    // D784 (VERIFIED live on a 0.10.127 Local server, research/private/259 §5.8): the host's own inventory.
    if (opts.managed && a.startsWith("bridge connections list")) {
      return { code: 0, out: JSON.stringify({ backend: "local", coverage: "server_managed", revoke_scope: "server_connection", schema_version: 2, outcome_unknown: false, metadata_available: true, activity_available: true, connections: made.map((r) => ({ connection_kind: "agent_role", identity_birth: "b1", created_at_ms: 1, last_seen_at_ms: 1796180000000, device_label: null, home_id: null, ...r })), next_connection_id: null, legacy_connections: "untracked" }), err: "" };
    }
    if (a.startsWith("bridge connections list")) {
      const rows = opts.setupCode !== undefined && a.includes("connect") ? [] : made;
      return { code: 0, out: JSON.stringify({ schema_version: 1, backend: "local", revoke_scope: "this_device_context", validation: "local_context_only", connections: rows, next_connection_id: null }), err: "" };
    }
    if (a.startsWith("bridge connections connect")) {
      const forced = opts.connect?.();
      if (forced) return { err: "", ...forced };
      const ctx = args[args.indexOf("--context") + 1]!;
      const space = args[args.indexOf("--space-id") + 1]!;
      const agent = args[args.indexOf("--agent-id") + 1]!;
      const label = args.includes("--device-label") ? args[args.indexOf("--device-label") + 1]! : undefined;
      const row = { connection_id: `lc1:${ctx}`, agent_id: agent, state: "active", client_label: label ? ctx : "Device 1a2b3c4d", space_id: space, ...(opts.managed ? { home_id: "home-hel", device_label: label ?? null } : {}) };
      made = [...made.filter((r) => r.connection_id !== row.connection_id), row];
      return { code: 0, out: localConnect(ctx, space, agent, row.connection_id), err: "" };
    }
    if (a.startsWith("bridge connections revoke")) {
      const id = args.at(-1)!;
      made = made.filter((r) => r.connection_id !== id);
      return { code: 0, out: JSON.stringify({ schema_version: 1, backend: "local", connection: { connection_id: id, backend: "local", revoke_scope: "this_device_context", state: "revoked", agent_id: "ducter", space_id: "p1", context: "ducter-on-hel", client_label: "ducter-on-hel" }, detail: "Only this device's Context was cleared. The Local identity and server mailbox remain available to other authorized devices." }), err: "" };
    }
    return { code: 0, out: "{}", err: "" };
  };
  return {
    data,
    calls,
    link: createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run, env: { PATH: "" } }),
    made: () => made,
  };
}

const writes = (calls: string[][]) => calls.filter((c) => !c.includes("--help") && c.includes("connections") && (c.includes("connect") || c.includes("revoke")));

describe("issue 284: the self-hosted Local Bridge journey (#11743, gated on nmem 0.10.126)", () => {
  test("0.10.125 on a self-hosted Local server: local_needs_update, never the Cloud-403 line, never a bridge setup call, no writes", async () => {
    const r = lance({ version: "0.10.125" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "local_needs_update", identity: "ducter", home: "hel", version: "0.10.125", where: "server", server: { host: "mem.example.com", page: "https://mem.example.com/app" }, transport: HOST });
    // The row knows the CLI can't route Local: it doesn't even probe the Cloud route (which would 403).
    expect(r.calls.some((c) => c.join(" ") === "bridge setup")).toBe(false);
    expect(writes(r.calls)).toEqual([]);
    await r.link.connect();
    expect(writes(r.calls)).toEqual([]);
    expect(existsSync(join(r.data, BRIDGE_CONNECTION_FILE))).toBe(false);
  });

  test("0.10.125 with several unmarked places: still local_needs_update (the CLI is the blocker, not the places)", async () => {
    const r = lance({ version: "0.10.125", setup: () => roster([personal("p1", "Only me"), personal("p2", "Only me")]) });
    expect(await r.link.view()).toMatchObject({ state: "local_needs_update" });
    await r.link.pickSpace("p2");
    expect(existsSync(join(r.data, "bridge-space-pick.json"))).toBe(false);
  });

  test("0.10.126 on a self-hosted Local server: ready, backend local, where server (D784: no coverage claimed for Mem)", async () => {
    const r = lance({ version: "0.10.126" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready", identity: "ducter", home: "hel", version: "0.10.126", where: "server", server: { host: "mem.example.com", page: "https://mem.example.com/app" }, transport: HOST, space: { id: "p1", label: "Only me" }, backend: "local" });
    expect(v?.coverage).toBeUndefined();
    expect(writes(r.calls)).toEqual([]);
  });

  // D730: Mem's own answers name the backend; the status only stands in until one has said.
  test("D730: the passive setup's own backend wins over the status's (status local, setup cloud: Cloud, no Local coverage)", async () => {
    const r = lance({ version: "0.10.126", setup: () => ({ ...roster([personal("p1", "Only me", { write_default: true })]), backend: "cloud" }) });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready", backend: "cloud" });
    expect(v?.coverage).toBeUndefined();
  });
  test("D730: a setup that says local is Local even when the status says cloud", async () => {
    // D784: the real passive setup (VERIFIED live on 0.10.127) says `coverage: "authorized_spaces"`; the row claims none.
    const r = lance({ version: "0.10.126", status: { ...SELF_HOSTED, backend: "cloud" }, setup: () => ({ ...roster([personal("p1", "Only me", { write_default: true })]), backend: "local", coverage: "authorized_spaces" }) });
    expect(await r.link.view()).toMatchObject({ state: "ready", backend: "local" });
    await r.link.connect();
    // The connect goes as Local's: no device label, and the record keeps Mem's backend.
    const w = writes(r.calls);
    expect(w[0]).not.toContain("--device-label");
    expect(await r.link.view()).toMatchObject({ state: "connected", backend: "local" });
  });

  test("0.10.126, the person's go: the connect names the exact place, sends no --device-label, and the local list is never 'another home'", async () => {
    const r = lance({ version: "0.10.126", setup: () => roster([personal("p1", "Only me"), personal("p2", "Notes")]) });
    await r.link.pickSpace("p2");
    expect(await r.link.view()).toMatchObject({ state: "ready", space: { id: "p2", label: "Notes" } });
    await r.link.connect();
    const w = writes(r.calls);
    expect(w).toHaveLength(1);
    // No device label: Local connects are this device's Context, and Mem says the label isn't registered.
    expect(w[0]!.slice(w[0]!.indexOf("connect"))).toEqual(["connect", "--space-id", "p2", "--agent-id", "ducter", "--context", "ducter-on-hel"]);
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "connected", backend: "local", space: { id: "p2", label: "Notes" } });
    // A second local Context for another Space the home reads is this device's inventory, never
    // another home answering: no `others`, nothing offered to revoke.
    r.made().push({ connection_id: "lc1:other", agent_id: "ducter", state: "active", client_label: "ducter-on-hel-in-team", space_id: "ws-team" });
    const after = await r.link.view();
    expect(after?.others).toBeUndefined();
  });

  test("0.10.126 disconnect: revoke clears this device's Context; the record is dropped and no write remains", async () => {
    const r = lance({ version: "0.10.126" });
    await r.link.connect();
    expect(existsSync(join(r.data, BRIDGE_CONNECTION_FILE))).toBe(true);
    await r.link.disconnect();
    expect(existsSync(join(r.data, BRIDGE_CONNECTION_FILE))).toBe(false);
    const revokes = r.calls.filter((c) => c.includes("revoke")).map((c) => c.at(-1));
    expect(revokes).toHaveLength(1);
    expect(revokes[0]).toMatch(/^lc1:/);
  });

  test("0.10.126, the Local CLI answers mailbox_unavailable on the confirm: unconfirmed, with a plain line (never a raw Mem code)", async () => {
    const r = lance({
      version: "0.10.126",
      setupCtx: () => ({ state: "mailbox_unavailable", backend: "local", space_id: "p1", detail: "The selected Local Agent mailbox is not active. Preserve this Context and inspect its existing attachment before attempting recovery." }),
    });
    await r.link.connect();
    const v = await r.link.view();
    expect(v?.state).toBe("unconfirmed");
    expect(v?.detail).toBeTruthy();
    // The line is Ducter's own judgement in the person's words, never the CLI's raw code.
    expect(v!.detail).not.toMatch(/mailbox_unavailable|selected Local Agent mailbox/i);
  });

  test("0.10.126, the Local server lacks the capability: local_unsupported with the specific limitation, no writes, no silent no_space", async () => {
    const r = lance({ version: "0.10.126", setupCode: 1, setupOut: JSON.stringify({ error_code: "local_bridge_unsupported_server", message: "This server does not support the Local Bridge.", http_status: 404 }) });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "local_unsupported", identity: "ducter", home: "hel", where: "server", server: { host: "mem.example.com", page: "https://mem.example.com/app" } });
    expect(v?.detail).toBeTruthy();
    expect(writes(r.calls)).toEqual([]);
    await r.link.connect();
    expect(writes(r.calls)).toEqual([]);
  });

  test("a self-hosted Cloud API (backend cloud) with a 403 is still remote_no_bridge on an old CLI", async () => {
    const r = lance({ version: "0.10.125", status: { status: "healthy", mode: "remote", backend: "cloud", api_url: HOST }, setupCode: 1, setupOut: JSON.stringify({ error_code: "cloud_bridge_setup_unavailable", message: "Target endpoint is not exposed in remote mode. Remote mode only exposes memory-center APIs.", http_status: 403 }) });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "remote_no_bridge", where: "server" });
  });

  test("a pick gone from the list asks again on 0.10.126 too; a pick still listed wins over a later mark", async () => {
    const data = freshDir();
    const r = lance({ version: "0.10.126", data, setup: () => roster([personal("p1", "Only me"), personal("p2", "Notes"), personal("p3", "Journal")]) });
    await r.link.pickSpace("p3");
    expect(await r.link.view()).toMatchObject({ state: "ready", space: { id: "p3", label: "Journal" } });
    // p3 disappears on the restart: only p1 (now marked) remains. A gone pick is never carried over.
    const second = lance({ version: "0.10.126", data, setup: () => roster([personal("p1", "Only me", { write_default: true })]) });
    expect(await second.link.view()).toMatchObject({ state: "ready", space: { id: "p1", label: "Only me" } });
  });
});
describe("D784: a 0.10.127 Local server, as the live check saw it (research/private/259 §5)", () => {
  test("its list is the host's own inventory: the connect sends the home's device label", async () => {
    const r = lance({ version: "0.10.127", managed: true });
    expect(await r.link.view()).toMatchObject({ state: "ready", backend: "local" });
    await r.link.connect();
    const w = writes(r.calls);
    expect(w[0]).toContain("--device-label");
    expect(w[0]![w[0]!.indexOf("--device-label") + 1]).toBe("hel");
    expect(await r.link.view()).toMatchObject({ state: "connected" });
  });

  test("another computer's Ducter on the same identity is another home (D324 on Local), never connected over silently", async () => {
    const r = lance({ version: "0.10.127", managed: true });
    // Another home connected the identity first: its own home_id and device label, Mem's own label.
    r.made().push({ connection_id: "ld1:other", agent_id: "ducter", state: "active", client_label: "Device 9f8e7d6c", space_id: "p1", home_id: "home-lab", device_label: "lab" });
    const v = await r.link.view();
    expect(v?.others).toEqual([expect.objectContaining({ label: "Device 9f8e7d6c", home: "lab" })]);
    await r.link.connect();
    expect(writes(r.calls)).toEqual([]); // only 改由这台收 connects beside another home (D324)
  });

  test("a 0.10.126 list (this device's Contexts) still never shows another home", async () => {
    const r = lance({ version: "0.10.126" });
    r.made().push({ connection_id: "lc1:other", agent_id: "ducter", state: "active", client_label: "ducter-on-hel-in-team", space_id: "ws-team" });
    expect((await r.link.view())?.others).toBeUndefined();
  });

  test("a connect answered mailbox_transport_disabled says the server's mailbox is off (local_unsupported), and 再看一次 lets the person try again", async () => {
    let off = true;
    const r = lance({ version: "0.10.127", managed: true, connect: () => (off ? { code: 1, out: JSON.stringify({ error_code: "mailbox_transport_disabled", detail: "Local mailbox communication is not enabled", http_status: 501 }) } : undefined) });
    await r.link.connect();
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "local_unsupported", backend: "local" });
    expect(v?.detail).toContain("Local mailbox communication is not enabled");
    expect(existsSync(join(r.data, BRIDGE_CONNECTION_FILE))).toBe(false);
    off = false;
    await r.link.lookAgain();
    expect(await r.link.view()).toMatchObject({ state: "ready" });
    await r.link.connect();
    expect(await r.link.view()).toMatchObject({ state: "connected" });
  });
});

// D-PENDING (research/private/259 §5.8): the Settings note says what 断开 reaches from Mem's own
// word on the connection list, never from the backend alone.
describe("what disconnect reaches on Local, in Mem's word", () => {
  test("0.10.127, the server's own inventory: revoke reaches the server", async () => {
    const r = lance({ version: "0.10.127", managed: true });
    await r.link.connect();
    expect(await r.link.view()).toMatchObject({ state: "connected", backend: "local", revoke: "server" });
  });
  test("0.10.126, this device's Contexts: revoke clears only this computer", async () => {
    const r = lance({ version: "0.10.126" });
    await r.link.connect();
    expect(await r.link.view()).toMatchObject({ state: "connected", backend: "local", revoke: "device" });
  });
  test("before a connect nothing is claimed", async () => {
    const r = lance({ version: "0.10.127", managed: true });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready" });
    expect(v?.revoke).toBeUndefined();
  });
});
