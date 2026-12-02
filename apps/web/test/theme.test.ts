// (private research, 2026-11-28) phase 1 (D673): the web applies a theme as CSS variables. These tests hold
// the theme's tokens to the variables `app.css` actually reads (a token reaches a drawn element),
// and that 换回 Pebble / Back to Pebble removes the injected style so Pebble's own values return.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PEBBLE_TOKENS } from "@ducter/protocol";
import { applyThemeTokens, modeToCss, savedTheme, saveTheme, themeCss } from "../src/theme.ts";

const css = readFileSync(new URL("../static/app.css", import.meta.url), "utf8");

test("a theme token maps to a variable app.css reads", () => {
  const vars = modeToCss(PEBBLE_TOKENS.dark);
  expect(vars["--bg"]).toBe("#17120E");
  expect(vars["--ink"]).toBe("#F6EBDD");
  expect(vars["--accent"]).toBe("#FF8A3D");
  expect(vars["--done-ink"]).toBe("#A6ECBB");
  // Every variable the theme sets is one app.css already reads (the chain reaches a drawn element).
  for (const k of Object.keys(vars)) {
    expect(css).toContain(`${k}:`);
  }
});

test("the injected style carries both papers and the forced-dark override", () => {
  const s = themeCss(PEBBLE_TOKENS);
  expect(s).toContain(":root{--bg: #FFF6EA;");
  expect(s).toContain("@media (prefers-color-scheme: dark){:root:not([data-theme=\"light\"]){--bg: #17120E;");
  expect(s).toContain(":root[data-theme=\"dark\"]{--bg: #17120E;");
});

test("Back to Pebble removes the injected style", () => {
  const src = readFileSync(new URL("../src/theme.ts", import.meta.url), "utf8");
  expect(src).toContain("old?.remove()");
  expect(src).toContain('id = STYLE_ID');
});

// The real Midnight theme (the plugin repository's theme.json): every surface follows it, the clay
// included, and both papers set the same keys so no light value leaks into dark.
const midnight = JSON.parse(readFileSync(new URL("../../../packages/core/test/fixtures/themes/midnight.json", import.meta.url) /* a copy of the official Midnight theme (github.com/wey-gu/ducter-plugins), so CI reads it */, "utf8"));

test("both papers set the same variables (no light value leaks into dark)", () => {
  expect(Object.keys(modeToCss(midnight.tokens.dark, true)).sort()).toEqual(Object.keys(modeToCss(midnight.tokens.light)).sort());
});

test("the clay follows the theme: no Pebble tan ledge under a cool paper, a dark ledge below its card", () => {
  const light = modeToCss(midnight.tokens.light);
  expect(light["--press-quiet"]).not.toBe("#cdae8c");
  expect(light["--press-accent"]).not.toBe("#c9642a");
  expect(light["--base"]).toContain(midnight.tokens.light.line);
  const dark = modeToCss(midnight.tokens.dark, true);
  const lum = (h: string) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
  expect(lum(dark["--press-quiet"]!)).toBeLessThan(lum(midnight.tokens.dark.surface));
  expect(lum(dark["--needs-ledge"]!)).toBeLessThan(lum(midnight.tokens.dark.decide.surface));
  expect(dark["--drop"]).toContain("rgba(0, 0, 0");
});

// #302: the look the home last said is kept on this device, so the next open's first frame wears
// it (before the socket connects) instead of flashing Pebble first.
test("a kept look is on the page before the socket connects; Back to Pebble forgets it", () => {
  const g = globalThis as unknown as { localStorage?: unknown; document?: unknown };
  const before = { localStorage: g.localStorage, document: g.document };
  const mem = new Map<string, string>();
  const styles = new Map<string, { id: string; textContent: string; remove(): void }>();
  g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  g.document = {
    getElementById: (id: string) => styles.get(id) ?? null,
    createElement: () => {
      const el = { id: "", textContent: "", remove: () => void styles.delete(el.id) };
      return el;
    },
    head: { appendChild: (el: { id: string; textContent: string; remove(): void }) => void styles.set(el.id, el) },
    querySelectorAll: () => [],
  };
  try {
    // A themes frame with Midnight active kept it; this open reads it back and wears it at once.
    saveTheme(midnight.tokens);
    applyThemeTokens(savedTheme());
    expect(styles.get("ducter-theme")?.textContent).toBe(themeCss(midnight.tokens));
    // Back to Pebble: nothing kept, so the next open is Pebble's own app.css.
    saveTheme(null);
    expect(savedTheme()).toBeNull();
    applyThemeTokens(savedTheme());
    expect(styles.has("ducter-theme")).toBe(false);
    // A copy that no longer reads is ignored, never thrown on.
    mem.set("ducter.theme", "{not json");
    expect(savedTheme()).toBeNull();
    mem.set("ducter.theme", JSON.stringify({ light: {} }));
    expect(savedTheme()).toBeNull();
  } finally {
    g.localStorage = before.localStorage;
    g.document = before.document;
  }
});

