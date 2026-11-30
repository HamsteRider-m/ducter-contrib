// D710: inside a card every line keeps one left edge. A corrected memory's quiet fact
// (改过了 {day} / Fixed {day}) is the shared text button, flush, so when it wraps to its own line
// its words start on the card's left edge — not 10 px right of the facts above it (the text
// button's own padding). The pair behind it starts on the same edge. Rendered under the real
// app.css in headless Chrome at 390 (the phone sheet) and 1180 (the laptop sheet, 600 wide).
import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The card as recall.tsx draws it, with the fact long enough to wrap at both widths. */
const card = () => `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${CSS}</style></head><body>
<div class="scrim"></div><div class="recall-sheet" role="dialog"><div class="past-head"><h2>我想起的这条</h2></div>
<div class="recall-body"><div class="recall-card">
  <span class="recall-mark" aria-hidden="true"></span>
  <span class="recall-text">
    <p class="recall-t">先跑 gofmt -l apps/desktop，列出来的文件用 gofmt -w 格式化再提交</p>
    <span class="facts recall-facts"><span>Claude Code 记下的</span><span>11 月 29 日</span><span><button class="btn text sm flush" type="button" aria-expanded="true"><span class="lbl">改过了 11 月 30 日</span><svg class="chev-g btn-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg></button></span></span>
    <span class="mem-past-pair"><small dir="auto">之前是「Ducter 的 Go 代码提交前先跑 gofmt -l」</small><span class="facts mem-past-who"><span><small>Claude Code 记的</small></span><span><small>11 月 29 日</small></span></span></span>
    <p class="recall-why">我刚才的回答用到了它。</p>
  </span>
</div></div></div>
<pre id="result"></pre>
<script>
function box(sel) { const el = document.querySelector(sel); return el ? el.getBoundingClientRect() : null; }
function textBox(node) { const r = document.createRange(); r.selectNodeContents(node); const b = r.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right }; }
window.__geo = () => {
  const card = box(".recall-card"), text = box(".recall-text"), row = box(".recall-facts");
  const from = textBox(document.querySelectorAll(".recall-facts > span")[0]);
  const fact = textBox(document.querySelector(".recall-facts .lbl"));
  const prev = textBox(document.querySelectorAll(".recall-facts > span")[1]);
  const pair = textBox(document.querySelector(".mem-past-pair > small"));
  const gap = parseFloat(getComputedStyle(document.querySelector(".recall-facts")).columnGap || "0");
  return { textLeft: text.left, rowLeft: row.left, fromLeft: from.left, fromTop: from.top, prevRight: prev.right, factLeft: fact.left, factTop: fact.top, pairLeft: pair.left, gap };
};
</script></body></html>`;

const learned = () => `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${CSS}</style></head><body>
<div class="learned-sheet" role="dialog"><div class="learned-list"><div class="learned-row"><span class="mem-dot"></span>
<div class="learned-text"><p class="learned-t">周报每周四下午发，发给 Nowledge 全组</p>
<span class="facts learned-facts"><span>2 天前</span><span><button class="btn text sm flush" type="button" aria-expanded="true"><span class="lbl">改过了 11 月 30 日</span><svg class="chev-g btn-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg></button></span><span class="learned-ok">✓ 确认过</span></span>
<span class="mem-past-pair"><small dir="auto">之前是「周报每周五下午发，发给 Nowledge 全组」</small><span class="facts mem-past-who"><span><small>你跟我说的</small></span><span><small>11 月 28 日</small></span></span></span>
</div></div></div></div>
<pre id="result"></pre>
<script>
function box(sel) { const el = document.querySelector(sel); return el ? el.getBoundingClientRect() : null; }
function textBox(node) { const r = document.createRange(); r.selectNodeContents(node); const b = r.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right }; }
window.__geo = () => {
  const text = box(".learned-text"), row = box(".learned-facts");
  const first = textBox(document.querySelectorAll(".learned-facts > span")[0]);
  const fact = textBox(document.querySelector(".learned-facts .lbl"));
  const prev = textBox(document.querySelectorAll(".learned-facts > span")[0]);
  const pair = textBox(document.querySelector(".mem-past-pair > small"));
  const gap = parseFloat(getComputedStyle(document.querySelector(".learned-facts")).columnGap || "0");
  return { textLeft: text.left, rowLeft: row.left, firstLeft: first.left, firstTop: first.top, prevRight: prev.right, factLeft: fact.left, factTop: fact.top, pairLeft: pair.left, gap };
};
</script></body></html>`;

