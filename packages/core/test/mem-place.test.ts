// D755 (D705 (4), #284): one resolver for the Space Ducter keeps the person's own things in.
// Memory files, the 「Ducter」 folder and the Bridge anchor read the same read-only facts and take
// Mem's own answer in one order: `context`'s write target (when it is the person's own place), the
// one personal candidate marked `write_default`, the one marked `recommended`, else exactly one
// personal candidate. A shared write target is never the person's own place (Bridge asks; a file
// save asks first, D575 (2)). The person's remembered pick (Bridge only) wins over every default.
// Pure, over the shapes the fake nmem answers: nothing reaches Mem.
import { describe, expect, test } from "bun:test";
import { bridgePlaceFrom, personalPlaceFrom, placeFrom, spacesFrom, writeTargetFrom } from "../src/mem-place.ts";

const person = (id: string, extra: Record<string, unknown> = {}) => ({ id, label: id === "p1" ? "Only me" : `Only me ${id}`, kind: "personal", readers: 1, write_default: false, ...extra });
const ctx = (wt: { space_id: unknown; reason?: string }) => JSON.stringify({ active_space: { primary_space_id: "x", read_scope: "all-readable", write_target: wt } });
const setup = (cands: object[], state = "selection_needed") => ({ state, candidates: cands });

describe("one resolver, Mem's own order", () => {
  test("write target (personal) is first, over both marks and over several candidates", () => {
    const spaces = spacesFrom(JSON.stringify(setup([person("p1"), person("p2", { write_default: true }), person("p3", { recommended: true })])));
    expect(personalPlaceFrom({ id: "p1", reason: "personal_zone" }, spaces)).toEqual({ personal: "p1", why: "mem_target" });
    // The target that is one of the personal candidates (reason names a key write, not the zone).
    expect(personalPlaceFrom({ id: "p3", reason: "key_write_space" }, spaces)).toEqual({ personal: "p3", why: "mem_target" });
    // The Bridge anchor is ready on Mem's own answer, with the list still there for 换个地方.
    expect(bridgePlaceFrom(setup([person("p1"), person("p2", { write_default: true }), person("p3", { recommended: true })]), { id: "p1", reason: "personal_zone" })).toEqual({
      place: { id: "p1", label: "Only me" },
      why: "mem_target",
      choices: [
        { id: "p1", label: "Only me", fact: { kind: "readers", n: 1 } },
        { id: "p2", label: "Only me p2", fact: { kind: "readers", n: 1 } },
        { id: "p3", label: "Only me p3", fact: { kind: "readers", n: 1 } },
      ],
    });
  });

  test("no target: the one write_default, then the one recommended, then the one personal place", () => {
    const wd = spacesFrom(JSON.stringify(setup([person("p1"), person("p2", { write_default: true }), person("p3", { recommended: true })])));
    expect(personalPlaceFrom(undefined, wd)).toEqual({ personal: "p2", why: "mem_default" });
    const rec = spacesFrom(JSON.stringify(setup([person("p1"), person("p2", { recommended: true })])));
    expect(personalPlaceFrom(undefined, rec)).toEqual({ personal: "p2", why: "recommended" });
    const one = spacesFrom(JSON.stringify(setup([person("p9")])));
    expect(personalPlaceFrom(undefined, one)).toEqual({ personal: "p9" });
    // A shared write_default is never the person's own place.
    const shared = spacesFrom(JSON.stringify(setup([{ id: "all", label: "Everyone", kind: "commons", readers: 10, write_default: true }, person("p1")])));
    expect(personalPlaceFrom(undefined, shared)).toEqual({ personal: "p1" });
    expect(personalPlaceFrom(undefined, spacesFrom(JSON.stringify(setup([{ id: "all", label: "Everyone", kind: "commons", readers: 10, write_default: true }]))))).toBe("none");
  });

  test("several personal candidates with no answer: none for the Bridge (it asks), the first for files, as D575 read it", () => {
    const several = spacesFrom(JSON.stringify(setup([person("p1"), person("p2")])));
    expect(personalPlaceFrom(undefined, several)).toEqual({ personal: "p1" }); // files: the first personal
    expect(personalPlaceFrom(undefined, several, { singleOnly: true })).toBe("none"); // Bridge: asks
    expect(bridgePlaceFrom(setup([person("p1"), person("p2")]))).toEqual({
      choices: [
        { id: "p1", label: "Only me", fact: { kind: "readers", n: 1 } },
        { id: "p2", label: "Only me p2", fact: { kind: "readers", n: 1 } },
      ],
    });
    expect(bridgePlaceFrom(setup([person("p1"), person("p2")]), undefined, "p2")).toEqual({ place: { id: "p2", label: "Only me p2" }, why: "picked", choices: expect.any(Array) });
    // Outside Mem's own choice state, several unmarked places are still no_space: never a guess.
    expect(bridgePlaceFrom(setup([person("p1"), person("p2")], "ready"))).toEqual({});
  });

  test("a shared write target is never the Bridge anchor: it still asks, hel's case", () => {
    const ans = bridgePlaceFrom(setup([{ id: "all", label: "Everyone", kind: "commons", readers: 10, write_default: true }, person("p1"), person("p2")]), { id: "all", reason: "key_write_space" });
    expect(ans).toEqual({
      choices: [
        { id: "p1", label: "Only me", fact: { kind: "readers", n: 1 } },
        { id: "p2", label: "Only me p2", fact: { kind: "readers", n: 1 } },
      ],
    });
  });

  test("placeFrom keeps D575 (2): a shared write target asks, with the personal place as the default", () => {
    const spaces = spacesFrom(JSON.stringify(setup([{ id: "all", label: "Everyone", kind: "commons", readers: 10, write_default: true }, person("p1")])));
    expect(placeFrom({ id: "all", reason: "key_write_space" }, spaces)).toEqual({ shared: { id: "all", label: "Everyone", kind: "commons", readers: 10 }, personal: "p1" });
    expect(placeFrom(undefined, spaces)).toEqual({ personal: "p1" });
    expect(placeFrom({ id: "p1", reason: "key_write_space" }, spaces)).toEqual({ personal: "p1" });
    expect(placeFrom(undefined, "off")).toBe("off");
    expect(placeFrom(undefined, spacesFrom(JSON.stringify(setup([{ id: "all", label: "Everyone", kind: "commons", readers: 10 }]))))).toBe("none");
  });

  test("the resolver and mem-files' placeFrom agree on one place for the same facts (memory, files, Bridge)", () => {
    const cands = [person("p1"), person("p2", { write_default: true }), person("p3", { recommended: true })];
    const seen = spacesFrom(JSON.stringify(setup(cands)));
    const files = placeFrom(undefined, seen);
    expect(files).toEqual({ personal: "p2" }); // write_default first
    const bridge = bridgePlaceFrom(setup(cands), undefined);
    expect(bridge).toMatchObject({ place: { id: "p2", label: "Only me p2" }, why: "mem_default" });
    expect((files as { personal: string }).personal).toBe(bridge.place!.id);
  });

  test("writeTargetFrom still reads only read-only facts and refuses a choice-shaped target", () => {
    expect(writeTargetFrom(ctx({ space_id: "personal-1", reason: "personal_zone" }))).toEqual({ target: { id: "personal-1", reason: "personal_zone" }, raw: '{"space_id":"personal-1","reason":"personal_zone"}' });
    expect(writeTargetFrom(ctx({ space_id: null, reason: "explicit_choice_required" })).target).toBeUndefined();
    expect(writeTargetFrom(ctx({ space_id: "all", reason: "explicit_choice_required" })).target).toBeUndefined();
    expect(writeTargetFrom("not json")).toEqual({ raw: "(not json)" });
  });
});

