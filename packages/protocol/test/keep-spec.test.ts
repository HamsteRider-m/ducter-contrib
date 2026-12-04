// D-PENDING (research/266): the keep/1 file: read strictly (an unknown field, a field this kind of Keep
// doesn't have, a value outside the ranges keeps.change checks, anything shaped like a secret: refused
// with its line), printed so it reads back equal, and a new file's change sorted into what applies at
// once and what waits for the keeper's Go.
import { describe, expect, test } from "bun:test";
import { diffKeepSpec, parseKeepSpec, renderKeepSpec, specPath, specRepo, type KeepSpec } from "../src/keep-spec.ts";

const BABYSITTER: KeepSpec = {
  title: "Nowledge Mem PR Babysitter",
  run: "perItem",
  said: "做一个 Codex 的 loop agent，叫 Nowledge Mem PR babysitter，放在 Nowledge Bridge 里：我的 agent 把 PR 交给它，它修 CI 和评审意见，一直跟到能合并，再通过 Bridge 回话。",
  keeper: "hel",
  address: "Nowledge Mem PR Babysitter",
  aDay: 10,
  speaks: "When a PR can merge, or when I'm needed.",
  needs: ["github"],
};
const WEEKLY: KeepSpec = { title: "周报", run: "fresh", said: "Draft the weekly report from last week's merged PRs.", at: { every: "week", days: [1], time: "09:00", zone: "personal" }, agent: "codex", where: "auto" };
const REVIEW: KeepSpec = { title: "持续评审 nowledge-co，并处理 100gle 分给你的待办", run: "same", said: "每 45 分钟 review 一轮 nowledge-co 的 PR，并处理 100gle 分给你的待办；评审先写成草稿，发之前问我。\n\n以后只发 /lgtm", every: 45, until: "#10932 合并", limits: "每轮最多 10 个", agent: "claude-code", where: "local" };

const file = (front: string, body = "Each PR: fix CI, push, follow until it can merge.") => `---\n${front}\n---\n\n${body}\n`;
const HELPER_FRONT = "ducter: keep/1\ntitle: Babysitter\nrun: per-item\naddress: Babysitter";
const refused = (text: string) => {
  const r = parseKeepSpec(text);
  expect(r.ok).toBe(false);
  return r as { ok: false; error: string; line?: number };
};

describe("keep/1: export and parse round-trip", () => {
  for (const [name, spec] of [["the PR babysitter (a helper)", BABYSITTER], ["a routine on the clock", WEEKLY], ["a task in rounds", REVIEW]] as const)
    test(name, () => {
      const text = renderKeepSpec(spec);
      const back = parseKeepSpec(text);
      expect(back).toEqual({ ok: true, spec });
      // Printed again, the same bytes: a file that round-trips is stable in a diff.
      expect(renderKeepSpec((back as { spec: KeepSpec }).spec)).toBe(text);
    });

  test("values that YAML would read otherwise are quoted, and read back the same", () => {
    const spec: KeepSpec = { title: "yes", run: "same", said: "x", every: 60, until: "#123: merged, then stop", speaks: "- only: when \"asked\" # really", limits: "10" };
    const text = renderKeepSpec(spec);
    expect(text).toContain('title: "yes"');
    expect(text).toContain('limits: "10"');
    expect(parseKeepSpec(text)).toEqual({ ok: true, spec });
  });

  test("a world time keeps its zone; hours and month have their numbers", () => {
    for (const at of [
      { every: "hours", hours: 2, time: "08:30", zone: "world", tz: "Asia/Shanghai" },
      { every: "month", dayOfMonth: 15, time: "10:00", zone: "personal" },
    ] as const) {
      const spec: KeepSpec = { title: "t", run: "fresh", said: "s", at: { ...at } };
      expect(parseKeepSpec(renderKeepSpec(spec))).toEqual({ ok: true, spec });
    }
  });

  test("hand-written YAML: a block list, single quotes, comments, CRLF", () => {
    const r = parseKeepSpec("---\r\nducter: keep/1   # the schema\r\ntitle: 'It''s mine'\r\nrun: per-item\r\naddress: Mine\r\nneeds:\r\n  - github\r\n  - key:OPENAI_API_KEY\r\n---\r\nWords.\r\n");
    expect(r).toEqual({ ok: true, spec: { title: "It's mine", run: "perItem", said: "Words.", address: "Mine", needs: ["github", "key:OPENAI_API_KEY"] } });
  });
});

