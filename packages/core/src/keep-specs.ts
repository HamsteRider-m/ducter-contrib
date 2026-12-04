// D829 (research/266): a Keep declared in a file in a repository, read one way. The person adopts
// a file once (`ducter keep adopt`, one Go): binding applies what narrows, and any widening waits
// for the same ask the reconcile files; from then on the home reads the file's blob on the
// default branch at each of the Keep's wakes and every 10 minutes, through its own `gh` sign-in, and
// the file wins:
//
//   - the same blob: nothing;
//   - a change that only narrows what the Keep may do applies at once through `keeps.change(by:
//     "file")`, one line among its rounds naming the commit;
//   - a change that widens it (or changes words its rounds read) waits for the keeper's Go: one ask
//     naming the commit and who made it. Merge rights to a repository never skip a Go (D61);
//   - a file that doesn't read keeps the last good one running, with one ask;
//   - a deleted file stops the Keep, with one line.
//
// Nothing is ever written to the repository; the binding (which blob was applied) is a field on the
// Keep in the Log. Talk can't change a bound Keep's rules (keeps.change refuses, keep_change says the
// rule lives in the file and offers to draft the pull request).
import type { Bodies, KeepAdoptPlan, KeepBody, KeepSpec, KeepSpecBinding, KeepSpecDiff, LangTag } from "@ducter/protocol";
import { KEEP_SPEC_EVERY_MS, KEEP_SPEC_FIELD_WORDS, diffKeepSpec, fill, parseKeepSpec, renderKeepSpec, shortSha, specPath, specRepo, words } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import { realClock, type Clock } from "./clock.ts";
import type { Keeps } from "./keeps.ts";

/** What the home's `gh` reads of a file on a repository's default branch. */
export type SpecBlob = { state: "ok"; sha: string } | { state: "gone"; commit?: string } | { state: "error"; why: string };
export type SpecText = { state: "ok"; sha: string; text: string; commit?: string; author?: string } | { state: "gone"; commit?: string } | { state: "error"; why: string };
export interface SpecReader {
  /** The blob's sha only (the cheap look every 10 minutes). */
  blob(repo: string, path: string): Promise<SpecBlob>;
  /** The file's text, its blob, and the commit that last touched it (and who made it). */
  read(repo: string, path: string): Promise<SpecText>;
}

export type Reconciled = "unbound" | "same" | "waiting" | "applied" | "asked" | "broken" | "stopped" | "unread";

export interface KeepSpecs {
  /** `ducter keep export`: the Keep (its id, its mechanism's id or its title) as its file. */
  exportText(ref: string): { ok: true; id: string; text: string } | { ok: false; error: string };
  /** `ducter keep adopt` without the Go: what binding would do (reads, changes nothing). */
  plan(repo: string, path: string, keep?: string): Promise<{ ok: true; plan: KeepAdoptPlan } | { ok: false; error: string }>;
  /** The Go: bind the Keep to the file at the blob the plan showed, apply what narrows, and file
   *  one widening ask for the rest. */
  adopt(repo: string, path: string, keep: string | undefined, sha: string): Promise<{ ok: true; plan: KeepAdoptPlan; waitsForGo?: true } | { ok: false; error: string }>;
  /** One look at one bound Keep's file. */
  reconcile(id: string): Promise<Reconciled>;
  /** Every bound Keep (the 10-minute look). */
  sweep(): Promise<void>;
  /** A wake of this Keep: its file is looked at (at most once a minute). */
  wake(id: string): void;
  stop(): void;
}

