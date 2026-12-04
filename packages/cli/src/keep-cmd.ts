// D829 (research/266): something Ducter looks after, as a file in a repository.
//
//   ducter keep export <name or id>
//     prints the Keep as its keep/1 file (its rules, then the person's words), to commit through a
//     normal pull request. Read-only.
//   ducter keep adopt <owner/repo> <path> [<name or id>]
//     reads the file through the home's own GitHub sign-in, shows it and what following it changes
//     now, and asks once. Yes binds the Keep to the file (in the home's Log); nothing is written to
//     the repository. From then on the file wins at each wake.
import { KEEP_SPEC_FIELD_WORDS, shortSha, type ServerFrame } from "@ducter/protocol";
import { connect, type Conn } from "./client.ts";
import type { T } from "./i18n.ts";
import type { Target } from "./home.ts";
import { notReached } from "./talk.ts";

interface Opts {
  t: T;
  target: Target;
  json: boolean;
  rest: string[];
  conn?: Conn;
  print?: (line: string) => void;
  /** The person's answer to the one question (a test answers for them). */
  ask?: (q: string) => Promise<boolean>;
  /** Test seam: whether this run has a real terminal (default: stdin and stdout are TTYs). */
  tty?: boolean;
}

const yes = async (q: string) => /^(y|yes|好|是)$/i.test((prompt(q) ?? "").trim());

export async function cmdKeep(o: Opts): Promise<number> {
  const print = o.print ?? ((l: string) => console.log(l));
  const [verb, ...args] = o.rest;
  const exporting = verb === "export" && args.length >= 1;
  const adopting = verb === "adopt" && args.length >= 2 && args.length <= 3;
  if (!exporting && !adopting) {
    print(o.t("keep.usage"));
    return 2;
  }
  // The one Go is the person's tap at their own terminal. A pipe, an agent's shell or --json in a
  // script never binds; the core never takes a widening from a frame either.
  const tty = o.tty ?? Boolean(process.stdin.isTTY && process.stdout.isTTY);
  if (adopting && !tty) {
    print(o.json ? JSON.stringify({ ok: false, error: o.t("keep.adopt.noTerminal") }) : o.t("keep.adopt.noTerminal"));
    return 1;
  }
  const c = o.conn ?? (await connect(o.target));
  if (!c) {
    print(await notReached(o.t, o.target));
    return 1;
  }
  try {
    if (exporting) {
      c.send({ t: "keep_export", keep: args.join(" ") });
      const f = await c.next((x: ServerFrame): x is Extract<ServerFrame, { t: "keep_export_result" }> => x.t === "keep_export_result", 30_000);
      if (!f?.text) {
        print(o.json ? JSON.stringify({ ok: false, error: f?.error ?? "timeout" }) : o.t("keep.failed", { reason: f?.error ?? "no answer" }));
        return 1;
      }
      // The file exactly as it is to be committed: nothing before it, nothing after it.
      if (o.json) print(JSON.stringify({ ok: true, id: f.id, text: f.text }));
      else if (o.print) o.print(f.text.replace(/\n$/, ""));
      else process.stdout.write(f.text);
      return 0;
    }
    const [repo, path, keep] = args as [string, string, string?];
    const req = { t: "keep_adopt" as const, repo, path, ...(keep ? { keep } : {}) };
    const answer = () => c.next((x: ServerFrame): x is Extract<ServerFrame, { t: "keep_adopt_result" }> => x.t === "keep_adopt_result", 60_000);
    c.send(req);
    const p = await answer();
    if (!p?.plan) {
      print(o.json ? JSON.stringify({ ok: false, error: p?.error ?? "timeout" }) : o.t("keep.failed", { reason: p?.error ?? "no answer" }));
      return 1;
    }
    const plan = p.plan;
    const where = { title: plan.title, repo: plan.repo, path: plan.path, commit: shortSha(plan.commit) || shortSha(plan.sha) };
    if (plan.already) {
      print(o.json ? JSON.stringify({ ok: true, already: true, plan }) : o.t("keep.adopt.already", where));
      return 0;
    }
    if (o.json) print(JSON.stringify({ ok: true, plan }));
    else {
      const names = KEEP_SPEC_FIELD_WORDS[o.t.lang];
      print(o.t("keep.adopt.head", where));
      print("");
      for (const l of plan.text.trimEnd().split("\n")) print(`  ${l}`);
      print("");
      if (plan.fields.length) {
        print(o.t("keep.adopt.changes"));
        for (const x of plan.fields) print(o.t("keep.adopt.field", { field: names[x.field], how: o.t(x.move === "widens" ? "keep.adopt.widens" : "keep.adopt.narrows") }));
      } else print(o.t("keep.adopt.same"));
      print(o.t("keep.adopt.after"));
    }
    // The one Go: the person's own answer in their own terminal, for the file they were shown.
    if (!(await (o.ask ?? yes)(o.t("keep.adopt.ask")))) {
      if (!o.json) print(o.t("keep.adopt.no"));
      return 1;
    }
    c.send({ ...req, go: true, sha: plan.sha });
    const done = await answer();
    if (!done?.bound) {
      print(o.json ? JSON.stringify({ ok: false, error: done?.error ?? "timeout" }) : o.t("keep.failed", { reason: done?.error ?? "no answer" }));
      return 1;
    }
    if (done.waitsForGo) {
      const n = done.plan?.fields.filter((x) => x.move === "widens").length ?? 0;
      print(o.json ? JSON.stringify({ ok: true, bound: true, waitsForGo: true, plan: done.plan }) : o.t("keep.adopt.bound", { n }));
    } else print(o.json ? JSON.stringify({ ok: true, bound: true, plan: done.plan }) : o.t("keep.adopt.done", where));
    return 0;
  } finally {
    if (!o.conn) c.close();
  }
}
