// D677 (research/249): a ＋ on every project row opens the new task there, its default branch and the
// agent last used there already set; the overview's cards have one row grid: the mark, the time and
// the actions on the title's line at the right edge of the board's ~760 measure, the reason on line
// two, the quiet facts under it; the section heads are h2 under the page's h1 (Chrome lays the real
// app.css out); 筛选 and 概览 / 列表 on one row.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";

const kept = new Map<string, string>();
(globalThis as any).localStorage ??= { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear() };

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const onhandSrc = readFileSync(join(import.meta.dir, "../src/onhand.tsx"), "utf8");

const card = (id: string, device: string, repoPath: string, harness: string, updatedAt: string, baseBranch = "main") => ({
  taskId: id,
  title: id,
  persona: "default",
  project: "",
  projectKey: "github.com/nowledge-co/mem",
  projectName: "mem",
  place: { kind: "repo", device, repoPath, branch: `ducter/${id}`, baseBranch },
  harness,
  attention: "working",
  openedAt: updatedAt,
  updatedAt,
});

async function boot() {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  A.S = new Store();
  A.L = strings("zh");
  const sent: any[] = [];
  A.send = (f) => void sent.push(f);
  A.S.welcomed = true;
  A.status = "connected";
  A.receive({
    t: "on_hand",
    onHand: {
      // The latest task in mem was Codex on haswell, off a feature branch; an older one Claude Code on hel.
      tasks: [card("t1", "local", "/home/w/ducter/projects/mem", "claude-code", "2026-11-28T09:00:00Z"), card("t2", "haswell", "/home/w/dev/mem-identity", "codex", "2026-11-28T10:00:00Z", "feat/identity")],
      projectList: [{ key: "github.com/nowledge-co/mem", name: "mem", devices: ["hel", "haswell"] }],
      waiters: [],
      counts: { needs_you: 0, working: 2, waiting: 0, done_today: 0 },
    },
  } as any);
  return { A, sent };
}

