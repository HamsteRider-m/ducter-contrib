// #277: Nowledge Mem detection no longer misclassifies self-hosted remote mode and several personal
// Spaces as local-only. Where Mem lives is read from `nmem status` (mode + api_url + backend), never
// backend alone (a self-hosted remote answers backend "local" while it is remote); several personal
// Spaces are picked only by Mem's own write_default (else recommended) mark; and a remote Mem whose
// `bridge setup` answers HTTP 403 ("Target endpoint is not exposed in remote mode") is its own state,
// remote_no_bridge — never local_mem, never a plain no_space. All over the fake nmem: nothing reaches Mem.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { BRIDGE_CONNECTION_FILE, createBridgeLink, nmemCall, personalSpace, serverFrom, whereFrom, type NmemCall } from "../src/bridge-link.ts";
import { tempDir } from "./helpers.ts";

setDefaultTimeout(30_000);
const FAKE = resolve(import.meta.dir, "../../partner/eval/fake-bridge-nmem.ts");
let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function rig(env: Record<string, string> = {}, run?: NmemCall) {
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
  const link = createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run: run ?? nmemCall({ bin, env: fullEnv }), env: fullEnv });
  return { link, calls, data };
}
const writes = (calls: string[][]) => calls.filter((c) => !c.includes("--help") && c.includes("connections") && (c.includes("connect") || c.includes("revoke")));

/** The self-hosted remote shape a real tester saw (nmem 0.10.125): mode remote, backend local, a non-cloud api_url. */
const SELF_HOSTED = { NMEM_FAKE_MODE: "remote", NMEM_FAKE_BACKEND: "local", NMEM_FAKE_API_URL: "https://mem.example.com/remote-api" };

/** One hand-made status + passive setup answer (the shapes 0.10.125 printed), never a write. */
function pureRig(status: object, setup: { code: number; out: string; err?: string }, version = "0.10.125") {
  const t = tempDir();
  stops.push(t.cleanup);
  const data = join(t.dir, "data");
  mkdirSync(data);
  const run: NmemCall = async (args) => {
    if (args[0] === "--version") return { code: 0, out: `nmem ${version}`, err: "" };
    if (args.join(" ") === "bridge connections --help") return { code: 0, out: "", err: "" };
    if (args[0] === "status") return { code: 0, out: JSON.stringify(status), err: "" };
    if (args.join(" ") === "bridge setup") return { code: setup.code, out: setup.out, err: setup.err ?? "" };
    return { code: 0, out: "{}", err: "" };
  };
  return createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run, env: { PATH: "" } });
}

describe("whereFrom (#277): the real status says where Mem lives", () => {
  test("cloud, local app, self-hosted remote, a loopback server, and missing api_url", () => {
    // Cloud.
    expect(whereFrom({ mode: "remote", backend: "cloud", api_url: "https://cloud.nowledge.co/remote-api" })).toBe("cloud");
    expect(whereFrom({ mode: "remote", backend: "cloud", api_url: "https://cloud.nowledge.co" })).toBe("cloud");
    expect(whereFrom({ backend: "cloud", api_url: "https://cloud.nowledge.co/remote-api" })).toBe("cloud"); // an older status, no mode
    // The local app / a Vault on this computer: mode local, loopback api_url.
    expect(whereFrom({ mode: "local", backend: "local", api_url: "http://127.0.0.1:14242" })).toBe("local");
    expect(whereFrom({ mode: "local", backend: "cloud", api_url: "https://cloud.nowledge.co/remote-api" })).toBe("local"); // mode wins
    // A local server the app exposes, though the status says remote.
    expect(whereFrom({ mode: "remote", backend: "local", api_url: "http://127.0.0.1:14242" })).toBe("local");
    expect(whereFrom({ mode: "remote", backend: "cloud", api_url: "http://localhost:14242" })).toBe("local");
    expect(whereFrom({ mode: "remote", backend: "local", api_url: "http://[::1]:14242" })).toBe("local");
    // A self-hosted remote: mode remote, backend local, a non-cloud api_url — never local-only.
    expect(whereFrom({ mode: "remote", backend: "local", api_url: "https://mem.example.com/remote-api" })).toBe("server");
    expect(whereFrom({ mode: "remote", backend: "cloud", api_url: "https://mem.example.com/remote-api" })).toBe("server");
    // A missing api_url: backend cloud is still the cloud (older nmem); backend local is the person's server.
    expect(whereFrom({ mode: "remote", backend: "cloud" })).toBe("cloud");
    expect(whereFrom({ mode: "remote", backend: "local" })).toBe("server");
    // No mode: an older nmem — backend local is this computer, anything else is their server.
    expect(whereFrom({ backend: "local" })).toBe("local");
    expect(whereFrom({ backend: "cloud" })).toBe("cloud");
    expect(whereFrom({ backend: "postgres" })).toBe("server");
    expect(whereFrom(undefined)).toBe("server");
  });
});

