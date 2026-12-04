// D829 (research/266): a Keep declared in a file in a repository, on a home with hel's older
// records (the PR babysitter helper, the review loop, the weekly routine) and a fake `gh` in place of
// GitHub. Export prints a file that reads back as the same Keep; adopt binds it after one Go; then the
// file is read one way: the same blob does nothing, a narrowing applies with a line naming the
// commit, a widening asks the keeper's Go (D61: nothing else applies it), a broken file keeps the
// last good one running with one ask, a deleted file stops the Keep. A talked rule change on a bound
// Keep is answered with where the rule lives and never applied.
import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import type { Bodies, KeepBody, TaskCard } from "@ducter/protocol";
import { parseKeepSpec, renderKeepSpec } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { startCore } from "../src/core.ts";
import { ghSpecReader } from "../src/keep-specs.ts";
import { tempDir } from "./helpers.ts";
import { seedOld } from "./fixtures/keeps-old.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const REPO = "nowledge-co/mem";
const PATH = ".ducter/keeps/pr-babysitter.md";

/** A fake GitHub behind a fake `gh api`: files on the default branch, each with the commit that last touched it. */
export function fakeGitHub() {
  const files = new Map<string, { text: string; commit: string; author: string }>();
  const gone = new Map<string, { commit: string; author: string }>();
  const calls: string[][] = [];
  let n = 0;
  const blobSha = (text: string) => createHash("sha1").update(`blob ${Buffer.byteLength(text)}\0${text}`).digest("hex");
  const nextCommit = () => createHash("sha1").update(`commit ${++n}`).digest("hex");
  const notFound = { ok: true, exitCode: 1, output: '{"message":"Not Found","status":"404"}' };
  const gh = async (args: string[]) => {
    calls.push(args);
    const [api, url = "", , jq = ""] = args;
    if (api !== "api") return { ok: true, exitCode: 1, output: "unknown command" };
    const repoOnly = /^repos\/([^/]+\/[^/]+)$/.exec(url);
    if (repoOnly) return repoOnly[1] === REPO ? { ok: true, exitCode: 0, output: REPO } : notFound;
    const commits = /^repos\/([^/]+\/[^/]+)\/commits\?path=([^&]+)/.exec(url);
    if (commits) {
      const key = `${commits[1]}:${decodeURIComponent(commits[2]!)}`;
      const f = files.get(key) ?? gone.get(key);
      return f ? { ok: true, exitCode: 0, output: JSON.stringify({ sha: f.commit, author: f.author }) } : { ok: true, exitCode: 0, output: "null" };
    }
    const contents = /^repos\/([^/]+\/[^/]+)\/contents\/(.+)$/.exec(url);
    if (!contents) return notFound;
    const f = files.get(`${contents[1]}:${contents[2]!.split("/").map(decodeURIComponent).join("/")}`);
    if (!f) return notFound;
    if (jq === ".sha") return { ok: true, exitCode: 0, output: `${blobSha(f.text)}\n` };
    return { ok: true, exitCode: 0, output: JSON.stringify({ sha: blobSha(f.text), content: Buffer.from(f.text).toString("base64") }) };
  };
  return {
    gh,
    calls,
    blobSha,
    /** A commit on the default branch that writes the file (a merged pull request). */
    write(text: string, author = "wey-gu") {
      const commit = nextCommit();
      files.set(`${REPO}:${PATH}`, { text, commit, author });
      gone.delete(`${REPO}:${PATH}`);
      return commit;
    },
    remove(author = "wey-gu") {
      const commit = nextCommit();
      files.delete(`${REPO}:${PATH}`);
      gone.set(`${REPO}:${PATH}`, { commit, author });
      return commit;
    },
  };
}

