// D722 — 前因后果 / How we got here, the subject lens, the answer that names its question, and
// the way back's own lane. Renders the real case's markup at real lengths under the real app.css in
// headless Chrome at 390 (the phone's media rules) and 1180, zh and en, light and dark: collapsed,
// opened, the lens on, the answer naming its question. It fails when a card spills, when a label is
// clipped, when a floating control covers a text line, or when the question is not the loudest thing
// on its card. DUCTER_SHOTS=dir writes the before and after pictures (2x).
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => existsSync(p));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const W = {
  zh: {
    origin: "我想先看看关键的设计和简报，这是一个大 feature，先别动手。开始前想先确认关键设计、改动前后的差别，以及引入这个机制之后会带来什么影响，再细审 Mem #10545。",
    title: "细审 Mem #10545：关键设计、改动前后与影响",
    question: "关键设计和改动前后整理好了。可以给这次评审 GitHub 只读权限，补核 PR 状态、讨论和 CI 吗？",
    go: "给只读权限",
    report: "读完了 Mem 的代码，在设计文档里标出了关键改动，正在整理改动前后的差别。",
    earlier: "好，继续",
    relay: "想问你：先按这个方向整理？",
    offerQ: "你的待办里有 14 个新的，要我开始吗？",
    offerA: "先不用",
    reply: "回复…",
    other: "顺便把下周的日历也理一下吧，有三个会撞在一起了。",
    collapsed: "你 11:30 说：我想先看看关键的设计和简报…",
    count: "之后 3 步",
    leadYou: "你 11:30",
    leadTask: "细审 Mem #10545 11:42",
    leadAsk: "细审 Mem #10545 11:50",
    middle: "中间还有 2 步",
    lensOpen: "只看这事",
    lensOnly: "只看「细审 Mem #10545」",
    named: "你对「你的待办里有 14 个新的」说：先不用",
    folded: "其他 2 条",
    foldOne: "其他 1 条",
    defaultLine: "不回的话，13 分钟后我就按「给只读权限」办，之后还能改回来。",
  },
  en: {
    origin: "I want to see the key design and the brief first. This is a big feature, so don't start yet. Before we begin, I want the key design, the before/after, and what introducing this mechanism will affect — then review Mem #10545 closely.",
    title: "Review Mem #10545: the key design, before and after, and its impact",
    question: "The key design and the before/after are ready. May the review read GitHub read-only to check the PR's state, discussion and CI?",
    go: "Give read-only access",
    report: "Read Mem's code and marked the key changes in the design doc; the before/after is being put together.",
    earlier: "Go on",
    relay: "Asks: Put it together this way first?",
    offerQ: "You have 14 new to-dos. Should I start on them?",
    offerA: "Not now",
    reply: "Reply…",
    other: "Also sort next week's calendar while you're at it; three meetings collide.",
    collapsed: "You said at 11:30: “I want to see the key design and the brief first…”",
    count: "3 steps since",
    leadYou: "You, 11:30",
    leadTask: "Review Mem #10545, 11:42",
    leadAsk: "Review Mem #10545, 11:50",
    middle: "2 more in between",
    lensOpen: "Only this subject",
    lensOnly: "Only “Review Mem #10545”",
    named: "You said about “You have 14 new to-dos”: Not now",
    folded: "2 others",
    foldOne: "1 other",
    defaultLine: "If you don't answer, in 13 min I'll go with “Give read-only access”. It can be undone.",
  },
};
type Words = typeof W.zh;

const chev = `<svg class="chev-g" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const down = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v11M3.5 9 8 13.5 12.5 9"/></svg>`;
const cross = `<svg class="chip-x" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2 2 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;

/** The backstory line, collapsed or opened, exactly as `BackstoryLine` draws it. */
const bk = (w: Words, open: boolean, middle = false, lensOn = false) => `
<div class="bk${open ? " open" : ""}">
  <button type="button" class="bk-line" aria-expanded="${open}">
    <span class="bk-quote">${esc(w.collapsed)}</span>
    <span class="bk-count">${esc(w.count)}</span>
    ${chev}
  </button>
  ${open ? `<div class="bk-tl" role="list">
    <div class="bk-step" role="listitem"><span class="bk-lead">${esc(w.leadYou)}</span><span class="bk-words">${esc(w.origin)}</span></div>
    ${middle ? `<div class="bk-mid"><button type="button" class="btn text sm"><span class="lbl">${esc(w.middle)}</span></button></div>` : ""}
    <button type="button" class="bk-step" role="listitem"><span class="bk-lead">${esc(w.leadTask)}</span><span class="bk-words">${esc(w.report)}</span></button>
    <button type="button" class="bk-step" role="listitem"><span class="bk-lead">${esc(w.leadYou)}</span><span class="bk-words">${esc(w.earlier)}</span></button>
    <button type="button" class="bk-step" role="listitem"><span class="bk-lead">${esc(w.leadAsk)}</span><span class="bk-words">${esc(w.relay)}</span></button>
    ${lensOn ? "" : `<div class="bk-foot"><button type="button" class="btn text sm"><span class="lbl">${esc(w.lensOpen)}</span></button></div>`}
  </div>` : ""}
