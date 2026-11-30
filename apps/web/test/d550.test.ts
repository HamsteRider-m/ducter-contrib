// D550: a Keep's page folds every run of two or more quiet rounds, anywhere in its list, into one
// row (又看过 {n} 次，都没有变化，{from} 到 {to}) that opens in place. Quiet is the round's structured
// outcome only (protocol quietRound): woke by its rhythm, done, silent, nothing changed, not a
// change to the Keep. The newest round and a lone quiet round stand as they are. The Mac's
// foldKeepRounds (apps/desktop/internal/views/keepfold.go) says the same; the shots are in
// .shots/keep-quiet.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { foldRounds, quietRound, type KeepRound } from "@ducter/protocol";
import { roundAskShown } from "../src/keep.tsx";

/** Rounds newest first, every 45 minutes from now: q quiet, s spoke, a asked, c a PR changed, f failed, e a change to the Keep. */
function rounds(shape: string): KeepRound[] {
  const now = Date.now();
  return [...shape].map((ch, i) => {
    const r: KeepRound = { at: new Date(now - i * 45 * 60_000).toISOString(), woke: "time", spoke: "silent", state: "done", taskId: "t_loop" };
    if (ch === "s") r.spoke = "told";
    if (ch === "a") r.spoke = "asked";
    if (ch === "c") r.changed = true;
    if (ch === "f") r.state = "failed";
    if (ch === "e") Object.assign(r, { woke: "edit", edit: { by: "you", edits: [{ field: "every", from: "45", to: "60" }] } });
    return r;
  });
}
const drawn = (shape: string) =>
  foldRounds(rounds(shape))
    .map((x) => ("fold" in x ? `F${x.fold.length}` : "r"))
    .join("");

