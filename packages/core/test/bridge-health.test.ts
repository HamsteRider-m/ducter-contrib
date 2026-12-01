// D757 (research/258 item 3): the mailbox health, read-only, over the FAKE nmem. The Bridge view
// says which home reads the partner's mailbox, which places it reads, and when the last message
// arrived; a per-place reader is not a home; two homes reading the same mailbox, or a place Mem won't
// let the home read, stays the existing one-fix problem row (D324's 只留这台, D334's unread + 再试一次).
// Nothing here reaches Mem, and nothing is ever revoked or written by the view itself.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { BRIDGE_CONNECTION_FILE, createBridgeLink, homeLabel, isPlaceReader, lastArrivalIn, nmemCall } from "../src/bridge-link.ts";
import { tempDir } from "./helpers.ts";

setDefaultTimeout(30_000);
const FAKE = resolve(import.meta.dir, "../../partner/eval/fake-bridge-nmem.ts");
let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const fpOf = (n: number) => Buffer.from(Array.from({ length: 16 }, (_, i) => (n * 37 + i) & 255)).toString("base64url");

/** One fake Mem (one state file), and one home on it. */
function rig() {
  const t = tempDir();
  stops.push(t.cleanup);
  const bin = join(t.dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\nexec bun ${FAKE} "$@"\n`);
  chmodSync(bin, 0o755);
  const state = join(t.dir, "state.json");
  writeFileSync(state, JSON.stringify({ identities: {}, messages: [], seq: 0 }));
  const fullEnv = { PATH: process.env.PATH ?? "", NMEM_CLI_PATH: bin, NMEM_FAKE_BRIDGE_STATE: state };
  const data = join(t.dir, "data");
  mkdirSync(data, { recursive: true });
  const link = createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", homeFp: () => fpOf(1), run: nmemCall({ bin, env: fullEnv }), env: fullEnv });
  const rec = () => (existsSync(join(data, BRIDGE_CONNECTION_FILE)) ? JSON.parse(readFileSync(join(data, BRIDGE_CONNECTION_FILE), "utf8")) : undefined);
  const relink = (extra: Partial<Parameters<typeof createBridgeLink>[0]> = {}) =>
    createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", homeFp: () => fpOf(1), run: nmemCall({ bin, env: fullEnv }), env: fullEnv, ...extra });
  return { link, relink, data, state, rec, bin };
}

describe("D757: the mailbox health", () => {
  test("lastArrivalIn: the newest incoming bridge_msg, never a local hand-over", () => {
    const ev = (ts: string, direction: string | undefined, extra: object = {}) => ({ ts, body: { direction, ...extra } });
    expect(lastArrivalIn([])).toBeUndefined();
    expect(lastArrivalIn([ev("2026-11-22T01:00:00Z", "in"), ev("2026-11-22T02:00:00Z", "out")])).toBe(Date.parse("2026-11-22T01:00:00Z"));
    expect(lastArrivalIn([ev("2026-11-22T01:00:00Z", "in"), ev("2026-11-22T03:00:00Z", "in"), ev("2026-11-22T02:00:00Z", "out")])).toBe(Date.parse("2026-11-22T03:00:00Z"));
    // D598: a message handed over locally never came through Mem.
    expect(lastArrivalIn([ev("2026-11-22T01:00:00Z", "in"), ev("2026-11-22T04:00:00Z", "in", { local: true })])).toBe(Date.parse("2026-11-22T01:00:00Z"));
    expect(lastArrivalIn([ev("2026-11-22T01:00:00Z", NotADirection(), {})])).toBeUndefined();
  });

  test("a per-place reader is not a home: its label ends in -in-<space>, and no home is claimed", () => {
    const hel = homeLabel("ducter", "hel", fpOf(1));
    expect(isPlaceReader(hel, "ducter")).toBe(false);
    expect(isPlaceReader(homeLabel("ducter", "mac", fpOf(2)), "ducter")).toBe(false);
    const place = `${hel}-in-everyone`;
    expect(isPlaceReader(place, "ducter")).toBe(true);
    expect(isPlaceReader("ducter-in-everyone", "ducter")).toBe(false); // before D324: no home, no place reader
    expect(isPlaceReader(homeLabel("ducter-work", "hel", fpOf(1)), "ducter")).toBe(false); // another identity
  });

  test("two home labels reading the same mailbox: the existing 只留这台 row's facts, and this home's reads and last arrival", async () => {
    const r = rig();
    const helLabel = homeLabel("ducter", "hel", fpOf(1));
    const macLabel = homeLabel("ducter", "mac", fpOf(2));
    const rec = {
      context: helLabel, agentId: "ducter", spaceId: "fake-space", spaceLabel: "Only me",
      connectionId: "c-hel", confirmed: true, at: "2026-11-10T00:00:00Z",
    };
    writeFileSync(join(r.data, BRIDGE_CONNECTION_FILE), JSON.stringify(rec));
    const last = Date.parse("2026-11-22T09:03:00Z");
    const link = r.relink({ lastArrival: () => last });
    const s = JSON.parse(readFileSync(r.state, "utf8"));
    s.connections = [
      { connection_id: "c-hel", agent_id: "ducter", identity_birth: "b", client_label: helLabel, state: "active", space_id: "fake-space" },
      { connection_id: "c-mac", agent_id: "ducter", identity_birth: "b", client_label: macLabel, state: "active", space_id: "fake-space" },
    ];
    s.identities.ducter = { agent: "ducter", member: "Weyl", member_id: "member-weyl", description: "" };
    writeFileSync(r.state, JSON.stringify(s));
    const v = await link.view();
    expect(v?.state).toBe("connected");
    expect(v?.home).toBe("hel");
    expect(v?.reads).toEqual([{ id: "fake-space", label: "Only me" }]);
    expect(v?.wide).toBeUndefined();
    expect(v?.lastArrival).toBe(last);
    // Two homes reading the same mailbox is the existing one-fix row: the other home, for 只留这台.
    expect(v?.others).toEqual([{ label: macLabel, home: "mac" }]);
  });

  test("a per-place reader in the list is not another home; the known per-Space contexts are not either", async () => {
    const r = rig();
    const helLabel = homeLabel("ducter", "hel", fpOf(1));
    const macLabel = homeLabel("ducter", "mac", fpOf(2));
    const rec = {
      context: helLabel, agentId: "ducter", spaceId: "fake-space", spaceLabel: "Only me",
      connectionId: "c-hel", confirmed: true, at: "2026-11-10T00:00:00Z",
      places: [{ context: `${helLabel}-in-everyone`, spaceId: "ws-everyone", spaceLabel: "Everyone", kind: "team" }],
    };
    writeFileSync(join(r.data, BRIDGE_CONNECTION_FILE), JSON.stringify(rec));
    const s = JSON.parse(readFileSync(r.state, "utf8"));
    s.connections = [
      { connection_id: "c-hel", agent_id: "ducter", identity_birth: "b", client_label: helLabel, state: "active", space_id: "fake-space" },
      { connection_id: "c-place", agent_id: "ducter", identity_birth: "b", client_label: `${macLabel}-in-everyone`, state: "active", space_id: "fake-space" },
    ];
    s.identities.ducter = { agent: "ducter", member: "Weyl", member_id: "member-weyl", description: "" };
    writeFileSync(r.state, JSON.stringify(s));
    const v = await r.relink().view();
    expect(v?.state).toBe("connected");
    // The place reader reads one place for this home: no 只留这台 row.
    expect(v?.others).toBeUndefined();
    expect(v?.reads).toEqual([
      { id: "fake-space", label: "Only me" },
      { id: "ws-everyone", label: "Everyone", kind: "team" },
    ]);
  });

  test("a place Mem won't let the home read is the unread row (with its status, so 再试一次 helps)", async () => {
    const r = rig();
    const helLabel = homeLabel("ducter", "hel", fpOf(1));
    const rec = {
      context: helLabel, agentId: "ducter", spaceId: "fake-space", spaceLabel: "Only me",
      connectionId: "c-hel", confirmed: true, at: "2026-11-10T00:00:00Z",
      unread: [{ spaceId: "ws-everyone", spaceLabel: "Everyone", status: 404, at: "2026-11-10T00:00:00Z", nmem: "0.10.121" }],
    };
    writeFileSync(join(r.data, BRIDGE_CONNECTION_FILE), JSON.stringify(rec));
    const s = JSON.parse(readFileSync(r.state, "utf8"));
    s.connections = [{ connection_id: "c-hel", agent_id: "ducter", identity_birth: "b", client_label: helLabel, state: "active", space_id: "fake-space" }];
    s.identities.ducter = { agent: "ducter", member: "Weyl", member_id: "member-weyl", description: "" };
    writeFileSync(r.state, JSON.stringify(s));
    const v = await r.relink().view();
    expect(v?.state).toBe("connected");
    expect(v?.reads).toEqual([{ id: "fake-space", label: "Only me" }]); // the refused place is never read
    expect(v?.unread).toEqual([{ label: "Everyone", status: 404 }]);
  });

  test("wide: one inbox reads every Space: reads names the connection's place, wide is said, no others", async () => {
    const r = rig();
    const helLabel = homeLabel("ducter", "hel", fpOf(1));
    const rec = {
      context: helLabel, agentId: "ducter", spaceId: "fake-space", spaceLabel: "Only me",
      connectionId: "c-hel", confirmed: true, at: "2026-11-10T00:00:00Z", wide: true,
    };
    writeFileSync(join(r.data, BRIDGE_CONNECTION_FILE), JSON.stringify(rec));
    const s = JSON.parse(readFileSync(r.state, "utf8"));
    s.connections = [
      { connection_id: "c-hel", agent_id: "ducter", identity_birth: "b", client_label: helLabel, state: "active", space_id: "fake-space" },
    ];
    s.identities.ducter = { agent: "ducter", member: "Weyl", member_id: "member-weyl", description: "" };
    writeFileSync(r.state, JSON.stringify(s));
    const v = await r.relink().view();
    expect(v?.state).toBe("connected");
    expect(v?.wide).toBe(true);
    expect(v?.reads).toEqual([{ id: "fake-space", label: "Only me" }]);
    expect(v?.others).toBeUndefined();
  });
});

/** A direction that can never be a string, so the guard's shape check is exercised. */
function NotADirection(): string {
  return undefined as unknown as string;
}