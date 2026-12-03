// #374: custom clay figures on the web client.
// Verifies:
// 1. Registered custom figures resolve to `/app/art/custom-fig/<slug>/<pose>.<ext>`; a pose the pack
//    has no frame for asks for its idle; an unknown figure falls back to the built-in pebble.
// 2. D791 (b): a state with no frame is never a silent idle: Avatar's standsIn names it, and the
//    stylesheet draws its mark (the state's own surface and ink) or fades a resting one.
// 3. D791 (e): the only colour override is a pack's `tint: "none"`; a partner wearing such a pack
//    has no colour to pick; every other partner keeps its look's exact LOOK_CLAY filter.
// 4. D791 (c): each measured frame stands on its feet at the square's bottom centre.
// 5. A cold start paints a partner's own figure from the kept last screen, not the pebble first.
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CustomFigureInfo } from "@ducter/protocol/src/partners.ts";
import { A } from "../src/app.ts";
import { customFigureRules } from "../src/custom-figures.ts";
import { GLANCE_KEY, loadGlance, type Glance } from "../src/glance.ts";
import { clayFilter, clayStyle, figArt, keepsOwnColours } from "../src/partners.tsx";
import { standsIn } from "../src/views.tsx";

const OWL: CustomFigureInfo = { slug: "owl", name: "Owl", tint: "none", poses: ["idle", "working"], format: "png", fit: { idle: { s: 1.125, x: 0.5, y: 0.95 }, working: { s: 1.2, x: 0.48, y: 0.97 } } };
const FOX: CustomFigureInfo = { slug: "fox", name: "Fox", poses: ["idle"], format: "webp", optical: 0.96 };

