// D-PENDING (research/257 #4): `ducter plugin dev <dir>` against a real home on a loopback port:
// it checks the folder like `plugin check`, wears it on the home (nothing installed), says each
// save, keeps the last good look on a bad save, and Ctrl+C or `--stop` puts the look before back.
import { afterEach, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PEBBLE_TOKENS, THEME_FORMAT } from "@ducter/protocol/src/theme.ts";
import { startCore, type Core } from "@ducter/core/src/core.ts";
import { parseArgs } from "../src/args.ts";
import { translator } from "../src/i18n.ts";
import { cmdPlugin } from "../src/plugin-cmd.ts";
import { newTheme } from "../src/plugin-new.ts";
import { tempDir } from "../../core/test/helpers.ts";

const t = translator("en");
let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function boot(): { core: Core; dir: string; work: string } {
  const d = tempDir();
  const w = tempDir();
  const core = startCore({ dataDir: d.dir, port: 0, batchMs: 5, pluginDev: { debounceMs: 20 } });
  stops.push(d.cleanup, w.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  return { core, dir: d.dir, work: w.dir };
}

function setBg(dir: string, bg: string | null) {
  const file = join(dir, "theme.json");
  if (bg === null) return void writeFileSync(file, "{ nope");
  writeFileSync(file, JSON.stringify({ format: THEME_FORMAT, name: { en: "My look", zh: "我的外观" }, tokens: { light: { ...PEBBLE_TOKENS.light, bg }, dark: PEBBLE_TOKENS.dark } }));
}

const portOf = (core: Core) => Number(new URL(core.url).port);

async function until(f: () => boolean, ms = 3000) {
  for (let i = 0; i < ms / 10; i++) {
    if (f()) return;
    await Bun.sleep(10);
  }
  throw new Error("timeout");
}

test("plugin dev wears the folder on the running home, says each save, keeps the last good look, and Ctrl+C puts the look before back", async () => {
  const { core, dir, work } = boot();
  const look = join(work, "mine");
  expect(newTheme(look).ok).toBe(true);
  setBg(look, "#fdf8f2");
  const out: string[] = [];
  let interrupt!: () => void;
  const run = cmdPlugin({ t, dataDir: dir, json: false, rest: ["dev", look], print: (s) => out.push(s), port: portOf(core), interrupt: new Promise<void>((r) => (interrupt = r)) });
  await until(() => core.themes.view().dev !== undefined);
  expect(core.themes.activeTokens()?.light.bg).toBe("#fdf8f2");
  await until(() => out.some((l) => l.includes("Wearing My theme")));
  expect(out.join("\n")).toContain("0 things to fix");

  setBg(look, "#fffaf0");
  await until(() => out.some((l) => l.includes("Saved")));
  expect(core.themes.activeTokens()?.light.bg).toBe("#fffaf0");

  setBg(look, null);
  await until(() => out.some((l) => l.includes("didn't pass")));
  expect(core.themes.activeTokens()?.light.bg).toBe("#fffaf0");

  interrupt();
  expect(await run).toBe(0);
  await until(() => core.themes.view().dev === undefined);
  expect(core.themes.view().active).toBe("pebble");
  expect(core.themes.list()).toHaveLength(0);
  expect(out.at(-1)).toContain("Stopped");
});

test("plugin dev --stop from another terminal ends a running dev look; the first one says so and exits 0", async () => {
  const { core, dir, work } = boot();
  const look = join(work, "mine");
  newTheme(look);
  const out: string[] = [];
  const run = cmdPlugin({ t, dataDir: dir, json: false, rest: ["dev", look], print: (s) => out.push(s), port: portOf(core), interrupt: new Promise<void>(() => {}) });
  await until(() => core.themes.view().dev !== undefined);
  const out2: string[] = [];
  expect(await cmdPlugin({ t, dataDir: dir, json: false, rest: ["dev"], stop: true, print: (s) => out2.push(s), port: portOf(core) })).toBe(0);
  expect(out2.join("\n")).toContain("Stopped");
  expect(await run).toBe(0);
  expect(out.join("\n")).toContain("stopped from another terminal");
  expect(core.themes.view().dev).toBeUndefined();
});

test("plugin dev refuses a folder that fails check before it reaches the home", async () => {
  const { core, dir, work } = boot();
  const look = join(work, "low");
  newTheme(look);
  writeFileSync(join(look, "theme.json"), JSON.stringify({ format: THEME_FORMAT, name: { en: "Low" }, tokens: { light: { ...PEBBLE_TOKENS.light, bg: "#ffffff", ink: "#f4f4f4" }, dark: PEBBLE_TOKENS.dark } }));
  const out: string[] = [];
  expect(await cmdPlugin({ t, dataDir: dir, json: false, rest: ["dev", look], print: (s) => out.push(s), port: portOf(core) })).toBe(1);
  expect(out.join("\n")).toMatch(/contrast\s+fail/);
  expect(core.themes.view().dev).toBeUndefined();
});

test("plugin dev on an importer says it wears looks only, and points at check --stream", async () => {
  const { dir, work } = boot();
  const reader = join(work, "reader");
  mkdirSync(reader, { recursive: true });
  cpSync(join(import.meta.dir, "../../core/test/fixtures/plugin"), reader, { recursive: true });
  const out: string[] = [];
  expect(await cmdPlugin({ t, dataDir: dir, json: false, rest: ["dev", reader], print: (s) => out.push(s), port: 1 })).toBe(2);
  expect(out.join("\n")).toContain("check --stream");
});

test("plugin dev with no home running here says so and exits 1", async () => {
  const d = tempDir();
  stops.push(d.cleanup);
  const look = join(d.dir, "mine");
  newTheme(look);
  const out: string[] = [];
  expect(await cmdPlugin({ t, dataDir: join(d.dir, "data"), json: false, rest: ["dev", look], print: (s) => out.push(s), port: 1 })).toBe(1);
  expect(out.join("\n")).toContain("isn't running on this computer");
  expect(existsSync(join(d.dir, "data", "plugins.json"))).toBe(false);
});

test("the CLI parses `ducter plugin dev <dir>` and `--stop`", () => {
  const a = parseArgs(["plugin", "dev", "./mine"]);
  expect(a.ok && a.args.rest).toEqual(["dev", "./mine"]);
  const b = parseArgs(["plugin", "dev", "--stop"]);
  expect(b.ok && b.args.stop).toBe(true);
});
