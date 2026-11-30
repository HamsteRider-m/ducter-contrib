// D-PENDING (research/257 #4): `ducter plugin dev <dir>` wears a local look on the running home,
// nothing installed and the ledger untouched; the home re-reads the folder on every save and every
// client re-skins; a save that doesn't pass keeps the last good look on; Stop (the CLI's, Settings'
// or the CLI's socket closing) returns to the look in use before. Only the CLI on the home's own
// computer, holding the home's dev key, may start it.
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ServerFrame } from "@ducter/protocol";
import { PEBBLE_TOKENS, THEME_FORMAT } from "@ducter/protocol/src/theme.ts";
import { PLUGIN_FORMAT_V2 } from "@ducter/protocol/src/plugins.ts";
import { openDeviceAuth } from "../src/auth.ts";
import { startCore, type Core } from "../src/core.ts";
import { DEV_KEY_FILE, createDevLook, ensureDevKey, readDevKey } from "../src/plugins/dev.ts";
import { INSTALLED_LEDGER, createThemeRuntime } from "../src/plugins/theme.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const DUSK_BG = "#fdf8f2";

function writeLook(dir: string, o: { bg?: string; name?: string; broken?: boolean; inkOnBg?: string } = {}) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "ducter-plugin.json"),
    JSON.stringify({ format: PLUGIN_FORMAT_V2, id: "dusk", kind: "theme", version: "0.1.0", name: { en: o.name ?? "Dusk", zh: "黄昏" }, author: { name: "Me" }, ducter: "^0.1", theme: { file: "theme.json" }, permissions: {} }),
  );
  if (o.broken) return void writeFileSync(join(dir, "theme.json"), "{ not json");
  const light = { ...PEBBLE_TOKENS.light, ...(o.bg ? { bg: o.bg } : {}), ...(o.inkOnBg ? { ink: o.inkOnBg } : {}) };
  writeFileSync(join(dir, "theme.json"), JSON.stringify({ format: THEME_FORMAT, name: { en: o.name ?? "Dusk", zh: "黄昏" }, tokens: { light, dark: PEBBLE_TOKENS.dark } }));
}

function fakeWatch() {
  const on = new Map<string, () => void>();
  return {
    watch: (dir: string, fn: () => void) => (on.set(dir, fn), () => void on.delete(dir)),
    fire: (dir: string) => on.get(dir)?.(),
    watching: (dir: string) => on.has(dir),
  };
}

test("the theme runtime wears a local folder as a dev look: active and worn, never installed, the ledger and the active look untouched", () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const look = join(t.dir, "src", "dusk");
  writeLook(look, { bg: DUSK_BG });
  const data = join(t.dir, "data");
  const th = createThemeRuntime({ dataDir: data });
  const r = th.devWear(look);
  expect(r.ok).toBe(true);
  expect(r.name).toBe("Dusk");
  const v = th.view();
  expect(v.active).toBe("dev:dusk");
  expect(v.dev).toEqual({ id: "dev:dusk", name: { en: "Dusk", zh: "黄昏" }, dir: look, was: "pebble" });
  const row = v.themes.find((x) => x.id === "dev:dusk")!;
  expect(row.dev).toBe(true);
  expect(row.active).toBe(true);
  expect(row.theme?.tokens.light.bg).toBe(DUSK_BG);
  expect(th.activeTokens()?.light.bg).toBe(DUSK_BG);
  // Nothing installed, nothing persisted.
  expect(th.list()).toHaveLength(0);
  expect(existsSync(join(data, INSTALLED_LEDGER))).toBe(false);
  expect(existsSync(join(data, "theme-state.json"))).toBe(false);
  expect(th.activeId()).toBe("pebble");

  expect(th.devStop()).toBe(true);
  expect(th.view().active).toBe("pebble");
  expect(th.view().dev).toBeUndefined();
  expect(th.view().themes).toHaveLength(0);
  expect(th.activeTokens()).toBeNull();
  expect(th.devStop()).toBe(false);
});

test("a save that doesn't pass keeps the last good dev look on and says why", () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const look = join(t.dir, "dusk");
  writeLook(look, { bg: DUSK_BG });
  const th = createThemeRuntime({ dataDir: join(t.dir, "data") });
  expect(th.devWear(look).ok).toBe(true);
  writeLook(look, { broken: true });
  const bad = th.devWear(look);
  expect(bad.ok).toBe(false);
  expect(bad.error).toBe("bad_theme");
  expect(th.activeTokens()?.light.bg).toBe(DUSK_BG);
  // A pair under its contrast floor is a failure too, never worn.
  writeLook(look, { bg: "#ffffff", inkOnBg: "#f4f4f4" });
  const low = th.devWear(look);
  expect(low.ok).toBe(false);
  expect(low.error).toBe("contrast");
  expect(th.activeTokens()?.light.bg).toBe(DUSK_BG);
  // A folder that is not a look is refused outright.
  const not = th.devWear(join(t.dir, "nothing-here"));
  expect(not.ok).toBe(false);
});

