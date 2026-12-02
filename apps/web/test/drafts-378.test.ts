// #378: the partner's composer keeps its quotes (with their notes) and its reply across a reload,
// beside D543's draft: per partner, on this device only; a sent or cleared composer never comes
// back; a quote or reply naming a message past the Log's head goes quietly; a key is never kept.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { forgetCompose, keepCompose, keepDraft, readCompose, readDraft, withoutGone, type KeptCompose } from "../src/follow.ts";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");
const mem = new Map<string, string>();
const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };

const quote = (id: string, seq: number, note = ""): KeptCompose["quotes"][number] => ({ id, seq, part: `第 ${seq} 条里的一段`, note, from: "partner" });

describe("the kept compose (follow.ts)", () => {
  test("per partner, the default on its own key; nothing kept is no key at all", () => {
    mem.clear();
    keepCompose({ quotes: [quote("q1", 12, "这条先别动")], replying: { seq: 9, from: "partner", quote: "CI 挂了" } }, "default", kv);
    keepCompose({ quotes: [quote("q2", 30)] }, "p_yan", kv);
    expect(mem.has("ducter.compose")).toBe(true);
    expect(readCompose("default", kv).quotes.map((q) => [q.id, q.note])).toEqual([["q1", "这条先别动"]]);
    expect(readCompose(undefined, kv).replying?.seq).toBe(9);
    expect(readCompose("p_yan", kv).quotes.map((q) => q.id)).toEqual(["q2"]);
    expect(readCompose("p_yan", kv).replying).toBeUndefined();
    keepCompose({ quotes: [] }, "p_yan", kv);
    expect(mem.has("ducter.compose:p_yan")).toBe(false);
  });

  test("the protocol's caps hold: 8 quotes, 600 a part, 280 a note; anything unreadable is nothing", () => {
    mem.clear();
    const many = Array.from({ length: 11 }, (_, i) => ({ ...quote(`q${i}`, i + 1, "注".repeat(400)), part: "字".repeat(900) }));
    keepCompose({ quotes: many }, "default", kv);
    const back = readCompose("default", kv);
    expect(back.quotes.length).toBe(8);
    expect(back.quotes[0]!.part.length).toBe(600);
    expect(back.quotes[0]!.note.length).toBe(280);
    mem.set("ducter.compose", "{not json");
    expect(readCompose("default", kv)).toEqual({ quotes: [] });
    mem.set("ducter.compose", JSON.stringify({ quotes: [{ id: "x", seq: -1, part: "a", from: "you" }, { id: "y", seq: 3, part: "", from: "you" }, 7], replying: { seq: "9" } }));
    expect(readCompose("default", kv)).toEqual({ quotes: [] });
  });

  test("past the Log's head is gone; a Log that started over forgets every partner's, and leaves the words", () => {
    const c = { quotes: [quote("q1", 12), quote("q2", 40)], replying: { seq: 41, from: "you" as const, quote: "好" } };
    expect(withoutGone(c, 40).quotes.map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(withoutGone(c, 40).replying).toBeUndefined();
    expect(withoutGone(c, 0).quotes).toEqual([]);
    mem.clear();
    keepCompose(c, "default", kv);
    keepCompose(c, "p_yan", kv);
    keepDraft("还没写完的话", "p_yan", kv);
    forgetCompose(kv);
    expect(readCompose("default", kv).quotes).toEqual([]);
    expect(readCompose("p_yan", kv).quotes).toEqual([]);
    expect(readDraft("p_yan", kv)).toBe("还没写完的话");
  });
});

describe("the page keeps them (AppState)", () => {
  const g = globalThis as any;
  const had = { localStorage: g.localStorage, requestAnimationFrame: g.requestAnimationFrame };
  let A: typeof import("../src/app.ts").A;
  beforeAll(async () => {
    g.localStorage = kv;
    g.requestAnimationFrame = () => 0; // the focus a reply asks for has no page here
    A = (await import("../src/app.ts")).A;
  });
  afterAll(() => {
    g.localStorage = had.localStorage;
    g.requestAnimationFrame = had.requestAnimationFrame;
  });

  test("a quote, its note and a reply are written down as made; cleared, they are gone", () => {
    mem.clear();
    A.addQuotes([{ seq: 12, part: "先别 rebase", from: "partner" }]);
    const id = A.quotes.at(-1)!.id;
    A.noteQuote(id, "为什么");
    A.startReply({ seq: 9, from: "partner", quote: "CI 挂了" });
    const kept = readCompose(A.partnerShown, kv);
    expect(kept.quotes.map((q) => [q.part, q.note])).toEqual([["先别 rebase", "为什么"]]);
    expect(kept.replying?.seq).toBe(9);
    A.cancelReply();
    A.removeQuote();
    expect(mem.has("ducter.compose")).toBe(false);
  });

  test("a note that looks like a key is never written down, nor is such a draft", () => {
    mem.clear();
    A.addQuotes([{ seq: 12, part: "先别 rebase", from: "partner" }]);
    A.noteQuote(A.quotes.at(-1)!.id, "ghp_FAKEnotAkey1");
    expect(readCompose(A.partnerShown, kv).quotes[0]!.note).toBe("");
    A.draft = "密钥是 ghp_FAKEnotAkey2";
    expect(readDraft(A.partnerShown, kv)).toBe("");
    A.draft = "";
    A.removeQuote();
  });

  test("a welcome's head drops what names a message past it, quietly", () => {
    mem.clear();
    A.addQuotes([{ seq: 12, part: "留下", from: "partner" }, { seq: 99, part: "没了", from: "partner" }]);
    A.startReply({ seq: 98, from: "you", quote: "没了" });
    A.dropGoneCompose(50);
    expect(A.quotes.map((q) => q.part)).toEqual(["留下"]);
    expect(A.replying).toBeUndefined();
    expect(readCompose(A.partnerShown, kv).quotes.map((q) => q.part)).toEqual(["留下"]);
    A.removeQuote();
  });

  test("wired where the page starts, switches, sends and hears a welcome", () => {
    const app = src("src/app.ts");
    expect(app).toContain("private composeKept = readCompose(savedPartner());");
    expect(app).toContain("const kept = next ? undefined : readCompose(id);");
    expect(app).toMatch(/this\.quotes = \[\];\n\s+this\.quoteNote = undefined;\n\s+this\.keepCompose\(\); \/\/ #378: sent/);
    expect(app).toContain('if (f.t === "welcome") this.dropGoneCompose(f.headSeq);');
    expect(app).toMatch(/forgetCompose\(\);\n\s+this\.quotes = \[\];/);
  });
});
