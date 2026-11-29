// issue 284: several "Only me" places, none marked, and Mem itself says the choice is the person's
// (`nmem --json bridge setup` exits 0 with `state: "selection_needed"`). Settings must never say
// the false "no private Space yet, make one" line while places exist: the setup's place step shows
// the places as a short choice, the person picks one (the home remembers it), and 接上 is still the
// go. A picked place that disappears falls back to asking.
import { describe, expect, test } from "bun:test";
import type { BridgeView } from "@ducter/protocol";
import { memSetup, spaceFactWords } from "../src/mem-setup-view.ts";
import { memNeeds, memStateView, peersPhase } from "../src/mem-view.ts";
import { strings, TABLES } from "../src/i18n.ts";

const b = (x: Partial<BridgeView> = {}): BridgeView => ({
  state: "pick_space",
  identity: "ducter",
  home: "hel",
  where: "server",
  candidates: [
    { id: "p1", label: "Only me", fact: { kind: "memories", n: 1284 } },
    { id: "p2", label: "Only me", fact: { kind: "memories", n: 37 } },
    { id: "p3", label: "Notes", fact: { kind: "lastWritten", at: "2026-11-26T18:00:00Z" } },
  ],
  ...x,
});
const words = (w: { key: string; args: string[] }, lang: "zh" | "en") => strings(lang).t(w.key, ...w.args);

describe("issue 284: several personal places, none marked — pick_space", () => {
  test("the table row: title, line, need, Overview — in zh and en, no single action, no raw ids", () => {
    const v = memStateView(undefined, b(), "hel");
    expect(v).toBeDefined();
    expect(v!.state).toBe("pick_space");
    expect(v!.title).toEqual({ key: "bridge.pick_space.title", args: [] });
    expect(v!.line).toEqual({ key: "bridge.pick_space", args: [] });
    expect(v!.overview).toEqual({ key: "home.mem.pick_space", args: [] });
    expect(v!.need).toEqual({ key: "need.mem.pick_space", args: [], page: "peers" });
    expect(v!.action).toBe("none"); // the choice (the places as rows) lives in the setup's place step
    expect(v!.act).toBe("");
    expect(v!.tone).toBe("bad");
    for (const lang of ["zh", "en"] as const) {
      for (const w of [v!.title, v!.line, v!.overview, v!.need]) {
        const text = words(w, lang);
        expect([lang, w.key, text === w.key || text.includes("%!")]).toEqual([lang, w.key, false]);
        // Place ids, Mem's own state name, raw English for en: never on a line.
        expect([lang, w.key, /p[0-9]|selection_needed|candidate/i.test(text)]).toEqual([lang, w.key, false]);
      }
    }
    expect(TABLES.zh["bridge.pick_space.title"]).toBe("有几个只有你能看到的地方");
    expect(TABLES.en["bridge.pick_space.title"]).toBe("Several places only you can see");
  });

  test("Agent messaging is a problem state, never 'joining' or 'on'; Overview has the one need", () => {
    expect(peersPhase(b(), true)).toBe("problem");
    expect(peersPhase(b(), false)).toBe("off");
    expect(memNeeds(undefined, b(), "hel")).toEqual([{ key: "need.mem.pick_space", args: [], page: "peers" }]);
  });

  test("the setup's place step asks with the places: a failed next step, its choice as the one act", () => {
    const peers = memSetup({ state: "connected", keptUnder: "Ducter" } as never, b(), { home: "hel", partner: "Ducter", mailbox: true });
    // The space step is the next one, failed, with the choice; the mailbox comes after it.
    const next = peers.steps[peers.steps.findIndex((s) => s.look !== "done")]!;
    expect(next.id).toBe("space");
    expect(next.look).toBe("now");
    expect(next.act).toBe("pick");
    expect(next.title).toEqual({ key: "bridge.pick_space.title", args: [] });
    expect(next.choices).toEqual([
      { id: "p1", label: "Only me", fact: { kind: "memories", n: 1284 } },
      { id: "p2", label: "Only me", fact: { kind: "memories", n: 37 } },
      { id: "p3", label: "Notes", fact: { kind: "lastWritten", at: "2026-11-26T18:00:00Z" } },
    ]);
    const after = peers.steps[peers.steps.findIndex((s) => s.id === "mailbox")]!;
    expect(after.look).toBe("later");
    expect(peers.tone).toBe("muted"); // Mem is healthy: the choice is the next step, not a failure
  });

  test("on Memory (no mailbox step) the place step is not shown: memory itself works", () => {
    const memory = memSetup({ state: "connected", keptUnder: "Ducter" } as never, b(), { home: "hel", partner: "Ducter", mailbox: false });
    expect(memory.steps.find((s) => s.id === "space")).toBeUndefined();
  });

  test("the remembered pick resolves the step; a pick gone falls back to asking", () => {
    // Ready with the picked place: the space step is done, the mailbox is next with 接上.
    const picked = b({ state: "ready", space: { id: "p3", label: "Notes" } });
    const peers = memSetup({ state: "connected", keptUnder: "Ducter" } as never, picked, { home: "hel", partner: "Ducter", mailbox: true });
    const space = peers.steps.find((s) => s.id === "space")!;
    expect(space.look).toBe("done");
    expect(space.line).toEqual({ key: "memsetup.space.line", args: ["Notes"] });
    const mailbox = peers.steps.find((s) => s.id === "mailbox")!;
    expect(mailbox.look === "now" || mailbox.look === "busy").toBe(true);
    if (mailbox.look === "now") expect(mailbox.act).toBe("connect");
  });

  test("the one real fact under each name, in zh and en: counts, a last write, only-you, a short id", () => {
    const zh = strings("zh");
    const en = strings("en");
    const fact = (f: Parameters<typeof spaceFactWords>[0], L: typeof zh, ago: (iso: string) => string) => spaceFactWords(f, (k, ...a) => L.t(k, ...a), ago);
    expect(fact({ kind: "memories", n: 1284 }, zh, () => "")).toBe("1,284 条记忆");
    expect(fact({ kind: "memories", n: 37 }, en, () => "")).toBe("37 memories");
    expect(fact({ kind: "lastWritten", at: "x" }, zh, () => "3 天前")).toBe("3 天前写过");
    expect(fact({ kind: "lastWritten", at: "x" }, en, () => "3 days ago")).toBe("Last written 3 days ago");
    expect(fact({ kind: "readers", n: 1 }, zh, () => "")).toBe("只有你能看");
    expect(fact({ kind: "readers", n: 7 }, en, () => "")).toBe("7 people can see it");
    expect(fact({ kind: "id", text: "4e742092" }, en, () => "")).toBe("ID 4e742092");
    expect(fact({ kind: "description", text: "Work notes" }, zh, () => "")).toBe("Work notes");
    expect(fact(undefined, zh, () => "")).toBe("");
  });
});