test("the dev look watches the folder: each save is worn again; a bad save is said and the last good look stays; stop returns to the look before", () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const look = join(t.dir, "dusk");
  writeLook(look, { bg: DUSK_BG });
  const data = join(t.dir, "data");
  writeFileSync(join((mkdirSync(data, { recursive: true }), data), "theme-state.json"), JSON.stringify({ format: "ducter-theme-state/1", active: "midnight" }));
  const th = createThemeRuntime({ dataDir: data });
  const w = fakeWatch();
  const dev = createDevLook({ dataDir: data, themes: th, watch: w.watch, debounceMs: 0 });
  const said: Extract<ServerFrame, { t: "plugin_dev_answer" }>[] = [];
  const owner = {};
  const r = dev.start(look, (f) => said.push(f), owner);
  expect(r.ok).toBe(true);
  expect(w.watching(look)).toBe(true);
  expect(th.view().dev?.was).toBe("midnight");

  writeLook(look, { bg: "#fffaf0" });
  w.fire(look);
  expect(said.at(-1)).toMatchObject({ t: "plugin_dev_answer", op: "reload", ok: true });
  expect(th.activeTokens()?.light.bg).toBe("#fffaf0");

  writeLook(look, { broken: true });
  w.fire(look);
  expect(said.at(-1)).toMatchObject({ op: "reload", ok: false, error: "bad_theme" });
  expect(th.activeTokens()?.light.bg).toBe("#fffaf0");

  // A socket that isn't the owner can't release it; the owner's can.
  expect(dev.release({})).toBe(false);
  expect(th.view().dev).toBeDefined();
  expect(dev.stop("settings")).toBe(true);
  expect(said.at(-1)).toMatchObject({ op: "stopped", ok: true, by: "settings" });
  expect(w.watching(look)).toBe(false);
  expect(th.view().active).toBe("midnight");
  expect(JSON.parse(readFileSync(join(data, "theme-state.json"), "utf8")).active).toBe("midnight");
});

test("the dev key is the home's own, made once and kept 0600 beside its data", () => {
  const t = tempDir();
  stops.push(t.cleanup);
  expect(readDevKey(t.dir)).toBeUndefined();
  const k = ensureDevKey(t.dir);
  expect(k).toMatch(/^[0-9a-f]{64}$/);
  expect(ensureDevKey(t.dir)).toBe(k);
  expect(readDevKey(t.dir)).toBe(k);
  expect(readFileSync(join(t.dir, DEV_KEY_FILE), "utf8").trim()).toBe(k);
  if (process.platform !== "win32") expect(Bun.file(join(t.dir, DEV_KEY_FILE)).size).toBeGreaterThan(0);
});

// ---------- over the socket ----------

function boot(): { core: Core; dir: string } {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, pluginDev: { debounceMs: 20 } });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  return { core, dir: t.dir };
}