describe("the link over a fake nmem (#277)", () => {
  test("cloud: mode remote, backend cloud, Mem Cloud's api_url — ready, where cloud (unchanged)", async () => {
    const r = rig();
    expect(await r.link.view()).toEqual({ state: "ready", identity: "ducter", space: { id: "fake-space", label: "Only me" }, placeWhy: "mem_default", home: "hel", version: "0.10.118", where: "cloud" });
    expect(writes(r.calls())).toEqual([]);
  });

  test("local app: mode local, loopback api_url, no place offered — local_mem, where local", async () => {
    const r = rig({ NMEM_FAKE_BACKEND: "local", NMEM_FAKE_LOCAL_BRIDGE: "off" });
    expect(await r.link.view()).toEqual({ state: "local_mem", identity: "ducter", home: "hel", version: "0.10.118", where: "local" });
    // The local app that does offer its one vault still connects there (D269), and never reads as remote.
    const vault = rig({ NMEM_FAKE_BACKEND: "local" });
    expect(await vault.link.view()).toMatchObject({ state: "ready", space: { label: "My vault" }, where: "local" });
  });

  test("self-hosted remote: mode remote, backend local, a non-cloud api_url — but nmem 0.10.118 can't route the Local Bridge yet: local_needs_update (issue 284, #11743)", async () => {
    const r = rig(SELF_HOSTED);
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "local_needs_update", identity: "ducter", home: "hel", version: "0.10.118", where: "server", server: { host: "mem.example.com", page: "https://mem.example.com/app" } });
    // The row knows the CLI is the blocker: even the passive probe (the Cloud route, which would 403)
    // is not run; nothing was written.
    expect(r.calls().some((c) => c.join(" ") === "bridge setup")).toBe(false);
    expect(writes(r.calls())).toEqual([]);
  });

  test("self-hosted remote on nmem 0.10.126 (Local Bridge in the CLI): ready with the personal Space, backend local, selected-Space coverage, where server", async () => {
    const r = rig({ ...SELF_HOSTED, NMEM_FAKE_VERSION: "0.10.126" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready", identity: "ducter", space: { id: "fake-space", label: "Only me" }, home: "hel", version: "0.10.126", where: "server", backend: "local", coverage: "selected_space_only", server: { host: "mem.example.com", page: "https://mem.example.com/app" } });
    expect(writes(r.calls())).toEqual([]);
  });

  test("a self-hosted Cloud API whose Bridge endpoints are not exposed: 403 on passive setup — remote_no_bridge, where server, no write ran", async () => {
    // A self-hosted server with a Cloud backend (not Local) still has no Local Bridge route: the old 403 path.
    const r = rig({ ...SELF_HOSTED, ...{ NMEM_FAKE_BACKEND: "cloud" }, NMEM_FAKE_BRIDGE_403: "1" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "remote_no_bridge", identity: "ducter", home: "hel", version: "0.10.118", where: "server" });
    expect(v!.detail).toBe("Target endpoint is not exposed in remote mode. Remote mode only exposes memory-center APIs.");
    // Never an offer to connect, never a write of any kind (the one write is only on the person's tap).
    expect(writes(r.calls())).toEqual([]);
    expect(existsSync(join(r.data, BRIDGE_CONNECTION_FILE))).toBe(false);
    await r.link.connect();
    expect(writes(r.calls())).toEqual([]);
  });

  test("a self-hosted Local server on nmem 0.10.126 whose Local endpoints still answer 403: local_unsupported, never remote_no_bridge Cloud words", async () => {
    const r = rig({ ...SELF_HOSTED, NMEM_FAKE_VERSION: "0.10.126", NMEM_FAKE_BRIDGE_403: "1" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "local_unsupported", identity: "ducter", home: "hel", version: "0.10.126", where: "server" });
    expect(v!.detail).toBeTruthy();
    expect(writes(r.calls())).toEqual([]);
  });

  test("a 403 without the remote-mode words: where server is enough; the words alone are too; a local 403 without them is local_mem", async () => {
    const plain = pureRig({ status: "ok", mode: "remote", backend: "cloud", api_url: "https://mem.example.com/remote-api" }, { code: 1, out: JSON.stringify({ message: "Forbidden", http_status: 403 }) });
    expect(await plain.view()).toMatchObject({ state: "remote_no_bridge", where: "server", detail: "Forbidden" });
    // A local Mem that somehow says the remote-mode words: still remote_no_bridge, never local_mem.
    const said = pureRig({ status: "ok", mode: "local", backend: "local", api_url: "http://127.0.0.1:14242" }, { code: 1, out: JSON.stringify({ error: { message: "Target endpoint is not exposed in remote mode. Remote mode only exposes memory-center APIs." }, http_status: 403 }) });
    expect(await said.view()).toMatchObject({ state: "remote_no_bridge", where: "local" });
    // A local Mem whose setup failed some other way (no 403) is local_mem, not remote_no_bridge.
    const local = pureRig({ status: "ok", mode: "local", backend: "local", api_url: "http://127.0.0.1:14242" }, { code: 1, out: JSON.stringify({ error: "bridge_unavailable", message: "Bridge isn't available on this Mem." }) });
    expect(await local.view()).toMatchObject({ state: "local_mem", where: "local" });
  });

  test("a remote Mem that lists no personal Space and no 403 is no_space, never local_mem", async () => {
    const r = rig({ ...SELF_HOSTED, NMEM_FAKE_VERSION: "0.10.126", NMEM_FAKE_SPACES: "none" });
    expect(await r.link.view()).toEqual({ state: "no_space", identity: "ducter", home: "hel", version: "0.10.126", where: "server", server: { host: "mem.example.com", page: "https://mem.example.com/app" }, transport: "https://mem.example.com/remote-api" });
  });

  test("several personal Spaces: Mem's write_default mark picks the one; none marked is no_space, never local_mem", async () => {
    const r = rig({ NMEM_FAKE_SPACES: "several" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready", where: "cloud", space: { id: "fake-personal-5", label: "Only me" } });
    await r.link.connect();
    expect(writes(r.calls())).toEqual([["--json", "bridge", "connections", "connect", "--space-id", "fake-personal-5", "--agent-id", "ducter", "--context", "ducter-on-hel"]]);
    expect(await r.link.view()).toMatchObject({ state: "connected" });
  });

  test("several personal Spaces with Mem's recommended mark, no write_default: the recommended one", async () => {
    const r = rig({ NMEM_FAKE_SPACES: "several-recommended" });
    expect(await r.link.view()).toMatchObject({ state: "ready", space: { id: "fake-personal-3", label: "Notes" } });
  });

  test("several personal Spaces, none marked: pick_space asks with them (never a guess, never local_mem)", async () => {
    const r = rig({ NMEM_FAKE_SPACES: "several-none" });
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "pick_space", identity: "ducter", home: "hel", version: "0.10.118", where: "cloud" });
    expect(v!.candidates?.length).toBe(8);
    // issue 284: the places are the choice; the connect still writes nothing until the person picks and taps.
    expect(v!.candidates?.[0]).toEqual({ id: "fake-personal-1", label: "Only me", fact: { kind: "memories", n: 1284 } });
    await r.link.connect();
    expect(writes(r.calls())).toEqual([]);
  });

  test("personalSpace picks by write_default, else recommended, else none", () => {
    const c = (id: string, extra: Record<string, unknown> = {}) => ({ id, label: `Only me ${id}`, kind: "personal", ...extra });
    expect(personalSpace({ candidates: [c("a"), c("b", { write_default: true })] })).toEqual({ id: "b", label: "Only me b" });
    expect(personalSpace({ candidates: [c("a", { recommended: true }), c("b")] })).toEqual({ id: "a", label: "Only me a" });
    expect(personalSpace({ candidates: [c("a", { write_default: true }), c("b", { write_default: true })] })).toBeUndefined();
    expect(personalSpace({ candidates: [c("a"), c("b")] })).toBeUndefined();
    // The local fallback stays: Mem on this computer with one place of another kind.
    expect(personalSpace({ candidates: [{ id: "v", label: "My vault", kind: "local" }] }, true)).toEqual({ id: "v", label: "My vault" });
    expect(personalSpace({ candidates: [{ id: "v", label: "My vault", kind: "local" }] })).toBeUndefined();
  });
});
describe("serverFrom (#277): a server of the person's own, named and opened", () => {
  test("its host (with port) and Mem's web page; nothing for a non-http URL", () => {
    expect(serverFrom("https://mem.example.com/remote-api")).toEqual({ host: "mem.example.com", page: "https://mem.example.com/app" });
    expect(serverFrom("http://127.0.0.1:14242/remote-api")).toEqual({ host: "127.0.0.1:14242", page: "http://127.0.0.1:14242/app" });
    expect(serverFrom("https://mem.example.com:8443/remote-api")).toEqual({ host: "mem.example.com:8443", page: "https://mem.example.com:8443/app" });
    expect(serverFrom("mem.example.com")).toBeUndefined();
    expect(serverFrom("ftp://mem.example.com/remote-api")).toBeUndefined();
    expect(serverFrom(undefined)).toBeUndefined();
  });

  test("the row for a self-hosted remote carries its server, so Memory never names the home computer", async () => {
    const link = pureRig(
      { status: "healthy", mode: "remote", backend: "local", api_url: "https://mem.example.com/remote-api" },
      { code: 0, out: JSON.stringify({ state: "selection_needed", candidates: [{ id: "personal-m-1", label: "Only me", kind: "personal", write_default: true }] }) },
      "0.10.126", // the Local Bridge CLI (issue 284): 0.10.125 would be local_needs_update
    );
    const v = await link.view();
    expect(v).toMatchObject({ state: "ready", where: "server", server: { host: "mem.example.com", page: "https://mem.example.com/app" } });
    expect(v?.home).toBe("hel");
  });
});
