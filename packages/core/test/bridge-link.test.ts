// D205: Settings › 伙伴's one-tap Bridge connection for the persona, over a FAKE nmem
// (packages/partner/eval/fake-bridge-nmem.ts, in the shapes of nmem 0.10.118-rc2). Nothing here
// reaches Mem. What is checked: the capability check, the exact connect argv (the one personal
// place's id, never a guessed one), each registered refusal said as its own reason with nothing
// else tried, connected → the context that turns the partner's Bridge on, disconnect, old nmem.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ServerFrame } from "@ducter/protocol";
import { BRIDGE_CONNECTION_FILE, createBridgeLink, whereCard, whereOf, errorCodeIn, httpStatusIn, nmemCall, parseNmemVersion, pipxCmd, personalSpace, refusalOf, REFUSALS, versionConnects, type MemExec, type NmemCall } from "../src/bridge-link.ts";
import { connectLinkOk, installPlan, type MemSys } from "../src/mem-cli.ts";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

// Each fake nmem call starts a bun process: under a full, loaded run a test can pass 5 s.
setDefaultTimeout(30_000);
const FAKE = resolve(import.meta.dir, "../../partner/eval/fake-bridge-nmem.ts");
let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function rig(env: Record<string, string> = {}, now?: () => number, extra: Partial<Parameters<typeof createBridgeLink>[0]> = {}) {
  const t = tempDir();
  stops.push(t.cleanup);
  const bin = join(t.dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\nexec bun ${FAKE} "$@"\n`);
  chmodSync(bin, 0o755);
  const state = join(t.dir, "state.json");
  writeFileSync(state, JSON.stringify({ identities: {}, messages: [], seq: 0 }));
  const argvLog = join(t.dir, "argv.log");
  const fullEnv = { PATH: process.env.PATH ?? "", NMEM_CLI_PATH: bin, NMEM_FAKE_BRIDGE_STATE: state, NMEM_FAKE_ARGV_LOG: argvLog, ...env };
  const calls = (): string[][] => (existsSync(argvLog) ? readFileSync(argvLog, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  const data = join(t.dir, "data");
  mkdirSync(data);
  let changes = 0;
  const link = createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run: nmemCall({ bin, env: fullEnv }), env: fullEnv, ...(now ? { now } : {}), ...extra });
  link.onChange(() => changes++);
  return { link, calls, data, bin, fullEnv, changes: () => changes, state };
}
const writes = (calls: string[][]) => calls.filter((c) => !c.includes("--help") && c.includes("connections") && (c.includes("connect") || c.includes("revoke")));

describe("D369: a mailbox Mem must sort out on its side", () => {
  test("the connected view says it with Mem's code while the partner says so, and not after", async () => {
    let trouble: { code: string } | undefined = { code: "cloud_mailbox_own_source_unreconciled" };
    const r = rig({}, undefined, { trouble: () => trouble });
    await r.link.connect();
    expect(await r.link.view()).toMatchObject({ state: "connected", stuck: { code: "cloud_mailbox_own_source_unreconciled" } });
    trouble = undefined;
    expect((await r.link.view())?.stuck).toBeUndefined();
  });
});

describe("pieces", () => {
  test("version: 0.10.118 and its pre-releases have `bridge connections`; 0.10.117 doesn't", () => {
    expect(parseNmemVersion("nmem 0.10.118-rc2")).toEqual([0, 10, 118]);
    expect(versionConnects(parseNmemVersion("nmem 0.10.118-rc2"))).toBe(true);
    expect(versionConnects([0, 10, 117])).toBe(false);
    expect(versionConnects([0, 11, 0])).toBe(true);
    expect(versionConnects(undefined)).toBe(false);
  });
  test("the one personal place, or none (none listed, or two: never a guess)", () => {
    const c = (kind: string, id: string, write_default = false) => ({ id, label: kind === "personal" ? "Only me" : id, kind, write_default });
    expect(personalSpace({ candidates: [c("team", "t"), c("personal", "p")] })).toEqual({ id: "p", label: "Only me" });
    expect(personalSpace({ candidates: [c("team", "t")] })).toBeUndefined();
    expect(personalSpace({ candidates: [c("personal", "p"), c("personal", "q")] })).toBeUndefined();
    expect(personalSpace({ candidates: [c("personal", "p", true), c("personal", "q", false)] })).toEqual({ id: "p", label: "Only me" });
    expect(personalSpace({ candidates: [c("personal", "p", true), c("personal", "q", true)] })).toBeUndefined();
    expect(personalSpace({ state: "enable_needed" })).toBeUndefined();
  });
  test("#277: whereOf distinguishes self-hosted remote server from local app on this computer", () => {
    expect(whereOf("cloud")).toBe("cloud");
    expect(whereOf("cloud", { mode: "remote", apiUrl: "https://cloud.nowledge.co" })).toBe("cloud");
    expect(whereOf("local")).toBe("local");
    expect(whereOf("local", { mode: "local", apiUrl: "http://127.0.0.1:14242" })).toBe("local");
    expect(whereOf("local", { mode: "remote", apiUrl: "https://nmem.example/remote-api" })).toBe("server");
    expect(whereOf("local", { mode: "remote" })).toBe("server");
  });
  test("the policy_invalid family has one line, by exact code or a suffix", () => {
    expect(refusalOf("cloud_bridge_setup_policy_invalid")).toBe("policy_invalid");
    expect(refusalOf("cloud_bridge_setup_policy_invalid_scope")).toBe("policy_invalid");
    expect(refusalOf("cloud_bridge_setup_role_control_denied")).toBe("control_denied");
    expect(refusalOf("cloud_bridge_setup_a_new_refusal")).toBeUndefined();
  });
  test("a refusal's code, wherever the CLI printed it", () => {
    expect(errorCodeIn('{"error_code":"cloud_bridge_setup_role_lifetime_inactive","http_status":403}', "")).toBe("cloud_bridge_setup_role_lifetime_inactive");
    expect(errorCodeIn("", 'warn\n{"upstream":{"error_code":"cloud_bridge_setup_binding_conflict"}}')).toBe("cloud_bridge_setup_binding_conflict");
    expect(errorCodeIn("", "connection reset")).toBeUndefined();
  });
});

describe("the link over a fake nmem", () => {
  test("an older nmem: one line, update Mem on the home; nothing else is run", async () => {
    const r = rig({ NMEM_FAKE_VERSION: "0.10.116" });
    // The fake's copy isn't one Ducter can place (not the app's, pipx, uv or pip): the line alone.
    expect(await r.link.view()).toEqual({ state: "update_mem", identity: "ducter", home: "hel", version: "0.10.116", canRun: false, need: "other" });
    await r.link.connect();
    expect(writes(r.calls())).toEqual([]);
    // Only the version and the help probe: no setup, no list.
    expect(r.calls().every((c) => c.includes("--version") || c.join(" ").includes("bridge connections --help"))).toBe(true);
  });

  test("ready: what 接上 will do, read passively", async () => {
    const r = rig();
    expect(await r.link.view()).toEqual({ state: "ready", identity: "ducter", space: { id: "fake-space", label: "Only me" }, placeWhy: "mem_default", home: "hel", version: "0.10.118", where: "cloud" });
    expect(writes(r.calls())).toEqual([]);
    expect(r.calls().some((c) => c.includes("--enable"))).toBe(false);
    expect(r.link.context()).toBeUndefined();
  });

  test("connect: the exact argv, the passive check, then on (and Disconnect undoes it)", async () => {
    const r = rig();
    await r.link.view();
    await r.link.connect();
    expect(writes(r.calls())).toEqual([["--json", "bridge", "connections", "connect", "--space-id", "fake-space", "--agent-id", "ducter", "--context", "ducter-on-hel"]]);
    const after = r.calls().slice(r.calls().findIndex((c) => c.includes("connect") && !c.includes("--help")) + 1);
    expect(after[0]).toEqual(["--json", "--agent-context", "ducter-on-hel", "bridge", "setup"]);
    expect(r.link.context()).toBe("ducter-on-hel");
    // D757: the connected view says where this home reads (the connection's own place first,
    // then each per-Space reader the fake's discover made) and when the last message arrived.
    const cv = await r.link.view();
    expect(cv).toMatchObject({ state: "connected", identity: "ducter", space: { id: "fake-space", label: "Only me" }, home: "hel", version: "0.10.118", where: "cloud" });
    expect(cv?.reads?.[0]).toEqual({ id: "fake-space", label: "Only me" });
    expect(cv?.reads?.length).toBe(3); // the connection's own place, then the fake's two other Spaces
    expect(cv?.wide).toBeUndefined();
    expect(r.changes()).toBeGreaterThanOrEqual(2); // connecting…, then connected
    const kept = JSON.parse(readFileSync(join(r.data, BRIDGE_CONNECTION_FILE), "utf8"));
    expect(kept).toMatchObject({ context: "ducter-on-hel", agentId: "ducter", spaceId: "fake-space", confirmed: true });

    await r.link.disconnect();
    expect(writes(r.calls()).at(-1)).toEqual(["--json", "bridge", "connections", "revoke", kept.connectionId]);
    expect(r.link.context()).toBeUndefined();
    expect(existsSync(join(r.data, BRIDGE_CONNECTION_FILE))).toBe(false);
    expect((await r.link.view())?.state).toBe("ready");
  });

  test("D333: the identity's card says where this home reads; never over the person's own words, never on a profile Ducter didn't enroll", async () => {
    const card = (r: ReturnType<typeof rig>) => JSON.parse(readFileSync(r.state, "utf8")).agents.ducter.description as string | undefined;
    const seed = (r: ReturnType<typeof rig>, a: Record<string, string>) => {
      const s = JSON.parse(readFileSync(r.state, "utf8"));
      writeFileSync(r.state, JSON.stringify({ ...s, agents: { ducter: { name: "Ducter", ...a } } }));
    };
    // Enrolled by Ducter with its own words: kept current on connect, then left alone (once per place).
    const r = rig();
    seed(r, { source_app: "ducter", description: "Ducter, a personal AI partner. Its conversation and its tasks write to Mem as this identity." });
    await r.link.connect();
    // D338: it names the Spaces it reads, and says any other isn't read yet.
    expect(card(r)).toBe(whereCard("hel", r.link.places!()!.places.map((p) => p.spaceLabel)));
    expect(card(r)).toContain('only in the Spaces "Only me", ');
    expect(card(r)).toContain("on its home computer hel, and replies in the Space the message came from. A message sent to it in any other Space is not read yet");
    await r.link.recheck();
    expect(r.calls().filter((c) => c.includes("agents") && c.includes("set")).length).toBe(1);
    // The person wrote their own description: untouched.
    const own = rig();
    seed(own, { source_app: "ducter", description: "My partner on hel." });
    await own.link.connect();
    expect(card(own)).toBe("My partner on hel.");
    // An identity the person brought (another app's): untouched.
    const theirs = rig();
    seed(theirs, { source_app: "claude-code" });
    await theirs.link.connect();
    expect(card(theirs)).toBeUndefined();
    expect(theirs.calls().some((c) => c.includes("agents") && c.includes("set"))).toBe(false);
  });

  test("D334: the home reads in every Space the identity is in: one local context each, found at connect and again at the recheck", async () => {
    const SPACES = [
      { id: "personal-weyl", label: "Only me", kind: "personal" },
      { id: "ws-everyone", label: "Everyone", kind: "team" },
      { id: "ws-dev", label: "dev team", kind: "team" },
      { id: "ws-locked", label: "Board", kind: "team" },
    ];
    const r = rig({ NMEM_FAKE_SELECT_REFUSE: "ws-locked" });
    const s0 = JSON.parse(readFileSync(r.state, "utf8"));
    writeFileSync(r.state, JSON.stringify({ ...s0, spaces: SPACES, everywhere: ["ducter"] }));
    // The connection is made in the person's own place, as before; the identity is a contact in every Space.
    await r.link.connect();
    expect(r.link.context()).toBe("ducter-on-hel");
    const where = r.link.places!()!;
    expect(where.wide).toBe(false);
    expect(where.places.map((p) => [p.context, p.spaceId])).toEqual([
      ["ducter-on-hel", "personal-weyl"],
      ["ducter-on-hel-in-everyone", "ws-everyone"],
      ["ducter-on-hel-in-dev-team", "ws-dev"],
    ]);
    // Each by `agents context select` for this identity in that exact Space; never a connect or --enable.
    const selects = r.calls().filter((c) => c.includes("select"));
    expect(selects[0]).toEqual(["--json", "agents", "context", "select", "--name", "ducter-on-hel-in-everyone", "--agent-id", "ducter", "--space-id", "ws-everyone"]);
    expect(writes(r.calls()).length).toBe(1); // the one connect
    expect(r.calls().some((c) => c.includes("--enable"))).toBe(false);
    // The Space Mem refused: one quiet problem row, by its name.
    expect((await r.link.view())?.unread).toEqual([{ label: "Board", code: "cloud_bridge_setup_role_attachment_mismatch", status: 403 }]);
    // The recheck: a new Space is read too, a gone one dropped; known ones aren't selected again.
    const s1 = JSON.parse(readFileSync(r.state, "utf8"));
    writeFileSync(r.state, JSON.stringify({ ...s1, spaces: [...SPACES.filter((x) => x.id !== "ws-dev"), { id: "ws-new", label: "Launch", kind: "team" }] }));
    const n = r.calls().filter((c) => c.includes("select")).length;
    const changes = r.changes();
    await r.link.recheck();
    expect(r.link.places!()!.places.map((p) => p.spaceId)).toEqual(["personal-weyl", "ws-everyone", "ws-new"]);
    expect(r.calls().filter((c) => c.includes("select")).slice(n).map((c) => c.at(-1))).toEqual(["ws-locked", "ws-new"]);
    expect(r.changes()).toBeGreaterThan(changes); // the partner makes a new client
  });

  test("D338: a Space Mem answers 404 for is unread with its status, tried once a day or with another nmem; the card names only the Spaces read", async () => {
    // hel, nmem 0.10.120 (VERIFIED 2026-11-17): `agents context select` in every non-personal Space says HTTP 404.
    const SPACES = [
      { id: "personal-weyl", label: "Only me", kind: "personal" },
      { id: "ws-all", label: "all", kind: "team" },
      { id: "ws-everyone", label: "Everyone", kind: "team" },
      { id: "ws-dev", label: "dev team", kind: "team" },
    ];
    let t = Date.parse("2026-11-17T10:00:00Z");
    const r = rig({ NMEM_FAKE_SELECT_404: "ws-all,ws-everyone" }, () => t);
    const s0 = JSON.parse(readFileSync(r.state, "utf8"));
    writeFileSync(r.state, JSON.stringify({ ...s0, spaces: SPACES, everywhere: ["ducter"], agents: { ducter: { name: "Ducter", source_app: "ducter", description: "Ducter, a personal AI partner." } } }));
    await r.link.connect();
    const rec = () => JSON.parse(readFileSync(join(r.data, BRIDGE_CONNECTION_FILE), "utf8"));
    expect(rec().unread).toEqual([
      { spaceId: "ws-all", spaceLabel: "all", status: 404, at: new Date(t).toISOString(), nmem: "0.10.118" },
      { spaceId: "ws-everyone", spaceLabel: "Everyone", status: 404, at: new Date(t).toISOString(), nmem: "0.10.118" },
    ]);
    expect((await r.link.view())?.unread).toEqual([
      { label: "all", status: 404 },
      { label: "Everyone", status: 404 },
    ]);
    // The card names the Spaces read, and says plainly any other isn't read yet.
    const card = () => JSON.parse(readFileSync(r.state, "utf8")).agents.ducter.description as string;
    expect(card()).toBe(whereCard("hel", ["Only me", "dev team"]));
    expect(card()).toContain('only in the Spaces "Only me" and "dev team"');
    expect(card()).toContain("A message sent to it in any other Space is not read yet");
    expect(card()).not.toContain("every Space");
    // Never a connection per Space: the one connect, in the person's own place.
    expect(writes(r.calls())).toEqual([["--json", "bridge", "connections", "connect", "--space-id", "personal-weyl", "--agent-id", "ducter", "--context", "ducter-on-hel"]]);
    const selectsIn = (from: number) => r.calls().slice(from).filter((c) => c.includes("select")).map((c) => c.at(-1));
    // The recheck half an hour later: the 404 Spaces are not asked again.
    let n = r.calls().length;
    t += 30 * 60_000;
    await r.link.recheck();
    expect(selectsIn(n)).toEqual([]);
    // A day on: asked once more each (still 404).
    n = r.calls().length;
    t += 24 * 3_600_000;
    await r.link.recheck();
    expect(selectsIn(n)).toEqual(["ws-all", "ws-everyone"]);
    // Another nmem (and Mem now lets `all` be read): asked at once; the card names it too.
    n = r.calls().length;
    t += 6 * 60_000; // past the 5-minute version cache
    r.fullEnv.NMEM_FAKE_VERSION = "0.10.121";
    r.fullEnv.NMEM_FAKE_SELECT_404 = "ws-everyone";
    await r.link.recheck();
    expect(selectsIn(n)).toEqual(["ws-all", "ws-everyone"]);
    expect(rec().unread).toEqual([{ spaceId: "ws-everyone", spaceLabel: "Everyone", status: 404, at: new Date(t).toISOString(), nmem: "0.10.121" }]);
    expect(card()).toBe(whereCard("hel", ["Only me", "all", "dev team"]));
  });

  test("D338: the card's words, and an HTTP status wherever nmem printed it", () => {
    expect(whereCard("hel")).toContain("in every Space it is in");
    expect(whereCard("hel", ["Only me"])).toContain('only in the Space "Only me", on its home computer hel');
    expect(whereCard("hel", ["Only me"])).toContain("send to it in that one.");
    expect(whereCard("hel", ["Only me", "a", "b"])).toContain('only in the Spaces "Only me", "a" and "b"');
    expect(httpStatusIn("", "error: Bridge request failed: HTTP 404 Not Found (response body could not be verified)")).toBe(404);
    expect(httpStatusIn('{"error_code":"x","http_status":403}', "")).toBe(403);
    expect(httpStatusIn("", "error: refused")).toBeUndefined();
  });

  test("D334: once Mem reads every Space with one inbox (#10402), the connection's context alone", async () => {
    const r = rig({ NMEM_FAKE_WIDE: "1" });
    await r.link.connect();
    expect(r.link.places!()).toEqual({ wide: true, places: [{ context: "ducter-on-hel", spaceId: "fake-space", spaceLabel: "Only me" }] });
    expect(r.calls().some((c) => c.includes("select"))).toBe(false);
  });

  test("nmem 0.10.118: setup can't find a connected context; the saved context and the inbox confirm it instead", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    const bin = join(t.dir, "nmem");
    writeFileSync(bin, `#!/bin/sh\nexec bun ${FAKE} "$@"\n`);
    chmodSync(bin, 0o755);
    const state = join(t.dir, "state.json");
    writeFileSync(state, JSON.stringify({ identities: {}, messages: [], seq: 0 }));
    const env = { PATH: process.env.PATH ?? "", NMEM_CLI_PATH: bin, NMEM_FAKE_BRIDGE_STATE: state };
    const real = nmemCall({ bin, env });
    const seen: string[][] = [];
    let inboxWorks = true;
    const run: NmemCall = async (args) => {
      seen.push(args);
      if (args.includes("--agent-context") && args.at(-1) === "setup") return { code: 1, out: "", err: 'error: agent context "ducter" was not found\n' };
      if (args[0] === "agents" && args[1] === "context" && args[2] === "show")
        return { code: 0, out: JSON.stringify({ name: "ducter", selection: { scope: { space_id: "fake-space" }, address: { agent_id: "ducter", custodian_id: "m-1" } } }), err: "" };
      if (args.includes("inbox") && !inboxWorks) return { code: 1, out: "", err: "error: refused\n" };
      if (args.includes("inbox")) return { code: 0, out: JSON.stringify({ messages: [], next: "" }), err: "" };
      return real(args);
    };
    const connected = async (name: string) => {
      const data = join(t.dir, name);
      mkdirSync(data);
      const link = createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run, env });
      await link.view();
      await link.connect();
      return JSON.parse(readFileSync(join(data, BRIDGE_CONNECTION_FILE), "utf8"));
    };
    expect(await connected("a")).toMatchObject({ context: "ducter-on-hel", confirmed: true });
    expect(seen.some((a) => a[0] === "agents" && a.includes("show"))).toBe(true);
    // A context whose inbox doesn't answer stays unconfirmed.
    inboxWorks = false;
    writeFileSync(state, JSON.stringify({ identities: {}, messages: [], seq: 0 }));
    expect(await connected("b")).toMatchObject({ confirmed: false });
  });

  test("DUCTER_BRIDGE_CONTEXT names the context it saves", async () => {
    const r = rig({ DUCTER_BRIDGE_CONTEXT: "ducter-bridge" });
    await r.link.view();
    await r.link.connect();
    expect(writes(r.calls())[0]).toEqual(["--json", "bridge", "connections", "connect", "--space-id", "fake-space", "--agent-id", "ducter", "--context", "ducter-bridge"]);
    expect(r.link.context()).toBe("ducter-bridge");
  });

  for (const [code, reason] of Object.entries(REFUSALS))
    test(`refused ${code}: said as ${reason}, nothing else tried`, async () => {
      const r = rig({ NMEM_FAKE_REFUSE: code });
      await r.link.view();
      await r.link.connect();
      expect(await r.link.view()).toEqual({ state: "refused", reason, identity: "ducter", space: { id: "fake-space", label: "Only me" } });
      // One connect, with the persona's identity and the personal place: no other identity, place or key.
      expect(writes(r.calls())).toEqual([["--json", "bridge", "connections", "connect", "--space-id", "fake-space", "--agent-id", "ducter", "--context", "ducter-on-hel"]]);
      expect(r.calls().some((c) => c.includes("--enable") || c.includes("select-cloud") || c.includes("keys") || c.includes("enroll"))).toBe(false);
      expect(r.link.context()).toBeUndefined();
    });

  test(`no single personal place (none): nothing offered, connect runs nothing`, async () => {
      const r = rig({ NMEM_FAKE_SPACES: "none" });
      expect(await r.link.view()).toEqual({ state: "no_space", identity: "ducter", home: "hel", version: "0.10.118", where: "cloud" });
      await r.link.connect();
      expect(writes(r.calls())).toEqual([]);
    });

  // issue 284: two personal places, both marked write_default (Mem's own "two defaults", ambiguous): the
  // person is asked, never a guess and never the false no_space "make one" line.
  test("several personal places with no single mark (two): pick_space asks with both; connect runs nothing", async () => {
    const r = rig({ NMEM_FAKE_SPACES: "two" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "pick_space", identity: "ducter", home: "hel", version: "0.10.118", where: "cloud" });
    expect(v!.candidates).toEqual([
      { id: "fake-space", label: "Only me", fact: { kind: "id", text: "fake-space" } },
      { id: "fake-space-2", label: "Only me", fact: { kind: "id", text: "fake-space-2" } },
    ]);
    await r.link.connect();
    expect(writes(r.calls())).toEqual([]);
  });

  test("a connection revoked elsewhere is dropped at the next look", async () => {
    const r = rig();
    await r.link.view();
    await r.link.connect();
    const s = JSON.parse(readFileSync(r.state, "utf8"));
    s.connections[0].state = "revoked";
    writeFileSync(r.state, JSON.stringify(s));
    // A new link (a restart) verifies once with the read-only list.
    const again = createBridgeLink({ dataDir: r.data, identity: () => "ducter", home: () => "hel", run: nmemCall({ bin: r.bin, env: r.fullEnv }), env: r.fullEnv });
    const dropped = new Promise<void>((res) => again.onChange(res));
    await again.view();
    await dropped;
    expect(again.context()).toBeUndefined();
  });

  test("DUCTER_BRIDGE=1 pins it on (no disconnect here); DUCTER_BRIDGE=0 shows nothing", async () => {
    const on = rig({ DUCTER_BRIDGE: "1", DUCTER_BRIDGE_CONTEXT: "ducter-test" });
    expect(await on.link.view()).toEqual({ state: "connected", identity: "ducter", pinned: true });
    expect(on.calls()).toEqual([]);
    const off = rig({ DUCTER_BRIDGE: "0" });
    expect(await off.link.view()).toBeUndefined();
  });

  test("memory off: nothing shows, nothing runs", async () => {
    const r = rig();
    const link = createBridgeLink({ dataDir: r.data, identity: () => undefined, memoryOn: () => false, home: () => "hel", run: nmemCall({ bin: r.bin, env: r.fullEnv }), env: r.fullEnv });
    expect(await link.view()).toBeUndefined();
    await link.installMem();
    await link.connect();
    expect(r.calls()).toEqual([]);
  });

  test("no identity bound yet: the persona's own id is named (D141)", async () => {
    const r = rig();
    const link = createBridgeLink({ dataDir: r.data, identity: () => undefined, fallbackIdentity: () => "ducter", home: () => "hel", run: nmemCall({ bin: r.bin, env: r.fullEnv }), env: r.fullEnv });
    expect((await link.view())?.state).toBe("ready");
    await link.connect();
    expect(writes(r.calls())[0]).toContain("ducter");
  });

  test("Mem's side unavailable (503, outcome unknown): a plain reason, never Mem's agent-facing words", async () => {
    const r = rig({ NMEM_FAKE_REFUSE: "cloud_bridge_setup_unavailable" });
    await r.link.view();
    await r.link.connect();
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "refused", reason: "unavailable" });
    expect(JSON.stringify(v)).not.toMatch(/mint|Stop|backend/);
  });

  test("an unregistered code: its own field for 详情, never a `Nowledge Mem: <code>` line", async () => {
    const r = rig({ NMEM_FAKE_REFUSE: "cloud_bridge_setup_a_new_refusal" });
    await r.link.view();
    await r.link.connect();
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "failed", code: "cloud_bridge_setup_a_new_refusal" });
    expect(v).not.toHaveProperty("detail");
    expect(JSON.stringify(v)).not.toContain("Nowledge Mem: cloud_bridge_setup_");
  });

  test("not signed in: sign_in; a bad link runs nothing; a used one says so; a good one signs in, then ready", async () => {
    const r = rig({ NMEM_FAKE_SIGNED_OUT: "1" });
    let ready = 0;
    r.link.onMemReady(() => ready++);
    expect(await r.link.view()).toEqual({ state: "sign_in", identity: "ducter", home: "hel", version: "0.10.118", getLink: { at: "cloud", url: "https://cloud.nowledge.co/app/settings/integrations" } });
    await r.link.signInMem("just some words");
    expect(await r.link.view()).toMatchObject({ state: "sign_in", signIn: "bad" });
    expect(r.calls().some((c) => c.includes("connect") && !c.includes("connections"))).toBe(false);
    await r.link.signInMem("https://cloud.example/app?nmem_connect=nmem_ct_used");
    expect(await r.link.view()).toMatchObject({ state: "sign_in", signIn: "used" });
    await r.link.signInMem("https://cloud.example/app?nmem_connect=nmem_ct_fresh");
    // Credential only: no AI tool's settings change.
    expect(r.calls().find((c) => c.some((x) => x.includes("nmem_ct_fresh")))).toEqual(["--json", "connect", "--skip-tools", "https://cloud.example/app?nmem_connect=nmem_ct_fresh"]);
    expect(ready).toBe(1);
    expect((await r.link.view())?.state).toBe("ready");
    expect(JSON.stringify(await r.link.view())).not.toContain("nmem_ct_");
  });

  test("D370: the whole prompt Mem copies signs the home in with the link made from it", async () => {
    const r = rig({ NMEM_FAKE_SIGNED_OUT: "1" });
    const token = `nmem_ct_${"5a".repeat(32)}`; // made up
    const prompt = `Connect Nowledge Mem for this AI tool.\nStep 1: Redeem the one-time connect link (single use, expires in 15 minutes):\nPOST https://cloud.example/api/remote-access/redeem-connect-token\nBody: {"token":"${token}"}\nStep 2: nmem config client set --url https://cloud.example --api-key <api_key from step 1>`;
    await r.link.view();
    await r.link.signInMem(prompt);
    expect(r.calls().find((c) => c.some((x) => x.includes(token)))).toEqual(["--json", "connect", "--skip-tools", `https://cloud.example/app?nmem_connect=${token}`]);
    expect((await r.link.view())?.state).toBe("ready");
    expect(JSON.stringify(await r.link.view())).not.toContain(token);
  });

  test("D269: Mem on this computer that offers no place to connect: local_mem, after asking it", async () => {
    // #277: the real local app shape: mode local over a loopback api_url (never mode remote).
    const r = rig({ NMEM_FAKE_BACKEND: "local", NMEM_FAKE_MODE: "local", NMEM_FAKE_API_URL: "http://127.0.0.1:14242", NMEM_FAKE_LOCAL_BRIDGE: "off" });
    expect(await r.link.view()).toEqual({ state: "local_mem", identity: "ducter", home: "hel", version: "0.10.118", where: "local" });
    expect(r.calls().some((c) => c.includes("setup"))).toBe(true); // asked, never assumed
  });

  test("D269: Mem on this computer (the app, a Vault) connects like the cloud's, in its one place", async () => {
    const r = rig({ NMEM_FAKE_BACKEND: "local", NMEM_FAKE_MODE: "local", NMEM_FAKE_API_URL: "http://127.0.0.1:14242" });
    expect(await r.link.view()).toMatchObject({ state: "ready", space: { label: "My vault" }, where: "local" });
    await r.link.connect();
    expect((await r.link.view())?.state).toBe("connected");
    expect(r.calls().find((c) => !c.includes("--help") && c.includes("connections") && c.includes("connect"))).toContain("--space-id");
  });

  test("#277: self-hosted remote mode (mode=remote, backend=local) reports where=server and never blames this computer as local_mem", async () => {
    const r = rig({
      NMEM_FAKE_BACKEND: "local",
      NMEM_FAKE_MODE: "remote",
      NMEM_FAKE_API_URL: "https://nmem.example/remote-api",
      NMEM_FAKE_SPACES: "two",
      // issue 284: the Local Bridge journey is gated on mem#11743's CLI (0.10.126); older is local_needs_update.
      NMEM_FAKE_VERSION: "0.10.126",
    });
    expect(await r.link.view()).toMatchObject({ state: "pick_space", where: "server", backend: "local", server: { host: "nmem.example", page: "https://nmem.example/app" } }); // issue 284: several places, none marked: asked, never local_mem
  });

  test("Local Bridge keeps per-Space contexts even when CLI help advertises a wide inbox", async () => {
    const r = rig({ NMEM_FAKE_BACKEND: "local" });
    await r.link.connect();
    expect(r.link.places?.()?.wide).toBe(false);
    expect(r.calls().some((c) => c.includes("inbox") && c.includes("--help"))).toBe(false);
  });
});