describe("quiet rounds fold anywhere in a Keep's rounds (D550)", () => {
  test("three quiet rounds fold to one row, its span from the oldest to the newest", () => {
    expect(drawn("sqqq")).toBe("rF3");
    const rs = rounds("sqqq");
    const f = foldRounds(rs)[1]!;
    expect("fold" in f && [f.from, f.to]).toEqual([rs[3]!.at, rs[1]!.at]);
  });
  test("a quiet run interrupted by a spoken round makes two folds around it", () => {
    expect(drawn("aqqqsqq")).toBe("rF3rF2");
  });
  test("the newest round is never folded", () => {
    expect(drawn("qqqq")).toBe("rF3");
    expect(drawn("eqqq")).toBe("rrF2");
  });
  test("a single quiet round is no fold", () => {
    expect(drawn("sqs")).toBe("rrr");
  });
  test("asked, changed, failed, running and a change to the Keep break a run; words never matter", () => {
    expect(drawn("sqqaqqcqqfqqeqq")).toBe("rF2rF2rF2rF2rF2");
    const r = rounds("q")[0]!;
    expect(quietRound(r)).toBe(true);
    expect(quietRound({ ...r, state: "running" })).toBe(false);
    expect(quietRound({ ...r, state: "skipped" })).toBe(false);
    expect(quietRound({ ...r, woke: "change" })).toBe(false);
    expect(quietRound({ ...r, woke: "arrival" })).toBe(false);
    expect(quietRound({ ...r, did: "复审了 2 个新提交" })).toBe(true);
  });
  test("the page draws the fold with the shared work head and opens it in place", () => {
    const src = readFileSync(join(import.meta.dir, "../src/keep.tsx"), "utf8");
    expect(src).toContain('t("loop.quiet", x.fold.length, from, to)');
    expect(src).toMatch(/shown \? x\.fold\.map\(round\)/);
    const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
    expect(css).toMatch(/\.kp-quiet \.work-head \{\s*min-height: 44px;/);
  });
});

// D711: consecutive skipped rounds with one reason are one row — never one an hour (hel's
// page showed a whole day of "上一轮还在跑，这次没跑") — and the run waiting for the person says
// 等你 once, with what it asks, in the needs-you ink.
describe("skips fold to one row and a waiting run says 等你 once (D711)", () => {
  const HOUR = 60 * 60_000;
  // One clock read: the rounds and the expected from/to must agree to the millisecond.
  const NOW = Date.now();
  const at = (i: number) => new Date(NOW - i * HOUR).toISOString();
  const skip = (i: number, did = "上一轮还在跑，这次没跑"): KeepRound => ({ at: at(i), woke: "time", spoke: "silent", state: "skipped", did, taskId: "t_run" });
  const waiting = (i = 0): KeepRound => ({ at: at(i), woke: "time", spoke: "asked", state: "done", did: "审了 5 个请求", waiting: { question: "2 个 PR 的评审写好了，发到 GitHub？" }, taskId: "t_run" });

  test("three hourly skips with one reason are one row, the newest included", () => {
    const rs = [skip(0), skip(1), skip(2), waiting(3)];
    for (const r of [rs[0], rs[1], rs[2], rs[3]]) expect(r).toBeTruthy();
    const drawn = foldRounds(rs);
    expect(drawn).toHaveLength(2);
    const f = drawn[0]!;
    expect("fold" in f && f.kind).toBe("skipped");
    expect("fold" in f ? [f.from, f.to] : []).toEqual([at(2), at(0)]);
    expect("fold" in f ? f.fold.length : 0).toBe(3);
    expect("round" in drawn[1]! && drawn[1]!.round.waiting!.question).toBe("2 个 PR 的评审写好了，发到 GitHub？");
  });
  test("a different reason splits the run, and a lone skip stands as itself", () => {
    expect(foldRounds([skip(0), skip(1, "这个月的用量到了上限，这次没跑")]).every((x) => "round" in x)).toBe(true);
    expect(foldRounds([skip(0, "这个月的用量到了上限，这次没跑"), skip(1, "这个月的用量到了上限，这次没跑"), waiting(2)])[0]).toMatchObject({ kind: "skipped" });
  });
  test("the page draws the skipped fold with its reason and the waiting run as 等你", () => {
    const src = readFileSync(join(import.meta.dir, "../src/keep.tsx"), "utf8");
    expect(src).toContain('x.kind === "skipped"');
    expect(src).toContain('t("keep.fold.skipped", x.fold.length, x.fold[0]?.did ?? "", from, to)');
    expect(src).toContain('t("keep.round.waiting", w.question)');
    const words = readFileSync(join(import.meta.dir, "../src/i18n-keep.ts"), "utf8");
    for (const k of ['"keep.fold.skipped"', '"keep.round.waiting"', '"keep.round.waiting.bare"']) expect(words).toContain(k);
    const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
    expect(css).toMatch(/\.kp-rd \.did\.waiting \{\s*color: var\(--needs-ink\);/);
  });
});

// D711: an ask the page already shows in 待你处理 is said there; the run's round says only
// 问了你, and its 详情 (or a tap) finds that card (centred, deepening once).
describe("the ask is said once on a Keep's page (D711)", () => {
  const HOUR = 60 * 60_000;
  const ask = (): KeepRound => ({
    at: new Date(Date.now() - 3 * HOUR).toISOString(),
    woke: "time",
    spoke: "asked",
    state: "done",
    did: "审了 5 个请求",
    waiting: { decisionId: "d_ask", question: "2 个 PR 的评审写好了，发到 GitHub？" },
    taskId: "t_run",
  });
  test("the round's ask is shown only when that decision is on the page", () => {
    expect(roundAskShown(ask(), ["d_ask"])).toBe(true);
    expect(roundAskShown(ask(), ["d_other"])).toBe(false);
    expect(roundAskShown(ask(), [])).toBe(false);
    // No decision (an ask already answered, or the round's own reason): the words stay.
    expect(roundAskShown({ ...ask(), waiting: { question: "Q?" } }, ["d_ask"])).toBe(false);
  });
  test("the page draws 等你 only for an ask not shown, and 详情 goes to the card", () => {
    const src = readFileSync(join(import.meta.dir, "../src/keep.tsx"), "utf8");
    expect(src).toContain("roundAskShown(r, k.decisions)");
    expect(src).toContain("{r.waiting && !askShown &&");
    expect(src).toContain("A.flash = decisionId");
    expect(src).toContain("{askShown && <Btn kind=\"text\" size=\"sm\" chev label={t(\"keep.round.details\")}");
    // The page's 待你处理 cards carry the decision id the flash needs.
    const views = readFileSync(join(import.meta.dir, "../src/views.tsx"), "utf8");
    expect(views).toContain("A.flash === d.decisionId");
    expect(views).toContain("id={`d-${d.decisionId}`}");
  });
});
