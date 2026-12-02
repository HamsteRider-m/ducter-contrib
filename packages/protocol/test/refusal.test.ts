// D777 (issue #365): a refused task's line in the person's language, from core's facts.
import { expect, test } from "bun:test";
import { refusalLine as line0, refusalTitled as titled0 } from "../src/refusal.ts";

// Where the switch is stays on one line (word joiners, no-break spaces); compared as read.
const plain = (s: string) => s.replace(/\u2060/g, "").replace(/\u00a0/g, " ");
const refusalLine = (...a: Parameters<typeof line0>) => plain(line0(...a));
const refusalTitled = (...a: Parameters<typeof titled0>) => plain(titled0(...a));

const issue = { web: true as const, why: [{ agent: "Antigravity", block: "no_web" as const }], off: ["pi", "DeepSeek Harness"] };

test("the reporter's case: Antigravity can't do web pages, two switches bring them back", () => {
  expect(refusalLine("zh", issue)).toBe("现在没有 AI agent 能接这件事：Antigravity 在 Ducter 里不做网页上的事。pi 和 DeepSeek Harness 可以做网页上的事，在 设置 › 伙伴 里把「用它做事」打开就行。");
  expect(refusalLine("en", issue)).toBe("No AI agent can take this task right now (Antigravity: it doesn't work on web pages in Ducter). pi and DeepSeek Harness can work on web pages: turn Use it for tasks back on for pi or DeepSeek Harness in Settings › Partner.");
  expect(refusalTitled("zh", "读一下这篇发布说明", issue)).toBe("现在没有 AI agent 能接「读一下这篇发布说明」：Antigravity 在 Ducter 里不做网页上的事。pi 和 DeepSeek Harness 可以做网页上的事，在 设置 › 伙伴 里把「用它做事」打开就行。");
  expect(refusalTitled("en", "Read the page", issue)).toStartWith("Read the page: No AI agent can take this task right now (");
  // Another language the table lacks: English.
  expect(refusalLine("fr", issue)).toBe(refusalLine("en", issue));
});

test("the switches alone, a named computer, nobody signed in, several computers", () => {
  const alone = { web: true as const, why: [], off: ["pi"] };
  expect(refusalLine("zh", alone)).toBe("现在没有 AI agent 能接这件事：pi 可以做网页上的事，但「用它做事」关着；在 设置 › 伙伴 里打开就行。");
  expect(refusalLine("en", alone)).toBe("No AI agent can take this task right now: Use it for tasks is off for pi, which can work on web pages; turn it back on in Settings › Partner.");
  expect(refusalLine("zh", { pin: "Lab box", why: [], off: ["Codex"] })).toBe("Lab box 接不了这件事：Codex 能接，但「用它做事」关着；在 设置 › 伙伴 里打开就行。");
  expect(refusalLine("zh", { pin: "Lab box", empty: "signed_in", why: [], off: [] })).toBe("Lab box 上还没有登录的 AI agent。");
  expect(refusalLine("zh", { empty: "installed", why: [], off: [] })).toBe("现在没有 AI agent 能接这件事：还没装 AI agent。");
  expect(refusalLine("en", { empty: "signed_in", why: [], off: [] })).toBe("No AI agent can take this task right now: no AI agent is signed in yet.");
  const multi = { why: [{ agent: "Codex", block: "signed_out" as const, devices: ["Workstation"] }, { agent: "Antigravity", block: "no_web" as const }], off: [], web: true as const };
  expect(refusalLine("zh", multi)).toBe("现在没有 AI agent 能接这件事：Codex（Workstation）还没登录；Antigravity 在 Ducter 里不做网页上的事。");
  expect(refusalLine("en", multi)).toBe("No AI agent can take this task right now (Codex on Workstation: it isn't signed in; Antigravity: it doesn't work on web pages in Ducter).");
  // Never a dot join.
  for (const l of ["zh", "en"] as const) expect(refusalLine(l, multi)).not.toContain(" · ");
});

test("the place to go never breaks across lines", () => {
  const l = line0("zh", issue);
  expect(l).toContain("设\u2060置\u00a0›\u00a0伙\u2060伴");
  expect(line0("en", issue)).toContain("Settings\u00a0›\u00a0Partner");
});

test("no_draw names every image-capable harness in both languages", () => {
  const draw = { why: [{ agent: "Claude Code", block: "no_draw" as const }], off: [] };
  expect(refusalLine("zh", draw)).toBe("现在没有 AI agent 能接这件事：Claude Code 不会画图（只有 Codex 和 Antigravity 会）。");
  expect(refusalLine("en", draw)).toBe("No AI agent can take this task right now (Claude Code: it can't make pictures (only Codex and Antigravity can)).");
});

test("#390: the agents a refusal names for drawing are exactly the registry's, in registry order", async () => {
  const { HARNESSES, HARNESS_IDS } = await import("../src/harnesses.ts");
  const draws = HARNESS_IDS.filter((id) => HARNESSES[id].draws);
  expect(draws).toEqual(["codex", "antigravity"]);
  // Every agent that draws is one a task can run on.
  for (const id of draws) expect(HARNESSES[id].task).toBe(true);
  const draw = { why: [{ agent: "pi", block: "no_draw" as const }], off: [] };
  for (const l of ["zh", "en"] as const) for (const id of draws) expect(refusalLine(l, draw)).toContain(HARNESSES[id].name);
  // Antigravity draws but stays picked, not chosen: Codex goes first when both are there.
  expect(HARNESSES.antigravity.pickOnly).toBe(true);
  expect(HARNESSES.codex.pickOnly).toBeUndefined();
});
