// D-PENDING (D677 part 4, research/249): Settings › 插件 / Plugins as one clay marketplace. The head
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

test("the head is the state: installed, what the official repository still has, or that it can't be reached", async () => {
  const { A } = await import("../src/app.ts");
  const { TH } = await import("../src/plugins.tsx");
  const { IM } = await import("../src/imports.tsx");
  const { marketSay } = await import("../src/market.tsx");
  A.L = strings("zh");
  const repo = (state: string, plugins = 3) => [{ id: "official", url: "u", official: true, state, plugins }];
  TH.frame = { t: "themes", active: "pebble", themes: [] } as never;
  IM.frame = { t: "imports", sources: [], repositories: repo("ready"), looks: [offered("midnight")], available: [{ ...offered("lody"), app: "Lody" }, { ...offered("acme", false), app: "Acme" }] } as never;
  expect(marketSay()).toBe("还没装别的，现在是 Ducter 自带的 Pebble。官方仓库里有 2 个可以看看。");
  TH.frame = { t: "themes", active: "midnight", themes: [midnight] } as never;
  IM.frame = { t: "imports", sources: [{ id: "lody", app: "Lody", state: "ready", imported: 2, consented: true }], repositories: repo("ready"), looks: [], available: [{ ...offered("t3"), app: "T" }] } as never;
  expect(marketSay()).toBe("装了 2 个。官方仓库里还有 1 个可以看看。");
  IM.frame = { ...IM.frame!, available: [] } as never;
  expect(marketSay()).toBe("装了 2 个，官方仓库里的都装上了。");
  // A locked offer is not something to look at.
  IM.frame = { ...IM.frame!, looks: [{ ...offered("dusk"), problem: "hash_mismatch" }] } as never;
  expect(marketSay()).toBe("装了 2 个，官方仓库里的都装上了。");
  IM.frame = { ...IM.frame!, repositories: repo("failed") } as never;
  expect(marketSay()).toBe("官方仓库现在连不上，装了的照常用。");
  A.L = strings("en");
  expect(marketSay()).toBe("The official repository can't be reached right now; what's installed works as usual.");
  TH.frame = undefined;
  IM.frame = undefined;
});

test("the pane: segments, the shelves in order, ghosts only under All, the repositories at the foot", () => {
  const m = src("market.tsx");
  expect(m).toContain('{ v: "all", label: t("plugins.seg.all") }');
  expect(m).toContain('{ v: "installed", label: t("plugins.seg.installed") }');
  expect(m).toContain('{ v: "available", label: t("plugins.seg.available") }');
  const looks = m.indexOf('title={t("plugins.shelf.looks")}');
  const importers = m.indexOf('title={t("plugins.shelf.importers")}');
  const pages = m.indexOf('title={t("plugins.shelf.pages")}');
  const repos = m.indexOf("{im && <Repositories />}");
  expect(looks).toBeGreaterThan(0);
  expect(importers).toBeGreaterThan(looks);
  expect(pages).toBeGreaterThan(importers);
  expect(repos).toBeGreaterThan(pages);
  expect(m).toContain('{seg === "all" && (');
  // Pebble is always the first look, and installed.
  expect(m).toContain('[<PebbleCard key="pebble" />, ...looksIn.map(');
  // Every card is the shared PluginCard; never a swatch strip for a look.
  expect(m).not.toContain("theme-tile");
  expect(m).toContain('<div class="mini-win" style={v}>');
});

test("the touches line is literal and from the manifest's own reads; a look reads nothing", async () => {
  const { A } = await import("../src/app.ts");
  A.L = strings("zh");
  expect(A.L.t("plugins.touch.look")).toBe("只改外观，不读任何东西");
  expect(A.L.t("plugins.touch.read.online", A.L.t("plugins.touch.more", "~/.lody", 1))).toBe("读 ~/.lody 和另外 1 处，会联网");
  A.L = strings("en");
  expect(A.L.t("plugins.touch.read", "~/.t3/userdata")).toBe("Reads only ~/.t3/userdata; never goes online");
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
  expect(css).toMatch(/\.plug-grid \{[^}]*grid-template-columns: repeat\(auto-fill, minmax\(200px, 1fr\)\)/);
  expect(css).toMatch(/@media \(max-width: 699px\) \{\s*\.plug-grid \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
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
