// D534: the home's @ and / lists and the resolver: plain lookups over what it holds. #295: the
// slash catalogs are keyed by task, agent and computer (a /switch refreshes), an answer that
// couldn't be read is never cached, and an agent with no verified skill form lists its skills as
// references (a chip that carries the skill's name, description and SKILL.md path).
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "bun:test";
import type { TaskCard } from "@ducter/protocol";
import { createMentions, followLinksSafe, mergeSkills, nativeEntries, skillRefEntries } from "../src/mentions.ts";

const card = (taskId: string, title: string, attention: TaskCard["attention"], extra: Partial<TaskCard> = {}): TaskCard =>
  ({ taskId, persona: "default", title, project: "ducter", place: { kind: "repo", device: "local", repoPath: "/r", branch: `b-${taskId}`, baseBranch: "main", worktree: `/r/wt/${taskId}` }, harness: "claude-code", attention, updatedAt: "2026-11-24T10:00:00Z", ...extra }) as TaskCard;

test("a task's / list: Ducter's fixed commands first, its catalog without the hidden, its skills in the agent's form", () => {
  const claude = nativeEntries("claude-code", { commands: [{ name: "compact", description: "Clear history but keep a summary", source: "builtin" }, { name: "config", source: "builtin" }, { name: "__remote-workflow" }, { name: "kill-ai-slop", description: "De-slop" }] });
  expect(claude.map((e) => e.name)).toEqual(["model", "effort", "compact", "kill-ai-slop"]);
  expect(claude.find((e) => e.name === "compact")!.insert).toBe("/compact ");
  const codex = nativeEntries("codex", { skills: [{ name: "imagegen", description: "Images" }] });
  // #295: a verified native skill form is a command the agent runs: under {agent}'s commands.
  expect(codex.map((e) => [e.name, e.group, e.insert])).toEqual([["compact", "native", "/compact "], ["model", "native", "/model "], ["effort", "native", "/effort "], ["imagegen", "native", "$imagegen "]]);
  const pi = nativeEntries("pi", { commands: [{ name: "piprompt", source: "prompt" }], skills: [{ name: "marker" }] });
  expect(pi.map((e) => e.insert)).toContain("/skill:marker ");
});

// #295: an agent with a skills reader but no verified way to run one by name (Antigravity,
// DeepSeek Harness, Cursor) lists its skills as references — a chip, never a pretend command.
test("#295: an agent with no verified skill form lists its skills as references", () => {
  const agy = nativeEntries("antigravity", { skills: [{ name: "kill-ai-slop", description: "De-slop", path: "/home/u/.gemini/config/skills/kill-ai-slop/SKILL.md" }, { name: "_hidden", enabled: false }] });
  expect(agy.map((e) => e.name)).toEqual(["model", "effort", "kill-ai-slop"]);
  const chip = agy.find((e) => e.name === "kill-ai-slop")!;
  expect(chip.group).toBe("skills");
  expect(chip.about).toContain("De-slop");
  expect(chip.ref).toEqual({ kind: "skill", id: "kill-ai-slop", label: "kill-ai-slop" });
  // A value that can't be written as a name never reaches the words.
  expect(nativeEntries("cursor", { skills: [{ name: "with space" }] }).map((e) => e.name)).toEqual(["model", "effort"]);
  // A skill the agent says is not enabled is never offered.
  expect(nativeEntries("antigravity", { skills: [{ name: "x", enabled: false }] }).map((e) => e.name)).toEqual(["model", "effort"]);
});

test("#295: a New task's / list is skills as references only (its words become a brief)", () => {
  const entries = skillRefEntries({ skills: [{ name: "kill-ai-slop", description: "De-slop", source: "user" }, { name: "_x", enabled: false }] });
  expect(entries.map((e) => [e.name, e.ref!.kind])).toEqual([["kill-ai-slop", "skill"]]);
  expect(entries[0]!.insert).toBeUndefined();
  // The fixed /model and /effort and a harness's native commands are never offered there: typing
  // them would reach the agent as plain words inside the brief (D534).
  expect(skillRefEntries(undefined)).toEqual([]);
  const viaNative = nativeEntries("claude-code", { commands: [{ name: "review", source: "builtin" }], skills: [] });
  expect(viaNative.map((e) => e.name)).toEqual(["model", "effort", "review"]);
});

