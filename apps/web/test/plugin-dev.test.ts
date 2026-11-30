// D-PENDING (research/257 #4): while `ducter plugin dev` wears a local look, Settings › 插件 /
// Plugins says so in one quiet line with 停止 / Stop (shared controls only, D161); the dev look is
// worn like any look but never sits on a shelf, and this device doesn't keep it for its next open.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const dusk = { id: "dev:dusk", name: { en: "Dusk", zh: "黄昏" }, version: "0.1.0", consented: true, active: true, reviewed: false, unreviewed: true, dev: true };
const midnight = { id: "midnight", name: { en: "Midnight", zh: "午夜" }, version: "0.1.0", consented: true, active: false, reviewed: true, unreviewed: false };

test("the line names the local look and the look Stop goes back to, in both languages", async () => {
  const { A } = await import("../src/app.ts");
  const { TH } = await import("../src/plugins.tsx");
  const { devLineWords } = await import("../src/market.tsx");
  TH.frame = { t: "themes", active: "dev:dusk", themes: [midnight, dusk], dev: { id: "dev:dusk", name: dusk.name, dir: "/Users/me/looks/dusk", was: "midnight" } } as never;
  A.L = strings("zh");
  expect(devLineWords()).toEqual({ title: "正在试本地外观：黄昏", note: "每存一次就换上一次。停止后换回午夜。", stop: "停止" });
  A.L = strings("en");
  expect(devLineWords()).toEqual({ title: "Trying a local look: Dusk", note: "Each save shows here. Stop goes back to Midnight.", stop: "Stop" });
  TH.frame = { ...TH.frame!, dev: { ...TH.frame!.dev!, was: "pebble" } } as never;
  expect(devLineWords()?.note).toBe("Each save shows here. Stop goes back to Pebble.");
  TH.frame = { t: "themes", active: "midnight", themes: [{ ...midnight, active: true }] } as never;
  expect(devLineWords()).toBeUndefined();
  TH.frame = undefined;
});

test("the line is one row of the shared grid at the top of the looks, and its Stop is the shared button sending theme_dev_stop", () => {
  const m = src("market.tsx");
  const line = m.slice(m.indexOf("export function DevLine"));
  expect(line).toContain("<GRow");
  expect(line).toContain("<Btn kind=\"secondary\" size=\"sm\"");
  expect(line).toContain('A.send({ t: "theme_dev_stop" })');
  expect(line).not.toMatch(/<button/);
  // It stands above the grid, inside the looks' shelf.
  const shelf = m.indexOf('{t("plugins.shelf.looks.note")}');
  expect(m.indexOf("<DevLine />")).toBeGreaterThan(shelf);
  expect(m.indexOf("<DevLine />")).toBeLessThan(m.indexOf('class={`plug-grid'));
});

test("the dev look is never a card or a row, and a device doesn't keep it for its next open", () => {
  const m = src("market.tsx");
  expect(m).toMatch(/th\?\.themes \?\? \[\]\)\.filter\(\(r\) => !r\.dev\)/);
  const p = src("plugins.tsx");
  expect(p).toMatch(/\(f\?\.themes \?\? \[\]\)\.filter\(\(r\) => !r\.dev\)/);
  // #302's kept copy is the home's chosen look, never a dev look a CLI wears for now.
  expect(p).toContain("if (!f.dev)");
});

test("the words are in both tables", () => {
  for (const lang of ["zh", "en"] as const) {
    const L = strings(lang);
    for (const k of ["plugins.dev.on", "plugins.dev.note", "plugins.dev.stop"]) expect(L.t(k)).not.toBe(k);
  }
});