describe("the labels are Mem's own names; a private place says so in words", () => {
  test("a resolved place carries Mem's label, never its id, whichever answer resolved it", () => {
    const long = "personal-4e742092-837d-4438-a2b3-55ada58d8e65";
    const places = [person(long, { label: "Only me", lastWritten: "2026-11-26T18:00:00Z" }), person("p2", { label: "Notes" })];
    const cases = [
      bridgePlaceFrom(setup(places), { id: long, reason: "personal_zone" }),
      bridgePlaceFrom(setup([{ ...places[0]!, write_default: true }, places[1]!]), undefined),
      bridgePlaceFrom(setup([places[0]!, { ...places[1]!, recommended: true }]), undefined),
    ];
    for (const ans of cases) {
      expect(ans.place).toBeDefined();
      expect(ans.place!.label).not.toContain("personal-");
      expect(ans.place!.label).not.toContain("4e74");
    }
  });
  test("the list behind 换个地方 names each place, and a private one says 只有你能看, never an id first", () => {
    const ans = bridgePlaceFrom(setup([person("p1"), person("p2", { description: "Work notes" }), person("p3")]), undefined, undefined);
    expect(ans.choices?.map((c) => c.label)).toEqual(["Only me", "Only me p2", "Only me p3"]);
    expect(ans.choices?.map((c) => c.fact)).toEqual([
      { kind: "readers", n: 1 },
      { kind: "description", text: "Work notes" },
      { kind: "readers", n: 1 },
    ]);
    // Identical names with the same fact: the short id is only ever the second line.
    const twin = bridgePlaceFrom(setup([person("p1"), person("p2", { label: "Only me" })])).choices!;
    expect(twin.map((c) => [c.label, c.fact!.kind])).toEqual([
      ["Only me", "id"],
      ["Only me", "id"],
    ]);
    expect(twin[1]!.fact).toEqual({ kind: "id", text: "p2" });
  });
});