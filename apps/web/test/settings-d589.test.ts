// D589: Settings, every pane end to end (the fifth round). What the walk changed on the web, kept.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { todoWords } from "../src/i18n-todos.ts";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

describe("D589", () => {
  test("正在聊 is the trailing state word; the whole row opens its edit (Batch B)", () => {
    const s = src("partners.tsx");
    const row = s.slice(s.indexOf("function PartnerRow({"), s.indexOf("function AddForm"));
    // 正在聊 and the chevron sit at the row's trailing edge, in the row's own act.
    const tail = row.slice(row.indexOf('<span class="partner-tail">'), row.indexOf("</RowAct>"));
    expect(tail).toContain('<Tag text={t("partners.talking")}');
    expect(tail).toContain("<Chev />");
    // A resting row has no 换到 and no separate 修改 button: its own label is 修改, and the tap
    // opens the edit in place.
    expect(row).not.toContain("partners.switch");
    expect(row).not.toContain('label={t("partners.change")}');
    expect(row).toContain('spoken(A.L, t("partners.change"), p.name)');
    expect(row).toContain("setEditing(true)");
    // Never a third line under the words any more.
    expect(s).not.toContain('<small>{t("partners.talking")}</small>');
  });

  test("a phone number in Your details never breaks at its spaces", () => {
    expect(src("autofill.tsx")).toMatch(/d\.key === "phone" \? d\.value!\.replace\(\/ \/g, "\\u00a0"\)/);
  });

  test("To-do sources with nothing added never says 还能加上", () => {
    expect(src("todos.tsx")).toContain('t(f.sources.length ? "todos.add.title" : "todos.add.first")');
    for (const lang of ["zh", "en"] as const) expect(todoWords[lang]["todos.add.first"]).toBeTruthy();
    expect(todoWords.zh["todos.add.first"]).not.toContain("还");
  });
});
