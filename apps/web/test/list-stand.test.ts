// D676 (research/247 §5, "The List stands on its own") on the web: the views are reachable
// and removable on a one-project board; the row keeps a PR's other holders; a batch's answer says
// what it did not do and why; the phone's List picks by a tap once picking started, and its bar
// fits 320 and 390 (Chrome lays the real app.css out).
import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";
import { bulkSaid } from "../src/bulk-said.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const listSrc = readFileSync(join(import.meta.dir, "../src/onhand-list.tsx"), "utf8");
const now = Date.now();
const iso = (ms: number) => new Date(now + ms).toISOString();
const HOUR = 3600_000;
const ATT = ["needs_you", "working", "working", "blocked", "done", "done"];

/** Twelve tasks, all in one repository: no project column. The first holds a PR Codex wrote. */
function oneProject() {
  return Array.from({ length: 12 }, (_, i) => ({
    taskId: `t${i}`,
    persona: "default",
    title: i === 0 ? "跟进 #11230：远程访问设置重构，等 hawkingrei 复审" : `Task ${i} on mem`,
    place: { kind: "repo", device: ["local", "haswell"][i % 2], repoPath: "/w/mem", branch: `b${i}` },
    harness: "codex",
    attention: ATT[i % ATT.length],
    residency: "warm",
    openedAt: iso(-(i + 1) * HOUR),
    updatedAt: iso(-i * 60_000),
    projectKey: "github.com/nowledge-co/mem",
    projectName: "mem",
    ...(i === 0 ? { holders: [{ role: "author", harness: "codex", device: "haswell" }] } : {}),
  }));
}

// Every test here swaps the app's store, words and send: put them back after, so a later file starts
// from the app it expects (onhand.test.ts read this file's tasks once, CI 0.1.106).
const restore: (() => void)[] = [];
beforeAll(async () => {
  const { A } = await import("../src/app.ts");
  const was = { S: A.S, L: A.L, send: A.send };
  restore.push(() => Object.assign(A, was));
});
afterAll(() => restore.forEach((f) => f()));

async function board(lang: "zh" | "en" = "zh") {
  const { A } = await import("../src/app.ts");
  const l = await import("../src/onhand-list.tsx");
  const oh = await import("../src/onhand.tsx");
  const { Store } = await import("../src/store.ts");
  A.S = new Store();
  A.L = strings(lang);
  const sent: unknown[] = [];
  A.send = (f: unknown) => void sent.push(f);
  A.S.welcomed = true;
  A.receive({ t: "on_hand", onHand: { tasks: oneProject(), counts: { needs_you: 0, working: 0, waiting: 0, done_today: 0 }, waiters: [], missed: [] } } as never);
  A.receive({ t: "view_saved", views: [{ id: "v_morning", name: "早上先看", filter: { state: "waiting" }, sort: "age", mode: "list" }] } as never);
  return { A, l, oh, sent, tasks: l.listTasks(A.S.tasks.values()) };
}

describe("views on a one-project board", () => {
  test("no project column, and the views are still offered, the person's own among them", async () => {
    const { l, oh, tasks } = await board();
    expect(oh.lensOn(oh.lensGroups())).toBe(false);
    expect(l.savedViews(tasks).map((v) => v.id)).toContain("v_morning");
    // The List's own Views chip draws them on every board (not only inside LensColumn).
    expect(listSrc).toContain('class="filter-chip views-chip"');
    expect(listSrc).toMatch(/A\.viewSave\(v, true\)/);
  });

  test("Remove sends remove:true, its Undo the same view back", async () => {
    const { A, sent } = await board();
    A.viewSave({ id: "v_morning", name: "早上先看", filter: { state: "waiting" }, sort: "age", mode: "list" }, true);
    expect(sent.at(-1)).toMatchObject({ t: "view_save", remove: true, view: { id: "v_morning" } });
  });

  test("its words in both languages; at 40, Save as view says where to remove one", () => {
    for (const lang of ["zh", "en"] as const) {
      const L = strings(lang);
      for (const k of ["onhand.view.remove", "onhand.view.remove.head", "onhand.view.removed", "onhand.view.full", "onhand.sel.start", "onhand.sel.done", "onhand.sel.hint"]) expect(L.t(k)).not.toBe(k);
    }
    expect(strings("zh").t("onhand.view.full", 40)).toBe("已经存了 40 个视图，先在「视图」里移除一个。");
    expect(listSrc).toContain("A.S.views.length >= VIEWS_MAX");
  });
});

