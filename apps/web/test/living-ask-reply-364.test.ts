// Issue #364 (HamsteRider-m): a task's question drawn inside a living message (its own row is not
// drawn) is a reply and quote target like any of the partner's words: it carries data-reply and
// data-seq naming its decision event, in the words it shows, with what it showed (D640); the hover
// pebble stands beside every ask's bubble; a picture's tile takes a swipe and a long press. The real
// gestures are walked in headless Chrome for the shots (shot-issue364.ts).
import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { LogEvent } from "@ducter/protocol";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const views = src("views.tsx");
const reply = src("reply.tsx");

afterEach(async () => {
  const { A } = await import("../src/app.ts");
  A.S.channel.splice(0);
  for (const id of ["d364", "d364b"]) A.S.decisions.delete(id);
});

let seq = 3640;
const ev = (kind: string, body: unknown, o: Partial<LogEvent> = {}): LogEvent =>
  ({ seq: ++seq, ts: new Date().toISOString(), persona: "default", stream: "channel", origin: "partner", kind, body, ...o }) as LogEvent;

const notes = { id: "m364", type: "text/markdown", bytes: 2380, name: "RELEASE.md", k: "k364" };
const question = "Release notes for 0.1.144 are in RELEASE.md. Publish them as the GitHub release v0.1.144?";
const said = "0.1.144 的发布说明写好了，在 RELEASE.md 里。要我把它发成 GitHub 上的 v0.1.144 吗？";

test("the question in a living message replies to its decision event, in the partner's words, with its file", async () => {
  const { A } = await import("../src/app.ts");
  const { replyOfAsk, replyKey, targetOf, sourceOf } = await import("../src/reply.tsx");
  const ask = ev("decision", { decisionId: "d364", taskId: "t364", question, goLabel: "发布", defaultOption: "hold", media: [notes] });
  A.S.apply({ t: "events", events: [
    ask,
    ev("ai_msg", { text: said, decisionId: "d364" }),
    ev("living_msg", { items: [{ taskId: "t364", kind: "decision", title: "写 0.1.144 的发布说明", text: question, decisionId: "d364" }] }),
  ] } as never);
  expect(A.S.decisionShownInLiving("d364")).toBe(true);
  // Its own row is not drawn (the living message draws it), yet it is still in the channel by its seq.
  expect(A.rows().rows.some((e) => e.decision?.decisionId === "d364")).toBe(false);
  const d = A.S.decisions.get("d364")!;
  expect(d.seq).toBe(ask.seq);
  const r = replyOfAsk(d)!;
  expect(r).toEqual({ seq: ask.seq, from: "partner", quote: said });
  // The key on its element names it, as data-reply does for any message.
  expect(targetOf(replyKey(r))).toEqual(r);
  // The long-press menu's Copy finds the row by data-seq: the words drawn, not the task's own.
  expect(sourceOf(A.S.channel.find((e) => e.firstSeq === ask.seq))).toBe(said);
  // An ask known only from the task's card (no event yet, seq 0) is no target.
  expect(replyOfAsk({ seq: 0, question: "x" })).toBeUndefined();
});

test("a question with pictures counts them; one with files only names them", async () => {
  const { replyOfAsk } = await import("../src/reply.tsx");
  const pic = { id: "p", type: "image/png", bytes: 10, k: "k" };
  expect(replyOfAsk({ seq: 9, question: "Which one?", media: [pic as never, notes as never] })).toEqual({ seq: 9, from: "partner", quote: "Which one?", pics: 1 });
  expect(replyOfAsk({ seq: 9, question: "", media: [notes as never] })?.quote).toBe("RELEASE.md");
});

test("Living passes each ask its reply key and seq; every ask bubble has the hover pebble", () => {
  const living = views.slice(views.indexOf("function Living("), views.indexOf("const clockOf ="));
  expect(living.match(/rk=\{replyKey\(replyOfAsk\(d\)\)\} seq=\{d\.seq \|\| undefined\}/g)?.length).toBe(2);
  const ask = views.slice(views.indexOf("export function Ask("), views.indexOf("/** How long a task's question waits"));
  // Each branch drawn as a bubble with data-reply carries the pebble beside its words.
  const bubbles = ask.match(/data-reply=\{rk\} data-seq=\{seq\}>\s*<div class=\{askLine\(d\)\}/g)?.length ?? 0;
  expect(bubbles).toBeGreaterThanOrEqual(7);
  expect(ask.match(/<HoverReply k=\{rk\} \/>/g)?.length).toBeGreaterThanOrEqual(bubbles + 1);
});

test("a picture's tile takes a swipe and a long press (a tap still opens the viewer)", () => {
  expect(reply).toContain('closest("button:not(.ask-row):not(.subject-row):not(.tile), textarea, input, .tray, .imprint")');
  expect(src("media.tsx")).toContain('class={`tile${corner}');
});
