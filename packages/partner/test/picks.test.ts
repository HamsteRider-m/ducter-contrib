// D-PENDING: picks, places worth the person's own visit. A task gives them in report_to_main; Ducter
// keeps them ranked, deduped across the routine's days and cut to five; the partner's words say how
// many, and the list stands under them. A draft is only ever copied: no tool takes one anywhere.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, type Core } from "../../core/src/core.ts";
import { registerTaskTools } from "../../runner/src/tools.ts";
import { createPartner, type PartnerHandle } from "../src/partner.ts";
import { renderTrigger } from "../src/render.ts";
import type { Bodies, LogEvent } from "../../protocol/src/index.ts";
import { FakeClock, fakeCore, fakeRunner } from "./fakes.ts";

let dir: string;
let core: Core;
let partner: PartnerHandle;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-picks-"));
  core = startCore({ dataDir: dir, port: 0, push: false, platform: "darwin" });
  registerTaskTools(core as never, {});
  partner = createPartner(core as never, fakeRunner(() => {}).runner, { prewarm: false, spine: false, persistState: false, onError: () => {} });
});
afterAll(async () => {
  await partner.close();
  await core.stop();
  rmSync(dir, { recursive: true, force: true });
});

async function rpc(role: "partner" | { taskId: string }, method: string, params: unknown): Promise<any> {
  const cfg = core.mcp.configFor(role);
  const req = new Request("http://127.0.0.1/mcp", {
    method: "POST",
    headers: { ...cfg.headers, "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return ((await (await core.mcp.handle(req)).json()) as { result: unknown }).result;
}

const pick = (id: number, over: Record<string, unknown> = {}) => ({ url: `https://news.ycombinator.com/item?id=${id}`, asked: `Thread ${id} asks about agent memory`, why: "Your field", fit: 2, points: id, replies: 1, at: "2026-12-04T06:00:00Z", ...over });

function openRun(taskId: string) {
  core.log.append({ stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title: "Threads worth joining", project: "", place: { kind: "none" }, harness: "codex", brief: "Find threads" } });
  core.log.append({ stream: "channel", origin: "system", kind: "routine_run", body: { routineId: "r-threads", runId: `run-${taskId}`, scheduledFor: "2026-12-04T08:00:00Z", state: "started", taskId } });
}

test("report_to_main keeps picks ranked, five at most, and never a thread an earlier day of the same routine picked", async () => {
  openRun("day1");
  await rpc({ taskId: "day1" }, "tools/call", { name: "report_to_main", arguments: { state: "done", summary: "Two threads worth your reply today.", picks: [pick(1), pick(2, { fit: 3 })] } });
  const day1 = core.log.read({ stream: "task:day1", kinds: ["report"] }).at(-1)!.body as Bodies["report"];
  expect(day1.picks?.map((p) => p.url)).toEqual(["https://news.ycombinator.com/item?id=2", "https://news.ycombinator.com/item?id=1"]);

  openRun("day2");
  // Thread 1 again (another link to it), and eight new ones: the old one goes, five are kept.
  const offered = [pick(1, { url: "https://hn.algolia.com/api/v1/items/1" }), ...[3, 4, 5, 6, 7, 8, 9, 10].map((n) => pick(n))];
  await rpc({ taskId: "day2" }, "tools/call", { name: "report_to_main", arguments: { state: "done", summary: "Five new ones.", picks: offered } });
  const day2 = core.log.read({ stream: "task:day2", kinds: ["report"] }).at(-1)!.body as Bodies["report"];
  expect(day2.picks).toHaveLength(5);
  expect(day2.picks!.some((p) => p.url.includes("items/1") || p.url.endsWith("id=1"))).toBe(false);
  // Same fit and time: the hotter first.
  expect(day2.picks!.map((p) => p.points)).toEqual([10, 9, 8, 7, 6]);

  // A task of another routine (or none) is not held to this routine's memory.
  core.log.append({ stream: "task:other", origin: "partner", kind: "task_open", body: { taskId: "other", title: "x", project: "", place: { kind: "none" }, harness: "codex", brief: "x" } });
  await rpc({ taskId: "other" }, "tools/call", { name: "report_to_main", arguments: { state: "done", summary: "One.", picks: [pick(1)] } });
  expect((core.log.read({ stream: "task:other", kinds: ["report"] }).at(-1)!.body as Bodies["report"]).picks).toHaveLength(1);
});

test("a draft has no way out: no partner tool takes picks or a draft, and only report_to_main gives them", async () => {
  const partnerTools = ((await rpc("partner", "tools/list", {})) as { tools: { name: string; inputSchema: unknown }[] }).tools;
  for (const t of partnerTools) expect(JSON.stringify(t.inputSchema)).not.toMatch(/"picks"|"draft":\{/);
  const taskTools = ((await rpc({ taskId: "day1" }, "tools/list", {})) as { tools: { name: string; inputSchema: unknown }[] }).tools;
  expect(taskTools.filter((t) => /"picks"/.test(JSON.stringify(t.inputSchema))).map((t) => t.name)).toEqual(["report_to_main"]);
});

test("the partner says how many; the picks stand under its words, once, with no card and nothing sent", async () => {
  const clock = new FakeClock();
  const fdir = mkdtempSync(join(tmpdir(), "ducter-picks-partner-"));
  const fc = fakeCore(clock, fdir);
  const fr = fakeRunner((_i, s) => {
    s.say("今天有两个值得你去露面的讨论。");
    s.say("要的话我明天还按这个找。");
    s.end();
  });
  fr.bindCards(fc.cards);
  const p = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: () => {}, memory: undefined });
  fc.cards.set("t7", { taskId: "t7", persona: "p1", title: "Threads", project: "", place: { kind: "none" }, harness: "codex", attention: "done", residency: "hot", openedAt: "", updatedAt: "" });
  const picks = [
    { url: "https://news.ycombinator.com/item?id=42", place: "hn", asked: "Ask HN: memory across agent sessions?", why: "What Mem does.", fit: 3 as const, points: 88, replies: 41, at: "2026-12-04T05:00:00Z", draft: "We keep it outside the agent, so every session reads the same notes." },
    { url: "https://x.com/a/status/7", place: "x", asked: "Second-brain tools for Claude Code?", why: "They want what you built.", fit: 2 as const, points: 14, replies: 3 },
  ];
  const report = fc.core.log.append({ stream: "task:t7", origin: "task", kind: "report", body: { taskId: "t7", state: "done", summary: "Two threads worth your reply.", questions: [], evidence: [], picks } });
  // The partner reads that it picked, and that it must not list them or offer to post.
  const line = renderTrigger(report as LogEvent, { taskTitle: () => "Threads", decision: () => undefined } as never);
  expect(line).toContain("it picked 2 places worth the user's own visit");
  expect(line).toContain("never offer to post");
  p.onTrigger(report);
  await p.idle();
  const msgs = fc.events.filter((e) => e.kind === "ai_msg").map((e) => e.body as Bodies["ai_msg"]);
  expect(msgs[0]!.picks?.items.map((x) => x.url)).toEqual(picks.map((x) => x.url));
  expect(msgs[0]!.text.startsWith("今天有两个值得你去露面的讨论。")).toBe(true);
  expect(msgs[0]!.text).toContain("https://news.ycombinator.com/item?id=42");
  expect(msgs[0]!.decisionId).toBeUndefined();
  expect(msgs[1]!.picks).toBeUndefined();
  // Nothing was put on a card or sent anywhere.
  expect(fc.events.some((e) => e.kind === "decision" || (e.kind === "connection_call" && (e.body as Bodies["connection_call"]).op === "write"))).toBe(false);
  await p.close();
  rmSync(fdir, { recursive: true, force: true });
});