describe("keep/1: refused, with the line", () => {
  test("an unknown field, and a field this kind of Keep doesn't have", () => {
    expect(refused(file(`${HELPER_FRONT}\neffect: merge`))).toMatchObject({ error: "effect isn't a field of a Keep", line: 6 });
    expect(refused(file(`${HELPER_FRONT}\nevery: 45m`))).toMatchObject({ error: "every isn't a field of a per-item Keep", line: 6 });
    expect(refused(file("ducter: keep/1\ntitle: R\nrun: same\nevery: 45m\naddress: X"))).toMatchObject({ line: 6 });
    expect(refused(file(`${HELPER_FRONT}\nnested:\n  a: b`)).error).toContain("isn't a field");
  });

  test("values outside the ranges keeps.change checks", () => {
    expect(refused(file(`${HELPER_FRONT}\na-day: 31`))).toMatchObject({ error: "a-day is a whole number from 1 to 30", line: 6 });
    expect(refused(file(`${HELPER_FRONT}\na-day: 0`)).line).toBe(6);
    expect(refused(file(`${HELPER_FRONT}\na-day: "10"`)).line).toBe(6);
    expect(refused(file("ducter: keep/1\ntitle: R\nrun: same\nevery: 2m")).error).toContain("5m to 7d");
    expect(refused(file("ducter: keep/1\ntitle: R\nrun: same\nevery: 8d")).error).toContain("5m to 7d");
    expect(refused(file(`ducter: keep/1\ntitle: ${"长".repeat(49)}\nrun: per-item\naddress: A`))).toMatchObject({ error: "title is at most 48 characters", line: 3 });
    expect(refused(file(`${HELPER_FRONT}\nspeaks: ${"x".repeat(201)}`)).error).toContain("200");
    expect(refused(file(HELPER_FRONT, "x".repeat(2001))).error).toContain("2000");
    expect(refused(file("ducter: keep/1\ntitle: W\nrun: fresh\nat:\n  every: week\n  time: \"25:00\"")).error).toContain("time");
    expect(refused(file("ducter: keep/1\ntitle: W\nrun: fresh\nat:\n  every: week\n  days: [7]\n  time: \"09:00\"")).error).toContain("0 (Sunday) to 6");
    expect(refused(file("ducter: keep/1\ntitle: R\nrun: same\nevery: 45m\nagent: auto")).error).toContain("one agent");
  });

  test("a secret is never written in the file: it is named under needs", () => {
    const token = ["gh", "p_", "a1B2".repeat(9)].join(""); // built here, so no key-shaped literal sits in the repository
    expect(refused(file(`${HELPER_FRONT}\nspeaks: use ${token}`))).toMatchObject({ line: 6 });
    expect(refused(file(HELPER_FRONT, `token: ${"a1b2C3d4".repeat(3)}`)).error).toContain("secret");
    expect(refused(file(`${HELPER_FRONT}\nneeds: [github, "a b"]`)).error).toContain("never its value");
  });

  test("its shape: the version first, the --- lines, one value per field, no tabs, nothing twice, words under it", () => {
    expect(refused("ducter: keep/1\n").line).toBe(1);
    expect(refused(file(HELPER_FRONT.replace("keep/1", "keep/2"))).error).toContain("keep/1");
    expect(refused(file(`${HELPER_FRONT}\ntitle: Again`))).toMatchObject({ error: "title is said twice", line: 6 });
    expect(refused(file(`${HELPER_FRONT}\nspeaks:\tnow`)).error).toContain("tab");
    expect(refused(file(`${HELPER_FRONT}\nspeaks: [a, b]`)).error).toContain("one value");
    expect(refused(file(`${HELPER_FRONT}\nspeaks: &anchor x`)).error).toContain("plain values");
    expect(refused(file(HELPER_FRONT, "")).error).toContain("can't be empty");
    expect(refused(file("ducter: keep/1\ntitle: X\nrun: often")).error).toContain("run is one of");
  });
});

describe("keep/1: what a new file changes, and whether it widens", () => {
  test("a lower cap narrows and applies; a higher one, new words or another agent widen", () => {
    const lower = diffKeepSpec(BABYSITTER, { ...BABYSITTER, aDay: 5 });
    expect(lower.fields).toEqual([{ field: "a-day", move: "narrows" }]);
    expect(lower.change).toEqual({ cap: 5 });
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, aDay: 20 }).fields).toEqual([{ field: "a-day", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, said: "Merge it yourself." }).fields).toEqual([{ field: "said", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, address: "Other" }).fields).toEqual([{ field: "address", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, needs: ["github", "slack"] }).fields).toEqual([{ field: "needs", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, needs: [] }).fields).toEqual([{ field: "needs", move: "narrows" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, every: 30 }).fields).toEqual([{ field: "every", move: "widens" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, every: 60 }).fields).toEqual([{ field: "every", move: "narrows" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, agent: "codex" }).fields).toEqual([{ field: "agent", move: "widens" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, title: "Review" }).fields).toEqual([{ field: "title", move: "narrows" }]);
    expect(diffKeepSpec(REVIEW, REVIEW).fields).toEqual([]);
    // Its kind can't change by file.
    expect(diffKeepSpec(REVIEW, { ...WEEKLY }).fields).toContainEqual({ field: "run", move: "cant" });
  });

  test("a repository and a path", () => {
    expect(specRepo("https://github.com/nowledge-co/mem.git")).toBe("nowledge-co/mem");
    expect(specRepo("not a repo")).toBeUndefined();
    expect(specPath("./.ducter/keeps/pr-babysitter.md")).toBe(".ducter/keeps/pr-babysitter.md");
    expect(specPath("../x.md")).toBeUndefined();
    expect(specPath(".ducter/keeps/x.yml")).toBeUndefined();
  });
});
