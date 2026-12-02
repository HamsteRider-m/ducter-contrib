// D-PENDING: a / never waits on a cold read. The home answers at once with what it knows (the last
// catalog read, kept across restarts; another task's of the same agent; the agent's own skill group
// from the home's list; what the live session announced itself) and says pending while the agent's
// own catalog is read; the full answer follows once. The reads here are fakes that take as long as
// the test says (a real one took 9-20 s alone and over 20 s beside others).
import { expect, test } from "bun:test";
import type { TaskCard } from "@ducter/protocol";
import type { NativeEntry } from "@ducter/protocol/src/internal.ts";
import { createMentions, type SlashAnswer } from "../src/mentions.ts";

const card = (taskId: string, extra: Partial<TaskCard> = {}): TaskCard =>
  ({ taskId, persona: "default", title: `Task ${taskId}`, project: "ducter", place: { kind: "repo", device: "local", repoPath: "/r", branch: `b-${taskId}`, baseBranch: "main", worktree: `/r/wt/${taskId}` }, harness: "claude-code", attention: "working", updatedAt: "2026-12-02T10:00:00Z", ...extra }) as TaskCard;

/** A read that answers only when the test says (a 30 s cold start, without waiting 30 s). */
function slow<T>() {
  let done!: (v: T) => void;
  const p = new Promise<T>((ok) => (done = ok));
  return { p, done };
}

const CATALOG: NativeEntry[] = [
  { name: "compact", description: "Clear history but keep a summary", source: "builtin" },
  { name: "review", description: "Review a pull request", source: "builtin" },
  { name: "config", source: "builtin" },
  { name: "kill-ai-slop", description: "Find and remove AI slop" },
  { name: "deploy", description: "Ship this repo (project)" },
];

const memStore = () => {
  let data: unknown;
  return { load: () => (data === undefined ? undefined : JSON.parse(JSON.stringify(data))), save: (d: unknown) => void (data = d), peek: () => data };
};

const names = (r: SlashAnswer, group: string) => r.entries.filter((e) => e.group === group).map((e) => e.name);

test("a slow catalog read never blocks the list: the known entries at once, pending, then the full list once", async () => {
  const t1 = card("t1");
  const read = slow<{ harness: string; commands: NativeEntry[] }>();
  let reads = 0;
  const m = createMentions({
    persona: () => "default",
    tasks: () => [t1],
    task: (id) => (id === "t1" ? t1 : undefined),
    native: async () => (reads++, read.p),
    graceMs: 20,
  });
  const later: SlashAnswer[] = [];
  const t0 = Date.now();
  const first = await m.slash("t1", (r) => later.push(r));
  expect(Date.now() - t0).toBeLessThan(500);
  expect(first.pending).toBe(true);
  expect(names(first, "task")).toEqual(["pause", "switch", "fork"]);
  expect(names(first, "native")).toEqual(["model", "effort"]);
  // A second / while the read runs joins it: one process, not two.
  const again = await m.slash("t1", (r) => later.push(r));
  expect(again.pending).toBe(true);
  expect(reads).toBe(1);

  read.done({ harness: "claude-code", commands: CATALOG });
  await Bun.sleep(5);
  expect(later).toHaveLength(2);
  expect(later[0]!.pending).toBeUndefined();
  expect(names(later[0]!, "native")).toEqual(["model", "effort", "compact", "review", "kill-ai-slop", "deploy"]); // /config is a terminal picker: never offered
  // Now it is kept: the next / is complete at once and reads nothing.
  const next = await m.slash("t1");
  expect(next.pending).toBeUndefined();
  expect(names(next, "native")).toContain("kill-ai-slop");
  expect(reads).toBe(1);
});

test("the catalogs survive a restart: an old one shows at once and is read again behind it", async () => {
  const t1 = card("t1");
  const store = memStore();
  const a = createMentions({ persona: () => "default", tasks: () => [t1], task: () => t1, native: async () => ({ harness: "claude-code", commands: CATALOG }), store, graceMs: 20 });
  await a.slash("t1");
  expect(JSON.stringify(store.peek())).toContain("kill-ai-slop");

  // A restart: a new home, the same store, a read that takes its time.
  const read = slow<{ harness: string; commands: NativeEntry[] }>();
  let reads = 0;
  const b = createMentions({ persona: () => "default", tasks: () => [t1], task: () => t1, native: async () => (reads++, read.p), store, graceMs: 20 });
  const fresh = await b.slash("t1");
  expect(fresh.pending).toBeUndefined(); // read less than five minutes ago: kept as it is
  expect(names(fresh, "native")).toContain("kill-ai-slop");
  expect(reads).toBe(0);

  // The same store an hour later: shown at once all the same, and read again behind it.
  const old = store.peek() as { tasks: Record<string, { at: number }> };
  for (const k of Object.keys(old.tasks)) old.tasks[k]!.at -= 60 * 60_000;
  const c = createMentions({ persona: () => "default", tasks: () => [t1], task: () => t1, native: async () => (reads++, read.p), store, graceMs: 20 });
  const later: SlashAnswer[] = [];
  const stale = await c.slash("t1", (r) => later.push(r));
  expect(stale.pending).toBe(true);
  expect(names(stale, "native")).toContain("kill-ai-slop");
  expect(reads).toBe(1);
  read.done({ harness: "claude-code", commands: [...CATALOG, { name: "new-skill", description: "Added since" }] });
  await Bun.sleep(5);
  expect(names(later[0]!, "native")).toContain("new-skill");
});