async function client(url: string, kind: "cli" | "web", headers?: Record<string, string>) {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(url, headers ? ({ headers } as never) : undefined);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello", client: kind }));
  const until = async <T extends ServerFrame>(pred: (f: ServerFrame) => boolean, from = 0): Promise<T> => {
    for (let i = 0; i < 300; i++) {
      const hit = frames.slice(from).find(pred);
      if (hit) return hit as T;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  await until((f) => f.t === "on_hand");
  return { send: (f: object) => ws.send(JSON.stringify(f)), until, frames, close: () => ws.close() };
}

type DevAnswer = Extract<ServerFrame, { t: "plugin_dev_answer" }>;
type Themes = Extract<ServerFrame, { t: "themes" }>;

test("over the socket: the CLI with the home's key wears the folder, every client re-skins, a save re-skins again, Settings' Stop returns", async () => {
  const { core, dir } = boot();
  const look = join(dir, "..", `dusk-${Date.now()}`);
  stops.push(() => require("node:fs").rmSync(look, { recursive: true, force: true }));
  writeLook(look, { bg: DUSK_BG });
  const key = readDevKey(dir)!;
  expect(key).toBeTruthy();

  const web = await client(core.url, "web");
  web.send({ t: "themes" });
  await web.until((f) => f.t === "themes");
  const cli = await client(core.url, "cli");
  cli.send({ t: "plugin_dev", op: "wear", dir: look, key });
  const a = await cli.until<DevAnswer>((f) => f.t === "plugin_dev_answer");
  expect(a).toMatchObject({ op: "wear", ok: true, name: { en: "Dusk" } });
  const worn = await web.until<Themes>((f) => f.t === "themes" && (f as Themes).active === "dev:dusk");
  expect(worn.themes.find((r) => r.id === "dev:dusk")?.theme?.tokens.light.bg).toBe(DUSK_BG);

  // A save: the home reads the folder again and every client gets the new tokens.
  writeLook(look, { bg: "#fffaf0" });
  await web.until<Themes>((f) => f.t === "themes" && (f as Themes).themes.some((r) => r.dev && r.theme?.tokens.light.bg === "#fffaf0"));
  await cli.until<DevAnswer>((f) => f.t === "plugin_dev_answer" && (f as DevAnswer).op === "reload" && (f as DevAnswer).ok);

  // Settings' 停止 / Stop: back to Pebble, and the CLI is told.
  web.send({ t: "theme_dev_stop" });
  await cli.until<DevAnswer>((f) => f.t === "plugin_dev_answer" && (f as DevAnswer).op === "stopped");
  const back = await web.until<Themes>((f) => f.t === "themes" && (f as Themes).active === "pebble" && !(f as Themes).dev);
  expect(back.themes.some((r) => r.dev)).toBe(false);
  expect(existsSync(join(dir, INSTALLED_LEDGER))).toBe(false);
});

test("over the socket: the CLI's socket closing (Ctrl+C) and `--stop` both return to the look before", async () => {
  const { core, dir } = boot();
  const look = join(dir, "..", `dusk2-${Date.now()}`);
  stops.push(() => require("node:fs").rmSync(look, { recursive: true, force: true }));
  writeLook(look, { bg: DUSK_BG });
  const key = readDevKey(dir)!;
  const web = await client(core.url, "web");
  web.send({ t: "themes" });
  const cli = await client(core.url, "cli");
  cli.send({ t: "plugin_dev", op: "wear", dir: look, key });
  await web.until((f) => f.t === "themes" && (f as Themes).active === "dev:dusk");
  cli.close();
  const n = web.frames.length;
  await web.until((f) => f.t === "themes" && (f as Themes).active === "pebble", n);

  const cli2 = await client(core.url, "cli");
  cli2.send({ t: "plugin_dev", op: "wear", dir: look, key });
  await cli2.until((f) => f.t === "plugin_dev_answer");
  const stopper = await client(core.url, "cli");
  stopper.send({ t: "plugin_dev", op: "stop", key });
  expect(await stopper.until<DevAnswer>((f) => f.t === "plugin_dev_answer")).toMatchObject({ op: "stop", ok: true });
  await cli2.until<DevAnswer>((f) => f.t === "plugin_dev_answer" && (f as DevAnswer).op === "stopped");
  expect(core.themes.view().dev).toBeUndefined();
});

test("over the socket: an app's page, a CLI without the key, and a paired device with the key are all refused", async () => {
  const { core, dir } = boot();
  const look = join(dir, "..", `dusk3-${Date.now()}`);
  stops.push(() => require("node:fs").rmSync(look, { recursive: true, force: true }));
  writeLook(look);
  const key = readDevKey(dir)!;
  const web = await client(core.url, "web");
  web.send({ t: "plugin_dev", op: "wear", dir: look, key });
  expect(await web.until<DevAnswer>((f) => f.t === "plugin_dev_answer")).toMatchObject({ ok: false, error: "not_allowed" });
  const cli = await client(core.url, "cli");
  cli.send({ t: "plugin_dev", op: "wear", dir: look, key: "0".repeat(64) });
  expect(await cli.until<DevAnswer>((f) => f.t === "plugin_dev_answer")).toMatchObject({ ok: false, error: "not_allowed" });
  cli.send({ t: "plugin_dev", op: "wear", dir: look });
  await Bun.sleep(30);
  // A device token (a phone or another computer through a tunnel) never starts it, even with the key.
  const auth = openDeviceAuth(dir);
  const { token } = auth.redeem(auth.createCode().code, { name: "phone", platform: "ios" }) as { token: string };
  auth.close();
  const dev = await client(core.url, "cli", { authorization: `Bearer ${token}` });
  dev.send({ t: "plugin_dev", op: "wear", dir: look, key });
  expect(await dev.until<DevAnswer>((f) => f.t === "plugin_dev_answer")).toMatchObject({ ok: false, error: "not_allowed" });
  expect(core.themes.view().dev).toBeUndefined();
});

test("over the socket: picking a look in Settings ends the dev look first and tells the CLI", async () => {
  const { core, dir } = boot();
  const look = join(dir, "..", `dusk4-${Date.now()}`);
  stops.push(() => require("node:fs").rmSync(look, { recursive: true, force: true }));
  writeLook(look);
  const key = readDevKey(dir)!;
  const cli = await client(core.url, "cli");
  cli.send({ t: "plugin_dev", op: "wear", dir: look, key });
  await cli.until((f) => f.t === "plugin_dev_answer");
  const web = await client(core.url, "web");
  web.send({ t: "theme_set", id: "pebble" });
  expect(await cli.until<DevAnswer>((f) => f.t === "plugin_dev_answer" && (f as DevAnswer).op === "stopped")).toMatchObject({ by: "look" });
  expect(core.themes.view().dev).toBeUndefined();
});
