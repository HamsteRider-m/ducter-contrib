// D216: On hand as one list. A row says what the task is doing now from the card alone (its latest
// step), a draft PR or a merge shows on it, Find and the switcher match every word, and many at
// once offer only what fits each task.
import { describe, expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";

const now = new Date().toISOString();
const card = (id: string, title: string, project: string, attention: string, extra: object = {}) => ({
  taskId: id,
  persona: "default",
  title,
  project,
  place: { kind: "repo", device: "local", repoPath: `/r/${project}`, branch: `ducter/${id}`, baseBranch: "main" },
  harness: "claude-code",
  attention,
  residency: "hot",
  openedAt: now,
  updatedAt: now,
  ...extra,
});
const step = (seq: number, taskId: string, tool: object) => ({ seq, ts: now, persona: "default", stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "tool", tool } });

async function home() {
  const { A } = await import("../src/app.ts");
  const o = await import("../src/onhand.tsx");
  const { Store } = await import("../src/store.ts");
  A.S = new Store();
  A.L = strings("en");
  A.S.channel.splice(0); // D292: a result is read in the conversation's language; no earlier file's words
  A.send = () => {};
  A.S.welcomed = true;
  A.receive({
    t: "on_hand",
    onHand: {
      tasks: [
        card("t1", "Keyboard on On hand", "ducter", "working", { latest: step(9, "t1", { name: "Bash", input: { command: "bun test apps/web" } }), changes: { files: 2, adds: 40, dels: 3, at: now } }),
        card("t2", "Range scan benchmark", "hawdb", "done", { integrated: { act: "open_pr", ref: "https://github.com/o/r/pull/7", at: now }, lastReport: { taskId: "t2", state: "done", summary: "Added three benchmarks.", questions: [], evidence: [] } }),
        card("t3", "README in Chinese", "mem", "done", { lastReport: { taskId: "t3", state: "done", summary: "Written.", questions: [], evidence: [] } }),
      ],
      counts: { needs_you: 0, working: 1, waiting: 0, done_today: 2 },
      waiters: [],
    },
  } as any);
  return { A, o };
}

describe("On hand rows (D216)", () => {
  test("a working row says its latest step from the card, before any task event is held", async () => {
    const { A, o } = await home();
    const s = o.storyOf(A.S.tasks.get("t1")!);
    expect(s.mark).toBe("ran");
    // D498: a step with no words of its own is said as what it did, never the command.
    expect(s.words).toBeTruthy();
    expect(`${s.words} ${s.code ?? ""}`).not.toContain("bun test");
    // A newer event the client holds joins the card's: steps without words are one gist (D498).
    A.receive({ t: "events", events: [step(12, "t1", { name: "Read", input: { file_path: "/r/ducter/apps/web/src/onhand.tsx" } })] } as any);
    expect(o.storyOf(A.S.tasks.get("t1")!).words).not.toBe(s.words);
  });

  test("a row settled by an outside thing says the settle line, not the report written while it waited", async () => {
    const { A, o } = await home();
    const line = "#11389 已合并，这件结束。";
    const latest = {
      seq: 20,
      ts: now,
      persona: "default",
      stream: "task:t4",
      origin: "system",
      kind: "task_event",
      body: { taskId: "t4", role: "system", from: "ducter", text: line, raw: { settled: { ref: "nowledge-co/mem#11389", state: "merged", text: line } } },
    };
    A.receive({
      t: "on_hand",
      onHand: {
        tasks: [
          card("t4", "接手 mem#11389 的收尾", "mem", "done", {
            latest,
            lastReport: { taskId: "t4", state: "done", summary: "已交回，等 #11389 合并。", questions: [], evidence: [] },
            prs: [{ pr: "nowledge-co/mem#11389", url: "https://github.com/nowledge-co/mem/pull/11389", state: "merged", at: now }],
          }),
        ],
        counts: { needs_you: 0, working: 0, waiting: 0, done_today: 1 },
        waiters: [],
      },
    } as any);
    const task = A.S.tasks.get("t4")!;
    expect(o.settledLine(task)).toBe(line);
    expect(o.storyOf(task).words).toBe(line);
    // A done task with no settle line still says its result (D661: its report with no gist is
    // the task's own words, 它说 / It said).
    expect(o.storyOf(A.S.tasks.get("t2")!).words).toBe(A.L.t("onhand.said", "Added three benchmarks."));
  });

  test("a done row says its result; Find and the switcher match every word", async () => {
    const { A, o } = await home();
    expect(o.storyOf(A.S.tasks.get("t2")!).words).toBe(A.L.t("onhand.said", "Added three benchmarks."));
    expect(o.matches(A.S.tasks.get("t2")!, "hawdb bench")).toBe(true);
    expect(o.matches(A.S.tasks.get("t1")!, "hawdb")).toBe(false);
    expect(o.switchList("bench").map((x) => x.id)).toEqual(["t2"]);
    // What needs you or works comes before what is done.
    expect(o.switchList("")[0]!.id).toBe("t1");
  });

  test("many at once offer only what fits: a draft PR already opened is not merged again", async () => {
    const { o } = await home();
    const k = o.bulkOf(["t1", "t2", "t3"]);
    expect(k.pause.map((x) => x.id)).toEqual(["t1"]);
    expect(k.merge.map((x) => x.id)).toEqual(["t3"]);
    expect(k.drop.map((x) => x.id)).toEqual(["t1"]);
  });
});