describe("D225: the home's own nmem, put in or updated on the tap", () => {
  // A home with no nmem: `run` can't start it; the installer is recorded, never run for real.
  function sysOf(files: Record<string, string>, tools: Record<string, string>, o: { home?: string; uid?: number; platform?: NodeJS.Platform } = {}): MemSys {
    return {
      which: (cmd) => tools[cmd],
      exists: (p) => p in files,
      read: (p) => files[p],
      list: (d) => [...new Set(Object.keys(files).filter((p) => p.startsWith(d + "/")).map((p) => p.slice(d.length + 1).split("/")[0]!))],
      real: (p) => p,
      home: o.home ?? "/home/u",
      platform: o.platform ?? "linux",
      uid: o.uid ?? 1000,
    };
  }
  // `python` is what PY_PROBE answers ("ok", "managed", "nopip"); `sudo`: `sudo -n true` works.
  function homeRig(o: { files?: Record<string, string>; tools?: Record<string, string>; version?: string; signedIn?: boolean; installOk?: boolean; python?: "ok" | "managed" | "nopip"; sudo?: boolean; uid?: number; pipxInstallOk?: boolean; latest?: boolean }) {
    const t = tempDir();
    stops.push(t.cleanup);
    const files = { ...(o.files ?? {}) };
    const tools = { ...(o.tools ?? {}) };
    let version = o.version;
    let updateAvailable = !!o.latest;
    const execs: string[][] = [];
    const env: Record<string, string | undefined> = { PATH: "/usr/bin:/bin" };
    // In the shape of nmem 0.10.118's `--json status` (research/69): mode, backend, update.
    const run: NmemCall = async (args) => {
      if (!version) return undefined;
      if (args[0] === "--version") return { code: 0, out: `nmem ${version}`, err: "" };
      if (args.join(" ") === "bridge connections --help") return { code: 2, out: "", err: "unrecognized" };
      if (args[0] === "status")
        return o.signedIn === false
          ? { code: 1, out: "", err: "unreachable" }
          : { code: 0, out: JSON.stringify({ status: "healthy", cli_version: version, mode: "remote", backend: "cloud", update: { current: version, latest: "0.10.119", update_available: updateAvailable, command: "pipx upgrade nmem-cli" } }), err: "" };
      if (args.join(" ") === "bridge setup") return { code: 0, out: JSON.stringify({ candidates: [{ id: "p1", label: "Only me", kind: "personal" }] }), err: "" };
      return { code: 1, out: "", err: "not in this rig" };
    };
    const exec: MemExec = async (argv) => {
      execs.push(argv);
      if (argv.includes("-c")) return o.python ? { code: 0, out: `${o.python}\n`, err: "" } : { code: 127, out: "", err: "no python" };
      if (argv.join(" ") === "sudo -n true") return o.sudo ? { code: 0, out: "", err: "" } : { code: 1, out: "", err: "sudo: a password is required" };
      if (argv.some((a) => a.endsWith("apt-get"))) {
        tools.pipx = "/usr/bin/pipx";
        return { code: 0, out: "Setting up pipx", err: "" };
      }
      const pip = argv.includes("pip");
      if (pip && o.python === "managed" && !argv.includes("--break-system-packages")) return { code: 1, out: "", err: "error: externally-managed-environment\n× This environment is externally managed" };
      if (pip && argv.includes("uninstall")) {
        delete files["/home/u/.local/bin/nmem"];
        version = undefined;
        return { code: 0, out: "Successfully uninstalled nmem-cli", err: "" };
      }
      if (o.installOk === false || (o.pipxInstallOk === false && argv[0]!.endsWith("pipx"))) return { code: 1, out: "", err: "ERROR: No matching distribution found for nmem-cli" };
      version = "0.10.118";
      updateAvailable = false;
      files["/home/u/.local/bin/nmem"] = "ELF";
      return { code: 0, out: "installed", err: "" };
    };
    const link = createBridgeLink({ dataDir: t.dir, identity: () => "ducter", home: () => "hel", run, exec, sys: sysOf(files, tools, { uid: o.uid }), env });
    return { link, execs, env, files };
  }
  const installs = (execs: string[][]) => execs.filter((a) => !a.includes("-c") && a.join(" ") !== "sudo -n true");

  test("no nmem, pipx here: install_mem with one tap; it runs pipx, finds the new nmem, and goes on, with a warm word", async () => {
    const r = homeRig({ tools: { pipx: "/usr/bin/pipx", python3: "/usr/bin/python3" } });
    expect(await r.link.view()).toEqual({ state: "install_mem", identity: "ducter", home: "hel", canRun: true });
    await r.link.installMem();
    expect(r.execs).toEqual([["/usr/bin/pipx", "install", "nmem-cli"]]);
    expect(r.env.PATH!.split(":")[0]).toBe("/home/u/.local/bin");
    expect(r.env.NMEM_CLI_PATH).toBe("/home/u/.local/bin/nmem");
    expect(await r.link.view()).toMatchObject({ state: "ready", done: "installed" });
  });

  test("D229: pipx first (Mem's route), uv when pipx isn't here", async () => {
    const both = homeRig({ tools: { uv: "/usr/bin/uv", pipx: "/usr/bin/pipx" } });
    await both.link.installMem();
    expect(both.execs[0]).toEqual(["/usr/bin/pipx", "install", "nmem-cli"]);
    const uv = homeRig({ tools: { uv: "/usr/bin/uv" } });
    await uv.link.installMem();
    expect(uv.execs[0]).toEqual(["/usr/bin/uv", "tool", "install", "nmem-cli"]);
  });

  test("D229: no pipx or uv, root on Debian/Ubuntu: pipx from apt first (no password), then pipx", async () => {
    const r = homeRig({ tools: { python3: "/usr/bin/python3", "apt-get": "/usr/bin/apt-get" }, uid: 0, python: "managed" });
    expect(await r.link.view()).toEqual({ state: "install_mem", identity: "ducter", home: "hel", canRun: true });
    await r.link.installMem();
    expect(installs(r.execs)).toEqual([
      ["env", "DEBIAN_FRONTEND=noninteractive", "/usr/bin/apt-get", "install", "-y", "-q", "pipx"],
      ["/usr/bin/pipx", "install", "nmem-cli"],
    ]);
    expect(r.execs.some((a) => a[0] === "sudo")).toBe(false); // root: no sudo asked
    expect((await r.link.view())?.state).toBe("ready");
  });

  test("D229: a user with password-free sudo gets pipx with `sudo -n`; with a password, never asked", async () => {
    const ok = homeRig({ tools: { python3: "/usr/bin/python3", "apt-get": "/usr/bin/apt-get" }, sudo: true, python: "managed" });
    await ok.link.installMem();
    expect(installs(ok.execs)[0]).toEqual(["sudo", "-n", "env", "DEBIAN_FRONTEND=noninteractive", "/usr/bin/apt-get", "install", "-y", "-q", "pipx"]);
    const no = homeRig({ tools: { python3: "/usr/bin/python3", "apt-get": "/usr/bin/apt-get" }, sudo: false, python: "managed" });
    expect(await no.link.view()).toEqual({ state: "install_mem", identity: "ducter", home: "hel", canRun: false, need: "pipx", cmd: pipxCmd() });
    await no.link.installMem();
    expect(installs(no.execs)).toEqual([]);
  });

  test("no pipx, uv or a password-free package manager; pip usable and unmarked: pip into the user's own site", async () => {
    const r = homeRig({ tools: { python3: "/usr/bin/python3" }, python: "ok" });
    await r.link.installMem();
    expect(installs(r.execs)).toEqual([["/usr/bin/python3", "-m", "pip", "install", "--user", "--disable-pip-version-check", "nmem-cli"]]);
  });

  test("no nmem, no pipx or uv, pip refused by the system: one line naming pipx, nothing installed", async () => {
    const r = homeRig({ tools: { python3: "/usr/bin/python3" }, python: "managed" });
    expect(await r.link.view()).toEqual({ state: "install_mem", identity: "ducter", home: "hel", canRun: false, need: "pipx", cmd: pipxCmd() });
    await r.link.installMem();
    expect(installs(r.execs)).toEqual([]);
  });

  test("an install that fails: the installer's last line, and Try again", async () => {
    const r = homeRig({ tools: { pipx: "/usr/bin/pipx" }, installOk: false });
    await r.link.installMem();
    expect(await r.link.view()).toMatchObject({ state: "install_mem", canRun: true, detail: "ERROR: No matching distribution found for nmem-cli" });
  });

  const HEL = {
    "/home/u/.local/bin/nmem": "ELF",
    "/home/u/.local/lib/python3.14/site-packages/nmem_cli-0.10.116.dist-info/INSTALLER": "pip\n",
  };

  test("D229 hel's shape, too old: nmem 0.10.116 put past the mark by pip: 更新 moves it to pipx (apt as root), sign-in kept", async () => {
    const r = homeRig({ files: HEL, tools: { nmem: "/home/u/.local/bin/nmem", "python3.14": "/usr/bin/python3.14", "apt-get": "/usr/bin/apt-get" }, version: "0.10.116", python: "managed", uid: 0 });
    expect(await r.link.view()).toEqual({ state: "update_mem", identity: "ducter", home: "hel", version: "0.10.116", canRun: true, upkeep: { kind: "move" } });
    await r.link.installMem();
    expect(installs(r.execs)).toEqual([
      ["env", "DEBIAN_FRONTEND=noninteractive", "/usr/bin/apt-get", "install", "-y", "-q", "pipx"],
      ["/usr/bin/python3.14", "-m", "pip", "uninstall", "-y", "--disable-pip-version-check", "--break-system-packages", "nmem-cli"],
      ["/usr/bin/pipx", "install", "--force", "nmem-cli"],
    ]);
    // `nmem connect`'s sign-in lives in ~/.nowledge-mem/config.json: no step touches it, and Mem still answers signed in.
    expect(r.execs.flat().some((a) => a.includes(".nowledge-mem") || a === "connect")).toBe(false);
    expect(await r.link.view()).toMatchObject({ state: "ready", done: "moved" });
  });

  test("D229 hel's shape, working: a quiet move offered under ready; one tap; pipx already here", async () => {
    const r = homeRig({ files: HEL, tools: { nmem: "/home/u/.local/bin/nmem", "python3.14": "/usr/bin/python3.14", pipx: "/usr/bin/pipx" }, version: "0.10.118", python: "managed" });
    expect(await r.link.view()).toMatchObject({ state: "ready", upkeep: { kind: "move" } });
    await r.link.installMem();
    expect(installs(r.execs)).toEqual([
      ["/usr/bin/python3.14", "-m", "pip", "uninstall", "-y", "--disable-pip-version-check", "--break-system-packages", "nmem-cli"],
      ["/usr/bin/pipx", "install", "--force", "nmem-cli"],
    ]);
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready", done: "moved" });
    expect(v?.upkeep).toBeUndefined();
  });

  test("D229: a move whose new copy doesn't go in puts the old one back, and says so", async () => {
    const r = homeRig({ files: HEL, tools: { nmem: "/home/u/.local/bin/nmem", "python3.14": "/usr/bin/python3.14", pipx: "/usr/bin/pipx" }, version: "0.10.118", python: "managed", pipxInstallOk: false });
    await r.link.installMem();
    expect(installs(r.execs).at(-1)).toEqual(["/usr/bin/python3.14", "-m", "pip", "install", "--user", "--disable-pip-version-check", "--break-system-packages", "nmem-cli"]);
    expect(await r.link.view()).toMatchObject({ state: "ready", upkeep: { kind: "move", detail: "ERROR: No matching distribution found for nmem-cli", kept: true } });
  });

  test("D229: past the mark with no pipx to move to and none to get: the old in-place update, past the mark", async () => {
    const r = homeRig({ files: HEL, tools: { nmem: "/home/u/.local/bin/nmem", "python3.14": "/usr/bin/python3.14" }, version: "0.10.116", python: "managed" });
    expect(await r.link.view()).toEqual({ state: "update_mem", identity: "ducter", home: "hel", version: "0.10.116", canRun: true });
    await r.link.installMem();
    expect(installs(r.execs)).toEqual([
      ["/usr/bin/python3.14", "-m", "pip", "install", "--user", "--upgrade", "--disable-pip-version-check", "nmem-cli"],
      ["/usr/bin/python3.14", "-m", "pip", "install", "--user", "--upgrade", "--disable-pip-version-check", "--break-system-packages", "nmem-cli"],
    ]);
    expect(await r.link.view()).toMatchObject({ state: "ready", done: "updated" });
  });

  test("D229: a pip copy under an unmarked python is left where it is (no move offered)", async () => {
    const r = homeRig({ files: HEL, tools: { nmem: "/home/u/.local/bin/nmem", "python3.14": "/usr/bin/python3.14", pipx: "/usr/bin/pipx" }, version: "0.10.118", python: "ok" });
    const v = await r.link.view();
    expect(v?.state).toBe("ready");
    expect(v?.upkeep).toBeUndefined();
  });

  test("D229: Mem says a newer nmem is out: a quiet 更新 from the copy's own source", async () => {
    const files = { "/home/u/.local/pipx/venvs/nmem-cli/bin/nmem": "ELF", "/home/u/.local/bin/nmem": "ELF" };
    const r = homeRig({ files, tools: { nmem: "/home/u/.local/pipx/venvs/nmem-cli/bin/nmem", pipx: "/usr/bin/pipx" }, version: "0.10.118", latest: true });
    // D257: the version here and the one Mem names, for Settings › 记忆's 有新版本 card.
    expect(await r.link.view()).toMatchObject({ state: "ready", upkeep: { kind: "update" }, home: "hel", version: "0.10.118", newer: "0.10.119" });
    await r.link.installMem();
    expect(installs(r.execs)).toEqual([["/usr/bin/pipx", "upgrade", "nmem-cli"]]);
    const after = await r.link.view();
    expect(after).toMatchObject({ state: "ready", done: "updated" });
    expect(after?.newer).toBeUndefined();
  });

  test("D257: the app's copy with a newer one out: said (newer), with nothing Ducter can run", async () => {
    const files = { "/Applications/Nowledge Mem.app/Contents/Resources/nmem": "bin" };
    const r = homeRig({ files, tools: { nmem: "/Applications/Nowledge Mem.app/Contents/Resources/nmem" }, version: "0.10.118", latest: true });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready", version: "0.10.118", newer: "0.10.119" });
    expect(v?.upkeep).toBeUndefined();
  });

  test("the app's copy: update the app (no command here)", async () => {
    const files = { "/Applications/Nowledge Mem.app/Contents/Resources/nmem": "bin" };
    const r = homeRig({ files, tools: { nmem: "/Applications/Nowledge Mem.app/Contents/Resources/nmem" }, version: "0.10.116" });
    expect(await r.link.view()).toMatchObject({ state: "update_mem", canRun: false, need: "app" });
    await r.link.installMem();
    expect(r.execs).toEqual([]);
  });

  test("a fresh install is never forced past the system's mark", () => {
    const sys: MemSys = { which: (c) => (c === "python3" ? "/usr/bin/python3" : undefined), exists: () => false, read: () => undefined, list: () => [], real: (p) => p, home: "/h", platform: "linux", uid: 1000 };
    expect(installPlan({ PATH: "" }, sys, { python: { "/usr/bin/python3": "ok" } })?.steps).toEqual([{ argv: ["/usr/bin/python3", "-m", "pip", "install", "--user", "--disable-pip-version-check", "nmem-cli"] }]);
    expect(installPlan({ PATH: "" }, sys, { python: { "/usr/bin/python3": "managed" } })).toBeUndefined();
  });

  test("connect links: Mem's shapes only", () => {
    expect(connectLinkOk("https://mem.example.com/app?nmem_connect=nmem_ct_x")).toBe(true);
    expect(connectLinkOk("https://mem.example.com/connect?token=abc")).toBe(true);
    expect(connectLinkOk("https://mem.example.com/app")).toBe(false);
    expect(connectLinkOk("http://evil.example/app?nmem_connect=x")).toBe(false);
    expect(connectLinkOk("nowledgemem://login?x=1")).toBe(false);
  });
});

