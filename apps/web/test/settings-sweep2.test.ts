// The settings sweep, pass 2 (2026-12-04): what it settled, kept from coming back.
// - Memory's 详情 is the shared text action with its chevron, on both clients.
// - 做事的规则's closed line is one rule per line, folded at two (D291: never joined with 、).
// - Every pane's title carries its art on the web, the partner's too.
// - 更多's rows stand in one order on both clients (read from both sources here).
// - An open row drops its closed-state line on both clients; a line that names the row stays.
// - 做事的's head mark is the partner's figure when it picks, an agent's coin when one does it all.
// - The wide Settings pane grows with what it holds instead of squeezing its cards.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { VNode } from "preact";
import { TABLES } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const mac = (f: string) => readFileSync(join(import.meta.dir, "../../desktop/internal", f), "utf8");

describe("Memory: 详情", () => {
  test("is the shared text action with its chevron, turned down while open, on both clients", () => {
    expect(src("memory.tsx")).toContain('<Btn kind="text" size="sm" chev label={t("mem.details")} about="Nowledge Mem" expanded={more}');
    expect(mac("views/memory_pane.go")).toContain("map[bool]int{false: 1, true: 2}[a.memDetails]");
  });
});

describe("做事的规则's closed line", () => {
  test("one rule per line, folded at two, in both languages", async () => {
    const { A } = await import("../src/app.ts");
    const { strings } = await import("../src/i18n.ts");
    const { rulesFold } = await import("../src/partner-story.tsx");
    const keep = A.L;
    try {
      for (const lang of ["zh", "en"] as const) {
        A.L = strings(lang);
        expect(rulesFold(["a"])).toBe("a");
        expect(rulesFold(["a", "b"])).toBe("a\nb");
        expect(rulesFold(["a", "b", "c"])).toBe(`a\n${TABLES[lang]["loadout.rules.more"]!.replace("%d", "2")}`);
        expect(rulesFold(["a", "b", "c", "d"])).not.toContain(TABLES[lang]["acct.sep"]!);
      }
    } finally {
      A.L = keep;
    }
  });
  test("the Mac folds the same way, with the same words", () => {
    for (const lang of ["zh", "en"] as const) expect(mac("i18n/loadout.go")).toContain(JSON.stringify(TABLES[lang]["loadout.rules.more"]));
    expect(mac("views/partner.go")).toContain("a.rulesFold(ruleLines)");
    expect(mac("views/partner.go")).not.toContain('strings.Join(ruleLines, a.L.T("acct.sep"))');
  });
});

describe("The web Partner pane's title", () => {
  test("carries its art, as every other pane's does", () => {
    const views = src("views.tsx");
    expect(views).toContain('<h2 class="set-title">');
    expect(views).not.toContain('{page !== "partner" && <SectionArt art={sec.art} size={32} />}');
    expect(views).toMatch(/<h2 class="set-title">[\s\S]{0,400}<SectionArt art=\{sec\.art\} size=\{32\} \/>/);
  });
});