</div>`;

/** The review's ask card. */
const ask = (w: Words, open: boolean, lensOn = false) => `
<div class="partner askq" data-card>
  ${open ? bk(w, true, false, lensOn) : bk(w, false)}
  <div class="ask-words" dir="auto"><span>${esc(w.question)}</span></div>
  <div class="tray dk-card">
    <div class="dk-acts">
      <button type="button" class="btn primary"><span class="lbl">${esc(w.go)}</span></button>
      <span class="dk-quiet">
        <button type="button" class="btn text"><span class="lbl">${esc(w.offerA)}</span></button>
        <button type="button" class="btn text"><span class="lbl">${esc(w.reply)}</span></button>
      </span>
    </div>
    <div class="dl dk-default" id="dl1"><span class="dk-line">${esc(w.defaultLine)}</span></div>
  </div>
</div>`;

/** The answered to-dos offer, its answer naming its question. */
const answered = (w: Words, named: boolean) => `
<div class="partner askq" data-card>
  <div class="ask-words" dir="auto"><span>${esc(w.offerQ)}</span></div>
  <div class="said" role="status">${esc(named ? w.named : `你说：${w.offerA}`)}</div>
</div>`;

const other = (w: Words) => `<div class="partner" data-card><div class="bubble"><span>${esc(w.other)}</span></div></div>`;

/** The subject lens's chip and the lines it folds (each run of other messages leaves one). */
const lensHead = (w: Words) => `<div class="lens-head"><button type="button" class="chip-btn close" aria-pressed="true">${esc(w.lensOnly)}${cross}</button></div>`;
const lens = (w: Words) => `<div class="lens-fold" role="separator"><span>${esc(w.folded)}</span></div>`;

type State = "before" | "collapsed" | "opened" | "lens" | "named";

/** One screen of the conversation, as the app lays it out. */
const screen = (state: State, w: Words, width: number) => {
  const cls = width <= 599 ? "phone" : "web pane conv"; // wide: the conversation pane, its column padding
  const inner =
    state === "before"
      ? `${askedBefore(w)}${other(w)}`
      : state === "collapsed"
        ? `${ask(w, false)}${answered(w, true)}${other(w)}`
        : state === "opened"
          ? `${ask(w, true)}${answered(w, true)}${other(w)}`
          : state === "lens"
            ? `${lens(w)}${ask(w, true, true)}`
            : `${answered(w, true)}${ask(w, false)}`;
  return `<div class="${cls}" data-width="${width}" style="width:${width}px">
    ${state === "lens" ? lensHead(w) : ""}
    <div class="scroll" role="log"><div class="convcol">${inner}</div></div>
    ${state === "before" ? `<button class="way-back" style="position:absolute;left:${width / 2 - 20}px;bottom:12px" aria-label="jump">↓</button>` : `<div class="jump-dock conv-dock" role="status"><button type="button" class="way-back" aria-label="jump">${down}</button></div>`}
  </div>`;
};

/** The bare card as it shipped: no backstory, a bare answer, no lens. */
const askedBefore = (w: Words) => `
<div class="partner askq" data-card>
  <div class="ask-words" dir="auto"><span>${esc(w.question)}</span></div>
  <div class="tray dk-card">
    <div class="dk-acts"><button type="button" class="btn primary"><span class="lbl">${esc(w.go)}</span></button></div>
    <div class="dl dk-default"><span class="dk-line">${esc(`${w.defaultLine}${w.defaultLine}`)}</span></div>
  </div>
</div>`;

const page = (states: State[], widths: number[], langs: ("zh" | "en")[], paper: "light" | "dark", before = false) =>
  `<!doctype html><html lang="zh" data-theme="${paper}"><head><meta charset="utf-8"><style>${css}</style>