// The stylesheet the page loads, read here so the test and the probe share one source.
const CSS = (await Bun.file(join(import.meta.dir, "../static/app.css")).text());

const browser = CHROME ?? (Bun.which("google-chrome") || Bun.which("chromium") || undefined);

function cdp(port: number): Promise<string> {
  return (async () => {
    for (let i = 0; i < 80; i++) {
      try {
        const list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { webSocketDebuggerUrl: string }[];
        if (list.length) return list[0]!.webSocketDebuggerUrl;
      } catch {
        /* opening */
      }
      await sleep(100);
    }
    throw new Error("Chrome did not open its debugger");
  })();
}

interface Geo {
  textLeft: number;
  cardLeft?: number;
  rowLeft: number;
  fromLeft?: number;
  fromTop?: number;
  firstLeft?: number;
  firstTop?: number;
  prevRight: number;
  factLeft: number;
  factTop: number;
  pairLeft: number;
  gap: number;
}

async function measure(html: string, w: number): Promise<Geo> {
  const dir = mkdtempSync(join(tmpdir(), "ducter-mempast-geo-"));
  const file = join(dir, "probe.html");
  writeFileSync(file, html);
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(browser!, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--remote-debugging-port=${port}`, `--user-data-dir=${join(dir, "profile")}`, "about:blank"], { stdio: "ignore" });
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
    await sc("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700, screenWidth: w, screenHeight: 900 });
    await sc("Page.navigate", { url: `file://${file}` });
    await sleep(250);
    const r = await sc("Runtime.evaluate", { expression: "window.__geo()", returnByValue: true });
    await send("Target.closeTarget", { targetId });
    ws.close();
    return r.result?.value as Geo;
  } finally {
    proc.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
}

if (!browser) {
  test.skip("a corrected memory's fact keeps the card's left edge (no Chrome or Chromium here)", () => {});
} else {
  for (const w of [390, 1180]) {
    test(`the fact's words start on the card's left edge at ${w}`, async () => {
      const g = await measure(card(), w);
      // A corrected memory's fact: when it starts its own line, its words are on the card's left
      // edge, level with the facts above; when it sits inline after them, exactly one facts gap
      // parts it (the text button's own padding never adds a second one).
      if (g.factTop > g.fromTop! + 1) {
        expect(g.factLeft, `${w}: the fact's words on the card's left edge`).toBeCloseTo(g.textLeft, 0);
        expect(g.factLeft, `${w}: the fact level with the facts above`).toBeCloseTo(g.fromLeft!, 0);
      } else {
        expect(g.factLeft, `${w}: the inline fact one facts gap after the one before`).toBeCloseTo(g.prevRight + g.gap, 0);
      }
      expect(g.pairLeft, `${w}: the pair's first line on the card's left edge`).toBeCloseTo(g.textLeft, 0);
    });

    test(`the week's line keeps the same left edge at ${w}`, async () => {
      const g = await measure(learned(), w);
      if (g.factTop > g.firstTop! + 1) {
        expect(g.factLeft, `${w}: the week's fact's words on the line's left edge`).toBeCloseTo(g.textLeft, 0);
        expect(g.factLeft, `${w}: the week's fact level with the facts above`).toBeCloseTo(g.firstLeft!, 0);
      } else {
        expect(g.factLeft, `${w}: the week's inline fact one facts gap after the one before`).toBeCloseTo(g.prevRight + g.gap, 0);
      }
      expect(g.pairLeft, `${w}: the week's pair on the same edge`).toBeCloseTo(g.textLeft, 0);
    });
  }
}

test("the quiet text button's flush variant is the shared rule, not a one-off margin", () => {
  expect(CSS).toMatch(/\.btn\.text\.flush \{\s*padding-inline: 0;\s*\}/);
  const src = readFileSync(join(import.meta.dir, "../src/recall.tsx"), "utf8");
  // Both the card and the week's line take the shared variant.
  expect((src.match(/<Btn kind="text" size="sm" flush chev expanded=\{showPast\}/g) ?? []).length).toBe(2);
});
