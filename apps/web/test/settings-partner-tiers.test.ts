// Settings Batch B (design/reviews/2026-12-01-settings.md, "Batch B"): the Partner pane in three
// tiers. Top, everyone: the partner itself, 伙伴们, 回你用的语言. Thinks and does: one card each,
// collapsed to its state line, the row the act; the quota said once, on 做事的's row. More (the
// OpenRow pattern): rules, new-task defaults, failover, transcript reading, ask-first, and the
// agents' hand-over — shown only once an agent is signed in. The instructing notes are gone; 伙伴们's
// rows are the act, 修改 the row's opened state.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const mac = (f: string) => readFileSync(join(import.meta.dir, "../../desktop", f), "utf8");

describe("Batch B: the Partner pane in three tiers", () => {
  test("the partner branch draws the tiers in order: who it is, 伙伴们, how it talks, thinks, the week's use, does, More, adding, and at foot 伙伴们 for one", () => {
    const v = src("views.tsx");
    const partner = v.slice(v.indexOf("{page === \"partner\" && ("), v.indexOf("{page === \"memory\" &&"));
    const order = [
      "<NameRow />",
      '<PartnersSection at="top" />',
      "<TalkSettings />",
      "<ThinksSection />",
      "<UsageWeek />",
      "<TasksSection />",
      "<MoreTier",
      "<AddSection />",
      '<PartnersSection at="foot" />',
    ];
    let at = -1;
    for (const el of order) {
      const i = partner.indexOf(el);
      expect(i, `${el} is drawn on the partner page`).toBeGreaterThan(-1);
      expect(i, `${el} in order`).toBeGreaterThan(at);
      at = i;
    }
    // D500: one partner — the add offer last; several — 伙伴们 leads.
    expect(src("partners.tsx")).toContain('(at === "top") !== many');
  });

  test("More is one group of OpenRows: rules, new-task defaults, failover, records, trust, the agents' hand-over", () => {
    const p = src("partner-story.tsx");
    expect(p).toContain("export function MoreTier");
    const more = p.slice(p.indexOf("export function MoreTier"));
    expect(more).toContain('t("partner.more")');
    // One OpenRow each, opening in place (the D720 pattern); the agents' hand-over is the one
    // quiet row that goes to 和你的其他 agent 通信.
    for (const key of ["rules", "newtasks", "handoff", "records", "trust"]) {
      expect(more, `More opens ${key} in place`).toContain(`open={isOpen("${key}")}`);
    }
    expect(more).toContain('t("peers.invite")');
    // Several rows can be open at once, as the Mac's `a.open` map: the rules and the trust lists
    // are read together, and opening one never closes another.
    expect(more).toContain("useState<string[]>([])");
    expect(more).toContain("open.includes(k)");
  });

  test("the quota is said once, on 做事的's row; the thinks card says only the model", () => {
    const p = src("partner-story.tsx");
    const thinks = p.slice(p.indexOf("export function ThinksSection"), p.indexOf("export function TasksSection"));
    // The allowance lines (额度还剩, 留了 10% 回你的消息, 恢复了) never sit on the thinks card.
    for (const k of ["loadout.left", "loadout.left.kept", "loadout.left.back", "limitWords"]) {
      expect(thinks, `the thinks card no longer says ${k}`).not.toContain(k);
    }
    // The thinks card's own state line is model-only.
    expect(thinks).toContain('t("loadout.brain.line"');
    const tasks = p.slice(p.indexOf("export function TasksSection"), p.indexOf("export function MoreTier"));
    // ... and the allowance is said there, once (the agents' rows inside do not repeat it).
    expect(tasks).toContain("limitWords(");
  });

  test("More stays hidden until an agent is signed in (a fresh home meets none of it)", () => {
    const p = src("partner-story.tsx");
    expect(p).toMatch(/if \(!readyAgents\(\)\.length\) return null;/);
    expect(p).toContain("readyAgents()");
  });

  test("the instructing notes are gone and the 谁来做 auto line says no more than the control", () => {
    const web = src("i18n.ts") + src("i18n-partners.ts") + src("i18n-settings.ts");
    const macT = mac("internal/i18n/loadout.go") + mac("internal/i18n/partners.go") + mac("internal/i18n/settings_more.go");
    expect(web + macT).not.toContain("按上面「做事的」来挑");
    expect(web + macT).not.toContain("点它的");
    expect(web + macT).not.toContain("Picked by Who does the tasks");
    // 新任务默认's Who row, still automatic, says the choice, never the UI.
    expect(src("i18n.ts")).not.toMatch(/"newtasks\.who\.auto"/);
    expect(mac("internal/i18n/loadout.go")).not.toMatch(/"newtasks\.who\.auto"/);
  });

  test("伙伴们's rows are the act: one normal row, the whole row opens its edit, 正在聊 and a chevron at its end", () => {
    const p = src("partners.tsx");
    const row = p.slice(p.indexOf("function PartnerRow({"), p.indexOf("function AddForm"));
    // The whole row opens its edit; there is no separate 修改 line and no 换到 button.
    expect(row).toContain("<RowAct");
    expect(row).toContain("setEditing(true)");
    expect(row).toContain("open={editing}");
    expect(src("controls.tsx")).toContain("aria-expanded={p.open}");
    expect(row).not.toContain("A.openPartner(p.id)");
    expect(row).not.toContain('label={t("partners.change")}');
    // 正在聊 and the chevron sit at the row's trailing edge.
    expect(row).toContain("partner-tail");
    expect(row).toContain('t("partners.talking")');
    expect(row).toContain("<Chev");
    // One quiet second line: what it thinks with, and 默认 folded into it for the default partner.
    expect(row).toContain("<ThinksLine");
    expect(row).toContain("defaultLine");
    expect(row).toContain('t("partners.thinks.default.line")');
    expect(p).toContain('t("partners.thinks.default")');
    expect(row).not.toContain("partner-about");
    expect(src("i18n-partners.ts")).toContain('"partners.thinks.default.line"');
  });

  test("More keeps one left edge: opened blocks and their notes start on the row title's edge", () => {
    const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
    expect(css).toMatch(/\.more-tier \.g-block\s*\{[^}]*padding-inline-start:\s*var\(--set-in/);
    expect(css).toMatch(/\.more-tier \.g-block > \.g-note[^{]*\{[^}]*padding-inline:\s*0/);
    expect(css).toMatch(/\.more-tier \.g-block > \.chat-row[^{]*\{[^}]*padding-inline:\s*0/);
    expect(css).toMatch(/\.more-tier \.g-block > \.switch[^{]*\{[^}]*padding-inline:\s*0/);
  });

  test("先问你's heading keeps the ink and its rows a quiet speech bubble (a check reads as allowed), never the needs colour", () => {
    const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
    expect(css).not.toMatch(/\.trust\.asks b\s*\{[^}]*var\(--needs-ink\)/);
    expect(css).toMatch(/\.trust\.own b,\s*\.trust\.asks b\s*\{[^}]*color:\s*var\(--ink\)/);
    expect(css).not.toMatch(/\.trust\.asks li svg\s*\{[^}]*var\(--needs-ink\)/);
    const p = src("partner-story.tsx");
    const trust = p.slice(p.indexOf("function TrustRows"), p.indexOf("export function MoreTier"));
    expect(trust).toContain('<path d="M5 10.5l3.5 3.5L15 6.5" />');
    expect(trust).toContain("M7 4.5h6"); // the asks list's bubble, in the same quiet stroke as the check
  });
});