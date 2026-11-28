// D-PENDING (D677 part 4): Settings › 插件 / Plugins as a marketplace. The repositories offer looks
// as well as importers: a look comes with its resolved tokens (the card's mini-window and 试试 /
// Try it), a folder that doesn't hash to its pin is offered locked, an installed plugin its
// repository stopped listing is withdrawn, and a newer version of an installed look is an update.
// After an install the partner says one line (said.ts), in the person's language.
import { expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PEBBLE_TOKENS, THEME_FORMAT } from "@ducter/protocol/src/theme.ts";
import { PLUGIN_FORMAT_V2 } from "@ducter/protocol/src/plugins.ts";
import { contentHash, createPluginRuntime } from "../src/imports/plugins.ts";
import { createRepositories } from "../src/imports/repos.ts";
import { createThemeRuntime } from "../src/plugins/theme.ts";
import { importerInstalledLine, lookInstalledLine } from "../src/plugins/said.ts";
import { tempDir } from "./helpers.ts";
import { makePluginRepo } from "./helpers-repo.ts";

const fixture = join(import.meta.dir, "fixtures/plugin");
const NOW = Date.parse("2026-12-03T10:00:00Z");
const INK = "#E8EDF5";

/** Adds a look to a fixture repository: its folder and its index entry (kind theme, no app). */
function addLook(root: string, o: { id?: string; version?: string; hash?: string } = {}) {
  const id = o.id ?? "dusk";
  const dir = join(root, "plugins", id);
  mkdirSync(dir, { recursive: true });
  const manifest = {
    format: PLUGIN_FORMAT_V2,
    id,
    kind: "theme",
    version: o.version ?? "0.1.0",
    name: { en: "Dusk", zh: "黄昏" },
    summary: { en: "A dusky look.", zh: "一套黄昏色的外观。" },
    author: { name: "Acme" },
    ducter: "^0.1",
    theme: { file: "theme.json" },
    permissions: {},
  };
  writeFileSync(join(dir, "ducter-plugin.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  const tokens = structuredClone(PEBBLE_TOKENS);
  tokens.dark.ink = INK;
  writeFileSync(join(dir, "theme.json"), `${JSON.stringify({ format: THEME_FORMAT, name: manifest.name, tokens }, null, 2)}\n`);
  const indexFile = join(root, "index.json");
  const index = JSON.parse(readFileSync(indexFile, "utf8")) as { plugins: Record<string, unknown>[] };
  index.plugins = index.plugins.filter((p) => p.id !== id);
  index.plugins.push({ id, path: `plugins/${id}`, version: manifest.version, commit: "aaaa1111", hash: o.hash ?? contentHash(dir), kind: "theme" });
  writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);
}

function setup() {
  const t = tempDir();
  const official = makePluginRepo(join(t.dir, "official"), [{ from: fixture }]);
  addLook(official.root);
  const plugins = createPluginRuntime({ dataDir: t.dir, now: () => NOW, curated: [] });
  const theme = createThemeRuntime({ dataDir: t.dir, now: () => NOW });
  const repos = createRepositories({ dataDir: t.dir, plugins, theme, officialUrl: official.root, now: () => NOW, lookMs: 0 });
  return { ...t, official, plugins, theme, repos };
}

test("a look a repository lists comes with its tokens, official and reviewed; importers stay apart", async () => {
  const s = setup();
  const v = await s.repos.look(true);
  expect(v.available.map((a) => a.id)).toEqual(["fixture-reader"]);
  expect(v.looks).toHaveLength(1);
  const l = v.looks[0]!;
  expect(l).toMatchObject({ id: "dusk", name: { en: "Dusk", zh: "黄昏" }, summary: { en: "A dusky look." }, author: "Acme", source: "official", official: true, reviewed: true });
  expect(l.problem).toBeUndefined();
  expect(l.theme?.tokens.dark.ink).toBe(INK);
  expect(v.withdrawn).toEqual([]);
  s.cleanup();
});

test("a look whose files don't hash to the index's pin is offered locked, with no tokens to wear", async () => {
  const s = setup();
  addLook(s.official.root, { hash: "0".repeat(64) });
  const v = await s.repos.look(true);
  expect(v.looks[0]).toMatchObject({ id: "dusk", problem: "hash_mismatch" });
  expect(v.looks[0]!.theme).toBeUndefined();
  // Nor does it install.
  expect((await s.repos.installTheme("official", "dusk")).ok).toBe(false);
  s.cleanup();
});

test("an installed look leaves the offer; a newer version is an update; a dropped one is withdrawn", async () => {
  const s = setup();
  await s.repos.look(true);
  const a = await s.repos.installTheme("official", "dusk");
  expect(a.ok).toBe(true);
  let v = await s.repos.look(true);
  expect(v.looks).toEqual([]);
  expect(v.lookUpdates).toEqual({});
  const row = s.theme.view().themes[0]!;
  expect(row).toMatchObject({ id: "dusk", official: true, repoId: "official", summary: { zh: "一套黄昏色的外观。" } });

  addLook(s.official.root, { version: "0.2.0" });
  v = await s.repos.look(true);
  expect(v.lookUpdates).toEqual({ dusk: "0.2.0" });
  // The update installs in place and keeps the consent.
  s.theme.consent("dusk");
  const u = await s.repos.installTheme("official", "dusk");
  expect(u.ok).toBe(true);
  expect(s.theme.view().themes[0]).toMatchObject({ version: "0.2.0", consented: true });

  const indexFile = join(s.official.root, "index.json");
  const index = JSON.parse(readFileSync(indexFile, "utf8")) as { plugins: { id: string }[] };
  index.plugins = index.plugins.filter((p) => p.id !== "dusk");
  writeFileSync(indexFile, JSON.stringify(index, null, 2));
  v = await s.repos.look(true);
  expect(v.withdrawn).toEqual(["dusk"]);
  // Withdrawn is a fact, not a removal: it is still installed and wearable.
  expect(s.theme.get("dusk")?.theme?.tokens.dark.ink).toBe(INK);
  s.cleanup();
});

test("an installed look whose files changed after the pin is locked and never worn", async () => {
  const s = setup();
  await s.repos.look(true);
  await s.repos.installTheme("official", "dusk");
  s.theme.consent("dusk");
  s.theme.activate("dusk");
  expect(s.theme.activeTokens()?.dark.ink).toBe(INK);
  writeFileSync(join(s.dir, "plugins", "dusk", "theme.json"), "{}");
  const row = s.theme.view().themes[0]!;
  expect(row.problem).toBe("hash_mismatch");
  expect(row.theme).toBeUndefined();
  expect(s.theme.activeTokens()).toBeNull();
  s.cleanup();
});

test("the partner's line after an install, in the person's language", () => {
  expect(lookInstalledLine({ en: "Midnight", zh: "午夜" }, "zh-CN")).toBe("换上午夜了。想换回来，在设置 › 插件里点 Pebble 就行。");
  expect(lookInstalledLine({ en: "Midnight", zh: "午夜" }, "en")).toBe("I'm wearing Midnight now. To go back, tap Pebble in Settings › Plugins.");
  expect(importerInstalledLine("Lody", 12, "zh")).toBe("Lody 的导入装好了，带进来 12 段对话，放在「做过的事」里，只读。");
  expect(importerInstalledLine("Lody", 1, "en")).toBe("Lody's importer is in: 1 conversation brought into Past tasks, read only.");
  expect(importerInstalledLine("Lody", 0, "en")).toBe("Lody's importer is in; there was nothing there to bring in yet.");
});