describe("the row keeps a PR's other holders", () => {
  test("zh and en, each its own fact, in the row's name too", async () => {
    const { l, oh, tasks } = await board();
    const t0 = tasks.find((x) => x.id === "t0")!;
    expect(oh.holderFacts(t0).filter(Boolean)).toEqual(["作者：haswell 上的 Codex"]);
    const { A } = await board("en");
    expect(oh.holderFacts(A.S.tasks.get("t0")!).filter(Boolean)).toEqual(["By Codex on haswell"]);
    expect(l.listGrid(390).compact).toBe(true);
    // Never joined: the holders are spans of their own after the title.
    expect(listSrc).toContain('class="c-holder"');
    expect(listSrc).not.toMatch(/holders\.join\(" · "\)/);
  });
});

describe("a batch says what it did not do", () => {
  const zh = strings("zh");
  const en = strings("en");
  const t = (L: typeof zh) => (k: string, ...a: unknown[]) => L.t(k, ...a);
  const n = (L: typeof zh) => (k: string, c: number, ...a: unknown[]) => L.n(k, c, ...a);

  test("eight working ended: never 结束了 0 个", () => {
    expect(bulkSaid({ op: "end", done: 0, pending: 8, skips: [] }, t(zh), n(zh))).toEqual({ head: "8 个正在做，做完这一轮就结束", lines: [], undo: true });
    expect(bulkSaid({ op: "end", done: 0, pending: 1, skips: [] }, t(en), n(en)).head).toBe("1 is working and ends when this round ends");
  });

  test("done, pending and each skip reason on its own line", () => {
    const r = bulkSaid({ op: "end", done: 3, pending: 2, skips: [{ why: "imported", n: 1 }] }, t(zh), n(zh));
    expect(r).toEqual({ head: "结束了 3 个", lines: ["2 个正在做，做完这一轮就结束", "1 个是别的应用里的会话，没动"], undo: true });
    const m = bulkSaid({ op: "move", done: 2, pending: 0, skips: [{ why: "finished", n: 2 }, { why: "refused", n: 1 }] }, t(en), n(en));
    expect(m).toEqual({ head: "Moved 2", lines: ["2 already finished, left as they were", "1 didn't go through and is as it was"], undo: true });
  });

  test("nothing done: says so, with the reason, and offers no Undo", () => {
    expect(bulkSaid({ op: "pause", done: 0, pending: 0, skips: [{ why: "idle", n: 3 }] }, t(zh), n(zh))).toEqual({ head: "一个也没动", lines: ["3 个没在做，不用暂停"], undo: false });
  });

  test("Move and Reassign name the finished they will leave", async () => {
    const { l, tasks } = await board();
    const sel = tasks.filter((x) => ["t3", "t4", "t5"].includes(x.id));
    expect(l.bulkAskWords({ op: "move", device: "haswell" }, sel, "haswell")).toBe("把 1 个换到 haswell 上？2 个已经做完，不动。");
    expect(l.bulkAskWords({ op: "reassign", harness: "pi" }, sel, "pi")).toBe("把 1 个换给 pi 做？2 个已经做完，不动。");
  });

  test("every reason has words in both languages", () => {
    for (const why of ["finished", "idle", "busy", "imported", "refused"]) {
      for (const L of [zh, en]) expect(L.t(`onhand.bulk.skip.${why}`, 2)).not.toBe(`onhand.bulk.skip.${why}`);
    }
  });
});

