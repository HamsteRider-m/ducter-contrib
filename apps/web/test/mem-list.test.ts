// D689: an answer to "what do you remember about me?" carries one quiet line to the whole
// list in Settings › 记忆 / Memory. The partner marks it with [[memory]]; the store reads the
// memory_listed event into a map by the message it stands under, and the conversation draws the
// line through the shared quiet button. The Mac has the same rule (views/recall.go).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Store } from "../src/store.ts";
import { memoryWords } from "../src/i18n-memory.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");

describe("the whole-list line under the answer", () => {
  test("memory_listed is a line under its message, never an entry of its own", () => {
    const s = new Store();
    s.applyEvent({ seq: 4, ts: "2026-11-29T09:00:00Z", stream: "channel", origin: "partner", kind: "memory_listed", body: { aboutSeq: 3, replyTo: 2 } } as never);
    expect(s.listed.get(3)).toEqual({ aboutSeq: 3, replyTo: 2, seq: 4 });
    expect(s.bySeq.get(4)).toBe(null);
    // One message carries one line.
    s.applyEvent({ seq: 5, ts: "2026-11-29T09:00:01Z", stream: "channel", origin: "partner", kind: "memory_listed", body: { aboutSeq: 3 } } as never);
    expect(s.listed.get(3)!.seq).toBe(4);
  });

  test("the line's words, zh and en: Settings › 记忆 / Memory, the whole list, fix or forget", () => {
    expect(memoryWords.zh["memory.list.line"]).toBe("记得你的都在 设置 › 记忆，能改也能忘掉。");
    expect(memoryWords.en["memory.list.line"]).toBe("All I remember is in Settings › Memory, to change or forget.");
  });

  test("the conversation draws it with the shared quiet line, opening Settings › Memory", () => {
    const r = src("recall.tsx");
    expect(r).toContain("export function MemoryListLine");
    expect(r).toContain('A.openSettings("memory")');
    expect(r).toContain('t("memory.list.line")');
    const v = src("views.tsx");
    expect(v).toContain("<MemoryListLine seq={e.firstSeq} />");
  });

  test("D689: while the Mem setup is not done, a plugin's update is no need; it waits under the sign-in", async () => {
    const { setNeeds } = await import("../src/settings-home.tsx");
    const { A } = await import("../src/app.ts");
    const { strings } = await import("../src/i18n.ts");
    A.L = strings("zh");
    A.settings = { memory: true, name: "Duckie" } as never;
    A.mem = { state: "missing", noted: [] } as never;
    A.bridge = { state: "sign_in", identity: "ducter", home: "hel" } as never;
    A.devices = [{ id: "local", name: "hel", home: true, state: "awake", harnesses: [{ harness: "claude-code", installed: true, loggedIn: true, mem: { state: "update", version: "0.7.34", available: "0.7.38" } }] }] as never;
    expect(setNeeds().map((n) => n.key)).not.toContain("memp:local:claude-code");
    // The sign-in done and Mem answering: the plugin's update is the next thing, a need of its own.
    A.bridge = { state: "connected", identity: "ducter", home: "hel", version: "0.10.125", where: "cloud", space: { id: "p", label: "Only me" } } as never;
    A.mem = { state: "connected", noted: [], keptUnder: "Duckie" } as never;
    expect(setNeeds().map((n) => n.key)).toContain("memp:local:claude-code");
  });

  test("the Mac draws the same line, in the same words, and opens Memory", () => {
    const go = readFileSync(join(import.meta.dir, "../../desktop/internal/views/recall.go"), "utf8");
    expect(go).toContain("func (a *App) memoryListedUnder");
    expect(go).toContain('a.L.T("memory.list.line")');
    expect(go).toContain("a.openTab(TabMemory)");
    const i18n = readFileSync(join(import.meta.dir, "../../desktop/internal/i18n/memory.go"), "utf8");
    expect(i18n).toContain('"memory.list.line":        "记得你的都在 设置 › 记忆，能改也能忘掉。"');
    expect(i18n).toContain('"memory.list.line":        "All I remember is in Settings › Memory, to change or forget."');
  });
});