describe("更多 / More", () => {
  // The title keys of 更多's open rows, in the order each client draws them.
  const webOrder = () => {
    const tier = src("partner-story.tsx").split("export function MoreTier")[1]!;
    return [...tier.matchAll(/<OpenRow tile=\{undefined\} title=\{t\("([^"]+)"\)\}/g)].map((m) => m[1]);
  };
  const macOrder = () => {
    const more = mac("views/partner.go").split("func (a *App) moreGroup")[1]!.split("\nfunc ")[0]!;
    return [...more.matchAll(/a\.openRowOn\(c, "more-[a-z]+", nil, true, a\.L\.T\("([^"]+)"\)/g)].map((m) => m[1]);
  };
  test("both clients draw its rows in one order", () => {
    const want = ["loadout.rules.title", "newtasks.title", "handoff.title", "records.title", "partner.trust.title"];
    expect(webOrder()).toEqual(want);
    expect(macOrder()).toEqual(want);
  });
});

describe("An open row", () => {
  // OpenRow has no hooks: called as a function it returns the tree it draws.
  const smalls = (n: unknown): string[] => {
    if (!n || typeof n !== "object") return [];
    if (Array.isArray(n)) return n.flatMap(smalls);
    const v = n as VNode<{ children?: unknown }>;
    const here = v.type === "small" ? [String(v.props.children)] : [];
    return [...here, ...smalls(v.props?.children)];
  };
  test("drops its closed-state line while open; keep holds a line that names the row", async () => {
    const { OpenRow } = await import("../src/controls.tsx");
    const row = (open: boolean, keep?: boolean) => smalls(OpenRow({ tile: null, title: "要不要先问", line: "发出去、改不回来、登录和付钱的先问你\n你说过不用问的有 2 个", open, keep, onClick: () => {} }));
    expect(row(false)).toEqual(["发出去、改不回来、登录和付钱的先问你", "你说过不用问的有 2 个"]);
    expect(row(true)).toEqual([]);
    expect(row(true, true)).toHaveLength(2);
  });
  test("the same on the Mac, and the rows that keep their line keep it on both", () => {
    const rows = mac("views/settings_rows.go");
    expect(rows).toContain("if open && !keep {");
    // Accounts' Slack / Slack bot names the row; 做事的's allowance is said nowhere under it.
    expect(src("accounts.tsx")).toMatch(/line=\{app \|\| \(w\.account \? "" : undefined\)\}\s+keep/);
    expect(mac("views/accounts.go")).toContain('a.openRowKept(c, "svc:"');
    expect(src("partner-story.tsx")).toMatch(/title=\{note\} line=\{quotaLine\} keep/);
    expect(mac("views/loadout.go")).toContain('a.openRowKept(c, "tasks"');
  });
});

describe("做事的's head mark", () => {
  test("the partner's figure when it picks, an agent's coin when every task goes to that agent", () => {
    expect(src("partner-story.tsx")).toContain("tile={ready.length === 1 ? <AgentTile harness={ready[0]!.harness} /> : <PickTile />}");
    expect(mac("views/loadout.go")).toContain('a.stoneOf(c, "tasks-pick", a.speakerFor(speakShown), 40)');
  });
});

describe("A version in a row's line (iOS Safari)", () => {
  test("stays whole: 0.7.34 never breaks after 0.7.", async () => {
    const { keepClauses } = await import("../src/format.ts");
    const kept = keepClauses("Nowledge Mem 0.7.34，可更新到 0.7.37");
    expect(kept).toContain("0\u2060.\u20607\u2060.\u206034");
    // The version is a word of its own: the line may break before it, never inside it.
    expect(kept).toContain("Mem 0\u2060.");
    // Under keep-all WebKit broke 0.7.37 after 0. anyway: a row's line draws each version as one nowrap piece.
    expect(css).toMatch(/^\.nobr \{ white-space: nowrap; \}/m);
    const { Kept } = await import("../src/set-grid.tsx");
    const tree = Kept({ s: "Nowledge Mem 0.7.34，可更新到 0.7.37" }) as unknown as { props: { children: unknown[] } };
    const pieces = (tree.props.children as Array<string | { type: string; props: { class: string; children: string } }>).filter((c) => typeof c !== "string");
    expect(pieces.map((p) => [p.type, p.props.class, p.props.children.replace(/⁠/g, "")])).toEqual([
      ["span", "nobr", "0.7.34"],
      ["span", "nobr", "0.7.37"],
    ]);
    expect(src("set-grid.tsx")).toContain("<Kept s={p.line} />");
    expect(kept.replace(/[\u2060\u200b\u00a0]/g, (c) => (c === "\u00a0" ? " " : ""))).toBe("Nowledge Mem 0.7.34，可更新到 0.7.37");
  });
});

describe("The wide Settings pane", () => {
  test("is as tall as what it holds, never squeezing its cards to the sheet's height", () => {
    const rule = css.split(".settings-sheet .sheet > .set-page {")[1]!.split("}")[0]!;
    expect(rule).toContain("align-self: flex-start;");
    expect(rule).toContain("min-height: 100%;");
  });
});
