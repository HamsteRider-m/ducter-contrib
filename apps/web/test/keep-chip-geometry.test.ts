// D715 (tapnow): a Keep page's chips never draw past their column. The goal chip carried the
// whole end sentence (D650: the head says its end) on one line and ran across 怎么做. The shared
// .tag clips by construction (max-width of its container, ellipsis); the sheet's own chips wrap.
// Rendered under the real app.css in headless Chrome at 1000, 1180 and 1400, zh and en, with the
// real-length end sentence, and every chip on the page checked against its column's box.
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p): p is string => !!p && existsSync(p));

const END = {
  zh: "对接手的 Mem PR 主动维护到可合并：逐条读取 change request 并修好，CI 全绿后交还给你，再通过 Bridge 回话。",
  en: "Keep handed-over Mem PRs actively maintained until each can merge: read every change request, fix it, hand it back when CI is green, and answer over Bridge.",
};

const probe = (w: number, lang: "zh" | "en") => `<!doctype html><html lang="${lang === "zh" ? "zh-CN" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;background:var(--bg)}
#probe{margin:0 auto;width:${w}px;max-width:100%;padding:16px 24px}
</style></head><body>
<div id="probe" class="board">
  <div class="board-wrap">
    <aside class="kp-rail" id="rail">
      <div class="sec-head">看守中</div>
      <button class="k on">
        <span class="kp-rtx"><span class="t">Nowledge Mem PR Babysitter</span><span class="l">随叫随到</span></span>
      </button>
    </aside>
    <div class="board-col" id="col">
      <div class="kp-page wide">
        <div class="kp-main" id="main">
          <header class="kp-ph">
            <span class="kp-mark" aria-hidden="true" style="width:64px;height:64px"></span>
            <div>
              <p class="kick">Nowledge Mem PR Babysitter 看守中</p>
              <h1>Nowledge Mem PR Babysitter</h1>
              <p class="kp-life" id="life">
                <span class="tag on">看守中</span>
                <span class="tag needs">1 个待你处理</span>
                <span class="tag" id="goal">${END[lang]}</span>
                <span class="tag">第 3 轮</span>
                <span class="tag">11 月 19 日起</span>
              </p>
            </div>
          </header>
        </div>
        <div class="kp-side" id="side">
          <div class="sec-head">怎么做</div>
        </div>
      </div>
    </div>
  </div>
  <div class="kp-sheet" id="sheet" style="width:420px">
    <button class="kp-head">
      <span class="kp-tx">
        <span class="kp-title">Nowledge Mem PR Babysitter</span>
        <span class="kp-line">上一轮 14:20：#11030 修好了 lint</span>
        <span class="kp-tally">
          <span class="e">${END[lang]}</span>
          <span>第 3 轮</span>
          <span>跑了 40 分钟</span>
        </span>
      </span>
    </button>
  </div>
  <!-- Another page with chips: an opened task's head (the shared Tag in .standing). -->
  <div class="task-page" id="taskpage" style="width:100%;max-width:760px">
    <div class="task-head" id="thead">
      <div class="head-words">
        <h1>Nowledge Mem PR Babysitter</h1>
        <div class="standing st-working">
          <span class="st-line">
            <span class="tag working" id="taskchip">${END[lang]}</span>
            <span class="when">2 min ago</span>
          </span>
          <span class="st-facts"><span class="who">nowledge-co/mem</span></span>
        </div>
      </div>
    </div>
  </div>
</div>
<script>
window.__keepChips = () => {
  const bad = [];
  const main = document.querySelector('#main').getBoundingClientRect();
  const side = document.querySelector('#side').getBoundingClientRect();
  const life = document.querySelector('#life').getBoundingClientRect();
  const twoCol = side.left > main.left + main.width / 2;
  const near = (name, l, r, bl, br) => {
    if (r > br + 1 || l < bl - 1) bad.push(name + ': ' + l.toFixed(1) + '..' + r.toFixed(1) + ' outside ' + bl.toFixed(1) + '..' + br.toFixed(1));
  };
  for (const el of document.querySelectorAll('#life .tag, #sheet .tag, #sheet .e')) {
    const r = el.getBoundingClientRect();
    if (el.closest('#sheet')) {
      const sheet = document.querySelector('#sheet').getBoundingClientRect();
      near('sheet chip ' + el.className, r.left, r.right, sheet.left, sheet.right);
    } else {
      // A chip lives in the head's chip row: never past its box, and never into the side column.
      near('head chip ' + el.className, r.left, r.right, life.left, life.right);
      if (twoCol && r.right > side.left - 1) bad.push('head chip into the side column: right ' + r.right.toFixed(1) + ' vs side left ' + side.left.toFixed(1));
    }
  }
  // Every single-line label on the page stays inside the window's content box.
  const win = document.documentElement.getBoundingClientRect();
  for (const el of document.querySelectorAll('.tag, .chip-btn, .pill, .btn .lbl, .kp-beat')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > win.right + 1 || r.left < win.left - 1)) bad.push('off-window ' + el.className + ': ' + r.left.toFixed(1) + '..' + r.right.toFixed(1));
  }
  // The goal chip is the one that must clip: its text never fits, its box always does.
  const goal = document.querySelector('#goal').getBoundingClientRect();
  if (goal.width > life.width + 1) bad.push('goal chip wider than its row: ' + goal.width.toFixed(1) + ' > ' + life.width.toFixed(1));
  // The other page with chips: an opened task's head — its state chip stays in the head.
  const thead = document.querySelector('#thead').getBoundingClientRect();
  for (const el of document.querySelectorAll('.task-head .standing .tag')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > thead.right + 1 || r.left < thead.left - 1)) bad.push('task head chip outside its head: ' + r.left.toFixed(1) + '..' + r.right.toFixed(1) + ' vs ' + thead.left.toFixed(1) + '..' + thead.right.toFixed(1));
  }
  return bad;
};
</script></body></html>`;