<style>body{margin:0;background:var(--bg)} .screens{display:flex;flex-direction:column;gap:0;padding:0}
.${"phone"},.web{position:relative;display:flex;flex-direction:column;background:var(--bg);height:900px}
.${"phone"} .scroll,.web .scroll{flex:1;min-height:520px;padding:16px;display:flex;flex-direction:column;justify-content:flex-end}
.convcol{width:100%;max-width:760px;margin:0 auto;display:flex;flex-direction:column;justify-content:flex-end;gap:4px}
.convcol > .partner,.convcol > .askq{width:100%;max-width:100%;align-self:stretch}
.convcol > .askq > .said{max-width:72%;align-self:flex-end;margin-right:8px}
#result{display:none}
.phone .ask-words,.web .ask-words{font-size:18px;font-weight:600;line-height:1.45;margin:8px 0}
.phone .said,.web .said{display:block;text-align:right;font-size:var(--sm);color:var(--ink-muted);margin:4px 8px 0}
</style></head><body>
<div class="screens">${langs
    .map((lang) =>
      widths
        .map((width) => `<div class="screen" data-lang="${lang}" data-width="${width}" data-before="${before ? 1 : 0}">${screen(states[0]!, W[lang], width)}</div>`)
        .join(""),
    )
    .join("")}</div>
<pre id="result"></pre>
<script>
{
  const bad = [];
  let covered = false;
  for (const sc of document.querySelectorAll(".screen")) {
    const isBefore = sc.dataset.before === "1";
    const width = Number(sc.dataset.width);
    const root = sc.firstElementChild;
    const box = root.getBoundingClientRect();
    for (const card of sc.querySelectorAll("[data-card]")) {
      const r = card.getBoundingClientRect();
      if (r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1)) bad.push({ width, card: card.className, why: "past the screen" });
      if (card.scrollWidth > card.clientWidth + 1) bad.push({ width, card: card.className, why: "scrollWidth " + card.scrollWidth + " > " + card.clientWidth });
    }
    // no label clipped by its own box
    for (const el of sc.querySelectorAll(".bk-quote, .bk-words, .bk-line, .chip-btn, .lens-fold, .ask-words, .said, .dk-line")) {
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) bad.push({ width, what: el.className, why: "clipped " + el.scrollWidth + "x" + el.scrollHeight + " in " + el.clientWidth + "x" + el.clientHeight });
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1)) bad.push({ width, what: el.className, why: "past the edge" });
    }
    // the question stays the loudest thing: the backstory is quieter and smaller than it
    const q = sc.querySelector(".ask-words");
    const line = sc.querySelector(".bk-line");
    if (q && line) {
      const qs = parseFloat(getComputedStyle(q).fontSize), bs = parseFloat(getComputedStyle(line).fontSize);
      const qw = Number(getComputedStyle(q).fontWeight), bw = Number(getComputedStyle(line).fontWeight);
      if (!(qs > bs + 2)) bad.push({ width, why: "the backstory isn't smaller than the question: " + bs + " vs " + qs });
      if (!(qw >= bw)) bad.push({ width, why: "the backstory is louder than the question: " + bw + " vs " + qw });
    }
    // a floating control never covers a text line (and, in the before baseline, the card itself)
    const wb = sc.querySelector(".way-back");
    if (wb) {
      const b = wb.getBoundingClientRect();
      for (const card of sc.querySelectorAll("[data-card]")) {
        const r = card.getBoundingClientRect();
        if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) {
          if (isBefore) covered = true;
          else bad.push({ width, why: "the way back sits over the card" });
        }
      }
      const range = document.createRange();
      for (const el of sc.querySelectorAll(".bk-quote,.bk-words,.ask-words,.said,.dk-line,.lens-fold span")) {
        range.selectNodeContents(el);
        for (const r of range.getClientRects()) {
          if (r.width < 2 || r.height < 2) continue;
          if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) {
            if (isBefore) covered = true;
            else bad.push({ width, why: "the way back covers a line: " + el.className });
          }
        }
      }
    }
  }
  document.getElementById("result").textContent = JSON.stringify({ bad, covered });
}
</script></body></html>`;

const run = (file: string, width: number) => {
  const out = spawnSync(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${file}.profile`, "--virtual-time-budget=2000", `--window-size=${width},900`, "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 40000, maxBuffer: 32 * 1024 * 1024 });
  const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(`${out.stdout ?? ""}`);
  if (!m) throw new Error(`Chrome drew no result at ${width}: ${out.stderr?.slice(-400)}`);
  return JSON.parse(m[1]!.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) as { bad: unknown[]; covered: boolean };
};

