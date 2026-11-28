// D685 (D677 (2), research/249 §root cause 2): an opened task can stand beside up to two
// others. The set is per window and kept on the device; a plain open replaces the focused column;
// ⌘-click / 旁边打开 adds one; the width shows three from 1500, two from 1040, one below with the
// folded ones behind the 「旁边还有 n 个」 chip; a column's × closes the column, never its task.
import { beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import type { TaskCard } from "@ducter/protocol";
import { strings } from "../src/i18n.ts";
import { columnsAt, readBeside, visibleColumns, writeBeside } from "../src/beside.ts";

const kept = new Map<string, string>();
(globalThis as any).localStorage ??= {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
  clear: () => kept.clear(),
};
(globalThis as any).location ??= { hash: "", pathname: "/app", href: "http://x/app" };
(globalThis as any).history ??= { state: null, replaceState() {}, pushState() {} };
(globalThis as any).scrollTo ??= () => {};
(globalThis as any).innerHeight ??= 900;

const now = "2026-11-28T10:00:00Z";
const card = (id: string, over: Partial<TaskCard> = {}): TaskCard =>
  ({ taskId: id, persona: "default", title: id, project: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", branch: `ducter/${id}` }, harness: "claude-code", attention: "working", openedAt: now, updatedAt: now, ...over }) as TaskCard;

async function boot(ids = ["t1", "t2", "t3", "t4"]) {
  const { A } = await import("../src/app.ts");
  A.L = strings("zh");
  A.S.welcomed = true;
  A.S.apply({ t: "on_hand", onHand: { tasks: ids.map((id) => card(id)), counts: { needs_you: 0, working: ids.length, waiting: 0, done_today: 0 }, waiters: [] } } as any);
  A.beside = [];
  A.route = { name: "conv" };
  A.send = (() => {}) as typeof A.send;
  return A;
}

beforeEach(() => kept.clear());

describe("the width shows how many tasks stand side by side (D677 (2))", () => {
  test("three from 1500, two from 1040, one below; a phone never splits", () => {
    expect(columnsAt(1500)).toBe(3);
    expect(columnsAt(1499)).toBe(2);
    expect(columnsAt(1400)).toBe(2);
    expect(columnsAt(1040)).toBe(2);
    expect(columnsAt(1039)).toBe(1);
    expect(columnsAt(390)).toBe(1);
  });

  test("the focused column is always shown, in order, its nearest neighbours first", () => {
    expect(visibleColumns(["a", "b", "c"], "c", 1600)).toEqual({ shown: ["a", "b", "c"], hidden: 0 });
    expect(visibleColumns(["a", "b", "c"], "c", 1180)).toEqual({ shown: ["b", "c"], hidden: 1 });
    expect(visibleColumns(["a", "b", "c"], "a", 1180)).toEqual({ shown: ["a", "b"], hidden: 1 });
    expect(visibleColumns(["a", "b", "c"], "b", 900)).toEqual({ shown: ["b"], hidden: 2 });
    // The kept order is never re-sorted.
    expect(visibleColumns(["c", "a", "b"], "a", 1600).shown).toEqual(["c", "a", "b"]);
  });
});

describe("the set on this device", () => {
  test("kept and read back, trimmed to three, the focused one last", () => {
    writeBeside({ ids: ["a", "b", "c", "d"], focus: "c" });
    expect(readBeside()).toEqual({ ids: ["b", "c", "d"], focus: "c" });
    writeBeside({ ids: [], focus: "" });
    expect(readBeside()).toEqual({ ids: [], focus: "" });
  });
});

describe("opening beside, focusing and closing", () => {
  test("a plain open replaces the focused column; open beside appends; four keeps the newest three", async () => {
    const A = await boot();
    A.go({ name: "task", id: "t1", full: true });
    expect(A.beside).toEqual(["t1"]);
    // A plain click on another task replaces the focused column in its place.
    A.go({ name: "task", id: "t2", full: true });
    expect(A.beside).toEqual(["t2"]);
    // 旁边打开 / Open beside adds rather than replaces.
    A.openBeside("t3");
    expect(A.beside).toEqual(["t2", "t3"]);
    expect(A.route).toEqual({ name: "task", id: "t3", full: true });
    A.openBeside("t4");
    expect(A.beside).toEqual(["t2", "t3", "t4"]);
    // The fourth pushes the oldest non-focused one out.
    A.openBeside("t1");
    expect(A.beside).toEqual(["t3", "t4", "t1"]);
  });

  test("⌃Tab moves the keyboard to the column beside, in the shown order", async () => {
    const A = await boot();
    A.openBeside("t1");
    A.openBeside("t2");
    (globalThis as any).innerWidth = 1600;
    A.focusColumn("t1");
    A.stepFocus(1);
    expect(A.route.name === "task" && A.route.id).toBe("t2");
    A.stepFocus(-1);
    expect(A.route.name === "task" && A.route.id).toBe("t1");
  });

  test("closing a column never stops its task; the neighbour takes the keyboard", async () => {
    const A = await boot();
    A.openBeside("t1");
    A.openBeside("t2");
    A.openBeside("t3");
    A.focusColumn("t2");
    A.closeColumn("t2");
    expect(A.beside).toEqual(["t1", "t3"]);
    expect(A.route).toEqual({ name: "task", id: "t3", full: true });
    // Its task is still on hand and untouched.
    expect(A.S.tasks.get("t2")?.card?.attention).toBe("working");
    A.closeColumn("t3");
    A.closeColumn("t1");
    expect(A.route.name).toBe("onhand");
  });

  test("a dropped task drops out quietly", async () => {
    const A = await boot();
    A.openBeside("t1");
    A.openBeside("t2");
    A.S.apply({ t: "on_hand", onHand: { tasks: [card("t1"), card("t2", { attention: "dropped" })], counts: { needs_you: 0, working: 1, waiting: 0, done_today: 0 }, waiters: [] } } as any);
    A.syncBeside();
    expect(A.beside).toEqual(["t1"]);
    expect(A.route.name === "task" && A.route.id).toBe("t1");
  });
});

describe("the words and the controls", () => {
  test("zh and en for the chip, the close, 旁边打开 and the keys", () => {
    const zh = strings("zh");
    const en = strings("en");
    expect(zh.t("cols.more.one")).toBe("旁边还有 1 个");
    expect(zh.t("cols.more", 2)).toBe("旁边还有 2 个");
    expect(en.t("cols.more.one")).toBe("1 more beside");
    expect(en.t("cols.more", 2)).toBe("2 more beside");
    expect(zh.t("cols.open")).toBe("旁边打开");
    expect(en.t("cols.open")).toBe("Open beside");
    expect(zh.t("cols.close")).toBe("关掉这一栏");
    expect(en.t("cols.close")).toBe("Close this column");
    for (const k of ["cols.more.one", "cols.more", "cols.more.about", "cols.tabs", "cols.close", "cols.open", "keys.cols", "keys.beside"]) {
      expect(zh.t(k, 2)).not.toBe(k);
      expect(en.t(k, 2)).not.toBe(k);
    }
  });

  test("the head's chip is the shared ChipButton; a column's close is an ×; ⌃Tab and ⌘\\ are in Keyboard", () => {
    const cols = readFileSync(join(import.meta.dir, "../src/task-cols.tsx"), "utf8");
    const controls = readFileSync(join(import.meta.dir, "../src/controls.tsx"), "utf8");
    const keymap = readFileSync(join(import.meta.dir, "../src/keymap.tsx"), "utf8");
    expect(controls).toContain("export function ChipButton");
    expect(cols).toContain("<ChipButton");
    expect(cols).toContain('aria-label={t("cols.close")}');
    expect(cols).toContain("onClick={() => A.closeColumn(id)}");
    expect(cols).toContain("A.focusColumn(id)");
    expect(keymap).toContain('["keys.cols", "⌃Tab"]');
    expect(keymap).toContain('["keys.beside", "⌘\\\\"]');
    expect(keymap).toContain("A.stepFocus(e.shiftKey ? -1 : 1)");
    expect(keymap).toContain("A.openNextBeside()");
    // A browser keeps ⌃Tab: the same move on ⌥⌘← / ⌥⌘→.
    expect(keymap).toContain('e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")');
  });

  test("the CSS: a clay seam, the focused head's ledge, the slide-in, reduced motion, a column's measure", () => {
    const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
    expect(css).toContain(".task-col + .task-col { border-left: 1px solid var(--line); }");
    expect(css).toContain(".task-col.focus .col-head { background: var(--surface); box-shadow: var(--knob); }");
    expect(css).toContain("@keyframes col-in");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n  \.task-col \{ animation: none; \}/);
    expect(css).toContain(".task-col .task-head { grid-template-columns: 40px minmax(0, 1fr);");
    expect(css).toContain(".task-col > .bench.as-sheet { position: absolute;");
  });
});

describe("the real app.css lays the columns out", () => {
  const browser = (() => {
    const home = process.env.HOME ?? "";
    for (const p of [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", `${home}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`].filter((x): x is string => !!x)) if (existsSync(p)) return p;
    return undefined;
  })();
  const page = (n: number, chip: number) => {
    const cols = Array.from({ length: n }, (_, i) => `<section class="task-col${i === n - 1 ? " focus" : ""}" data-col="c${i}"><header class="col-head"><div class="ch-line"><span class="ch-face"></span><button class="ch-title">Task ${i + 1} with its title</button>${i === n - 1 && chip ? `<button class="chip-btn">旁边还有 ${chip} 个</button>` : ""}</div><div class="ch-acts"></div></header><main class="scroll task-page in-col"></main><div class="composer-wrap"><div class="composer" style="height:60px"></div></div></section>`).join("");
    return `<!doctype html><html lang="zh"><meta charset="utf-8"><style>${readFileSync(join(import.meta.dir, "../static/app.css"), "utf8")}html,body,#app{height:100%;margin:0}.task-col{animation:none!important}</style><body><div id="app"><div class="full task-cols"><div class="task-cols-row" data-n="${n}">${cols}</div></div></div><pre id="result"></pre><script>
{
  const bad = [];
  const row = document.querySelector(".task-cols-row").getBoundingClientRect();
  const cols = [...document.querySelectorAll(".task-col")].map((c) => c.getBoundingClientRect());
  const each = (row.width - (cols.length - 1)) / cols.length;
  for (const [i, r] of cols.entries()) {
    if (Math.abs(r.width - each) > 1.5) bad.push("column " + i + " is " + r.width + ", every one " + each);
    if (r.right > row.right + 0.5) bad.push("column " + i + " past the row");
  }
  if (Math.abs(cols[0].left - row.left) > 0.5) bad.push("the first column starts off the row");
  if (Math.abs(cols.at(-1).right - row.right) > 0.5) bad.push("the last column ends off the row");
  for (const c of document.querySelectorAll(".task-col")) {
    const h = c.querySelector(".col-head").getBoundingClientRect();
    if (h.width > c.getBoundingClientRect().width + 0.5) bad.push("a head wider than its column");
    if (c.querySelector(".in-col")) {
      const p = c.querySelector(".task-page").getBoundingClientRect();
      if (p.width > c.getBoundingClientRect().width + 0.5) bad.push("a page wider than its column");
    }
  }
  const focus = document.querySelector(".task-col.focus .col-head");
  if (getComputedStyle(focus).boxShadow === "none") bad.push("the focused head has no ledge");
  const flat = document.querySelector(".task-col:not(.focus) .col-head");
  if (flat && getComputedStyle(flat).boxShadow !== "none") bad.push("a flat head has a ledge");
  if (cols.length > 1) {
    // The seam is the 1-px border inside the next column (border-box), never a gap or a tab.
    if (Math.abs(cols[1].left - cols[0].right) > 0.5) bad.push("a gap between columns");
    if (getComputedStyle(document.querySelectorAll(".task-col")[1]).borderLeftWidth !== "1px") bad.push("no clay seam");
  }
  const chip = document.querySelector(".chip-btn");
  if (chip) {
    const c = chip.getBoundingClientRect();
    const h = chip.closest(".col-head").getBoundingClientRect();
    if (c.right > h.right + 0.5) bad.push("the chip runs out of its head");
    if (c.height < 30) bad.push("the chip is " + c.height + " tall");
  }
  document.getElementById("result").textContent = JSON.stringify({ bad });
}
</script></body></html>`;
  };
  test.skipIf(!browser)("two at 1180 and three at 1600: equal columns, whole row, seam 1, only the focused head raised", () => {
    for (const [n, w] of [[2, 1180], [3, 1600]] as const) {
      const dir = mkdtempSync(join(tmpdir(), "ducter-cols-"));
      const file = join(dir, "t.html");
      try {
        writeFileSync(file, page(n, 0));
        const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(dir, "profile")}`, "--virtual-time-budget=2000", `--window-size=${w},900`, "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
        const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(`${run.stdout ?? ""}`);
        if (!m) throw new Error(`Chrome drew no result at ${w}`);
        const got = JSON.parse(m[1]!) as { bad: string[] };
        expect({ n, w, bad: got.bad }).toEqual({ n, w, bad: [] });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 120_000);

  test.skipIf(!browser)("one shown with the folded ones behind the chip: the chip stays inside the head", () => {
    const dir = mkdtempSync(join(tmpdir(), "ducter-cols-"));
    const file = join(dir, "t.html");
    try {
      writeFileSync(file, page(1, 2));
      const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(dir, "profile")}`, "--virtual-time-budget=2000", `--window-size=900,900`, "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
      const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(`${run.stdout ?? ""}`);
      if (!m) throw new Error("Chrome drew no result at 900");
      expect(JSON.parse(m[1]!)).toEqual({ bad: [] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
