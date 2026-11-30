// D706 (#294, HamsteRider-m, Phase 2): 点选 / Point in the opened task's workbench › Preview.
// Source-level checks (the real wiring runs end to end in the shots): the one quiet 点选 button in
// the Preview toolbar, pressed while on, beside the width controls and Reload; the message the
// workbench believes is the page's own (its frame, its exact origin, its marker) — any other
// page's postMessage is not; the pin's page rewritten onto the task's dev-server port; the pins
// become chips in the task's composer and ride with task_send in one turn; the words in both
// languages.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pinOnPage, previewOriginOf, previewPointMessage } from "../src/preview-point.ts";
import type { AppPoint } from "@ducter/protocol";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const wb = src("workbench.tsx");
const views = src("views.tsx");
const app = src("app.ts");
const words = src("i18n-workbench.ts");

const base = "http://127.0.0.1:40001";
const frame = { contentWindow: { win: 1 } };
const orphan = { contentWindow: { win: 2 } };

test("whose message is believed: the one frame, its exact origin, the overlay's marker", () => {
  // A pin from the page: believed, with the pin.
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "point", point: { id: "p1" } } }, frame, base)).toEqual({ t: "point", point: { id: "p1" } });
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "pointRemove", id: "p1" } }, frame, base)).toEqual({ t: "pointRemove", id: "p1" });
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "pointRemove", id: "" } }, frame, base)).toBeUndefined();
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "pointClear" } }, frame, base)).toEqual({ t: "pointClear" });
  // The page cannot make the workbench send: a forged pointSend is not believed (the overlay's
  // Done only opens the composer; the person's own Send is the one send).
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "pointSend" } }, frame, base)).toBeUndefined();
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "pointEnd" } }, frame, base)).toEqual({ t: "pointEnd" });
  // Wrong origin (any other page on this host, or a different host): ignored.
  expect(previewPointMessage({ origin: "http://evil.example", source: frame.contentWindow, data: { ducterPoint: true, t: "point", point: { id: "x" } } }, frame, base)).toBeUndefined();
  expect(previewPointMessage({ origin: "http://evil.example", source: frame.contentWindow, data: { ducterPoint: true, t: "pointSend" } }, frame, base)).toBeUndefined();
  expect(previewPointMessage({ origin: "http://127.0.0.1:40002", source: frame.contentWindow, data: { ducterPoint: true, t: "point", point: { id: "x" } } }, frame, base)).toBeUndefined();
  // Wrong frame (a different iframe on this origin): ignored.
  expect(previewPointMessage({ origin: base, source: orphan.contentWindow, data: { ducterPoint: true, t: "point", point: { id: "x" } } }, frame, base)).toBeUndefined();
  // Not the page's marker: ignored.
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { t: "point", point: { id: "x" } } }, frame, base)).toBeUndefined();
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "theme" } }, frame, base)).toBeUndefined();
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: null }, frame, base)).toBeUndefined();
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "point" } }, frame, base)).toBeUndefined(); // no pin: not believed
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "point", point: { id: "p1" } } }, frame, `${base}/preview`)).toEqual({ t: "point", point: { id: "p1" } }); // a base with a path still means its origin
  expect(previewPointMessage({ origin: base, source: frame.contentWindow, data: { ducterPoint: true, t: "point", point: { id: "p1" } } }, frame, undefined)).toBeUndefined();
});

test("the pin's page is rewritten onto the task's own dev-server port, never the preview's", () => {
  const pin: AppPoint = { id: "p1", selector: "#total", role: "", name: "", attrs: {}, text: "", html: "", note: "", page: { url: "http://127.0.0.1:40001/checkout?step=2", route: "/checkout?step=2", viewport: "390×844" } };
  expect(pinOnPage(pin, 5173).page).toEqual({ url: "http://localhost:5173/checkout?step=2", route: "/checkout?step=2", viewport: "390×844" });
  expect(pinOnPage({ ...pin, page: undefined }, 5173)).toEqual({ ...pin, page: undefined });
  expect(pinOnPage({ ...pin, page: { ...pin.page!, route: "checkout" } }, 5173).page!.url).toBe("http://localhost:5173/checkout");
  expect(previewOriginOf("http://127.0.0.1:40001")).toBe("http://127.0.0.1:40001");
  expect(previewOriginOf("http://127.0.0.1:40001/x?y=1")).toBe("http://127.0.0.1:40001");
});

