// D-PENDING: picks, the places worth the person's own visit: checked, one per thread, none an earlier
// run picked, ranked by fit then freshness then heat, five unless another number was asked for.
import { expect, test } from "bun:test";
import { normalizePicks, pickKey, picksPlain, picksView, placeOf, rankPicks, withoutPicksPlain, type Pick } from "../src/picks.ts";

const NOW = Date.parse("2026-12-04T09:00:00Z");
const hours = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

const raw = [
  { url: "https://news.ycombinator.com/item?id=101", asked: "Ask HN: how do you give agents long-term memory?", why: "Exactly what Mem does.", fit: 2, points: 120, replies: 80, at: hours(10) },
  { url: "https://x.com/someone/status/555", asked: "Which second-brain tool syncs with Claude Code?", why: "They want what you built.", fit: 3, points: 12, replies: 4, at: hours(20) },
  { url: "https://www.reddit.com/r/LocalLLaMA/comments/abc12/agent_memory/", asked: "Agent memory that survives restarts?", why: "A question you answer daily.", fit: 3, points: 40, replies: 30, at: hours(3) },
  { url: "https://news.ycombinator.com/item?id=101#c2", asked: "Duplicate of the first", why: "Same thread", fit: 3 },
  { url: "javascript:alert(1)", asked: "Not a link", why: "x", fit: 3 },
  { url: "https://example.com/x", asked: "", why: "no words", fit: 3 },
  { url: "https://arxiv.org/abs/2412.00001", asked: "A survey of memory for LLM agents", why: "Your field", fit: 1, at: hours(1) },
];

test("places come from the host, never the task's word", () => {
  expect(placeOf("https://news.ycombinator.com/item?id=1")).toBe("hn");
  expect(placeOf("https://twitter.com/a/status/1")).toBe("x");
  expect(placeOf("https://old.reddit.com/r/x/comments/ab/")).toBe("reddit");
  expect(placeOf("https://www.arxiv.org/abs/1")).toBe("arxiv.org");
  expect(pickKey("https://news.ycombinator.com/item?id=101#c2")).toBe(pickKey("https://hn.algolia.com/api/v1/items/101"));
  expect(pickKey("https://twitter.com/a/status/9")).toBe(pickKey("https://x.com/b/status/9?s=20"));
});

test("ranked by fit, then freshness, then heat; one per thread; bad ones dropped; five by default", () => {
  const ps = normalizePicks(raw);
  expect(ps.map((p) => p.url)).toEqual([
    "https://www.reddit.com/r/LocalLLaMA/comments/abc12/agent_memory/", // fit 3, 3h
    "https://x.com/someone/status/555", // fit 3, 20h
    "https://news.ycombinator.com/item?id=101", // fit 2
    "https://arxiv.org/abs/2412.00001", // fit 1, freshest of all but the weakest fit
  ]);
  expect(ps[0]!.place).toBe("reddit");
  // Heat breaks a tie of fit and time.
  const a: Pick = { url: "https://a.dev/1", place: "a.dev", asked: "a", why: "a", fit: 2, points: 1, at: hours(2) };
  const b: Pick = { ...a, url: "https://a.dev/2", points: 50 };
  expect(rankPicks([a, b]).map((p) => p.url)).toEqual(["https://a.dev/2", "https://a.dev/1"]);
  // Five at most, unless another number was asked for (never more than twelve).
  const many = Array.from({ length: 9 }, (_, i) => ({ url: `https://news.ycombinator.com/item?id=${i + 1}`, asked: `q${i}`, why: "w", fit: 2 }));
  expect(normalizePicks(many)).toHaveLength(5);
  expect(normalizePicks(many, { asked: 8 })).toHaveLength(8);
  expect(normalizePicks(many, { asked: 3 })).toHaveLength(3);
});

test("a thread an earlier run picked is dropped (the routine's memory across days)", () => {
  const seen = new Set([pickKey("https://news.ycombinator.com/item?id=101"), pickKey("https://twitter.com/x/status/555")]);
  const ps = normalizePicks(raw, { seen });
  expect(ps.map((p) => p.place)).toEqual(["reddit", "arxiv.org"]);
});

test("the plain form: numbered, each fact its own part, the link on its own line, the draft marked as theirs to post", () => {
  const ps = normalizePicks([{ ...raw[0], draft: "We keep memory outside the agent:\n\nthe same notes reach every session." }]);
  const zh = picksPlain(ps, "zh", NOW);
  expect(zh).toContain("1. Ask HN: how do you give agents long-term memory?（Hacker News，120 分，80 条回复，10 小时前）");
  expect(zh).toContain("   https://news.ycombinator.com/item?id=101");
  expect(zh).toContain("可以这样回（你自己发）：We keep memory outside the agent: the same notes reach every session.");
  const en = picksPlain(ps, "en", NOW);
  expect(en).toContain("(Hacker News, 120 points, 80 replies, 10h ago)");
  expect(en).toContain("Draft you could post:");
  // A client that draws the picks takes their plain form off the words.
  const v = picksView("t1", ps, "en", NOW)!;
  expect(withoutPicksPlain(`Two worth your reply today.\n\n${v.plain}`, v)).toBe("Two worth your reply today.");
  expect(picksView("t1", [], "en", NOW)).toBeUndefined();
});

test("a pick carries nothing that could send it: only a link, words, counts, a time and a draft to copy", () => {
  const ps = normalizePicks([{ ...raw[1], to: "@someone", send: true, goLabel: "Post", decisionId: "d1", draft: "hi" }]);
  expect(Object.keys(ps[0]!).sort()).toEqual(["asked", "at", "draft", "fit", "place", "points", "replies", "url", "why"]);
});