async function cdp(port: number) {
  for (let i = 0; i < 100; i++) {
    try {
      const v = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl: string };
      if (v.webSocketDebuggerUrl) return v.webSocketDebuggerUrl;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error("Chrome's debugging port never answered");
}

describe("Keep chips stay in their column (tapnow)", () => {
  test("every head and sheet chip at 1000, 1180 and 1400, zh and en", async () => {
    if (!CHROME) return;
    const dir = mkdtempSync(join(tmpdir(), "ducter-keepehip-"));
    const html = join(dir, "probe.html");
    const port = 9500 + Math.floor(Math.random() * 400);
    const proc = spawn(CHROME, [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run",
      "--no-default-browser-check", "--hide-scrollbars", `--remote-debugging-port=${port}`,
      `--user-data-dir=${join(dir, "profile")}`, "about:blank",
    ], { stdio: "ignore" });
    try {
      const ws = new WebSocket(await cdp(port));
      await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("ws")))));
      let id = 0;
      const pend = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
      ws.onmessage = (m) => {
        const msg = JSON.parse(String(m.data));
        if (msg.id && pend.has(msg.id)) {
          const p = pend.get(msg.id)!;
          pend.delete(msg.id);
          msg.error ? p.bad(new Error(JSON.stringify(msg.error))) : p.ok(msg.result);
        }
      };
      const send = (method: string, params: Record<string, unknown> = {}) =>
        new Promise<any>((ok, bad) => {
          const n = ++id;
          pend.set(n, { ok, bad });
          ws.send(JSON.stringify({ id: n, method, params }));
        });
      const { targetId } = await send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      const sc = (m: string, p: Record<string, unknown> = {}) =>
        new Promise<any>((ok, bad) => {
          const n = ++id;
          pend.set(n, { ok, bad });
          ws.send(JSON.stringify({ id: n, method: m, params: p, sessionId }));
        });
      await sc("Page.enable");
      await sc("Runtime.enable");
      for (const w of [1000, 1180, 1400]) {
        for (const lang of ["zh", "en"] as const) {
          writeFileSync(html, probe(w, lang));
          await sc("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: false, screenWidth: w, screenHeight: 900 });
          await sc("Page.navigate", { url: `file://${html}` });
          await Bun.sleep(200);
          const r = await sc("Runtime.evaluate", { expression: "window.__keepChips()", returnByValue: true });
          const bad = r.result?.value as string[];
          expect(bad, `${w}px ${lang}: ${bad?.join("; ")}`).toEqual([]);
        }
      }
    } finally {
      proc.kill();
    }
  });
});