describe("the toolbar and the flow", () => {
  test("one quiet 点选 in the Preview toolbar, pressed while on, between the widths and Reload", () => {
    expect(wb).toContain('class="wb-point"');
    expect(wb).toContain('label={t("app.point")}');
    expect(wb).toContain("pressed={!!p?.pointing}"); // the shared pressed-in state
    const bar = wb.slice(wb.indexOf('class="wb-bar"'), wb.indexOf("wb-stage"));
    expect(bar.indexOf('t("wb.preview.width")')).toBeLessThan(bar.indexOf('class="wb-point"'));
    expect(bar.indexOf('class="wb-point"')).toBeLessThan(bar.indexOf('t("wb.preview.reload")'));
    // The toolbar messages the home (op "point" with the workbench's own origin) and reloads once.
    expect(wb).toContain('{ op: "point", port: now.port, on');
    expect(wb).toContain("origin: location.origin");
    expect(wb).toContain("now.nonce += 1");
    // Off: the overlay leaves at once, at the preview origin, with the page's marker.
    expect(wb).toContain('postMessage({ ducterPoint: true, t: "pointing", on: false }');
    expect(wb).toContain("previewOriginOf(now.base!)");
  });

  test("the message listener believes only previewPointMessage's answer and rewrites the page", () => {
    expect(wb).toContain("previewPointMessage(e, frame.current, now?.base)");
    expect(wb).toContain("A.addPreviewPoint(task.id, pinOnPage(m.point, now.port))");
    expect(wb).toContain('m.t === "pointRemove"');
    expect(wb).toContain('m.t === "pointClear"');
    // A page can forge postMessage: no page message sends. The overlay's Done opens the composer,
    // and the person's Send there is the one send.
    expect(wb).not.toContain("pointSend");
    expect(wb).not.toContain("A.sendToTask(task.id, draft)");
    expect(wb).toContain("syncPreviewPoint");
    // Esc in the page (a pointEnd the workbench believes) lets the toolbar go: the pins stay.
    expect(wb).toContain("now.pointing = false;");
    expect(wb).toContain('t("app.point")');
    // A page opened now starts with Point off and no pins, whatever a past session left.
    expect(wb).toContain("A.removePreviewPoint(task.id)");
    expect(wb).toContain('{ op: "point", port, on: false }');
  });

  test("the pins are chips in the task's composer and ride with task_send in one turn", () => {
    expect(views).toContain("const points = taskId ? (A.previewPoints.get(taskId) ?? []) : [];");
    expect(views).toContain("canSend = !!value.trim() || !!pics.length || !!points.length");
    expect(views).toContain("<PointChips points={points}");
    expect(views).toContain("A.removePreviewPoint(taskId, id)");
    expect(views).toContain("syncPreviewPoint");
    expect(views).toContain("onClear=");
    // The send carries them, a resend carries them too, and the empty message rule keeps.
    expect(app).toContain("...(points.length ? { points } : {})");
    expect(app).toContain("if (points.length) (sd.points = points), this.previewPoints.delete(id);");
    expect(app).toContain("if (!text && !pics.length && !points.length) return false;");
    expect(app).toContain("previewPoints = new Map<string, import(\"@ducter/protocol\").AppPoint[]>();");
    expect(app).toContain("while (list.length > APP_POINTS_MAX) list.shift();");
  });

  test("the words are in both languages (the shared 点选 set, plus its one workbench line)", () => {
    expect(wb).toContain('t("app.point")'); // the same word as the app's head (D704)
    expect(words).toMatch(/"wb\.preview\.point\.about":\s*"点一下它开的网页里要改的地方"/);
    expect(words).toMatch(/"wb\.preview\.point\.about":\s*"Point at what to change in the page it serves"/);
    const appWords = src("i18n-apps.ts");
    expect(appWords).toMatch(/"app\.point":\s*"点选"/);
    expect(appWords).toMatch(/"app\.point":\s*"Point"/);
  });
});