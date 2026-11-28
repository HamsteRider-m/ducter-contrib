// D677: a task's result said once (fixtures/results.json; the Go port passes the same cases:
// apps/desktop/internal/views/taskresults_test.go).
import { expect, test } from "bun:test";
import cases from "../fixtures/results.json";
import type { LogEvent } from "../src/index.ts";
import { resultsOf } from "../src/results.ts";
import { blocksOf, turnsOf } from "../src/transcript.ts";

for (const c of cases)
  test(`results: ${c.name}`, () => {
    const evs = c.events as unknown as LogEvent[];
    const r = resultsOf(evs);
    expect([...r.facts].map(([seq, f]) => [seq, f])).toEqual(c.want.facts as never);
    expect([...r.again]).toEqual(c.want.again);
    expect(r.runs).toEqual(c.want.runs);
    const news = turnsOf(blocksOf("claude-code", evs, false)).flatMap((t) => (t.prompt?.k === "partner" && t.prompt.news ? [[t.prompt.seq, t.prompt.news]] : []));
    expect(news).toEqual(c.want.news as never);
  });

test("the same result is decided by its objects, never its words", () => {
  const c = cases[0]!;
  const evs = (c.events as unknown as LogEvent[]).map((e) => (e.kind === "report" ? { ...e, body: { ...(e.body as object), summary: `${(e.body as { summary: string }).summary} (said again ${e.seq})` } } : e)) as LogEvent[];
  expect([...resultsOf(evs).again]).toEqual(c.want.again);
});