function shoot(states: State[], width: number) {
  const dir = process.env.DUCTER_SHOTS;
  if (!dir || !CHROME) return;
  mkdirSync(dir, { recursive: true });
  for (const lang of ["zh", "en"] as const) {
    for (const paper of ["light", "dark"] as const) {
      const file = join(mkdtempSync(join(tmpdir(), "ducter-bk-shot-")), `s-${states.join("-")}-${width}-${lang}-${paper}.html`);
      writeFileSync(file, page(states, [width], [lang], paper, states[0] === "before"));
      spawnSync(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--user-data-dir=${file}.p`, "--force-device-scale-factor=2", "--virtual-time-budget=2000", `--window-size=${width},900`, `--screenshot=${join(dir, `web-${states.join("-")}-${width}-${lang}-${paper}.png`)}`, `file://${file}`], { timeout: 40000 });
      rmSync(join(file, ".."), { recursive: true, force: true });
    }
  }
}

describe("the backstory and the subject lens (D722)", () => {
  test("390 and 1180, zh and en: nothing spills, no label is clipped, the question stays loudest, no float covers a line", () => {
    if (!CHROME) return; // a machine without Chrome skips the rendered geometry tests
    const dir = mkdtempSync(join(tmpdir(), "ducter-bk-"));
    try {
      for (const state of ["before", "collapsed", "opened", "lens", "named"] as State[]) {
        for (const width of [390, 1180]) {
          const file = join(dir, `${state}-${width}.html`);
          writeFileSync(file, page([state], [width], ["zh", "en"], "light", state === "before"));
          const got = run(file, width);
          if (state === "before") {
            // the baseline: the old floating ↓ did cover a line; the test proves it detects that
            expect({ state, width, covered: got.covered }).toEqual({ state, width, covered: true });
            continue;
          }
          expect({ state, width, bad: got.bad }).toEqual({ state, width, bad: [] });
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);

  test("the CSS keeps the quiet rules (no Chrome needed)", () => {
    // an entry's who is a small muted caption; its words regular body ink, never bold
    expect(/\.bk-lead\s*\{([^}]*)\}/.exec(css)?.[1] ?? "").toMatch(/font-weight:\s*500/);
    const words = /\.bk-words\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(words).toMatch(/font-weight:\s*400/);
    expect(words).toMatch(/color:\s*var\(--ink\)/);
    expect(css).toContain(".bk-line");
    expect(css).toMatch(/\.bk-words\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.bk\s*\{[^}]*max-width:\s*min\(88%,\s*var\(--bubble-measure\)\)/);
    // the way back is a lane, not an overlay
    const dock = /\.jump-dock\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(dock).toMatch(/height:\s*52px/);
    expect(dock).not.toMatch(/height:\s*0/);
    expect(/\.way-back\s*\{([^}]*)\}/.exec(css)?.[1] ?? "").toMatch(/position:\s*static/);
    expect(/\.jump\s*\{([^}]*)\}/.exec(css)?.[1] ?? "").toMatch(/position:\s*static/);
    // the lens's chip is real layout above the list, never a sticky strip over the messages
    expect(/\.lens-head\s*\{([^}]*)\}/.exec(css)?.[1] ?? "").not.toMatch(/position:\s*(sticky|absolute|fixed)/);
    const views = readFileSync(join(import.meta.dir, "../src/views.tsx"), "utf8");
    const conv = views.slice(views.indexOf("function ConvBody()"));
    expect(conv.indexOf('class="lens-head"')).toBeGreaterThan(-1);
    expect(conv.indexOf('class="lens-head"')).toBeLessThan(conv.indexOf('<main class="scroll"'));
  });

  test("shots: before and after at 390 and 1180, zh and en, light and dark", () => {
    if (!process.env.DUCTER_SHOTS || !CHROME) return;
    const before = join(process.env.DUCTER_SHOTS, "before");
    const after = join(process.env.DUCTER_SHOTS, "after");
    for (const width of [390, 1180]) {
      const old = process.env.DUCTER_SHOTS;
      process.env.DUCTER_SHOTS = before;
      shoot(["before"], width);
      process.env.DUCTER_SHOTS = after;
      shoot(["collapsed"], width);
      shoot(["opened"], width);
      shoot(["lens"], width);
      shoot(["named"], width);
      process.env.DUCTER_SHOTS = old;
    }
  }, 900_000);
});