test("over the socket: 接上 pushes connecting…, then connected, in the settings frame", async () => {
  const r = rig();
  const t = tempDir();
  stops.push(t.cleanup);
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, deviceProbes: { cua: async () => null, harnesses: async () => [], kind: async () => "laptop" }, bridgeLink: { run: nmemCall({ bin: r.bin, env: r.fullEnv }), env: r.fullEnv } });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  core.persona.mem = { agentId: "ducter", owned: true };
  core.settings.setMemState("connected");
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async (pred: (f: ServerFrame) => boolean) => {
    for (let i = 0; i < 600; i++) {
      const hit = frames.find(pred);
      if (hit) return hit;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  ws.send(JSON.stringify({ t: "settings" }));
  const first = (await until((f) => f.t === "settings" && !!f.bridge)) as Extract<ServerFrame, { t: "settings" }>;
  expect(first.bridge?.state).toBe("ready");
  ws.send(JSON.stringify({ t: "bridge_connect" }));
  await until((f) => f.t === "settings" && f.bridge?.state === "connecting");
  await until((f) => f.t === "settings" && f.bridge?.state === "connected");
  // D324: named for this home and its key (D293).
  expect(core.bridgeLink.context()).toMatch(/^ducter-on-[a-z0-9-]+-[0-9a-f]{6}$/);
});

