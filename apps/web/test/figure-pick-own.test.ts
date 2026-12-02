// #374, D-PENDING: Settings' 它的样子 / How it looks for a partner wearing a figure of the person's
// own. The folder's figure is the first chip and the chosen one; picking a built-in switches to it,
// and the folder's chip stays so the person can pick it back. Only the folders the home lists (it
// lists usable ones) show; the add form's picker (own) shows the six only.
import { afterEach, describe, expect, test } from "bun:test";
import type { CustomFigureInfo, PartnerFigureId } from "@ducter/protocol/src/partners.ts";
import { A } from "../src/app.ts";
import { FigurePick, figureName } from "../src/partners.tsx";

const OWL: CustomFigureInfo = { slug: "owl", name: "Hoot", tint: "none", poses: ["idle"], format: "png" };

type Chip = { props: { "aria-checked": boolean; class: string; "data-figure": string; "aria-label": string; onClick: () => void } };
const chips = (value: PartnerFigureId, onPick: (f: PartnerFigureId) => void, own?: boolean): Chip[] => {
  const v = FigurePick({ value, look: "sage", onPick, ...(own ? { own } : {}) }) as unknown as { props: { children: Chip[] } };
  return v.props.children;
};

describe("How it looks with a figure of your own (#374)", () => {
  const prev = new Map(A.customFigures);
  afterEach(() => {
    A.customFigures = new Map(prev);
  });

  test("the partner's own figure is the first chip, chosen, named by its folder", () => {
    A.customFigures = new Map([["owl", OWL]]);
    const cs = chips("owl", () => {});
    expect(cs.map((c) => c.props["data-figure"])).toEqual(["owl", "pebble", "bun", "sprout", "cloud", "cube", "bean"]);
    expect(cs[0]!.props["aria-checked"]).toBe(true);
    expect(cs[0]!.props.class).toContain(" on");
    expect(cs[0]!.props["aria-label"]).toContain("Hoot");
    expect(cs.filter((c) => c.props["aria-checked"]).length).toBe(1);
    expect(figureName("owl")).toBe("Hoot");
    // Seven chips: two rows of four, never a lone chip on a third row.
    const root = FigurePick({ value: "owl", look: "sage", onPick: () => {} }) as unknown as { props: { class: string } };
    expect(root.props.class).toBe("fig-pick four");
  });

  test("picking a built-in switches to it; the folder's chip stays and picks it back", () => {
    A.customFigures = new Map([["owl", OWL]]);
    let worn: PartnerFigureId = "owl";
    chips(worn, (f) => (worn = f))[2]!.props.onClick(); // bun
    expect(worn).toBe("bun");
    const after = chips(worn, (f) => (worn = f));
    expect(after[0]!.props["data-figure"]).toBe("owl");
    expect(after[0]!.props["aria-checked"]).toBe(false);
    expect(after[2]!.props["aria-checked"]).toBe(true);
    after[0]!.props.onClick();
    expect(worn).toBe("owl");
    expect(chips(worn, () => {})[0]!.props["aria-checked"]).toBe(true);
  });

  test("no folder: the six only; the add form's picker never shows folders", () => {
    A.customFigures = new Map();
    expect(chips("pebble", () => {}).length).toBe(6);
    A.customFigures = new Map([["owl", OWL]]);
    expect(chips("bun", () => {}, true).map((c) => c.props["data-figure"])).not.toContain("owl");
  });
});
