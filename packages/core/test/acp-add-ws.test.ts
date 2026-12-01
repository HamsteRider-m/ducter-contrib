// D769: Plugins › Add an ACP agent over the wire: agents_find answers what was found (and
// what is already added); agent_add answers the id the client opens D763's sheet for, after the
// rows that hold it. Nothing runs before agent_consent.
import { afterEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ServerFrame } from "@ducter/protocol";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

async function boot(which: (cmd: string) => string | null) {
  const t = tempDir();
  const core = startCore({
    dataDir: t.dir,
    port: 0,
    batchMs: 5,
    sweepMs: 50,
    platform: "linux",
    agentWhich: which,
    deviceProbes: { cua: async () => undefined, native: async () => undefined, harnesses: async () => [], kind: async () => "server" },
  });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async <T extends ServerFrame>(pred: (f: ServerFrame) => boolean): Promise<T> => {
    for (let i = 0; i < 300; i++) {
      const hit = [...frames].reverse().find(pred);
      if (hit) return hit as T;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  await until((f) => f.t === "on_hand");
  return { dir: t.dir, frames, until, send: (f: object) => ws.send(JSON.stringify(f)) };
}

type Found = Extract<ServerFrame, { t: "agents_found" }>;
type Added = Extract<ServerFrame, { t: "agent_added" }>;
type Agents = Extract<ServerFrame, { t: "agents" }>;

test("found, added by its key, then the rows and the id; found again says it is added", async () => {
  const c = await boot((cmd) => (cmd === "gemini" ? "/opt/homebrew/bin/gemini" : null));
  c.send({ t: "agents_find" });
  const found = await c.until<Found>((f) => f.t === "agents_found");
  expect(found.found).toEqual([{ key: "gemini-cli", name: { en: "Gemini CLI" }, command: "/opt/homebrew/bin/gemini", args: ["--acp"] }]);
  c.send({ t: "agent_add", key: "gemini-cli" });
  const added = await c.until<Added>((f) => f.t === "agent_added");
  expect(added).toEqual({ t: "agent_added", ok: true, id: "gemini-cli" });
  // The rows came first, holding the new one, not yet on.
  const at = c.frames.findIndex((f) => f.t === "agent_added");
  const rows = c.frames.slice(0, at).reverse().find((f) => f.t === "agents") as Agents;
  expect(rows.agents.map((a) => [a.id, a.made, !!a.granted])).toEqual([["gemini-cli", "found", false]]);
  c.frames.length = 0;
  c.send({ t: "agents_find" });
  expect((await c.until<Found>((f) => f.t === "agents_found")).found[0]!.added).toBe("gemini-cli");
  c.send({ t: "agent_add", key: "osprey" });
  expect(await c.until<Added>((f) => f.t === "agent_added")).toMatchObject({ ok: false, error: "not_here" });
});

test("a typed command line: resolved to a file, or refused with why; a folder installs through plugin add's path", async () => {
  const c = await boot(() => null);
  const bin = join(c.dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "kestrel"), "#!/bin/sh\n");
  chmodSync(join(bin, "kestrel"), 0o755);
  c.send({ t: "agent_add", name: "Kestrel", line: `${join(bin, "kestrel")} --acp` });
  const ok = await c.until<Added>((f) => f.t === "agent_added");
  expect(ok).toEqual({ t: "agent_added", ok: true, id: "kestrel" });
  expect(existsSync(join(c.dir, "plugins", "kestrel", "ducter-plugin.json"))).toBe(true);
  for (const [frame, error] of [
    [{ name: "", line: "kestrel" }, "no_name"],
    [{ name: "Osprey", line: "osprey --acp" }, "no_command"],
    [{ name: "Osprey", line: "osprey | tee" }, "line_shell"],
    [{ source: join(c.dir, "nowhere") }, "not_found"],
  ] as const) {
    c.frames.length = 0;
    c.send({ t: "agent_add", ...frame });
    expect((await c.until<Added>((f) => f.t === "agent_added")).error).toBe(error);
  }
  // A folder with its own manifest: the same install `ducter plugin add` does.
  const folder = join(c.dir, "kestrel-plugin");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "ducter-plugin.json"), JSON.stringify({ format: "ducter-plugin/1", id: "kestrel-pro", kind: "agent", version: "0.2.0", name: { en: "Kestrel Pro" }, author: { name: "Kestrel" }, ducter: "*", agent: { command: "kestrel", args: ["acp"], acp: { prefer: "v1" } } }));
  c.frames.length = 0;
  c.send({ t: "agent_add", source: folder });
  expect(await c.until<Added>((f) => f.t === "agent_added")).toEqual({ t: "agent_added", ok: true, id: "kestrel-pro" });
});

// D-PENDING: every frame is about one computer. The home answers by its own id ("local"), the Go
// and the turn-off change its rows, and a computer that isn't connected says so: never the home's
// agents in its place.
test("per computer: the home by its id; turned on, then off; a computer away says so", async () => {
  const c = await boot((cmd) => (cmd === "gemini" ? "/opt/homebrew/bin/gemini" : null));
  c.send({ t: "agents_find", device: "local" });
  const found = await c.until<Found>((f) => f.t === "agents_found");
  expect(found.device).toBe("local");
  expect(found.found.map((x) => x.key)).toEqual(["gemini-cli"]);
  c.send({ t: "agent_add", device: "local", key: "gemini-cli" });
  expect(await c.until<Added>((f) => f.t === "agent_added")).toEqual({ t: "agent_added", device: "local", ok: true, id: "gemini-cli" });
  c.frames.length = 0;
  c.send({ t: "agent_consent", device: "local", id: "gemini-cli", env: [], secrets: [], mcp: [] });
  const rows = await c.until<Agents>((f) => f.t === "agents" && f.agents.some((a) => !!a.granted));
  expect(rows.device).toBe("local");
  c.frames.length = 0;
  c.send({ t: "agent_off", device: "local", id: "gemini-cli" });
  const off = await c.until<Agents>((f) => f.t === "agents");
  expect(off.agents.map((a) => [a.id, !!a.granted])).toEqual([["gemini-cli", false]]);
  // A computer not connected: said, with no agents and nothing found.
  c.frames.length = 0;
  c.send({ t: "agents_find", device: "nowhere" });
  const away = await c.until<Found>((f) => f.t === "agents_found");
  expect(away).toEqual({ t: "agents_found", device: "nowhere", found: [], cant: "away" });
  c.send({ t: "agent_add", device: "nowhere", key: "gemini-cli" });
  expect(await c.until<Added>((f) => f.t === "agent_added")).toMatchObject({ device: "nowhere", ok: false, error: "away" });
});
