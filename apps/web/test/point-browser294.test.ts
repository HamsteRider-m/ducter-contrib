// #294 Phase 3 (HamsteRider-m): 点选 / Point in the workbench's Browser page (a watch of the task's
// tab in Ducter's browser). The view is frames, so a click while Point is on asks the home what is
// there (live_point) and never goes in as input; the answer's pin joins the task's chips (the same
// list the Preview's pins ride in), a ring marks it for a moment, and an empty answer says so.
import { afterAll, beforeEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { A } from "../src/app.ts";
import { strings } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const live = src("live.tsx");

let sent: { t: string; [k: string]: unknown }[] = [];
beforeEach(() => {
  A.L = strings("zh");
  sent = [];
  A.send = ((f: { t: string }) => (sent.push(f), true)) as never;
  A.toasts = [];
  A.previewPoints.clear();
  A.live = { decisionId: "watch", site: "", state: "open", id: "lv_1", src: "data:image/jpeg;base64,AA", watch: true, taskId: "t1", size: { width: 1180, height: 700 } };
});

test("Point on: a click asks the home what is there; off, nothing is asked", () => {
  A.livePoint(0.5, 0.25);
  expect(sent).toEqual([]);
  A.livePointing(true);
  expect(A.live!.pointing).toBe(true);
  A.livePoint(0.5, 0.25);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ t: "live_point", id: "lv_1", x: 0.5, y: 0.25 });
  expect(String(sent[0]!.pin)).toMatch(/^b[0-9a-z]+$/);
  // Never input: the page gets nothing from a click while Point is on.
  expect(sent.some((f) => f.t === "live_input")).toBe(false);
  // Only a watch of a task's tab: a sign-in's page has no Point.
  A.live = { decisionId: "d1", site: "shop.example.com", state: "open", id: "lv_2", size: { width: 1, height: 1 } };
  A.livePointing(true);
  expect(A.live.pointing).toBeUndefined();
});

test("the answer's pin joins the task's chips with a numbered ring; nothing there is said", () => {
  A.livePointing(true);
  const point = { id: "b1", selector: "#total", role: "", name: "合计 ¥128", attrs: {}, text: "合计 ¥128", html: "<b id=\"total\">合计 ¥128</b>", note: "", page: { url: "https://shop.example.com/cart", route: "/cart", viewport: "1180×700", in: "browser" as const } };
  A.livePointFrame({ t: "live_point", id: "lv_1", pin: "b1", point, box: { x: 0.5, y: 0.25, w: 0.1, h: 0.05 } });
  expect(A.previewPoints.get("t1")).toEqual([point]);
  expect(A.live!.rings).toMatchObject([{ pin: "b1", n: 1, box: { x: 0.5 } }]);
  // Another view's answer is not this one's.
  A.livePointFrame({ t: "live_point", id: "lv_9", pin: "b2", point: { ...point, id: "b2" } });
  expect(A.previewPoints.get("t1")).toHaveLength(1);
  A.livePointFrame({ t: "live_point", id: "lv_1", pin: "b3", message: "nothing there" });
  expect(A.toasts.at(-1)!.text).toBe("那里没有能点选的东西");
  // Off: the rings go, the chips stay (they ride with the task's next words).
  A.livePointing(false);
  expect(A.live!.rings).toBeUndefined();
  expect(A.previewPoints.get("t1")).toHaveLength(1);
});

test("the view: Point only in the workbench's watch, the shared pressed button, Esc lets it go", () => {
  expect(live).toContain("const canPoint = !!embedded && !!lv.watch && !!lv.taskId && !!lv.src;");
  expect(live).toMatch(/<Btn kind="text" size="sm" class="live-point" label=\{t\("app.point"\)\} about=\{t\("wb.browser.point.about"\)\} pressed=\{pointing\}/);
  expect(live).toContain('if (e.key !== "Escape" || e.isComposing) return;');
  // A click while pointing is a question to the home, never input or a zoom.
  expect(live).toMatch(/if \(pointing\) \{\s+touch.current = undefined;\s+const p = at\(e\);\s+return void A.livePoint\(p.x, p.y\);/);
  for (const lang of ["zh", "en"] as const) {
    const L = strings(lang);
    for (const k of ["wb.browser.point.about", "live.point.hint", "live.point.hint.touch", "live.point.none"]) expect(L.t(k)).not.toBe(k);
  }
});

// The live view these tests open is shared app state: close it so no later file starts under a layer.
afterAll(async () => {
  const { A } = await import("../src/app.ts");
  (A as unknown as { live?: unknown }).live = undefined;
});
