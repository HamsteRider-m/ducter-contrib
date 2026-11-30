// D729 (research/255 A): 每月额度 / Monthly budget on Notifications — the month's tokens one
// source may spend (2M / 4M / 8M / 不限, 4M default), with the cap's one action in the conversation;
// findable by its own words and its value; the Mac draws the same row and words.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings, TABLES } from "../src/i18n.ts";
import { DEFAULT_PROACTIVE_BUDGET, PROACTIVE_BUDGET_CHOICES } from "@ducter/protocol";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const mac = (f: string) => readFileSync(join(import.meta.dir, "../../desktop/internal", f), "utf8");

test("the words, zh and en, and the Mac's table carries the same keys and words", () => {
  for (const lang of ["zh", "en"] as const) {
    const t = strings(lang);
    expect(t.t("proactive.budget.title")).not.toBe("proactive.budget.title");
    expect(t.t("proactive.budget.note")).not.toBe("proactive.budget.note");
    expect(t.t("proactive.budget.none")).not.toBe("proactive.budget.none");
  }
  const go = mac("i18n/accounts.go");
  for (const lang of ["zh", "en"] as const) for (const k of ["proactive.budget.title", "proactive.budget.note", "proactive.budget.none"]) expect(go, `${lang} ${k}`).toContain(`"${k}":`);
  expect(strings("zh").t("proactive.budget.none")).toBe("不限");
  expect(strings("en").t("proactive.budget.none")).toBe("No limit");
});

test("the Notifications pane draws it under 发现自己, from the shared choice controls, only while noticing is on", () => {
  const s = src("accounts.tsx");
  // The row: its title and note on the text column, the choice at the edge (one pill on a phone),
  // exactly as the mode row above it — no new control.
  expect(s).toContain('{st.proactive && st.proactive !== "off" && <BudgetRow />}');
  expect(s).toContain('t("proactive.budget.title")');
  expect(s).toContain('t("proactive.budget.note")');
  expect(s).toContain("PROACTIVE_BUDGET_CHOICES");
  expect(s).toContain("DEFAULT_PROACTIVE_BUDGET");
  expect(s).toContain("onPick={(proactiveBudget) => A.setSettings({ proactiveBudget })}");
  // The values: the four choices, the raised value too (so the row shows it chosen).
  expect(PROACTIVE_BUDGET_CHOICES).toEqual([2_000_000, 4_000_000, 8_000_000, 0]);
  expect(DEFAULT_PROACTIVE_BUDGET).toBe(4_000_000);
  expect(s).toContain("[...new Set([...PROACTIVE_BUDGET_CHOICES, v])]");
});

test("it is findable by 额度 / budget and its value, and the Mac's index has the same entry", () => {
  const f = src("setfind.ts");
  expect(f).toContain('{ id: "budget", page: "notify", key: "proactive.budget.title", near: "proactive.group"');
  const syn = src("i18n-setfind.ts");
  expect(syn).toContain('"setfind.syn.budget"');
  const macIndex = mac("views/setfind.go");
  expect(macIndex).toContain('{id: "budget", tab: TabNotify, key: "proactive.budget.title", near: "proactive.group"');
  const macSyn = mac("i18n/setfind.go");
  expect(macSyn).toContain('"setfind.syn.budget"');
  // The Mac's row is drawn on Notifications only, with the shared choice row, and only from a home
  // that has the budget (an older core sends none).
  const acc = mac("views/accounts.go");
  expect(acc).toContain('a.row(c, "proactive-budget:"+key, a.L.T("proactive.budget.title")');
  expect(acc).toContain("if day && st.ProactiveBudget != nil {");
  expect(acc).toContain("proactiveBudgets = []int64{2_000_000, 4_000_000, 8_000_000, 0}");
});
