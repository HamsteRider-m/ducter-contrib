// #374: custom clay figures and custom pastel tints on the web client.
// Verifies:
// 1. Registered custom figures resolve to `/app/art/custom-fig/<slug>/<pose>.<ext>` (idle-only packs
//    resolve every pose to that URL, which core falls back to idle.png/webp, never blank).
// 2. Unknown/missing custom figures fall back cleanly to built-in pebble (`app/art/<pose>.webp`).
// 3. Built-in partners without `tint` keep exact upstream LOOK_CLAY filters; custom figures with
//    `tint: "none"` keep native pastel art untouched, and `profile.tint` overrides both.
import { afterEach, describe, expect, test } from "bun:test";
import { A } from "../src/app.ts";
import { clayFilter, clayStyle, figArt } from "../src/partners.tsx";

describe("custom figures & pastel clay tints on web (#374)", () => {
  const prevPartners = A.partners;
  const prevCustom = new Map(A.customFigures);
  const prevNeedsItems = A.needsItems;

  afterEach(() => {
    A.partners = prevPartners;
    A.customFigures = new Map(prevCustom);
    A.needsItems = prevNeedsItems;
  });

  test("figArt serves registered custom figures for all poses and falls back cleanly to pebble when missing", () => {
    A.customFigures = new Map([
      ["owl", { slug: "owl", name: "Owl", tint: "none", poses: ["idle"], format: "png" }],
    ]);

    expect(figArt("idle", { figure: "owl", look: "plum" })).toBe("app/art/custom-fig/owl/idle.png");
    expect(figArt("needsyou", { figure: "owl", look: "plum" })).toBe("app/art/custom-fig/owl/needsyou.png");
    expect(figArt("working", { figure: "owl", look: "plum" })).toBe("app/art/custom-fig/owl/working.png");

    // Uninstalled / removed custom figure falls back to built-in pebble (never blank).
    expect(figArt("idle", { figure: "missing-fig", look: "sage" })).toBe("app/art/idle.webp");
    expect(figArt("needsyou", { figure: "missing-fig", look: "sage" })).toBe("app/art/needsyou.webp");
  });

  test("clayStyle and A.speakerFor resolve figure tint and profile.tint without affecting built-in looks", () => {
    A.customFigures = new Map([
      ["owl", { slug: "owl", name: "Owl", tint: "none", poses: ["idle"], format: "png" }],
    ]);
    A.partners = [
      { id: "default", name: "Ducter", look: "sand", asks: 0 },
      { id: "p2", name: "Studio", look: "plum", figure: "owl", asks: 2 },
      {
        id: "p3",
        name: "Mint",
        look: "sage",
        figure: "bun",
        asks: 0,
        profile: { tint: { hue: 145, sat: 0.45, bright: 1.12 } },
      },
    ];

    // Built-in default without tint gets no inline --clay override.
    expect(clayStyle("sand", undefined, undefined)).toBeUndefined();
    expect(clayStyle("sage", "bun", undefined)).toBeUndefined();
    expect(A.speakerFor("default").wear.tint).toBeUndefined();

    // Custom figure with tint: "none" overrides LOOK_CLAY so native pastel clay stays untouched.
    expect(A.speakerFor("p2").wear).toEqual({ figure: "owl", look: "plum", tint: "none" });
    expect(clayStyle("plum", "owl", undefined)).toEqual({ "--clay": "none" });

    // Partner profile.tint softens a built-in figure cleanly.
    expect(A.speakerFor("p3").wear).toEqual({
      figure: "bun",
      look: "sage",
      tint: { hue: 145, sat: 0.45, bright: 1.12 },
    });
    expect(clayStyle("sage", "bun", A.partners[2]!.profile?.tint)).toEqual({
      "--clay": "hue-rotate(145deg) saturate(0.45) brightness(1.12)",
    });
    expect(clayFilter("plum", { hue: 20, sat: 0.5, bright: 1.1 })).toBe("hue-rotate(20deg) saturate(0.5) brightness(1.1)");

    // Needs-you count on a custom-figure partner remains intact on the partner info (never silent idle).
    A.needsItems = undefined;
    expect(A.partnerNeeds(A.partners[1]!)).toBe(2);
  });
});