test("the kept look is worn at boot, before the app starts its socket", () => {
  const main = readFileSync(new URL("../src/main.tsx", import.meta.url), "utf8");
  const wear = main.indexOf("applyThemeTokens(savedTheme())");
  expect(wear).toBeGreaterThan(-1);
  expect(wear).toBeLessThan(main.indexOf("A.start("));
  const plugins = readFileSync(new URL("../src/plugins.tsx", import.meta.url), "utf8");
  expect(plugins).toContain("const kept = f.themes.find((r) => r.id === f.active)?.theme?.tokens ?? null;");
  expect(plugins).toContain("saveTheme(kept);");
});

// #302: the bar's colour (`theme-color`, one tag per paper) follows the look, whichever paper this
// device forced (applyPaper moves `media`, keeping the tag's own in data-media); Pebble puts back
// the page's own colours.
test("the bar's colour follows the look's paper, and Pebble's comes back", () => {
  const g = globalThis as unknown as { document?: unknown };
  const before = g.document;
  const tag = (content: string, media: string) => {
    const attrs = new Map([["content", content], ["media", media]]);
    return {
      dataset: {} as Record<string, string | undefined>,
      getAttribute: (k: string) => attrs.get(k) ?? null,
      setAttribute: (k: string, v: string) => void attrs.set(k, v),
      removeAttribute: (k: string) => void attrs.delete(k),
    };
  };
  const light = tag("#FFF6EA", "(prefers-color-scheme: light)");
  const dark = tag("#17120E", "(prefers-color-scheme: dark)");
  g.document = {
    getElementById: () => null,
    createElement: () => ({ id: "", textContent: "" }),
    head: { appendChild: () => {} },
    querySelectorAll: () => [light, dark],
  };
  try {
    applyThemeTokens(midnight.tokens);
    expect(light.getAttribute("content")).toBe(midnight.tokens.light.bg);
    expect(dark.getAttribute("content")).toBe(midnight.tokens.dark.bg);
    // This device forced dark (applyPaper): the dark tag lost its media and still gets dark's paper.
    dark.dataset.media = "(prefers-color-scheme: dark)";
    dark.removeAttribute("media");
    light.dataset.media = "(prefers-color-scheme: light)";
    light.setAttribute("media", "not all");
    applyThemeTokens(midnight.tokens);
    expect(dark.getAttribute("content")).toBe(midnight.tokens.dark.bg);
    expect(light.getAttribute("content")).toBe(midnight.tokens.light.bg);
    applyThemeTokens(null);
    expect(light.getAttribute("content")).toBe("#FFF6EA");
    expect(dark.getAttribute("content")).toBe("#17120E");
  } finally {
    g.document = before;
  }
});

// #302 review: a copy that reads only partly (an older shape, a hand edit) would throw in themeCss
// at boot, before the first paint, and leave the page blank. It is ignored instead (Pebble).
test("a kept copy is worn only when every colour reads", () => {
  const g = globalThis as unknown as { localStorage?: unknown };
  const before = g.localStorage;
  const mem = new Map<string, string>();
  g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  try {
    mem.set("ducter.theme", JSON.stringify({ light: { bg: "#F4F1EA" }, dark: { bg: "#0E1420" } }));
    expect(savedTheme()).toBeNull();
    const noState = structuredClone(midnight.tokens) as { dark: { fail?: unknown } };
    delete noState.dark.fail;
    mem.set("ducter.theme", JSON.stringify(noState));
    expect(savedTheme()).toBeNull();
    const named = structuredClone(midnight.tokens) as { light: { ink: string } };
    named.light.ink = "red";
    mem.set("ducter.theme", JSON.stringify(named));
    expect(savedTheme()).toBeNull();
    saveTheme(midnight.tokens);
    expect(savedTheme()).toEqual(midnight.tokens);
  } finally {
    g.localStorage = before;
  }
});

