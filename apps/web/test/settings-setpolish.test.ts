// The Settings polish of 2026-11-28 (design/settings.md "Every pane a pleasure"): Plugins and Import
// in the shared grammar, their heads the state, a phone never seen saying so on Overview. The Mac's
// settings_setpolish_test.go checks the same.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

test("Plugins' head is what is installed, never what the pane is for", async () => {
  // D678, D731: the head is the look in use, then what can still be installed
  // (apps/web/test/market.test.ts); with only the looks read it is the look in use.
  const { A } = await import("../src/app.ts");
  const { TH, pluginsSay } = await import("../src/plugins.tsx");
  await import("../src/market.tsx");
  const { IM } = await import("../src/imports.tsx");
  const { paneSay } = await import("../src/settings-home.tsx");
  A.L = strings("zh");
  TH.frame = undefined;
  IM.frame = undefined;
  expect(pluginsSay()).toBe("");
  TH.frame = { t: "themes", active: "pebble", themes: [] } as never;
  expect(paneSay("plugins")).toBe("你在用 Pebble。");
  A.L = strings("en");
  expect(pluginsSay()).toBe("You're using Pebble.");
  TH.frame = undefined;
});

test("Look and sound's looks are one group titled above its card, Pebble always first", () => {
  const p = src("plugins.tsx");
  // Never a heading drawn as an empty row inside the card, never a bare line on the card's edge.
  expect(p).not.toContain("<span />");
  expect(p).not.toContain('<p class="small muted">{t("settings.look.back.note")}</p>');
  expect(p).toContain("<h3>{t(title)}</h3>");
  expect(p).toContain("<PebbleRow on=");
  expect(p).toContain('<GFoot note={t("plugins.none")}>');
  expect(p).toContain('<LinkBtn kind="text" size="sm" href={PLUGINS_DOCS} label={t("plugins.how")} />');
  // The one name: Pebble, never 卵石 beside it.
  expect(strings("zh").t("settings.look.back.note")).not.toContain("卵石");
});

test("Import: the head is what was brought in, and Import lists its importers itself (Batch E)", async () => {
  const { A } = await import("../src/app.ts");
  const { IM } = await import("../src/imports.tsx");
  const { paneSay } = await import("../src/settings-home.tsx");
  A.L = strings("zh");
  IM.frame = { t: "imports", sources: [] } as never;
  expect(paneSay("import")).toBe("还没从别的 app 带进来什么。");
  IM.frame = { t: "imports", sources: [{ id: "a", app: "Lody", kind: "plugin", state: "ready", imported: 3, consented: true }] } as never;
  expect(paneSay("import")).toBe("有 3 段对话是从别的 app 带进来的。");
  IM.frame = undefined;
  const pane = src("imports.tsx");
  expect(pane).not.toContain("import-lede");
  // Batch E: the importers are listed here, each with 安装; only the repositories still live in Plugins.
  expect(pane).toContain('<h3>{t("imports.avail.title")}</h3>');
  expect(pane).toContain('t("plugins.install")');
  expect(pane).toContain("importerCanInstall(");
  expect(pane).toContain('t("imports.more.plugins.go")');
  // The repositories are the same group, drawn on Plugins now.
  expect(pane).toContain('<h3>{t("imports.repo.title")}</h3>');
  expect(pane).toContain('<AddRow label={t("imports.repo.add")}');
  expect(src("market.tsx")).toContain("{im && <Repositories />}");
  // A repository's removal is the quiet destructive action that asks in place (D289).
  expect(pane).toContain('<DangerButton quiet label={t("imports.repo.remove")}');
});

test("D754 (Batch A): a phone paired but never here is Your devices' own row, not Overview's map", async () => {
  const { A } = await import("../src/app.ts");
  const h = await import("../src/settings-home.tsx");
  A.L = strings("zh");
  A.devices = [] as never;
  A.reach = { clients: [{ id: "c1", name: "iPad", platform: "ios-app", connected: false }] } as never;
  // The map is gone: the Overview no longer draws the handhelds; Your devices' rows carry them.
  expect(h).not.toHaveProperty("mapPlaces");
  A.reach = undefined as never;
});

test("a partner row's quiet first action starts its words on the text edge; Agent messaging's picture keeps the page's rhythm", () => {
  expect(css).toContain(".partners-set .partner-acts > .btn.text:first-child { margin-inline-start: calc(-1 * var(--end-pad)); }");
  expect(css).toContain(".peers-pic + .mem-sec > .chat-app:first-child { margin-top: 0; }");
  expect(css).not.toMatch(/\.peers-pic \{[^}]*margin: 0 0 var\(--s4\)/);
});