const W = {
  zh: {
    widen: "「{title}」的文件在 {commit} 改了，有的地方会让它做得更多：{fields}。照文件改吗？",
    widenBy: "{author} 在 {commit} 改了「{title}」的文件，有的地方会让它做得更多：{fields}。照文件改吗？",
    widenGo: "照文件改",
    widenHold: "先不改",
    broken: "「{title}」的文件在 {commit} 读不了（第 {line} 行有错），还在按 {applied} 的做。",
    brokenNoLine: "「{title}」的文件在 {commit} 读不了，还在按 {applied} 的做。",
    brokenGo: "再读一次",
    brokenHold: "先这样",
    sep: "、",
    field: KEEP_SPEC_FIELD_WORDS.zh,
  },
  en: {
    widen: "The file of “{title}” changed at {commit}, and some of it lets it do more: {fields}. Apply the file?",
    widenBy: "{author} changed the file of “{title}” at {commit}, and some of it lets it do more: {fields}. Apply the file?",
    widenGo: "Apply the file",
    widenHold: "Not now",
    broken: "The file of “{title}” at {commit} doesn't read (line {line}: {error}); it keeps running on {applied}.",
    brokenNoLine: "The file of “{title}” at {commit} doesn't read ({error}); it keeps running on {applied}.",
    brokenGo: "Read it again",
    brokenHold: "Leave it",
    sep: ", ",
    field: KEEP_SPEC_FIELD_WORDS.en,
  },
};

const WAKE_MIN_MS = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
const ended = (k: KeepBody) => k.life === "done" || k.life === "stopped";