describe("custom figures on web (#374)", () => {
  const prevPartners = A.partners;
  const prevCustom = new Map(A.customFigures);
  const prevNeedsItems = A.needsItems;

  afterEach(() => {
    A.partners = prevPartners;
    A.customFigures = new Map(prevCustom);
    A.needsItems = prevNeedsItems;
  });

  test("figArt serves a pack's own frames, asks for idle where it has none, and falls back to pebble when missing", () => {
    A.customFigures = new Map([["owl", OWL]]);
    expect(figArt("idle", { figure: "owl", look: "plum" })).toBe("app/art/custom-fig/owl/idle.png");
    expect(figArt("working", { figure: "owl", look: "plum" })).toBe("app/art/custom-fig/owl/working.png");
    // No needsyou frame, no blink frame: its idle stands in (and Avatar draws the state's mark).
    expect(figArt("needsyou", { figure: "owl", look: "plum" })).toBe("app/art/custom-fig/owl/idle.png");
    expect(figArt("idle_closed", { figure: "owl", look: "plum" })).toBe("app/art/custom-fig/owl/idle.png");
    // Uninstalled / removed custom figure falls back to built-in pebble (never blank).
    expect(figArt("idle", { figure: "missing-fig", look: "sage" })).toBe("app/art/idle.webp");
    expect(figArt("needsyou", { figure: "missing-fig", look: "sage" })).toBe("app/art/needsyou.webp");
  });

  test("D791 (b): a state the pack has no frame for is named, and the stylesheet draws it", () => {
    A.customFigures = new Map([["owl", OWL]]);
    const owl = { figure: "owl", look: "plum" as const };
    expect(standsIn("idle", owl)).toBeUndefined();
    expect(standsIn("working", owl)).toBeUndefined(); // it has this frame
    expect(standsIn("needsyou", owl)).toBe("needsyou");
    expect(standsIn("done", owl)).toBe("done");
    expect(standsIn("waiting", owl)).toBe("waiting");
    expect(standsIn("napping", owl)).toBe("napping");
    // Built-in figures have every frame; an unknown slug draws the pebble's, which has every frame too.
    expect(standsIn("needsyou", { figure: "bun", look: "sage" })).toBeUndefined();
    expect(standsIn("needsyou", { figure: "missing-fig" })).toBeUndefined();
    expect(standsIn("needsyou", {})).toBeUndefined();

    const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
    for (const k of ["needsyou", "working", "waiting", "done"]) expect(css).toContain(`.avatar > .pose-mark.k-${k} {`);
    expect(css).toContain(".avatar.stand-faded img { filter: var(--faded-art); }");
    const views = readFileSync(join(import.meta.dir, "../src/views.tsx"), "utf8");
    expect(views).toContain('class={`pose-mark k-${stand}`}');
  });

  test("D791 (e): only a pack's own colours override the look, and such a partner has no colour to pick", () => {
    A.customFigures = new Map([["owl", OWL], ["fox", FOX]]);
    A.partners = [
      { id: "default", name: "Ducter", look: "sand", asks: 0 },
      { id: "p2", name: "Studio", look: "plum", figure: "owl", asks: 2 },
      { id: "p3", name: "Mint", look: "sage", figure: "bun", asks: 0 },
      { id: "p4", name: "Fox", look: "sky", figure: "fox", asks: 0 },
    ];
    expect(clayStyle("sand", undefined)).toBeUndefined();
    expect(clayStyle("sage", "bun")).toBeUndefined();
    expect(clayStyle("sky", "fox")).toBeUndefined(); // a pack without tint takes its look, as the built-ins do
    expect(A.speakerFor("default").wear.tint).toBeUndefined();
    expect(A.speakerFor("p3").wear).toEqual({ figure: "bun", look: "sage" });

    // tint "none": its own colours, whatever the look.
    expect(A.speakerFor("p2").wear).toEqual({ figure: "owl", look: "plum", tint: "none" });
    expect(clayStyle("plum", "owl")).toEqual({ "--clay": "none" });
    expect(clayFilter("plum")).toBe("hue-rotate(255deg) saturate(0.7)");
    expect(keepsOwnColours("owl")).toBe(true);
    expect(keepsOwnColours("fox")).toBe(false);
    expect(keepsOwnColours("bun")).toBe(false);
    expect(keepsOwnColours(undefined)).toBe(false);

    // Needs-you count on a custom-figure partner remains intact on the partner info.
    // A switch held over by another test file (D517's railHeld) would answer instead: clear it.
    A.needsItems = undefined;
    A.railHeld = undefined;
    expect(A.partnerNeeds(A.partners[1]!)).toBe(2);
  });

  test("D791 (c): a measured frame is scaled about its feet and stood at the bottom centre; a WebP one by its optical", () => {
    const css = customFigureRules([OWL, FOX]);
    expect(css).toContain('img[src*="art/custom-fig/owl/idle."], img[src*="art/custom-fig/owl/idle_closed."] { transform-origin: 50% 95%; scale: 1.125; translate: 0% 5%; }');
    expect(css).toContain('img[src*="art/custom-fig/owl/working."] { transform-origin: 48% 97%; scale: 1.2; translate: 2% 3%; }');
    expect(css).toContain('img[src*="art/custom-fig/fox/"] { scale: 0.96; transform-origin: 50% 100%; }');
    expect(customFigureRules([])).toBe("");
  });

  test("a cold start wears the partner's own figure in the first frame: the last screen keeps the figure folders", () => {
    const g = globalThis as { localStorage?: unknown };
    const had = { ls: g.localStorage, device: A.glanceDevice, persona: A.S.persona, shown: A.partnerShown };
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    try {
      // Kept: the partners and the figure folders they wear, together.
      A.glanceDevice = "dev1";
      A.S.persona = "default";
      A.partners = [{ id: "default", name: "小鸭", look: "plum", figure: "owl", asks: 0 }];
      A.customFigures = new Map([["owl", OWL]]);
      A.keepGlance(true);
      const kept = loadGlance("dev1", g.localStorage as never)!;
      expect(m.has(GLANCE_KEY)).toBe(true);
      expect(kept.figures).toEqual([OWL]);

      // The next open: nothing from the home yet, the kept screen painted first.
      A.partners = undefined;
      A.customFigures = new Map();
      A.partnerShown = "default";
      A.restore(kept);
      const wear = A.speakerFor().wear;
      expect(wear).toEqual({ figure: "owl", look: "plum", tint: "none" });
      expect(figArt("idle", wear)).toBe("app/art/custom-fig/owl/idle.png"); // not app/art/idle.webp (the pebble)

      // A last screen kept before this change (no figures) still opens: the pebble stands in, as before.
      A.customFigures = new Map();
      A.restore({ ...kept, figures: undefined } as Glance);
      expect(figArt("idle", A.speakerFor().wear)).toBe("app/art/idle.webp");
    } finally {
      g.localStorage = had.ls;
      A.glanceDevice = had.device;
      A.S.persona = had.persona;
      A.partnerShown = had.shown;
    }
  });
});
