// The 0.1.111 Settings pass (D697): an empty Import pane that explains, the empty use list
// as a card, one update per act for a Mem plugin, a partner row that cannot claim a signed-out
// agent, plugin cards that share their rows, and the copy that said the same thing twice.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const zh = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");

describe("Settings, one pass (0.1.111)", () => {
  test("Import with nothing brought in is a card that says what can come in and the way there", () => {
    const s = src("imports.tsx");
    expect(s).toContain('t("imports.empty.title")');
    expect(s).toContain('t("imports.empty.line")');
    expect(s).toContain("{(f.sources.length > 0 || (f.available ?? []).length > 0) && (");
    const t = src("i18n-imports.ts");
    for (const k of ["imports.empty.title", "imports.empty.line"]) {
      expect(t).toContain(`"${k}"`);
    }
  });

  test("the saved things' empty use list is the group's note under its title, not a card (Batch E)", () => {
    const s = src("autofill.tsx");
    expect(s).toContain('<h3>{t("af.uses")}</h3>');
    expect(s).toContain('<p class="g-note">{t("af.uses.none")}</p>');
    expect(s).not.toContain('t("af.uses.none.title")');
  });

  test("a Mem plugin's update is one act on each page: in place on Overview, the row on Memory (D-PENDING over D697)", () => {
    const s = src("settings-home.tsx");
    expect(s).toContain("row: true");
    // Overview: the Memory row's own ask, in place; never a 查看 that jumps to the foot of Memory.
    expect(s).toContain("<MemAsk dv={dv} h={h}");
    expect(s).not.toContain('n.row && !n.busy ? t("need.go.look")');
    // Memory's head stays the sentence alone; the row leads its group while it is pending.
    expect(s).toContain('<p key={n.key} class="ps-need">');
    expect(src("memory.tsx")).toContain("{lead && <MemPluginRows />}");
  });

  test("a connected Mem with nothing kept does not say it kept everything", () => {
    expect(src("settings-home.tsx")).toContain('t("say.memory.empty")');
    const t = src("i18n-settings.ts");
    expect(t).toContain('"say.memory.empty"');
  });

  test("a partner row with no usable agent says so, with the agent's off coin", () => {
    const s = src("partners.tsx");
    expect(s).toContain("noBrain()");
    expect(s).toContain('t("partners.thinks.notsigned")');
    expect(s).toContain("off");
    const t = src("i18n-partners.ts");
    expect(t).toContain('"partners.thinks.none"');
    expect(t).toContain('"partners.thinks.notsigned"');
  });

  test("plugin cards share their inner rows across a grid", () => {
    // D731 replaced the two-line .plug-does row with one grid of equal cards (market.test.ts holds the rest).
    expect(css).toMatch(/\.plug-grid \{[^}]*grid-template-columns: repeat\(auto-fit/);
  });

  test("the copy that said the same thing twice is shorter in both languages", () => {
    const t = src("i18n.ts");
    expect(t).not.toContain("早上一起说，最多 3 条");
    expect(t).not.toMatch(/"settings\.versions\.night\.quiet": "免打扰时段（%s 到 %s）里，没事时/);
    expect(t).not.toContain("那一行说了怎么更新");
    expect(src("i18n-autofill.ts")).not.toContain("%s 的银行卡，%s 到期");
    expect(src("i18n-todos.ts")).not.toContain("加上一个 Obsidian 库");
  });

  test("the unsure Mem row gives its words the whole line at 390", () => {
    expect(src("memory.tsx")).toContain('cls="act-under"');
    expect(css).toMatch(/\.mem-g \.chat-row\.act-under \{ flex-wrap: wrap; \}/);
  });

  test("the Mac keeps the same keys and words", () => {
    const go = (f: string) => readFileSync(join(import.meta.dir, "../../desktop/internal/i18n", f), "utf8");
    expect(go("imports.go")).toContain('"imports.empty.title"');
    expect(go("autofill.go")).toContain('"af.uses.none.title"');
    expect(go("settings_home.go")).toContain('"say.memory.empty"');
    expect(go("partners.go")).toContain('"partners.thinks.notsigned"');
    expect(go("memory.go")).toContain('"peers.switch.on"');
  });
});