// D400 (nmem 0.10.121, research/161): the identity inbox is the plain `bridge inbox` (no --all-spaces),
// connect takes a device label, and `bridge notices status` says whether Mem also tells the person.
describe("D400: nmem 0.10.121", () => {
  const SPACES = [
    { id: "personal-weyl", label: "Only me", kind: "personal" },
    { id: "ws-dev", label: "dev team", kind: "team" },
  ];
  const spaced = (r: ReturnType<typeof rig>) => {
    const s0 = JSON.parse(readFileSync(r.state, "utf8"));
    writeFileSync(r.state, JSON.stringify({ ...s0, spaces: SPACES, everywhere: ["ducter"] }));
  };

  test("wide by the help's words: no per-Space contexts; connect names the device; no notices, no line", async () => {
    const r = rig({ NMEM_FAKE_VERSION: "0.10.121" });
    spaced(r);
    await r.link.connect();
    expect(r.link.places!()).toEqual({ wide: true, places: [{ context: "ducter-on-hel", spaceId: "personal-weyl", spaceLabel: "Only me" }] });
    expect(r.calls().some((c) => c.includes("select"))).toBe(false);
    expect(writes(r.calls())).toEqual([["--json", "bridge", "connections", "connect", "--space-id", "personal-weyl", "--agent-id", "ducter", "--context", "ducter-on-hel", "--device-label", "hel"]]);
    expect(JSON.parse(readFileSync(r.state, "utf8")).connections[0].device_label).toBe("hel");
    // Notices read once, locally, with the connection's context; nothing in Mem changed.
    const notices = r.calls().filter((c) => c.includes("notices"));
    expect(notices.filter((c) => !c.includes("--help"))).toEqual([["--json", "--agent-context", "ducter-on-hel", "bridge", "notices", "status"]]);
    expect(r.calls().some((c) => c.includes("notices") && /subscribe|unsubscribe|reset|watch/.test(c.join(" ")))).toBe(false);
    const v = await r.link.view();
    expect(v?.state).toBe("connected");
    expect(v?.notices).toBeUndefined();
    // The recheck reads it again only with another nmem.
    const n = r.calls().filter((c) => c.includes("notices")).length;
    await r.link.recheck();
    expect(r.calls().filter((c) => c.includes("notices")).length).toBe(n);
  });

  test("Mem would notify the person for this identity: one quiet line on the connected view", async () => {
    const r = rig({ NMEM_FAKE_VERSION: "0.10.121", NMEM_FAKE_NOTICES: "on" });
    await r.link.connect();
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "connected", notices: true });
  });

  test("0.10.120: per-Space contexts as before, no device label, no notices asked", async () => {
    const r = rig({ NMEM_FAKE_VERSION: "0.10.120" });
    spaced(r);
    await r.link.connect();
    expect(r.link.places!()!.wide).toBe(false);
    expect(r.link.places!()!.places.map((p) => p.spaceId)).toEqual(["personal-weyl", "ws-dev"]);
    expect(writes(r.calls())[0]).not.toContain("--device-label");
    expect(r.calls().filter((c) => c.includes("notices") && !c.includes("--help"))).toEqual([]);
    expect((await r.link.view())?.notices).toBeUndefined();
  });
});

test("D445: the line to copy names the home's own package manager (Debian, Fedora, Arch, openSUSE, a Mac)", () => {
  const has = (...tools: string[]) => (tool: string) => tools.includes(tool);
  expect(pipxCmd("darwin", has("apt-get"))).toBe("brew install pipx");
  expect(pipxCmd("linux", has("apt-get", "dnf"))).toBe("sudo apt install pipx");
  expect(pipxCmd("linux", has("dnf"))).toBe("sudo dnf install pipx");
  expect(pipxCmd("linux", has("pacman"))).toBe("sudo pacman -S python-pipx");
  expect(pipxCmd("linux", has("zypper"))).toBe("sudo zypper install python3-pipx");
  expect(pipxCmd("linux")).toBe("sudo apt install pipx");
});