function boot(dir: string, github: ReturnType<typeof fakeGitHub>) {
  const core = startCore({ dataDir: dir, port: 0, batchMs: 5, keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(github.gh), specEveryMs: 3_600_000 }, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" } });
  core.setPartner({ onTrigger: () => {} });
  let n = 0;
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      const taskId = `run${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none" }, harness: input.harness ?? "claude-code", brief: input.brief } });
      core.tasks.setState(taskId, "working", "hot");
      return core.tasks.get(taskId)!;
    },
    send: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  return core;
}

const tick = () => new Promise((r) => setTimeout(r, 20));
const babysitter = (core: ReturnType<typeof boot>) => core.keeps!.all().find((k) => k.from.kind === "helper" && k.life === "on") as KeepBody;
const edits = (core: ReturnType<typeof boot>, id: string) => core.log.read({ stream: `keep:${id}`, kinds: ["keep_edit"], limit: 50 }).map((e) => e.body as Bodies["keep_edit"]);
const asks = (core: ReturnType<typeof boot>, id: string) =>
  core.log
    .read({ stream: "channel", kinds: ["decision"], limit: 500 })
    .map((e) => e.body as Bodies["decision"])
    .filter((d) => d.keep?.id === id);
const answer = (core: ReturnType<typeof boot>, decisionId: string, option: "go" | "hold", by: Bodies["decision_resolved"]["by"] = "user") =>
  core.log.append({ stream: "channel", origin: by === "user" ? "user" : "system", kind: "decision_resolved", body: { decisionId, option, by } } as never);

/** The babysitter's file as `ducter keep export` prints it, with one line changed. */
const edited = (text: string, from: RegExp, to: string) => {
  expect(from.test(text)).toBe(true);
  return text.replace(from, to);
};

/** Boot, export the babysitter, commit the file, adopt it: the bound state every reconcile test starts from. */
async function bound() {
  const t = tempDir();
  stops.push(t.cleanup);
  seedOld(t.dir);
  const github = fakeGitHub();
  const core = boot(t.dir, github);
  stops.push(() => core.stop());
  const k = babysitter(core);
  const ex = core.keepSpecs!.exportText(k.keepId);
  if (!ex.ok) throw new Error(ex.error);
  const commit = github.write(ex.text);
  const plan = await core.keepSpecs!.plan(REPO, PATH);
  if (!plan.ok) throw new Error(plan.error);
  const r = await core.keepSpecs!.adopt(REPO, PATH, undefined, plan.plan.sha);
  expect(r.ok).toBe(true);
  return { core, github, k, text: ex.text, commit };
}

describe("export: a Keep as its file, read back equal", () => {
  test("the PR babysitter (a helper), the weekly routine and the review loop", () => {
    const t = tempDir();
    stops.push(t.cleanup);
    seedOld(t.dir);
    const core = boot(t.dir, fakeGitHub());
    stops.push(() => core.stop());
    const keeps = core.keeps!;
    const of = (kind: string, id: string) => keeps.all().find((k) => k.from.kind === kind && (k.from.kind === "loop" ? k.from.taskId : k.from.kind === "routine" ? k.from.routineId : k.from.helperId) === id)!;
    for (const k of [of("helper", "nowledge-mem-pr-babysitter"), of("routine", "rt_weekly"), of("loop", "t_review")]) {
      const ex = core.keepSpecs!.exportText(k.keepId);
      expect(ex.ok).toBe(true);
      if (!ex.ok) continue;
      const spec = keeps.specOf(k.keepId);
      expect(spec.ok).toBe(true);
      expect(parseKeepSpec(ex.text)).toEqual({ ok: true, spec: (spec as { spec: object }).spec as never });
      expect(renderKeepSpec((parseKeepSpec(ex.text) as { spec: never }).spec)).toBe(ex.text);
    }
    const helper = core.keepSpecs!.exportText("Nowledge Mem PR Babysitter");
    expect(helper.ok && helper.text).toContain("run: per-item");
    expect(helper.ok && helper.text).toContain("address: Nowledge Mem PR Babysitter");
    expect(helper.ok && helper.text).toContain("a-day: 10");
    expect(helper.ok && helper.text).toContain("needs: [github]");
    // What each PR it takes is told is in the file too, so a teammate reads the rule that matters.
    expect(helper.ok && helper.text).toContain("Never merge it yourself.");
    const weekly = core.keepSpecs!.exportText("rt_weekly");
    expect(weekly.ok && weekly.text).toContain('  days: [1]\n  time: "09:00"');
    const review = core.keepSpecs!.exportText("t_review");
    expect(review.ok && review.text).toContain("every: 45m");
    expect(core.keepSpecs!.exportText("nothing like it")).toMatchObject({ ok: false });
  });
});

describe("adopt: one Go binds the Keep to its file; nothing is written to the repository", () => {
  test("the plan reads, changes nothing; the Go binds it at the blob it showed", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    seedOld(t.dir);
    const github = fakeGitHub();
    const core = boot(t.dir, github);
    stops.push(() => core.stop());
    const k = babysitter(core);
    const ex = core.keepSpecs!.exportText(k.keepId);
    if (!ex.ok) throw new Error(ex.error);
    const commit = github.write(edited(ex.text, /a-day: 10/, "a-day: 6"));
    const plan = await core.keepSpecs!.plan(REPO, PATH);
    expect(plan).toMatchObject({ ok: true, plan: { keepId: k.keepId, repo: REPO, path: PATH, commit, fields: [{ field: "a-day", move: "narrows" }] } });
    expect(core.keeps!.get(k.keepId)!.spec).toBeUndefined();
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBeUndefined();
    // A Go for a file that changed since it was shown binds nothing.
    expect(await core.keepSpecs!.adopt(REPO, PATH, undefined, "0".repeat(40))).toMatchObject({ ok: false });
    const r = await core.keepSpecs!.adopt(REPO, PATH, undefined, (plan as { plan: { sha: string } }).plan.sha);
    expect(r.ok).toBe(true);
    const kept = core.keeps!.get(k.keepId)!;
    expect(kept.spec).toMatchObject({ repo: REPO, path: PATH, sha: github.blobSha(edited(ex.text, /a-day: 10/, "a-day: 6")), commit });
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(6);
    // Its page: one fact, the file and the commit; no rule changes in place any more.
    expect(core.keeps!.page(k.keepId)).toMatchObject({ editable: [], spec: { repo: REPO, path: PATH, commit: commit.slice(0, 7), url: `https://github.com/${REPO}/blob/${commit}/${PATH}` } });
    expect(edits(core, k.keepId).map((e) => e.file)).toEqual([{ commit: commit.slice(0, 7), bound: { repo: REPO, path: PATH } }, { commit: commit.slice(0, 7) }]);
    // Only reads ever reached GitHub.
    expect(github.calls.every((c) => c[0] === "api" && !c.includes("-X") && !c.includes("--method"))).toBe(true);
    // A file naming no Keep here, or one that doesn't read, binds nothing.
    github.write(ex.text.replaceAll("Nowledge Mem PR Babysitter", "Someone else"));
    expect(await core.keepSpecs!.plan(REPO, PATH)).toMatchObject({ ok: false, error: expect.stringContaining("--keep") });
    github.write(`${ex.text.replace("run: per-item", "run: per-item\nmerge: true")}`);
    expect(await core.keepSpecs!.plan(REPO, PATH)).toMatchObject({ ok: false, error: expect.stringContaining("merge isn't a field") });
  });

  test("a Go with a widening plan binds, applies only the narrowing fields, and files the same one ask", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    seedOld(t.dir);
    const github = fakeGitHub();
    const core = boot(t.dir, github);
    stops.push(() => core.stop());
    const k = babysitter(core);
    const ex = core.keepSpecs!.exportText(k.keepId);
    if (!ex.ok) throw new Error(ex.error);
    const before = k.said;
    const text = edited(edited(ex.text, /a-day: 10/, "a-day: 6"), /\n---\n\n[\s\S]*$/, "\n---\n\nNever merge it yourself.\nMerge each PR yourself once CI is green.\n");
    const commit = github.write(text, "teammate");
    const plan = await core.keepSpecs!.plan(REPO, PATH);
    expect(plan).toMatchObject({ ok: true, plan: { keepId: k.keepId, commit } });
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.plan.fields).toHaveLength(2);
    expect(plan.plan.fields).toEqual(
      expect.arrayContaining([
        { field: "a-day", move: "narrows" },
        { field: "said", move: "widens" },
      ]),
    );
    const r = await core.keepSpecs!.adopt(REPO, PATH, undefined, plan.plan.sha);
    expect(r).toMatchObject({ ok: true, waitsForGo: true });
    const kept = core.keeps!.get(k.keepId)!;
    // The binding is at the shown blob, but only what narrows has applied.
    expect(kept.spec).toMatchObject({ repo: REPO, path: PATH, sha: github.blobSha(text), commit, wait: { sha: github.blobSha(text), commit } });
    expect(kept.spec!.wait!.spec.said).toContain("Merge each PR yourself");
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(6);
    expect(kept.said).toBe(before);
    expect(kept.said).not.toContain("Merge each PR yourself");
    expect(core.keeps!.page(k.keepId)!.spec).toMatchObject({ commit: commit.slice(0, 7), waits: "go" });
    // One ask, the reconcile's own words and "Not now" default, never a countdown.
    expect(asks(core, k.keepId)).toHaveLength(1);
    const [ask] = asks(core, k.keepId);
    expect(ask).toMatchObject({ keep: { id: k.keepId, ask: "file" }, defaultOption: "hold", reversible: false, goLabel: "Apply the file" });
    expect(ask!.question).toContain("teammate");
    expect(ask!.question).toContain(commit.slice(0, 7));
    expect(ask!.question).toContain("its words");
    expect(ask!.defaultAt).toBeUndefined();
    // Looking again finds the same wait, not a second ask.
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("waiting");
    expect(asks(core, k.keepId)).toHaveLength(1);
    // The person's own tap applies the widening the binding waited on.
    answer(core, ask!.decisionId, "go", "user");
    await tick();
    expect(core.keeps!.get(k.keepId)!.said).toContain("Merge each PR yourself once CI is green.");
    expect(core.keeps!.get(k.keepId)!.spec!.wait).toBeUndefined();
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(6);
  });

  test("the adopt ask's default never applies its widening", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    seedOld(t.dir);
    const github = fakeGitHub();
    const core = boot(t.dir, github);
    stops.push(() => core.stop());
    const k = babysitter(core);
    const ex = core.keepSpecs!.exportText(k.keepId);
    if (!ex.ok) throw new Error(ex.error);
    const before = k.said;
    const text = edited(edited(ex.text, /a-day: 10/, "a-day: 6"), /\n---\n\n[\s\S]*$/, "\n---\n\nNever merge it yourself.\nMerge each PR yourself once CI is green.\n");
    github.write(text);
    const plan = await core.keepSpecs!.plan(REPO, PATH);
    if (!plan.ok) throw new Error(plan.error);
    expect(await core.keepSpecs!.adopt(REPO, PATH, undefined, plan.plan.sha)).toMatchObject({ ok: true, waitsForGo: true });
    const [ask] = asks(core, k.keepId);
    expect(ask!.defaultOption).toBe("hold");
    answer(core, ask!.decisionId, "go", "default");
    await tick();
    expect(core.keeps!.get(k.keepId)!.said).toBe(before);
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(6);
    expect(core.keeps!.get(k.keepId)!.spec).toMatchObject({ declined: github.blobSha(text) });
    expect(core.keeps!.get(k.keepId)!.spec!.wait).toBeUndefined();
    expect(asks(core, k.keepId)).toHaveLength(1);
  });
});