export function createKeepSpecs(o: { keeps: Keeps; log: LogStore; read: SpecReader; lang?: () => LangTag; clock?: Clock; onChange?: () => void; everyMs?: number }): KeepSpecs {
  const { keeps, log } = o;
  const clock = o.clock ?? realClock;
  const lang = () => o.lang?.() ?? "en";
  const newDecisionId = () => `d_${crypto.randomUUID().replaceAll("-", "").slice(0, 10)}`;
  const busy = new Set<string>();
  const lastWake = new Map<string, number>();
  let stopped = false;

  /** A Keep by its id, its mechanism's id, or its title or address (the one that is not ended first). */
  function find(ref: string): KeepBody | undefined {
    const r = ref.trim();
    const all = keeps.all();
    const fromId = (k: KeepBody) => (k.from.kind === "loop" ? k.from.taskId : k.from.kind === "routine" ? k.from.routineId : k.from.helperId);
    const byName = all.filter((k) => k.title.toLowerCase() === r.toLowerCase()).sort((a, b) => Number(ended(a)) - Number(ended(b)));
    return keeps.get(r) ?? all.find((k) => fromId(k) === r) ?? byName[0];
  }

  function exportText(ref: string): { ok: true; id: string; text: string } | { ok: false; error: string } {
    const k = find(ref);
    if (!k) return { ok: false, error: `Nothing called “${ref}” is looked after on this home.` };
    const s = keeps.specOf(k.keepId);
    if (!s.ok) return s;
    const text = renderKeepSpec(s.spec);
    // The promise of export: what it prints reads back as the same Keep.
    const back = parseKeepSpec(text);
    if (!back.ok) return { ok: false, error: `It can't be written as a file yet: ${back.error}` };
    return { ok: true, id: k.keepId, text };
  }

  /** The Keep a file is about: named, or the one whose title or address the file names. */
  function matchKeep(spec: KeepSpec, keep?: string): KeepBody | { error: string } {
    if (keep) {
      const k = find(keep);
      return k && !ended(k) ? k : { error: `No Keep on this home is called “${keep}” (or it has ended).` };
    }
    const names = [spec.title, spec.address].filter((x): x is string => !!x).map((x) => x.toLowerCase());
    const hits = keeps.all().filter((k) => !ended(k) && k.run === spec.run && names.includes(k.title.toLowerCase()));
    if (hits.length === 1) return hits[0]!;
    return { error: hits.length ? "More than one Keep has that name: say which with --keep <id>." : `No Keep on this home is called “${spec.title}”: say which with --keep <id>.` };
  }

  async function planOf(repo0: string, path0: string, keep?: string): Promise<{ ok: true; plan: KeepAdoptPlan; spec: KeepSpec; k: KeepBody; commit?: string; author?: string } | { ok: false; error: string }> {
    const repo = specRepo(repo0);
    const path = specPath(path0);
    if (!repo) return { ok: false, error: "The repository is owner/repo (or its GitHub address)." };
    if (!path) return { ok: false, error: "The path is a Markdown file in the repository, like .ducter/keeps/pr-babysitter.md." };
    const f = await o.read.read(repo, path);
    if (f.state === "error") return { ok: false, error: `The file couldn't be read through GitHub: ${f.why}` };
    if (f.state === "gone") return { ok: false, error: `${repo} has no ${path} on its default branch.` };
    const p = parseKeepSpec(f.text);
    if (!p.ok) return { ok: false, error: p.line ? `Line ${p.line}: ${p.error}` : p.error };
    const k = matchKeep(p.spec, keep);
    if ("error" in k) return { ok: false, error: k.error };
    const now = keeps.specOf(k.keepId);
    if (!now.ok) return now;
    const d = diffKeepSpec(now.spec, p.spec);
    const cant = d.fields.find((x) => x.move === "cant");
    if (cant) return { ok: false, error: `“${k.title}” can't take this file: its ${cant.field} differs, and that can't change by file.` };
    const already = k.spec && k.spec.repo === repo && k.spec.path === path && k.spec.sha === f.sha;
    return {
      ok: true,
      spec: p.spec,
      k,
      ...(f.commit ? { commit: f.commit } : {}),
      ...(f.author ? { author: f.author } : {}),
      plan: { keepId: k.keepId, title: k.title, repo, path, sha: f.sha, ...(f.commit ? { commit: f.commit } : {}), text: f.text, fields: d.fields, ...(already ? { already: true as const } : {}) },
    };
  }

  /** A file's fields that may apply now: the ones that narrow, never one that widens. */
  function onlyNarrowing(now: KeepSpec, want: KeepSpec, fields: KeepSpecDiff["fields"]): KeepSpec {
    const s: KeepSpec = { ...now };
    for (const { field, move } of fields) {
      if (move !== "narrows") continue;
      switch (field) {
        case "title":
          s.title = want.title;
          break;
        case "every":
          if (want.every !== undefined) s.every = want.every;
          break;
        case "at":
          if (want.at) s.at = want.at;
          break;
        case "a-day":
          if (want.aDay !== undefined) s.aDay = want.aDay;
          break;
        case "keeper":
          if (want.keeper) s.keeper = want.keeper;
          else delete s.keeper;
          break;
        case "needs":
          if (want.needs) s.needs = [...want.needs];
          else delete s.needs;
          break;
      }
    }
    return s;
  }

  /** Apply a file's spec to its Keep through the one change path, and write what was applied. */
  async function apply(k: KeepBody, spec: KeepSpec, b: Omit<KeepSpecBinding, "at"> & { at?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
    const now = keeps.specOf(k.keepId);
    if (!now.ok) return now;
    const d = diffKeepSpec(now.spec, spec);
    if (Object.keys(d.change).length) {
      const r = await keeps.change(k.keepId, d.change, { by: "file", ...(b.commit ? { commit: shortSha(b.commit) } : {}) });
      if (!r.ok) return { ok: false, error: r.error };
    }
    const cur = keeps.get(k.keepId)!;
    keeps.bind(k.keepId, { repo: b.repo, path: b.path, sha: b.sha, ...(b.commit ? { commit: b.commit } : {}), at: b.at ?? cur.spec?.at ?? iso(clock.now()), readAt: iso(clock.now()), ...(d.keeper ? { keeper: d.keeper } : {}), ...(d.needs ? { needs: d.needs } : {}) });
    return { ok: true };
  }

  async function plan(repo: string, path: string, keep?: string) {
    const p = await planOf(repo, path, keep);
    return p.ok ? { ok: true as const, plan: p.plan } : p;
  }

  async function adopt(repo: string, path: string, keep: string | undefined, sha: string) {
    const p = await planOf(repo, path, keep);
    if (!p.ok) return p;
    // The Go covers the file the person saw, never a newer one.
    if (p.plan.sha !== sha) return { ok: false as const, error: "The file changed since it was shown: run adopt again to see it." };
    if (p.plan.already) return { ok: true as const, plan: p.plan, ...(p.k.spec?.wait ? { waitsForGo: true as const } : {}) };
    closeAsks(p.k);
    const bound = !p.k.spec || p.k.spec.repo !== p.plan.repo || p.k.spec.path !== p.plan.path;
    if (bound) keeps.fileLine(p.k.keepId, { ...(p.commit ? { commit: shortSha(p.commit) } : {}), bound: { repo: p.plan.repo, path: p.plan.path } });
    const now = keeps.specOf(p.k.keepId);
    if (!now.ok) return now;
    const d = diffKeepSpec(now.spec, p.spec);
    const waitsForGo = d.fields.some((x) => x.move === "widens");
    const r = await apply(p.k, waitsForGo ? onlyNarrowing(now.spec, p.spec, d.fields) : p.spec, { repo: p.plan.repo, path: p.plan.path, sha: p.plan.sha, ...(p.commit ? { commit: p.commit } : {}), at: iso(clock.now()) });
    if (!r.ok) return r;
    if (waitsForGo) {
      // D61: binding is the adopter's Go; a widening in the same file still waits for the person's
      // own tap on the same ask the reconcile files. Never applied from the adopt frame.
      askWidening(keeps.get(p.k.keepId)!, { sha: p.plan.sha, ...(p.commit ? { commit: p.commit } : {}), ...(p.author ? { author: p.author } : {}) }, p.spec, d.fields);
    }
    o.onChange?.();
    return { ok: true as const, plan: p.plan, ...(waitsForGo ? { waitsForGo: true as const } : {}) };
  }

  // ---------- the asks ----------

  const resolve = (decisionId: string) => log.append({ stream: "channel", origin: "system", kind: "decision_resolved", body: { decisionId, option: "hold", by: "ended", settled: true } } as never);
  /** Any ask a file left standing is over (a newer file, a new binding). */
  function closeAsks(k: KeepBody) {
    if (k.spec?.wait) resolve(k.spec.wait.decisionId);
    if (k.spec?.broken?.decisionId) resolve(k.spec.broken.decisionId);
  }

  function ask(k: KeepBody, kind: "file" | "fileBroken", question: string, go: string, hold: string): string {
    const decisionId = newDecisionId();
    const body: Bodies["decision"] = { decisionId, question, goLabel: go, holdLabel: hold, defaultOption: "hold", reversible: false, keep: { id: k.keepId, title: k.title, ask: kind } };
    log.append({ stream: "channel", origin: "system", kind: "decision", body, ...(k.persona ? { persona: k.persona } : {}) } as never);
    return decisionId;
  }

  function askBroken(k: KeepBody, b: KeepSpecBinding, sha: string, commit: string | undefined, error: string, line?: number) {
    closeAsks(k);
    const w = words(W, lang());
    const vars = { title: k.title, commit: shortSha(commit) || shortSha(sha), applied: shortSha(b.commit) || shortSha(b.sha), error, line: String(line ?? "") };
    const decisionId = ask(k, "fileBroken", fill(line ? w.broken : w.brokenNoLine, vars), w.brokenGo, w.brokenHold);
    keeps.bind(k.keepId, { ...b, wait: undefined, readAt: iso(clock.now()), broken: { sha, ...(commit ? { commit } : {}), ...(line ? { line } : {}), error, decisionId } });
  }

  /** The one ask a widening leaves: the same words and the same "Not now" default whether reconcile
   *  or an adopt found it. The file waits; only the person's own tap applies it (D61). */
  function askWidening(k: KeepBody, f: { sha: string; commit?: string; author?: string }, spec: KeepSpec, fields: KeepSpecDiff["fields"]) {
    const widens = fields.filter((x) => x.move === "widens");
    if (!widens.length || !k.spec) return;
    closeAsks(k);
    const w = words(W, lang());
    const names = [...new Set(widens.map((x) => w.field[x.field]))].join(w.sep);
    const vars = { title: k.title, commit: shortSha(f.commit) || shortSha(f.sha), fields: names, author: f.author ?? "" };
    const decisionId = ask(k, "file", fill(f.author ? w.widenBy : w.widen, vars), w.widenGo, w.widenHold);
    keeps.bind(k.keepId, {
      ...k.spec,
      broken: undefined,
      declined: undefined,
      readAt: iso(clock.now()),
      wait: { sha: f.sha, ...(f.commit ? { commit: f.commit } : {}), ...(f.author ? { author: f.author } : {}), decisionId, spec },
    });
  }

  // The keeper's answer: Go on a widening applies the file it named; Go on a broken file reads it again.
  const unsub = log.subscribe((e) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    const k = keeps.all().find((x) => x.spec?.wait?.decisionId === r.decisionId || x.spec?.broken?.decisionId === r.decisionId);
    if (!k?.spec || r.by === "ended") return;
    const b = k.spec;
    queueMicrotask(async () => {
      if (b.wait?.decisionId === r.decisionId) {
        // D61: only the person's own tap applies a widening; anything else leaves the last good one.
        if (r.option === "go" && r.by === "user") {
          const res = await apply(k, b.wait.spec, { repo: b.repo, path: b.path, sha: b.wait.sha, ...(b.wait.commit ? { commit: b.wait.commit } : {}) });
          if (!res.ok) askBroken(keeps.get(k.keepId)!, keeps.get(k.keepId)!.spec!, b.wait.sha, b.wait.commit, res.error);
        } else keeps.bind(k.keepId, { ...b, wait: undefined, declined: b.wait.sha });
      } else if (b.broken?.decisionId === r.decisionId) {
        keeps.bind(k.keepId, { ...b, broken: { ...b.broken, decisionId: undefined } });
        if (r.option === "go") await reconcile(k.keepId, true);
      }
      o.onChange?.();
    });
  });

  // ---------- one look ----------

  async function reconcile(id: string, again = false): Promise<Reconciled> {
    const k0 = keeps.get(id);
    if (!k0?.spec || ended(k0)) return "unbound";
    if (busy.has(id)) return "same";
    busy.add(id);
    try {
      const b = k0.spec;
      const blob = await o.read.blob(b.repo, b.path);
      if (stopped) return "same";
      if (blob.state === "error") return "unread";
      if (blob.state === "ok") {
        if (blob.sha === b.sha) return b.wait?.sha === blob.sha ? "waiting" : "same";
        if (blob.sha === b.wait?.sha) return "waiting";
        if (blob.sha === b.declined) return "same";
        if (blob.sha === b.broken?.sha && !again) return "broken";
      }
      const f = blob.state === "gone" ? blob : await o.read.read(b.repo, b.path);
      const k = keeps.get(id)!;
      if (!k.spec || ended(k)) return "unbound";
      if (f.state === "error") return "unread";
      if (f.state === "ok" && f.sha === k.spec.sha) return "same";
      if (f.state === "gone") {
        // Deleted on the default branch: it stops (never paused), with one line naming the commit.
        closeAsks(k);
        await keeps.act(id, { action: "stop" });
        keeps.bind(id, { ...k.spec, wait: undefined, broken: undefined, readAt: iso(clock.now()) });
        keeps.fileLine(id, { ...(f.commit ? { commit: shortSha(f.commit) } : {}), gone: true });
        return "stopped";
      }
      const p = parseKeepSpec(f.text);
      if (!p.ok) {
        askBroken(k, k.spec, f.sha, f.commit, p.error, p.line);
        return "broken";
      }
      const now = keeps.specOf(id);
      if (!now.ok) {
        askBroken(k, k.spec, f.sha, f.commit, now.error);
        return "broken";
      }
      const d = diffKeepSpec(now.spec, p.spec);
      const cant = d.fields.find((x) => x.move === "cant");
      if (cant) {
        askBroken(k, k.spec, f.sha, f.commit, `${cant.field} can't change by file`);
        return "broken";
      }
      const widens = d.fields.filter((x) => x.move === "widens");
      if (widens.length) {
        askWidening(k, { sha: f.sha, ...(f.commit ? { commit: f.commit } : {}), ...(f.author ? { author: f.author } : {}) }, p.spec, d.fields);
        return "asked";
      }
      closeAsks(k);
      const res = await apply(k, p.spec, { repo: k.spec.repo, path: k.spec.path, sha: f.sha, ...(f.commit ? { commit: f.commit } : {}) });
      if (!res.ok) {
        askBroken(keeps.get(id)!, keeps.get(id)!.spec!, f.sha, f.commit, res.error);
        return "broken";
      }
      return "applied";
    } finally {
      busy.delete(id);
      o.onChange?.();
    }
  }

  async function sweep() {
    for (const k of keeps.all()) if (k.spec && !ended(k)) await reconcile(k.keepId).catch(() => "unread");
  }

  const timer = setInterval(() => void sweep(), o.everyMs ?? KEEP_SPEC_EVERY_MS);
  (timer as { unref?: () => void }).unref?.();

  return {
    exportText,
    plan,
    adopt,
    reconcile: (id) => reconcile(id),
    sweep,
    wake(id) {
      const k = keeps.get(id);
      if (!k?.spec || ended(k)) return;
      const now = clock.now();
      if (now - (lastWake.get(id) ?? 0) < WAKE_MIN_MS) return;
      lastWake.set(id, now);
      void reconcile(id).catch(() => undefined);
    },
    stop() {
      stopped = true;
      clearInterval(timer);
      unsub();
    },
  };
}