describe("the phone picks by a tap", () => {
  test("A held row starts picking; then a tap picks and a second lets go; leaving picking clears", async () => {
    const { oh } = await board();
    const L = oh.L;
    L.mode = "list";
    const click = () => ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false }) as MouseEvent;
    expect(oh.pickClick(click(), "t1", "phone")).toBe(false); // not picking: a tap opens
    L.picking = true;
    expect(oh.pickClick(click(), "t1", "phone")).toBe(true);
    expect(L.sel.has("t1")).toBe(true);
    expect(oh.pickClick(click(), "t1", "phone")).toBe(true);
    expect(L.sel.has("t1")).toBe(false);
    L.picking = false;
    L.sel.clear();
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

const btn = (w: string, kind = "secondary") => `<button class="btn ${kind} sm"><span class="lbl">${w}</span></button>`;
const bar = (lang: "zh" | "en") => {
  const L = strings(lang);
  const acts = ["onhand.bulk.end", "onhand.bulk.pause", "onhand.bulk.continue", "onhand.bulk.move", "onhand.bulk.reassign", "onhand.bulk.drop"].map((k) => btn(L.t(k))).join("");
  return `<div class="sel-bar phone" role="toolbar"><div class="sel-bar-head"><b>${L.t("onhand.sel.n", 12)}</b><span class="grow"></span>${btn(L.t("onhand.sel.done"), "text")}</div><div class="sel-bar-acts">${acts}</div></div>`;
};
const ask = (lang: "zh" | "en") => {
  const L = strings(lang);
  return `<div class="sel-bar phone" role="toolbar"><div class="sel-bar-head"><b>${L.t("onhand.sel.n", 12)}</b><span class="grow"></span>${btn(L.t("onhand.sel.done"), "text")}</div><div class="sel-bar-acts"><span class="bulk-ask">${L.t("onhand.bulk.ask.move.skip", 9, "MacBook Pro M3", 3)}</span>${btn(L.t("onhand.bulk.go"))}${btn(L.t("onhand.bulk.cancel"), "text")}</div></div>`;
};
const row = `<div role="row" class="table-row lrow s-working" style="--list-grid:20px minmax(160px, 2.2fr) 104px 84px 92px 68px minmax(120px, 1.4fr) 112px"><span class="c-state"></span><span class="c-title"><span class="c-title-t">跟进 #11230：远程访问设置重构，等 hawkingrei 复审</span><span class="c-holder">作者：MacBook Pro M3 上的 Kimi Code CLI</span></span><span class="c-project">openclaw-memory-integration-experiments</span><span class="c-computer">haswell</span><span class="c-agent">Codex</span><span class="c-age">44 分钟前</span><span class="c-step">在等 CI。</span><span class="c-pr"><b>#11230</b><span class="c-pr-w">检查 6/11</span></span></div>`;

const browser = chrome();
if (!browser) {
  test.skip("the phone's bar fits 320 and 390 (no Chrome here)", () => {});
} else {
  test("the phone's bar fits 320 and 390, every action 44 tall; a holder's row stays 40 at 1000 and 1180", () => {
    const cases: [number, string][] = [
      [320, bar("zh")],
      [320, bar("en")],
      [390, bar("en")],
      [320, ask("zh")],
      [320, ask("en")],
      [390, ask("zh")],
      [1000, `<div class="onhand-list-table" style="width:952px"><div class="otable">${row}</div></div>`],
      [1180, `<div class="onhand-list-table" style="width:840px"><div class="otable">${row}</div></div>`],
    ];
    for (const [w, html0] of cases) {
      const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style></head><body style="margin:0">${html0}<pre id="result"></pre><script>
{
  const bad = [];
  const vw = document.documentElement.clientWidth;
  for (const el of document.querySelectorAll(".sel-bar, .sel-bar .btn, .lrow, .c-holder, .c-title-t")) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 0.5 || r.left < -0.5) bad.push(el.className + " runs " + r.left.toFixed(1) + ".." + r.right.toFixed(1) + " of " + vw);
  }
  for (const el of document.querySelectorAll(".sel-bar.phone .btn")) {
    const h = el.getBoundingClientRect().height;
    if (h < 43.5) bad.push("button '" + el.textContent + "' is " + h + " tall");
    const lbl = el.querySelector(".lbl") || el;
    if (el.scrollWidth > el.clientWidth + 1 || lbl.scrollWidth > lbl.clientWidth + 1) bad.push("button '" + el.textContent + "' cut");
  }
  const b = document.querySelector(".sel-bar.phone");
  if (b && b.getBoundingClientRect().height > 230) bad.push("the bar is " + b.getBoundingClientRect().height + " tall");
  for (const el of document.querySelectorAll(".lrow")) {
    if (Math.abs(el.getBoundingClientRect().height - 40) > 0.5) bad.push("row " + el.getBoundingClientRect().height);
    const hd = el.querySelector(".c-holder");
    if (hd && hd.getBoundingClientRect().width < 60) bad.push("the holder is hidden: " + hd.getBoundingClientRect().width);
  }
  document.getElementById("result").textContent = JSON.stringify({ bad });
}
</script></body></html>`;
      const dir = mkdtempSync(join(tmpdir(), "ducter-liststand-"));
      const file = join(dir, "t.html");
      try {
        writeFileSync(file, html);
        const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(dir, "profile")}`, "--virtual-time-budget=2000", `--window-size=${w},900`, "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
        const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(`${run.stdout ?? ""}`);
        if (!m) throw new Error(`Chrome drew no result at ${w}`);
        const got = JSON.parse(m[1]!.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) as { bad: string[] };
        expect({ w, bad: got.bad }).toEqual({ w, bad: [] });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 120_000);
}