// #302 review: the first themes frame after an open fades only when the home's look differs from
// the kept copy the page is wearing; when it matches, nothing moves (no flash).
test("the first frame: still when it matches the kept look, a fade when it differs", async () => {
  const { A } = await import("../src/app.ts");
  const { TH } = await import("../src/plugins.tsx");
  await Promise.resolve();
  const g = globalThis as unknown as { localStorage?: unknown; document?: unknown };
  const before = { localStorage: g.localStorage, document: g.document };
  const mem = new Map<string, string>();
  const styles = new Map<string, { id: string; textContent: string; remove(): void }>();
  const fades: string[] = [];
  g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  g.document = {
    documentElement: { dataset: {}, classList: { add: (c: string) => void fades.push(c), remove: () => {} } },
    getElementById: (id: string) => styles.get(id) ?? null,
    createElement: () => {
      const el = { id: "", textContent: "", remove: () => void styles.delete(el.id) };
      return el;
    },
    head: { appendChild: (el: { id: string; textContent: string; remove(): void }) => void styles.set(el.id, el) },
    querySelectorAll: () => [],
  };
  const row = { ...midnight, id: "midnight", theme: midnight };
  try {
    // Kept Midnight, worn at boot; the home says Midnight: nothing moves.
    applyThemeTokens(midnight.tokens);
    A.onThemesFrame!({ t: "themes", active: "midnight", themes: [row] } as never);
    expect(fades).toEqual([]);
    expect(styles.get("ducter-theme")?.textContent).toBe(themeCss(midnight.tokens));
    // Meanwhile the home went back to Pebble (another device): this open fades to it.
    TH.frame = undefined;
    applyThemeTokens(midnight.tokens);
    A.onThemesFrame!({ t: "themes", active: "pebble", themes: [row] } as never);
    expect(fades).toEqual(["theme-fade"]);
    expect(styles.has("ducter-theme")).toBe(false);
    expect(mem.has("ducter.theme")).toBe(false);
  } finally {
    TH.frame = undefined;
    g.localStorage = before.localStorage;
    g.document = before.document;
  }
});

// #302 review: app.js is a module, run after the page can first paint; the ground of that first
// paint comes from index.html's own few lines (the kept look's paper and this device's paper), and
// applyThemeTokens takes it away once the whole look (or Pebble) is on.
test("index.html grounds the first paint in the kept look, before app.css and app.js", () => {
  const html = readFileSync(new URL("../static/index.html", import.meta.url), "utf8");
  const at = html.indexOf('id = "ducter-theme-ground"');
  expect(at).toBeGreaterThan(-1);
  expect(at).toBeLessThan(html.indexOf('href="app/app.css"'));
  const src = html.slice(html.lastIndexOf("<script>", at) + 8, html.indexOf("</script>", at));
  const run = (kept: Record<string, string>) => {
    const added: { id: string; textContent: string }[] = [];
    const root = { dataset: {} as Record<string, string> };
    const doc = { documentElement: root, createElement: () => ({ id: "", textContent: "" }), head: { appendChild: (el: { id: string; textContent: string }) => void added.push(el) } };
    const ls = { getItem: (k: string) => kept[k] ?? null };
    new Function("document", "localStorage", src)(doc, ls);
    return { added, root };
  };
  const a = run({ "ducter.theme": JSON.stringify(midnight.tokens), "ducter.paper": "dark" });
  expect(a.root.dataset.theme).toBe("dark");
  expect(a.added[0]?.textContent).toContain(`html:root[data-theme=dark]{--bg:${midnight.tokens.dark.bg}}`);
  expect(a.added[0]?.textContent).toContain(`html:root{--bg:${midnight.tokens.light.bg}}`);
  expect(run({}).added).toEqual([]);
  expect(run({ "ducter.theme": "{not json" }).added).toEqual([]);
  expect(run({ "ducter.theme": JSON.stringify({ light: { bg: "red" }, dark: { bg: "#000000" } }) }).added).toEqual([]);

  const theme = readFileSync(new URL("../src/theme.ts", import.meta.url), "utf8");
  expect(theme).toContain('document.getElementById("ducter-theme-ground")?.remove();');
});
