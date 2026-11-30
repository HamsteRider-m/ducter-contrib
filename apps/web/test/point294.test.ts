// D704 (#294, HamsteRider-m): Point to change (点选) in the web and phone
// client. Source-level checks (the real bridge runs in point294-bridge.test.ts):
// the one quiet 点选 control beside 修改 is all that floats over the app at rest;
// the page's point and pointEnd messages become one chip per pin, capped; the
// pins ride with the send in one turn; the chips are the shared ref-chip; Esc
// leaves point mode first; and the words are in both languages.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { APP_POINT_CSS, APP_POINT_JS, APP_POINTS_MAX } from "@ducter/protocol";

const apps = readFileSync(join(import.meta.dir, "../src/apps.tsx"), "utf8");
// D706 (#294 Phase 2): the shared chip component the app's edit box and the task's composer use.
const chips = readFileSync(join(import.meta.dir, "../src/point-chips.tsx"), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const words = readFileSync(join(import.meta.dir, "../src/i18n-apps.ts"), "utf8");

test("one quiet 点选 control beside 修改; nothing else floats over the app at rest", () => {
  const head = apps.slice(apps.indexOf('class="app-change"'), apps.indexOf("app-foot"));
  expect(head).toContain('class="app-point"');
  expect(head).toContain('t("app.point")');
  expect(head).toContain("pressed={!!o?.pointing}"); // the shared pressed-in state, not a colour of its own
  expect(head).toContain("pointApp(!o?.pointing)");
  // 点选 and 修改 sit beside each other in the head; the composer leaves when 点选 comes up.
  expect(head.indexOf("app-point")).toBeGreaterThan(head.indexOf("app-change"));
  expect(apps).toContain("if (on && o.pointing) pointApp(false); // one thing at a time");
  // At rest, the foot is empty and inert; the overlay lives only inside the app's own page.
  expect(apps).toContain('inert={!compose || undefined}');
  // At 340 and narrower 点选 moves into the edit strip, so the head keeps one row and the whole name.
  expect(apps).toContain('class="app-point-inline"');
  expect(css).toContain("@media (max-width: 340px) {");
  expect(css).toMatch(/@media \(max-width: 340px\) \{[\s\S]*?\.app-head \.app-point \{ display: none; \}/);
  expect(css).toMatch(/@media \(max-width: 340px\) \{[\s\S]*?\.app-point-inline \{ display: flex; justify-content: flex-end/);
  expect(css).toContain("text-wrap: balance");
});

test("the page's point, remove, clear and pointEnd messages: one chip per pin, auto-open composer", () => {
  expect(apps).toContain('m.t === "point"');
  expect(apps).toContain("o.points.set(p.id, p)");
  expect(apps).toContain(`o.points.size > APP_POINTS_MAX`);
  expect(apps).toContain('m.t === "pointRemove"');
  expect(apps).toContain('m.t === "pointClear"');
  // The page is data, never an instruction: it cannot send. Only the person's Send sends.
  expect(apps).not.toContain('m.t === "pointSend"');
  expect(apps).not.toContain("sendNow");
  expect(apps).toContain('m.t === "pointEnd"');
  expect(apps).toContain('t: "pointing"');
  expect(apps).toContain("pointApp(false)");
  expect(apps).toContain("if (o.points?.size) (o.compose = true), (o.focus = true);");
  expect(apps).toContain("!said.trim() && !o?.points?.size && setCompose(false)");
  // The sheet's Esc goes one step at a time: 点选, then the composer, then the app.
  expect(apps.indexOf("if (o?.pointing) return pointApp(false)")).toBeLessThan(apps.indexOf("if (compose) return setCompose(false)"));
  // A change landing reruns the page: pins pointed at the old page are gone.
  expect(apps).toContain("o.points = undefined;");
  expect(apps).toContain("o.pointing = false;");
});

test("the pins ride with the send in one turn, and the chips are the shared ref-chip", () => {
  expect(apps).toContain("const points = o?.points?.size ? [...o.points.values()] : [];");
  expect(apps).toMatch(/clientId: .*?app`?[,}]/);
  expect(apps).toContain("...(points.length ? { points } : {})");
  expect(apps).toContain("canSend={!!said.trim() || !!o?.points?.size}");
  expect(chips).toContain('class="ref-chip k-point"');
  expect(chips).toContain('appPointLabel(p)');
  expect(chips).toContain('remove: "app.point.remove"'); // the pins' words by default (#307 shares the chip)
  expect(chips).toContain('class="point-clear"');
  expect(chips).toContain("import { Btn }"); // the clear action is the shared text button
  expect(apps).toContain("<PointChips"); // the app's edit box uses it too
});

test("the words are in both languages (App words tables mirror the Mac's)", () => {
  for (const k of ["app.point", "app.point.chips", "app.point.remove", "app.point.clear", "app.point.clear.about"]) {
    expect(words).toContain(`"${k}":`);
  }
  expect(words).toMatch(/"app\.point":\s*"点选"/);
  expect(words).toMatch(/"app\.point":\s*"Point"/);
  expect(words).toMatch(/"app\.point\.clear":\s*"清空"/);
  expect(words).toMatch(/"app\.point\.clear":\s*"Clear"/);
  expect(APP_POINTS_MAX).toBe(8);
});

test("the page's overlay: pins anchored to their element, no note on the page, a touch bar that reserves room", () => {
  // A pin is a round numbered badge at the element's top-right, with a persistent quiet ring: no
  // capsule, no tag lying over the app, and the note only in the chip (or a tooltip on the badge).
  expect(APP_POINT_CSS).toContain(".dup-ring{");
  expect(APP_POINT_CSS).not.toContain(".dup-tag{");
  const bead = /\.dup-bead\{([^}]*)\}/.exec(APP_POINT_CSS)?.[1] ?? "";
  expect(bead).toContain("border-radius:50%");
  expect(bead).toContain("width:22px");
  expect(APP_POINT_JS).toContain("pr.right-16"); // the badge follows the element's corner, not a click point
  expect(APP_POINT_JS).toContain("p.ring.style.left=(pr.left-4)"); // the ring stands 4px clear of the element
  // Touch: a Done control in the bar, no Esc hint; a keyboard keeps Esc; the bar reserves its room.
  expect(APP_POINT_JS).toContain('matchMedia("(pointer: coarse)")');
  expect(APP_POINT_JS).toContain('"完成":"Done"');
  expect(APP_POINT_JS).toContain("dup-done");
  expect(APP_POINT_JS).toContain('"Esc 退出":"Esc to leave"');
  expect(APP_POINT_JS).toContain('document.body.style.paddingBottom=(padNow+(coarse?64:56))+"px"');
});

test("the chips' rules are tokens only", () => {
  const mine = css.split("\n}").filter((r) => /\.point-chips|\.point-n|\.point-x|\.app-point/.test(r.split("{")[0] ?? ""));
  expect(mine.length).toBeGreaterThan(3);
  for (const r of mine) expect(r).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/);
});