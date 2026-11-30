// D678 (D677 part 4, research/249): Settings › 插件 / Plugins as one clay marketplace. The head
// counts what is installed and what the official repository still has; the shelves, the cards and
// their trust marks, the touches line, Try it, the consent sheet's 它会 / 它不会, the states (locked,
// withdrawn, the repository unreachable), and the words in both tables. The Mac's
// plugins_market_test.go checks the same pane.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const midnight = { id: "midnight", name: { en: "Midnight", zh: "午夜" }, consented: true, active: true, reviewed: true, official: true, version: "0.1.0" };
const offered = (id: string, official = true) => ({ id, name: { en: id }, version: "0.1.0", commit: "abc1234", hash: "h", source: "official", sourceUrl: "u", sourceName: "wey-gu/ducter-plugins", official, reviewed: official });

test("the head is the state: the look in use, then what can still be installed, each fact a sentence", async () => {
  const { A } = await import("../src/app.ts");
  const { TH } = await import("../src/plugins.tsx");
  const { IM } = await import("../src/imports.tsx");
  const { marketSay } = await import("../src/market.tsx");
  A.L = strings("zh");
  const repo = (state: string, plugins = 3) => [{ id: "official", url: "u", official: true, state, plugins }];
  TH.frame = { t: "themes", active: "pebble", themes: [] } as never;
  IM.frame = { t: "imports", sources: [], repositories: repo("ready"), looks: [offered("midnight")], available: [{ ...offered("reader-a"), app: "Reader A" }, { ...offered("reader-b", false), app: "Reader B" }] } as never;
  expect(marketSay()).toBe("你在用 Pebble。还有 1 套外观、2 个导入能装。");
  TH.frame = { t: "themes", active: "midnight", themes: [midnight] } as never;
  IM.frame = { t: "imports", sources: [{ id: "reader-a", app: "Reader A", state: "ready", imported: 2, consented: true }], repositories: repo("ready"), looks: [], available: [{ ...offered("reader-c"), app: "C" }] } as never;
  expect(marketSay()).toBe("你在用午夜。还有 1 个导入能装。");
  IM.frame = { ...IM.frame!, available: [] } as never;
  expect(marketSay()).toBe("你在用午夜。能装的都装上了。");
  // A locked offer is not something to install.
  IM.frame = { ...IM.frame!, looks: [{ ...offered("dusk"), problem: "hash_mismatch" }] } as never;
  expect(marketSay()).toBe("你在用午夜。能装的都装上了。");
  IM.frame = { ...IM.frame!, repositories: repo("failed") } as never;
  expect(marketSay()).toBe("你在用午夜。官方仓库现在连不上，装了的照常用。");
  A.L = strings("en");
  expect(marketSay()).toBe("You're using Midnight. The official repository can't be reached right now; what's installed works as usual.");
  TH.frame = { t: "themes", active: "pebble", themes: [] } as never;
  IM.frame = { t: "imports", sources: [], repositories: repo("ready"), looks: [offered("midnight")], available: [{ ...offered("reader-a"), app: "Reader A" }, { ...offered("reader-b"), app: "Reader B" }] } as never;
  expect(marketSay()).toBe("You're using Pebble. You can still install 1 look and 2 importers.");
  TH.frame = undefined;
  IM.frame = undefined;
});

