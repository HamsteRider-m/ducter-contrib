// Issue #303's phone walk found the pair card's label and code field stacked on top of each other:
// D536's shared one-line `.field` rule (height 44, border, padding) also matched the pair card's
// label column. The card keeps the column, so a phone's label, code and Connect each have a row.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

test("the pairing card's field is its label's column, not the shared one-line input", () => {
  const css = readFileSync(new URL("../static/app.css", import.meta.url), "utf8");
  const rule = css.match(/\.pairing \.field \{[^}]*\}/)?.[0] ?? "";
  expect(rule).toContain("flex-direction: column");
  expect(rule).toContain("height: auto");
  expect(rule).toContain("padding: 0");
  expect(rule).toContain("border: 0");
  // The label and the code still have their own look inside it.
  expect(css).toMatch(/\.field label \{[^}]*font-size: var\(--sm\)/);
  expect(css).toMatch(/\.field input \{[^}]*height: max\(52px, 3\.25rem\)/);
});