describe("reconcile: the file wins, one way", () => {
  test("the same blob does nothing", async () => {
    const { core, k, github } = await bound();
    const before = edits(core, k.keepId).length;
    const calls = github.calls.length;
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("same");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("same");
    expect(edits(core, k.keepId)).toHaveLength(before);
    expect(asks(core, k.keepId)).toHaveLength(0);
    // The cheap look: the blob's sha only.
    expect(github.calls.slice(calls).every((c) => c[3] === ".sha")).toBe(true);
  });

  test("a change that only narrows applies at once, with one line naming the commit", async () => {
    const { core, k, github, text } = await bound();
    const commit = github.write(edited(text, /a-day: 10/, "a-day: 5"));
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("applied");
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(5);
    expect(edits(core, k.keepId).at(-1)).toEqual({ keepId: k.keepId, by: "file", edits: [{ field: "cap", from: "10", to: "5" }], file: { commit: commit.slice(0, 7) } });
    expect(core.keeps!.get(k.keepId)!.spec).toMatchObject({ commit });
    expect(core.keeps!.page(k.keepId)!.rounds.find((r) => r.woke === "edit")).toMatchObject({ edit: { by: "file", file: { commit: commit.slice(0, 7) } } });
    expect(asks(core, k.keepId)).toHaveLength(0);
  });

  test("a change that widens asks the keeper's Go and waits; Not now keeps the last good one", async () => {
    const { core, k, github, text, commit: first } = await bound();
    const commit = github.write(edited(text, /a-day: 10/, "a-day: 20"), "teammate");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBeUndefined(); // still 10, the default
    const [ask] = asks(core, k.keepId);
    expect(ask).toMatchObject({ keep: { id: k.keepId, ask: "file" }, defaultOption: "hold", reversible: false, goLabel: "Apply the file" });
    expect(ask!.question).toContain("teammate");
    expect(ask!.question).toContain(commit.slice(0, 7));
    expect(ask!.question).toContain("how many a day");
    expect(ask!.defaultAt).toBeUndefined(); // never on its own
    expect(core.keeps!.page(k.keepId)!.spec).toMatchObject({ commit: first.slice(0, 7), waits: "go" });
    // Looking again asks nothing more.
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("waiting");
    expect(asks(core, k.keepId)).toHaveLength(1);
    answer(core, ask!.decisionId, "hold");
    await tick();
    expect(core.keeps!.get(k.keepId)!.spec).toMatchObject({ sha: github.blobSha(text), declined: github.blobSha(edited(text, /a-day: 10/, "a-day: 20")) });
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("same");
    expect(asks(core, k.keepId)).toHaveLength(1);
  });

  test("D61: a widening never applies without the person's own Go", async () => {
    const { core, k, github, text } = await bound();
    const wider = edited(text, /\n---\n\n[\s\S]*$/, "\n---\n\nMerge each PR yourself once CI is green.\n");
    github.write(wider);
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    const [ask] = asks(core, k.keepId);
    const said = core.keeps!.get(k.keepId)!.said;
    // A default, the partner's relayed words, or a Keep that ended: none of them is the person's tap.
    for (const by of ["default", "said", "ended"] as const) {
      answer(core, ask!.decisionId, "go", by);
      await tick();
      expect(core.keeps!.get(k.keepId)!.said).toBe(said);
    }
    // Talking can't apply it either: the rule lives in the file.
    const talk = (await core.mcp.call({ role: "partner" }, "keep_change", { id: k.keepId, also: "Merge each PR yourself once CI is green." })) as { ok: boolean };
    expect(talk.ok).toBe(false);
    expect(core.keeps!.get(k.keepId)!.said).toBe(said);
    // A newer widening replaces the ask; the person's own Go applies the file it names.
    const commit = github.write(`${wider}\n`);
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    const second = asks(core, k.keepId).at(-1)!;
    expect(second.decisionId).not.toBe(ask!.decisionId);
    answer(core, second.decisionId, "go", "user");
    await tick();
    expect(core.keeps!.get(k.keepId)!.said).toBe("Merge each PR yourself once CI is green.");
    expect(core.keeps!.get(k.keepId)!.spec).toMatchObject({ commit, sha: github.blobSha(`${wider}\n`) });
    expect(core.keeps!.get(k.keepId)!.spec!.wait).toBeUndefined();
  });

  test("a broken file keeps the last good one running, with one ask", async () => {
    const { core, k, github, text, commit: good } = await bound();
    const bad = github.write(edited(text, /a-day: 10/, "a-day: 99"));
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("broken");
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBeUndefined();
    expect(core.keeps!.get(k.keepId)!.spec).toMatchObject({ commit: good, broken: { commit: bad, line: expect.any(Number), error: "a-day is a whole number from 1 to 30" } });
    const [ask] = asks(core, k.keepId);
    expect(ask).toMatchObject({ keep: { ask: "fileBroken" }, goLabel: "Read it again" });
    expect(ask!.question).toContain(good.slice(0, 7));
    expect(core.keeps!.page(k.keepId)!.spec).toMatchObject({ commit: good.slice(0, 7), waits: "broken" });
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("broken");
    expect(asks(core, k.keepId)).toHaveLength(1);
    // Fixed in a later commit: it applies, and the broken one is gone.
    github.write(edited(text, /a-day: 10/, "a-day: 8"));
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("applied");
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(8);
    expect(core.keeps!.get(k.keepId)!.spec!.broken).toBeUndefined();
  });

  test("a deleted file stops the Keep, with one line naming the commit", async () => {
    const { core, k, github } = await bound();
    const commit = github.remove();
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("stopped");
    expect(core.keeps!.get(k.keepId)!.life).toBe("stopped");
    expect(edits(core, k.keepId).at(-1)).toEqual({ keepId: k.keepId, by: "file", edits: [], file: { commit: commit.slice(0, 7), gone: true } });
    expect(core.keeps!.page(k.keepId)!.rounds.find((r) => r.woke === "edit")).toMatchObject({ edit: { by: "file", file: { gone: true } } });
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("unbound");
  });

  test("a read that fails changes nothing (a lost sign-in is never a deleted file)", async () => {
    const { core, k, github } = await bound();
    const real = github.gh;
    const reader = ghSpecReader(async (args) => (args[1] === `repos/${REPO}` ? { ok: true, exitCode: 1, output: '{"message":"Not Found"}' } : real(args).then((r) => (args[3] === ".sha" ? { ok: true, exitCode: 1, output: '{"message":"Not Found"}' } : r))));
    expect(await reader.blob(REPO, PATH)).toMatchObject({ state: "error" });
    github.remove();
    expect(await ghSpecReader(real).blob(REPO, PATH)).toMatchObject({ state: "gone" });
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
  });
});