/**
 * The home's reader: `gh api` on the default branch through the home's own sign-in (D272), read-only.
 * A 404 on the file is "gone" only when the repository itself still reads (a lost sign-in or a private
 * repository also answers 404, and must never stop a Keep).
 */
export function ghSpecReader(gh: (args: string[], outputMax?: number) => Promise<{ ok: boolean; exitCode?: number; output: string }>): SpecReader {
  const notFound = (s: string) => /Not Found|HTTP 404/.test(s);
  const repoReads = async (repo: string) => (await gh(["api", `repos/${repo}`, "--jq", ".full_name"])).exitCode === 0;
  const lastCommit = async (repo: string, path: string): Promise<{ commit?: string; author?: string }> => {
    const r = await gh(["api", `repos/${repo}/commits?path=${encodeURIComponent(path)}&per_page=1`, "--jq", ".[0] | {sha: .sha, author: (.author.login // .commit.author.name)}"]);
    if (r.exitCode !== 0) return {};
    try {
      const j = JSON.parse(r.output) as { sha?: string; author?: string };
      return { ...(j.sha ? { commit: j.sha } : {}), ...(j.author ? { author: j.author } : {}) };
    } catch {
      return {};
    }
  };
  const contents = (repo: string, path: string) => `repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
  const blob = async (repo: string, path: string): Promise<SpecBlob> => {
    const r = await gh(["api", contents(repo, path), "--jq", ".sha"]);
    if (r.exitCode === 0 && /^[0-9a-f]{40}$/.test(r.output.trim())) return { state: "ok", sha: r.output.trim() };
    if (notFound(r.output) && (await repoReads(repo))) return { state: "gone", ...(await lastCommit(repo, path)) };
    return { state: "error", why: r.output.trim().split("\n")[0]?.slice(0, 160) || "gh didn't answer" };
  };
  return {
    blob,
    async read(repo, path) {
      // One read gives the blob and its text together, so the two always match.
      const r = await gh(["api", contents(repo, path), "--jq", "{sha: .sha, content: .content}"], 96 * 1024);
      if (r.exitCode !== 0) {
        if (notFound(r.output) && (await repoReads(repo))) return { state: "gone", ...(await lastCommit(repo, path)) };
        return { state: "error", why: r.output.trim().split("\n")[0]?.slice(0, 160) || "gh didn't answer" };
      }
      try {
        const j = JSON.parse(r.output) as { sha?: string; content?: string };
        if (!j.sha || typeof j.content !== "string") return { state: "error", why: "that path isn't a file" };
        return { state: "ok", sha: j.sha, text: Buffer.from(j.content, "base64").toString("utf8"), ...(await lastCommit(repo, path)) };
      } catch {
        return { state: "error", why: "the file was too large or not a file" };
      }
    },
  };
}