test("the live session's announced commands are listed at once, with the catalog's descriptions, without a read", async () => {
  const t1 = card("t1");
  let announced: NativeEntry[] | undefined = [{ name: "compact" }, { name: "kill-ai-slop" }];
  const read = slow<{ harness: string; commands: NativeEntry[] }>();
  let reads = 0;
  const m = createMentions({
    persona: () => "default",
    tasks: () => [t1],
    task: () => t1,
    native: async () => (reads++, read.p),
    announced: () => (announced ? { harness: "claude-code", commands: announced } : undefined),
    graceMs: 20,
  });
  // Nothing read yet: the session's own names, at once.
  const first = await m.slash("t1");
  expect(names(first, "native")).toEqual(["model", "effort", "compact", "kill-ai-slop"]);
  read.done({ harness: "claude-code", commands: CATALOG });
  await Bun.sleep(5);
  // A skill added since the catalog was read: the session announced it, so it is offered, and the
  // rest carry the catalog's descriptions. The fresh catalog is not read again.
  announced = [{ name: "compact" }, { name: "kill-ai-slop" }, { name: "just-added" }];
  const next = await m.slash("t1");
  expect(next.pending).toBeUndefined();
  expect(names(next, "native")).toEqual(["model", "effort", "compact", "kill-ai-slop", "just-added", "review", "deploy"]);
  expect(next.entries.find((e) => e.name === "kill-ai-slop")!.about).toBe("Find and remove AI slop");
  expect(reads).toBe(1);
});

test("a task's first / starts from what the home knows: another task's catalog, else the agent's own skills; never another folder's own", async () => {
  const t1 = card("t1");
  const t2 = card("t2");
  const cards = [t1, t2];
  const never = new Promise<undefined>(() => {});
  let first = true;
  const m = createMentions({
    persona: () => "default",
    tasks: () => cards,
    task: (id) => cards.find((c) => c.taskId === id),
    native: async () => {
      if (first) return (first = false), { harness: "claude-code", commands: CATALOG };
      return never;
    },
    graceMs: 20,
  });
  await m.slash("t1");
  const r = await m.slash("t2");
  expect(r.pending).toBe(true);
  // t1's commands and the person's skills, but not t1's folder's own /deploy.
  expect(names(r, "native")).toEqual(["model", "effort", "compact", "review", "kill-ai-slop"]);

  // A home that has never read any task's catalog: Claude Code's own group of the person's skills
  // (as commands, its form), the project's left out.
  const fresh = createMentions({
    persona: () => "default",
    tasks: () => [t1],
    task: () => t1,
    native: async () => never,
    skillGroups: async () => [
      { harness: "claude-code", entries: [{ name: "kill-ai-slop", description: "Find and remove AI slop", scope: "user" }, { name: "repo-only", scope: "project" }] },
      { harness: "codex", entries: [{ name: "imagegen", description: "Images" }] },
    ],
    graceMs: 20,
  });
  await fresh.slash(); // the partner's / reads the home's list
  const seeded = await fresh.slash("t1");
  expect(seeded.pending).toBe(true);
  expect(names(seeded, "native")).toEqual(["model", "effort", "kill-ai-slop"]); // never Codex's imagegen, never repo-only
});

test("the partner's / and a New task's / answer at once too, and fill in once", async () => {
  const home = slow<{ harness: string; entries: NativeEntry[] }[]>();
  const on = slow<NativeEntry[]>();
  const m = createMentions({ persona: () => "default", tasks: () => [], task: () => undefined, skillGroups: async () => home.p, nativeOn: async () => on.p, graceMs: 20 });
  const later: SlashAnswer[] = [];
  const p = await m.slash(undefined, (r) => later.push(r));
  expect(p.pending).toBe(true);
  expect(names(p, "ducter")).toEqual(["new", "keep", "remind", "handover", "find"]);
  const n = await m.slashFor({ harness: "antigravity", cwd: "/w/repo" }, (r) => later.push(r));
  expect(n.pending).toBe(true);
  expect(n.entries).toEqual([]);
  home.done([{ harness: "claude-code", entries: [{ name: "kill-ai-slop", description: "De-slop" }] }]);
  on.done([{ name: "kill-ai-slop", description: "De-slop", path: "/w/.gemini/skills/kill-ai-slop/SKILL.md" }]);
  await Bun.sleep(5);
  expect(later.map((r) => [r.pending, r.entries.filter((e) => e.group === "skills").map((e) => e.name)])).toEqual([
    [undefined, ["kill-ai-slop"]],
    [undefined, ["kill-ai-slop"]],
  ]);
});