describe("talk on a bound Keep", () => {
  test("“from now on” is answered with where the rule lives and an offer to draft the PR; never applied", async () => {
    const { core, k } = await bound();
    const before = core.keeps!.get(k.keepId)!;
    const lines = edits(core, k.keepId).length;
    const r = (await core.mcp.call({ role: "partner" }, "keep_change", { id: k.keepId, also: "以后只发 /lgtm" })) as { ok: boolean; ruleLivesIn?: string; applied?: boolean; tell?: string };
    expect(r).toMatchObject({ ok: false, ruleLivesIn: `${REPO}/${PATH}`, applied: false });
    expect(r.tell).toContain("pull request");
    expect(r.tell).toContain("only after they say yes");
    for (const c of [{ until: "#11230 合并" }, { cap: 3 }, { speaks: "只在能合并时说" }]) expect(((await core.mcp.call({ role: "partner" }, "keep_change", { id: k.keepId, ...c })) as { ok: boolean }).ok).toBe(false);
    expect(core.keeps!.get(k.keepId)!.said).toBe(before.said);
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBeUndefined();
    expect(edits(core, k.keepId)).toHaveLength(lines);
    // The page's own edit takes the same path and is refused the same way.
    expect(await core.keeps!.change(k.keepId, { cap: 3 }, { by: "you" })).toMatchObject({ ok: false, file: { repo: REPO, path: PATH } });
    // Gestures stay instant (D540).
    expect(((await core.mcp.call({ role: "partner" }, "keep_change", { id: k.keepId, action: "pause" })) as { ok: boolean }).ok).toBe(true);
    expect(core.keeps!.get(k.keepId)!.life).toBe("paused");
    expect(((await core.mcp.call({ role: "partner" }, "keep_change", { id: k.keepId, action: "resume" })) as { ok: boolean }).ok).toBe(true);
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    const list = (await core.mcp.call({ role: "partner" }, "keep_list", {})) as { id: string; ruleLivesIn?: string }[];
    expect(list.find((x) => x.id === k.keepId)?.ruleLivesIn).toBe(`${REPO}/${PATH}`);
  });
});
