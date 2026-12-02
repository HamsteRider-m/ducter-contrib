// Issue #364: a task's question is drawn in the partner's words (the ai_msg naming its decision,
// D129) with what the task showed under it (D640). A reply or a quote naming the decision event
// reads those words, falls back to the question's own, and carries its files, as a message's.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, MediaRef } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { resolveQuotes, resolveReply } from "../src/reply.ts";
import { tempDir } from "./helpers.ts";

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});

const notes: MediaRef = { id: "m364", type: "text/markdown", bytes: 2380, name: "RELEASE.md", k: "k364" } as MediaRef;
const question = "Release notes for 0.1.144 are in RELEASE.md. Publish them as the GitHub release v0.1.144?";
const said = "0.1.144 的发布说明写好了，在 RELEASE.md 里。要我把它发成 GitHub 上的 v0.1.144 吗？";

function setup() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-12-02T09:00:00+08:00"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  cleanups.push(() => (log.close?.(), t.cleanup()));
  const body: Bodies["decision"] = { decisionId: "d_pub", taskId: "t_rel", question, goLabel: "发布", defaultOption: "hold", reversible: false, media: [notes] };
  const ask = log.append({ stream: "channel", origin: "partner", kind: "decision", body });
  const decisions = { get: (id: string) => (id === "d_pub" ? body : undefined), pendingOf: () => [], isPending: () => true };
  return { log, ask, decisions };
}

test("a reply to a task's question reads the partner's words for it and carries what it showed", () => {
  const { log, ask, decisions } = setup();
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: said, decisionId: "d_pub" } });
  const r = resolveReply(log, decisions, { seq: ask.seq });
  expect(r).toMatchObject({ seq: ask.seq, from: "partner", kind: "question", quote: said, decisionId: "d_pub", taskIds: ["t_rel"] });
  expect(r.media).toEqual([notes]);
  // A part picked from the words drawn is the message's own.
  expect(resolveReply(log, decisions, { seq: ask.seq, part: "要我把它发成 GitHub 上的 v0.1.144 吗" })).toMatchObject({ part: true, quote: "要我把它发成 GitHub 上的 v0.1.144 吗" });
});

test("a quote from the partner's words for a task's question is found, with its files", () => {
  const { log, ask, decisions } = setup();
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: said, decisionId: "d_pub" } });
  const [q, own] = resolveQuotes(log, decisions, [
    { id: "a", seq: ask.seq, part: "发成 GitHub 上的 v0.1.144", note: "先发草稿" },
    { id: "b", seq: ask.seq, part: "Publish them as the GitHub release" },
  ]);
  expect(q).toMatchObject({ seq: ask.seq, kind: "question", quote: "发成 GitHub 上的 v0.1.144", found: true, decisionId: "d_pub", open: true, note: "先发草稿" });
  expect(q!.media).toEqual([notes]);
  // The question's own words still match (another client, Details' its-words line).
  expect(own).toMatchObject({ found: true });
});

test("without the partner's words, or with words that drop a point, the question's own words stand", () => {
  const { log, ask, decisions } = setup();
  expect(resolveReply(log, decisions, { seq: ask.seq })).toMatchObject({ quote: question, media: [notes] });
  const pts = log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: "d_pts", question: "Two things:\n1. Publish RELEASE.md?\n2. Tag v0.1.144?", goLabel: "Go", defaultOption: "hold", reversible: false } });
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "Publish the notes?", decisionId: "d_pts" } });
  const ds = { get: (id: string) => (id === "d_pts" ? (pts.body as Bodies["decision"]) : undefined), pendingOf: () => [] };
  const r = resolveReply(log, ds, { seq: pts.seq });
  expect(r.quote).toContain("Tag v0.1.144?");
  expect(r.media).toBeUndefined();
  const [q] = resolveQuotes(log, ds, [{ id: "a", seq: pts.seq, part: "Publish the notes?" }]);
  expect(q!.found).toBe(false);
});