test("the pane: the looks as cards, the importers as rows in one card, no filter, no ghosts, the repositories at the foot", () => {
  const m = src("market.tsx");
  // D-PENDING: with this few, the 全部 / 装了的 / 可以装的 filter and the ghost shelves are gone.
  expect(m).not.toContain("plugins.seg.");
  expect(m).not.toContain("GhostCard");
  expect(m).not.toContain("<Seg");
  const looks = m.indexOf('{t("plugins.shelf.looks")}</h3>');
  const importers = m.indexOf('{t("plugins.shelf.importers")}</h3>');
  const later = m.indexOf('t("plugins.coming.note")');
  const repos = m.indexOf("{im && <Repositories />}");
  expect(looks).toBeGreaterThan(0);
  expect(importers).toBeGreaterThan(looks);
  expect(later).toBeGreaterThan(importers);
  expect(repos).toBeGreaterThan(later);
  // Pebble is always the first look.
  expect(m).toContain('const lookCards = [<PebbleCard key="pebble" />, ');
  // Importers are shared rows (GRow) in one card, never art tiles.
  expect(m).toContain('<div class="set-card chat-app g-group plug-rows">');
  expect(m).toMatch(/function InstalledImporterRow[\s\S]*<GRow tile=\{<ImportTile/);
  expect(m).toMatch(/function OfferedImporterRow[\s\S]*<GRow tile=\{<ImportTile/);
  expect(m).not.toMatch(/<PluginCard[^>]*art=\{<ImporterArt/);
  expect(m).not.toContain("theme-tile");
  expect(m).toContain('<div class="mini-win" style={v}>');
});

test("no card or row repeats what its group says; the character line is measured, a word or two", async () => {
  const m = src("market.tsx");
  // The looks' promise and the importers' promise are each said once, by the group note.
  for (const gone of ["plugins.touch.look", "plugins.does.", "plugins.touch.read", "plugins.trust.builtin", "plugins.trust.official", "plugins.lede"]) expect(m).not.toContain(gone);
  expect(m.match(/t\("plugins\.shelf\.importers\.note"\)/g)?.length).toBe(1);
  expect(m.match(/t\("plugins\.shelf\.looks\.note"\)/g)?.length).toBe(1);
  // The author's summary is not the card's line; Ducter measures the look.
  expect(m).not.toMatch(/lookName\([lr]\.summary\)/);
  const { lookChar } = await import("../src/market.tsx");
  expect(lookChar("#F4EFE6", "#E8743B")).toBe("warm");
  expect(lookChar("#EEF2F7", "#3F74C2")).toBe("cool");
  expect(lookChar("#F5F5F5", "#777777")).toBe("plain");
  expect(lookChar("#101214", "#E8743B")).toBe("dark");
  for (const lang of ["zh", "en"] as const) {
    const L = strings(lang);
    for (const k of ["warm", "cool", "plain", "dark"]) {
      const w = L.t(`plugins.char.${k}`);
      expect(lang === "zh" ? [...w].length <= 6 && [...w].length >= 2 : w.split(" ").length <= 2).toBe(true);
    }
    expect([...strings("zh").t("plugins.char.default", strings("zh").t("plugins.char.warm"))].length).toBeLessThanOrEqual(6);
  }
  // The abstract head note is gone from the tables.
  expect(strings("zh").t("plugins.lede")).toBe("plugins.lede");
});

test("Try it wears the look for ten seconds; nothing installs until Keep; leaving the pane ends it", () => {
  const m = src("market.tsx");
  expect(m).toContain("const TRY_MS = 10_000;");
  expect(m).toContain("tryTimer = setTimeout(endTry, TRY_MS);");
  expect(m).toContain('if (!x.installed && x.source) A.send({ t: "theme_install", source: x.source, id: x.id });');
  expect(m).toContain("useEffect(() => () => endTry(), []);");
  // The home's frames never undo a try in progress.
  expect(src("plugins.tsx")).toContain("if (TH.trying) return;");
  // Reduced motion: the swap is instant (no fade) and the track does not drain.
  expect(src("plugins.tsx")).toContain('matchMedia("(prefers-reduced-motion: reduce)").matches');
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*\.try-track \{\s*display: none;/);
});

test("the consent sheet says 它会 and 它不会 literally, gates an unreviewed online reader, and installs with its yes", () => {
  const m = src("market.tsx");
  expect(m).toContain('t("plugins.sheet.will")');
  expect(m).toContain('t("plugins.sheet.wont")');
  expect(m).toContain('{!online && <li>{t("plugins.sheet.wont.net")}</li>}');
  expect(m).toContain('disabled={needsTick && !MK.ticked}');
  expect(m).toContain('A.send({ t: "import_install", source: a.source, id, consent: true');
  expect(m).toContain('role="dialog" aria-modal="true"');
});

test("the states: locked, withdrawn, can't install, the install's clay fill", () => {
  const m = src("market.tsx");
  expect(m).toContain('t("plugins.locked")');
  expect(m).toContain('t("plugins.withdrawn")');
  expect(m).toContain('t("plugins.cant", t(`plugins.cant.${');
  expect(m).toContain("fill");
  expect(css).toContain("@keyframes plug-fill");
});

test("the looks' grid fills the pane with equal cards whose actions share one baseline (D-PENDING)", () => {
  // auto-fit at 260: two looks share the whole width, never a third of the pane left empty.
  expect(css).toMatch(/\.plug-grid \{[^}]*grid-template-columns: repeat\(auto-fit, minmax\(min\(260px, 100%\), 1fr\)\)/);
  expect(css).not.toMatch(/\.plug-grid \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  // A card is a column whose foot is pushed to its bottom: grid rows stretch, so feet line up.
  expect(css).toMatch(/\.plug-card \{[^}]*display: flex;[^}]*flex-direction: column;[^}]*overflow: hidden;/);
  expect(css).toMatch(/\.plug-foot \{[^}]*margin-top: auto;[^}]*min-height: 56px;/);
  // The preview runs to the card's edge: no radius or inset of its own (no double frame).
  const art = css.match(/\.plug-art \{[^}]*\}/)![0];
  expect(art).not.toContain("border-radius");
  expect(css).toMatch(/\.plug-card \{[^}]*\n  padding: 0|\.plug-card \{(?![^}]*padding)/);
  // One inner grid: the name row and the character row keep fixed heights; the character is one line.
  expect(css).toMatch(/\.plug-name-row \{[^}]*min-height: 36px;/);
  expect(css).toMatch(/\.plug-char \{[^}]*min-height: 24px;/);
  expect(css).toMatch(/\.plug-char-words \{[^}]*white-space: nowrap;/);
});

test("every market word is in both tables, and no line joins facts with a dot", () => {
  const zh = strings("zh");
  const en = strings("en");
  const keys = [...src("market.tsx").matchAll(/t\("((?:plugins|say\.plugins)\.[\w.]+)"/g)].map((x) => x[1]!);
  expect(keys.length).toBeGreaterThan(30);
  for (const k of keys) {
    expect({ k, zh: zh.t(k) !== k }).toEqual({ k, zh: true });
    expect({ k, en: en.t(k) !== k }).toEqual({ k, en: true });
    expect(zh.t(k)).not.toContain(" · ");
  }
});

test("Plugins has its own clay in the Settings list", () => {
  expect(src("set-sections.ts")).toContain('{ page: "plugins", art: "set_plugins"');
});
