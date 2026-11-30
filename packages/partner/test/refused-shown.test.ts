// #309: a report whose show files could not all be attached says so as a fact; the partner words it.
import { expect, test } from "bun:test";
import type { Bodies, MediaRef } from "../../protocol/src/index.ts";
import { renderTrigger } from "../src/render.ts";

const ctx = { taskTitle: () => "整理两份报告", decision: () => undefined };
const ev = (r: Partial<Bodies["report"]>) => ({
  seq: 7,
  ts: "2026-11-30T09:00:00.000Z",
  persona: "p1",
  stream: "task:t1",
  origin: "task" as const,
  kind: "report" as const,
  body: { taskId: "t1", state: "needs_input" as const, summary: "两份文件在下面。", questions: [], evidence: [], ...r },
});
const pic: MediaRef = { id: "m1", type: "application/pdf", name: "report.pdf", bytes: 12 };

test("a partial refusal names what could not be attached and never reads as all attached", () => {
  const line = renderTrigger(ev({ media: [pic], notShown: ["/tmp/notes.md: only files in your working folder can be shown"] } as never), ctx);
  expect(line).toContain("could not be attached");
  expect(line).toContain("notes.md");
  expect(line).toContain("never say or imply");
  expect(line).toContain("it shows the user");
});

test("a report with no media but refused files never claims an attachment", () => {
  const line = renderTrigger(ev({ notShown: ["/tmp/notes.md: only files in your working folder can be shown"] } as never), ctx);
  expect(line).toContain("could not be attached");
  expect(line).not.toContain("it shows the user");
  expect(line).toContain("never say or imply");
});