describe("＋ per project (D677)", () => {
  test("it opens the new task at the latest task's checkout, on its default branch, with the agent last used there", async () => {
    const { A, sent } = await boot();
    const { lensGroups, projectStart } = await import("../src/onhand.tsx");
    const g = lensGroups().find((x) => x.key === "github.com/nowledge-co/mem")!;
    const s = projectStart(g);
    // Never the old task's own base (a feature branch): the repository's default is picked.
    expect(s).toEqual({ place: { kind: "repo", device: "haswell", repoPath: "/home/w/dev/mem-identity" }, harness: "codex" });
    A.openNewTask(s.place, s.harness);
    expect(A.sheet).toEqual({ kind: "newtask" });
    expect(A.nt.branch).toBe("");
    expect(A.nt.pick).toBe("codex");
    expect(sent.findLast((f) => f.t === "task_new_options")?.place).toEqual(s.place);
    // The pick by agent alone takes that agent on the place's computer.
    A.receive({ t: "task_new_options", places: [], candidates: [{ harness: "claude-code", device: "haswell", ready: true }, { harness: "codex", device: "haswell", ready: true }] } as any);
    expect(A.chosenCandidate().c?.harness).toBe("codex");
    expect(A.chosenCandidate().picked).toBe(true);
  });

  test("every project row and the chosen project's tab carry the ＋, worded in zh and en", () => {
    expect(onhandSrc).toMatch(/<ProjectPlus g=\{\{ name, place, tasks \}\} \/>/);
    expect(onhandSrc).toMatch(/<ProjectPlus g=\{\{ name, place, tasks \}\} tab \/>/);
    expect(strings("zh").t("onhand.project.new", "mem")).toBe("在 mem 开一个任务");
    expect(strings("en").t("onhand.project.new", "mem")).toBe("New task in mem");
    // Touch: always shown, 44 points.
    expect(css).toMatch(/@media \(pointer: coarse\) \{\n  \.lens-more \{\n    opacity: 1;/);
  });

  test("筛选 and 概览 / 列表 share one row; the section heads are h2", () => {
    expect(onhandSrc).toMatch(/<div class="strip-row list-toolbar">\n\s+<FilterControl /);
    expect(onhandSrc).not.toMatch(/<h3>/);
    expect(css).not.toMatch(/\.tsec h3/);
  });
});

function chrome(): string | undefined {
  const home = process.env.HOME ?? "";
  const paths = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", `${home}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, "/usr/bin/google-chrome", "/usr/bin/chromium"].filter((p): p is string => !!p);
  for (const p of paths) if (existsSync(p)) return p;
  for (const c of ["google-chrome", "chromium"]) {
    const found = Bun.which(c);
    if (found) return found;
  }
  return undefined;
}

// The markup TaskCard and KeepSheetCard draw (onhand.tsx, keep.tsx), with the author's real rows.
const btn = (w: string, kind = "secondary") => `<button class="btn ${kind} sm"><span class="lbl">${w}</span></button>`;
const taskCard = (title: string, reason: string, facts: string[], beat: string, acts: string) =>
  `<div class="ocard a-needs_you stopped fin"><a class="task-link omain" href="#"><span class="omark k-needs"><svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7"/></svg></span><span class="otx"><span class="o1"><span class="partner-mark"></span><span class="t">${title}</span></span><span class="o2 needs"><span class="w">${reason}</span></span><span class="ofacts"><span class="facts meta">${facts.map((f) => `<span>${f}</span>`).join("")}</span><span class="stat"><i class="add">+666</i><i class="del">−177</i></span></span></span><span class="obeat still">${beat}</span></a><span class="ocol">${acts}</span></div>`;
const keepCard = (title: string, line: string, beat: string) =>
  `<div class="kp-sheet"><button class="kp-head"><span class="kp-mark" style="width:28px;height:28px"><svg viewBox="0 0 40 40" width="28" height="28"><rect x="11" y="12" width="18" height="21" rx="5"/></svg></span><span class="kp-tx"><span class="kp-title">${title}</span><span class="kp-line">${line}</span><span class="kp-facts"><span class="f">nowledge-co/mem</span></span></span><span class="kp-beat">${beat}</span></button></div>`;
const board = (lang: "zh" | "en", room: "full" | "phone") => {
  const L = strings(lang);
  const acts = `<span class="oacts on">${btn(L.t("onhand.quiet.go"))}${btn(L.t("onhand.quiet.drop"), "text")}</span>`;
  const rows = [
    taskCard("修复 Mem 首次连接遇到 403 的体验 <span class=\"pr\">#11406</span>", "它最后说「PR Babysitter 仍未确认接手 #11408」，之后就停了。接着做，它从这儿接着来。", ["nowledge-co/mem", "haswell"], "12 小时前", acts),
    taskCard("接手 Mem 设置页 PR #11389 并跟到 Tide 合并，这个标题很长很长要占两行才能说完它到底在做什么", "它提了 PR #11389 就停下了，之后没再说话。接着做，它从这儿接着来。", ["nowledge-co/mem", "Nowledge Mem PR Babysitter"], "23 小时前", acts),
  ].join("");
  const wrap = room === "full" ? `<div class="board-wrap"><div class="board-col">` : `<div><div class="board-col">`;
  return `<div class="onhand-list room-${room}">${wrap}<section class="tsec" aria-label="x"><h2><span class="nm">${L.t("lane.needs_you")}</span></h2><div class="tbody"><div class="ocards">${rows}</div></div></section><section class="tsec"><h2><span class="nm">看守中</span></h2><div class="tbody">${keepCard("Nowledge Mem PR Babysitter", "在看 3 个 PR，#11230 在等复审。", "随叫随到")}</div></section></div></div></div>`;
};

const browser = chrome();
if (!browser) {
  test.skip("the one row grid lays out (no Chrome here)", () => {});
} else {
  test("every card's mark, time and actions stand on its title's line, inside the ~760 measure, at 1000, 1180 and 390", () => {
    const cases: [number, "zh" | "en", "full" | "phone"][] = [
      [1000, "zh", "full"],
      [1180, "zh", "full"],
      [1180, "en", "full"],
      [1400, "zh", "full"],
      [390, "zh", "phone"],
    ];
    for (const [w, lang, room] of cases) {
      const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style></head><body style="margin:0;padding:0 16px">${board(lang, room)}<pre id="result"></pre><script>
{
  const bad = [];
  const vw = document.documentElement.clientWidth;
  const line = (el) => { const r = document.createRange(); r.selectNodeContents(el); const rs = [...r.getClientRects()]; return rs[0]; };
  const mid = (r) => r.top + r.height / 2;
  const col = document.querySelector(".board-col").getBoundingClientRect();
  if (${room === "full"} && col.width > 761) bad.push("the measure is " + col.width);
  for (const c of document.querySelectorAll(".ocard")) {
    const title = line(c.querySelector(".o1 .t"));
    const t = mid(title);
    const mark = c.querySelector(".omark").getBoundingClientRect();
    if (Math.abs(mid(mark) - t) > 1.5) bad.push("mark off the title line by " + (mid(mark) - t).toFixed(1));
    const lbl = c.querySelector(".oacts .btn .lbl");
    if (${room === "full"}) {
      const beat = line(c.querySelector(".obeat"));
      if (Math.abs(mid(beat) - t) > 1.5) bad.push("time off the title line by " + (mid(beat) - t).toFixed(1));
      if (Math.abs(mid(lbl.getBoundingClientRect()) - t) > 1.5) bad.push("action off the title line by " + (mid(lbl.getBoundingClientRect()) - t).toFixed(1));
      const last = [...c.querySelectorAll(".oacts .btn")].pop().getBoundingClientRect();
      if (Math.abs(last.right - (c.getBoundingClientRect().right - 12)) > 1.5) bad.push("actions end at " + last.right + " not the card's edge " + c.getBoundingClientRect().right);
    }
    const reason = c.querySelector(".o2").getBoundingClientRect();
    const facts = c.querySelector(".ofacts").getBoundingClientRect();
    if (!(reason.top >= title.bottom - 0.5 && facts.top >= reason.bottom - 0.5)) bad.push("order: title, reason, facts");
    for (const b of c.querySelectorAll(".btn")) { const r = b.getBoundingClientRect(); if (r.right > vw + 0.5) bad.push("button past the edge"); }
  }
  for (const k of document.querySelectorAll(".kp-head")) {
    const t = mid(line(k.querySelector(".kp-title")));
    const m = k.querySelector(".kp-mark").getBoundingClientRect();
    if (Math.abs(mid(m) - t) > 1.5) bad.push("keep mark off its title line by " + (mid(m) - t).toFixed(1));
    if (${room === "full"} && Math.abs(mid(line(k.querySelector(":scope > .kp-beat"))) - t) > 1.5) bad.push("keep time off its title line");
    const tx = k.querySelector(".kp-title").getBoundingClientRect().left;
    const tt = document.querySelector(".ocard .o1").getBoundingClientRect().left;
    if (Math.abs(tx - tt) > 1.5) bad.push("keep title starts at " + tx + ", a task's at " + tt);
  }
  document.getElementById("result").textContent = JSON.stringify({ bad });
}
</script></body></html>`;
      const dir = mkdtempSync(join(tmpdir(), "ducter-grid-"));
      const file = join(dir, "t.html");
      try {
        writeFileSync(file, html);
        const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(dir, "profile")}`, "--virtual-time-budget=2000", `--window-size=${w},900`, "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
        const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(`${run.stdout ?? ""}`);
        if (!m) throw new Error(`Chrome drew no result at ${w}`);
        const got = JSON.parse(m[1]!.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) as { bad: string[] };
        // DUCTER_SHOTS=dir: a picture of the markup as Chrome lays it out, for the review.
        if (process.env.DUCTER_SHOTS) spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--user-data-dir=${join(dir, "profile2")}`, "--force-device-scale-factor=2", `--window-size=${w},760`, `--screenshot=${join(process.env.DUCTER_SHOTS, `grid-web-static-${w}-${lang}.png`)}`, `file://${file}`], { timeout: 30000 });
        expect({ w, lang, bad: got.bad }).toEqual({ w, lang, bad: [] });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 120_000);
}