// #295: merged across the harnesses this home really has: one row per canonical name, project >
// user > plugin > builtin wins, a symlinked SKILL.md followed (with a cycle guard), first list on ties.
test("#295: mergeSkills dedupes by canonical name with deterministic precedence", () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? "/tmp", "ducter-merge-"));
  try {
    const real = join(dir, "real-skills", "x");
    mkdirSync(real, { recursive: true });
    writeFileSync(join(real, "SKILL.md"), "skill x");
    symlinkSync(join(dir, "real-skills"), join(dir, "linked-skills"));
    const groups = [
      { harness: "claude-code", entries: [{ name: "kill-ai-slop", source: "user", scope: "user" as const, path: join(dir, "linked-skills", "x", "SKILL.md") }] },
      { harness: "codex", entries: [{ name: "kill-ai-slop", source: "plugin", path: join(dir, "real-skills", "x", "SKILL.md"), scope: "managed" as const }, { name: "imagegen", source: "built-in", scope: "builtin" as const }, { name: "project-one", scope: "user" as const }] },
      { harness: "pi", entries: [{ name: "project-one", scope: "project" as const, description: "the project's" }, { name: "trim" }] },
    ];
    const merged = mergeSkills(groups);
    expect(merged.map((e) => e.name)).toEqual(["kill-ai-slop", "imagegen", "project-one", "trim"]);
    // project beats user: pi's project copy wins over codex's; user beats plugin: the user copy of
    // kill-ai-slop wins, and its symlinked path is followed to the real file (canonical, /var→/private/var).
    expect(merged.find((e) => e.name === "kill-ai-slop")).toMatchObject({ source: "user", path: realpathSync(join(real, "SKILL.md")) });
    expect(merged.find((e) => e.name === "project-one")!.description).toBe("the project's");
    expect(merged.find((e) => e.name === "imagegen")!.scope).toBe("builtin");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("#295: followLinksSafe stops at a cycle and after 32 links", () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? "/tmp", "ducter-links-"));
  try {
    symlinkSync(join(dir, "a"), join(dir, "b"));
    symlinkSync(join(dir, "b"), join(dir, "a"));
    // A cycle keeps the path we were at (never loops forever).
    expect(followLinksSafe(join(dir, "a"))).toBe(join(dir, "a"));
    // A missing path is untouched.
    expect(followLinksSafe("/nonexistent/x")).toBe("/nonexistent/x");
    expect(followLinksSafe(join(dir, "c"))).toBe(join(dir, "c"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the @ list: this partner's tasks on hand first, then Keeps, partners and the PRs its tasks own; files only in a task", async () => {
  const tasks = [card("t1", "Fix the sign-in redirect", "done", { prs: [{ pr: "nowledge-co/mem#10932", url: "https://github.com/nowledge-co/mem/pull/10932", state: "open", at: "" }] }), card("t2", "Bench the WAL", "working"), card("t3", "Other partner's", "working", { persona: "home" })];
  const m = createMentions({
    persona: () => "default",
    tasks: () => tasks,
    task: (id) => tasks.find((t) => t.taskId === id),
    partners: () => [{ id: "default", name: "Ducter", look: {} as never, asks: 0 }, { id: "home", name: "家里", look: {} as never, asks: 0, about: "家里的事" }],
    files: async (_id, q) => ["apps/web/src/composer.tsx", "README.md"].filter((p) => p.includes(q)),
  });
  const all = await m.find("");
  expect(all.filter((i) => i.kind === "task").map((i) => i.id)).toEqual(["t2", "t1"]);
  expect(all.find((i) => i.kind === "partner")!.label).toBe("家里");
  expect(all.find((i) => i.kind === "pr")!.label).toBe("mem#10932");
  expect((await m.find("composer")).some((i) => i.kind === "file")).toBe(false);
  expect((await m.find("composer", "t2")).find((i) => i.kind === "file")).toMatchObject({ id: "apps/web/src/composer.tsx", label: "composer.tsx", sub: "apps/web/src" });
});

test("resolving: a task's title, state, report and code; inside a task also what it changed; a gone one said so", async () => {
  const tasks = [card("t1", "Fix the sign-in redirect", "done", { lastReport: { taskId: "t1", state: "done", summary: "Fixed: next wasn't checked.", questions: [], evidence: [] } })];
  const m = createMentions({ persona: () => "default", tasks: () => tasks, task: (id) => tasks.find((t) => t.taskId === id), changes: async () => [{ path: "src/login.ts", adds: 12, dels: 3 }] });
  const [r] = await m.resolve([{ kind: "task", id: "t1", label: "Fix the sign-in redirect" }]);
  expect(r!.state).toBe("done");
  expect(r!.about).toContain("Fixed: next wasn't checked.");
  expect(r!.about).toContain("branch b-t1 off main");
  expect(r!.about).not.toContain("src/login.ts");
  const [inTask] = await m.resolve([{ kind: "task", id: "t1", label: "x" }], { forTask: "t9" });
  expect(inTask!.about).toContain("src/login.ts +12 -3");
  expect((await m.resolve([{ kind: "task", id: "gone", label: "Gone" }]))[0]!.missing).toBe(true);
});

test("the partner's / list: Ducter's actions, then the person's own skills before the agent's", async () => {
  const m = createMentions({ persona: () => "default", tasks: () => [], task: () => undefined, skills: async () => [{ name: "code-review", source: "built-in" }, { name: "kill-ai-slop", source: "userSettings" }] });
  const { entries } = await m.slash();
  expect(entries.filter((e) => e.group === "ducter").map((e) => e.name)).toEqual(["new", "keep", "remind", "handover", "find"]);
  expect(entries.filter((e) => e.group === "skills").map((e) => e.name)).toEqual(["kill-ai-slop", "code-review"]);
});

// #295: the task's / list is keyed by task, agent and computer, so a /switch to another agent
// (or another computer) is a new read at once; and an answer that couldn't be read — a worker
// away, the place not provisioned — is shown for that / but never kept.
test("#295: the / list is keyed by (task, agent, computer); a partial or failed read is never cached", async () => {
  let cardNow = card("t1", "A", "working", { place: { kind: "repo", device: "worker-1", repoPath: "/r" }, harness: "claude-code" });
  const calls: string[] = [];
  const native = async (_id: string) => {
    calls.push(_id);
    return { harness: "claude-code", commands: [{ name: "review", source: "builtin" }] };
  };
  const m = createMentions({ persona: () => "default", tasks: () => [cardNow], task: (id) => (id === "t1" ? cardNow : undefined), native });
  const a = await m.slash("t1");
  expect(a.entries.map((e) => e.name)).toContain("review");
  expect(a.device).toBe("worker-1");
  await m.slash("t1");
  expect(calls).toHaveLength(1); // the five-minute cache holds the key

  // A /switch to another agent is a new key: read again, while the old entry stays.
  cardNow = card("t1", "A", "working", { place: { kind: "repo", device: "worker-1", repoPath: "/r" }, harness: "codex" });
  await m.slash("t1");
  expect(calls).toHaveLength(2);

  // A worker away (the read rejects): shown nothing but the fixed, never cached — the next /
  // asks again.
  const failing = createMentions({
    persona: () => "default",
    tasks: () => [cardNow],
    task: (id) => (id === "t1" ? cardNow : undefined),
    native: async () => {
      calls.push("f");
      throw new Error("worker is away");
    },
  });
  await failing.slash("t1");
  await failing.slash("t1");
  expect(calls.filter((c) => c === "f")).toHaveLength(2);

  // A partial answer (the place isn't provisioned yet) is never kept either.
  let reads = 0;
  const partial = createMentions({
    persona: () => "default",
    tasks: () => [cardNow],
    task: (id) => (id === "t1" ? cardNow : undefined),
    native: async () => {
      reads++;
      return { harness: "codex", partial: true as const };
    },
  });
  const p = await partial.slash("t1");
  expect(p.entries.filter((e) => e.group === "native").map((e) => e.name)).toEqual(["compact", "model", "effort"]); // the fixed ones still show
  await partial.slash("t1");
  expect(reads).toBe(2);
});

test("#295: a skill ref resolves with its description and SKILL.md path from the task's own catalog", async () => {
  const m = createMentions({
    persona: () => "default",
    tasks: () => [card("t1", "A", "working")],
    task: (id) => (id === "t1" ? card("t1", "A", "working") : undefined),
    native: async () => ({ harness: "antigravity", skills: [{ name: "kill-ai-slop", description: "De-slop", path: "/home/u/.gemini/config/skills/kill-ai-slop/SKILL.md" }] }),
  });
  await m.slash("t1");
  const [r] = await m.resolve([{ kind: "skill", id: "kill-ai-slop", label: "kill-ai-slop" }], { forTask: "t1" });
  expect(r!.about).toContain("De-slop");
  expect(r!.path).toBe("/home/u/.gemini/config/skills/kill-ai-slop/SKILL.md");
});

test("#295: a New task's / list reads the chosen computer's own catalog; a failure is never kept", async () => {
  const seen: (string | undefined)[][] = [];
  const m = createMentions({
    persona: () => "default",
    tasks: () => [],
    task: () => undefined,
    nativeOn: async (h, kind, device, cwd) => {
      seen.push([h, kind, device, cwd]);
      return [{ name: "kill-ai-slop", description: "De-slop", path: `/work/${cwd}/.claude/skills/kill-ai-slop/SKILL.md` }];
    },
  });
  const r = await m.slashFor({ harness: "antigravity", device: "worker-1", cwd: "/work/repo" });
  expect(seen[0]).toEqual(["antigravity", "skills", "worker-1", "/work/repo"]);
  expect(r.device).toBe("worker-1");
  expect(r.entries[0]!.ref).toMatchObject({ kind: "skill", id: "kill-ai-slop", label: "kill-ai-slop" });
  // A different Who (agent) or Where (computer or folder) is a new key: read again.
  await m.slashFor({ harness: "codex", device: "worker-1", cwd: "/work/repo" });
  expect(seen).toHaveLength(2);
  // A worker that can't answer: nothing kept, the next / asks again.
  let tries = 0;
  const fails = createMentions({
    persona: () => "default",
    tasks: () => [],
    task: () => undefined,
    nativeOn: async () => {
      tries++;
      throw new Error("offline");
    },
  });
  const f = await fails.slashFor({ harness: "antigravity", device: "worker-1", cwd: "/w" });
  expect(f.entries).toEqual([]);
  await fails.slashFor({ harness: "antigravity", device: "worker-1", cwd: "/w" });
  expect(tries).toBe(2);
});

// D-PENDING (#295's remainder): an ACP plugin agent's / list is what it announced itself in this
// session (available_commands_update): no registry facts, so no fixed ones, and read live each time.
test("an ACP plugin agent's own announced commands reach /, live and never cached; none announced lists none", async () => {
  const kestrel = card("t9", "Fix the login", "working", { place: { kind: "repo", repoPath: "/r" }, harness: "kestrel-acp" });
  let announced: { name: string; description?: string; source?: string }[] | undefined = [{ name: "review", description: "Review the changes", source: "acp" }];
  let reads = 0;
  const m = createMentions({
    persona: () => "default",
    tasks: () => [kestrel],
    task: (id) => (id === "t9" ? kestrel : undefined),
    native: async () => {
      reads++;
      return announced ? { harness: "kestrel-acp", commands: announced, live: true as const } : { harness: "kestrel-acp", partial: true as const };
    },
  });
  const a = await m.slash("t9");
  expect(a.entries.filter((e) => e.group === "native")).toEqual([{ name: "review", group: "native", insert: "/review ", about: "Review the changes", source: "acp" }]);
  announced = [{ name: "plan", source: "acp" }];
  const b = await m.slash("t9");
  expect(b.entries.filter((e) => e.group === "native").map((e) => e.name)).toEqual(["plan"]);
  expect(reads).toBe(2);
  announced = undefined;
  expect((await m.slash("t9")).entries.filter((e) => e.group === "native")).toEqual([]);
  // Without the live mark (a harness Ducter has no facts for), nothing is offered at all.
  expect(nativeEntries("kestrel-acp", { commands: [{ name: "review" }] })).toEqual([]);
});
