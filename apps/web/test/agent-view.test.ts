// D-PENDING: a subagent's own conversation, opened from the tray. Drawn by the task's own transcript
// (no new look), only from shared controls, read only (no composer while open), a layer Esc and Back
// close, its words in both languages and the same as the Mac's; the tray's subagent rows go there.
// The live walk (open, steps, live growth, Esc back) is apps/web/shot-subagent.ts over the real client.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { bgWords } from "../src/i18n-bg.ts";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const goWords = readFileSync(new URL("../../desktop/internal/i18n/bg.go", import.meta.url), "utf8");

describe("a subagent's own conversation (D-PENDING)", () => {
  test("drawn by the task's own transcript, from shared controls only", () => {
    const f = src("agent-view.tsx");
    expect(f).toContain("<WhatItDid task={sub} blocks={blocks} />");
    expect(f).toContain("blocksOf(harnessOf(task), c.events, running)");
    expect(f.match(/<(button|input|select|textarea|a)\b/g) ?? []).toEqual([]);
    expect(f.match(/<[a-z][a-z0-9]*\b[^>]*\bon(Click|Input|Change|KeyDown)=/g) ?? []).toEqual([]);
    expect(f).toContain("<BackRow");
  });
  test("read only: while open, its foot stands where the composer does, and the task's own page is not drawn", () => {
    const v = src("views.tsx");
    const at = v.indexOf("{agentJob ? (\n        // D-PENDING: read only");
    expect(at).toBeGreaterThan(0);
    expect(v.indexOf("<AgentFoot />")).toBeLessThan(v.indexOf("<Composer taskId={id} />"));
    expect(v).toContain("<AgentPage key={agentJob.id} task={task} job={agentJob} />");
    expect(v).toContain("{full && !column && !agentJob && <Locator");
  });
  test("a layer: Esc and Back close it before the place moves; another place closes it", () => {
    expect(src("wide.ts")).toContain("A.fileLink || A.agentView) return true;");
    expect(src("main.tsx")).toContain("A.fileLink || A.agentView));");
    expect(src("app.ts")).toMatch(/if \(this\.agentView && \(r\.name !== "task" \|\| r\.id !== this\.agentView\.taskId\)\) this\.agentView = undefined;/);
    expect(src("agent-view.tsx")).toContain('if (e.key !== "Escape" || e.defaultPrevented) return;');
  });
  test("asked again while it runs, with the size held; a finished one read whole once", () => {
    const f = src("agent-view.tsx");
    expect(f).toContain("setInterval(() => void readConv(task.id, job), AGENT_POLL_MS)");
    expect(f).toContain("const fresh = !c.loaded || (c.ran === true && !running);");
  });
  test("the tray's subagent rows go to it, spoken, the open one marked", () => {
    const f = src("bg-tray.tsx");
    expect(f).toContain("agentOpenable(harness, j)");
    expect(f.match(/goes: true/g)?.length).toBe(2);
    expect(f).toContain('t("agent.open")');
    expect(src("controls.tsx")).toContain('aria-current={p.tone?.split(" ").includes("here") ? "true" : undefined}');
  });
  test("one screen, one back: the top bar's back (a phone's, and beside the conversation) returns to its task", () => {
    const v = src("views.tsx");
    // The task's bar is the shared Top with an `up` while a subagent is open: its back goes up in
    // place (closeAgent), named by the task, never to the conversation or Tasks.
    expect(v).toContain('up={agentJob ? { label: cutAtWord(shortTitle(safe(title(task))), 28) || t("task.unknown"), go: () => A.closeAgent() } : undefined}');
    const top = v.slice(v.indexOf("export function Top("));
    expect(top).toContain('onClick={() => (up ? up.go() : A.go({ name: wide ? "onhand" : "conv" }))}');
    expect(top).toContain("{up ? up.label : wide ?");
  });
  test("what the task's agent asked it is labelled with the agent's name", () => {
    expect(src("transcript.tsx")).toContain('p.by === "agent" ? t("agent.asked", harnessName(harnessOf(task)))');
  });
  test("every word in zh and en, the same as the Mac's, no joined facts", () => {
    const keys = Object.keys(bgWords.zh).filter((k) => k.startsWith("agent."));
    expect(keys.length).toBe(11);
    for (const k of keys) {
      expect(bgWords.en[k]).toBeTruthy();
      expect(goWords).toContain(JSON.stringify(bgWords.zh[k]));
      expect(goWords).toContain(JSON.stringify(bgWords.en[k]));
      expect(bgWords.zh[k]).not.toContain(" · ");
    }
  });
});
