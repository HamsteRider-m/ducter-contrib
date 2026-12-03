// The shared find field (FindField, D663; the Mac's findBox) in headless Chrome under the real
// app.css and its fonts: the lens's ink and the words' ink on one middle line within 1 px, and
// the space from the lens's right ink edge to the first character's left ink edge the field's own
// gap (8), within 1 px. Measured on the rendered pixels at 2x, at 390 (a finger) and 1000, zh and
// en, light and dark, the placeholder and typed words: a padding beside the input or a line box
// that sits its words lower than its middle shows as it does to the eye.
//
// FINDALIGN_WEB_SHOTS=<dir> also writes each state's window and a 2x crop of the field there.
import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const stat = join(import.meta.dir, "../static");
const css = readFileSync(join(stat, "app.css"), "utf8");
const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p): p is string => !!p && existsSync(p));

// The component's own marks, as controls.tsx draws them (JSX attributes are HTML's here).
const src = readFileSync(join(import.meta.dir, "../src/controls.tsx"), "utf8");
const comp = src.slice(src.indexOf("export function FindField"));
const marks = [...comp.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((m) => m[0]);
const lens = marks[0]!;
const cross = marks[1]!;

const words = {
  zh: { title: "设置", label: "找设置", typed: "免打扰" },
  en: { title: "Settings", label: "Find a setting", typed: "quiet" },
} as const;

const probe = (w: number, lang: "zh" | "en", dark: boolean, typed: boolean) => {
  const t = words[lang];
  return `<!doctype html><html lang="${lang === "zh" ? "zh-CN" : "en"}" data-theme="${dark ? "dark" : "light"}"><head><meta charset="utf-8">
<base href="file://${stat}/"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;height:auto;background:var(--bg)}
#probe{margin:0 auto;width:${w < 700 ? w : 608}px;max-width:100%;height:auto;max-height:none;overflow:visible;position:static;translate:none;padding:0 16px;box-sizing:border-box}
</style></head><body>
<div id="probe" class="sheet"><div class="set-page">
  <h2>${t.title}</h2>
  <label class="find-field set-find" id="field">${lens}<input type="search" placeholder="${t.label}" aria-label="${t.label}" value="${typed ? t.typed : ""}">${typed ? `<button type="button" class="find-clear" aria-label="Clear">${cross}</button>` : ""}</label>
</div></div>
<script>
window.__ink = (url) => new Promise((ok) => {
  const img = new Image();
  img.onload = () => {
    const s = 2;
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const field = document.getElementById('field').getBoundingClientRect();
    const input = document.querySelector('#field input').getBoundingClientRect();
    const mid = field.top + field.height / 2;
    const x0 = Math.round((field.left + 12) * s), x1 = Math.round(input.right * s);
    const y0 = Math.round((mid - 12) * s), y1 = Math.round((mid + 12) * s);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const at = (x, y) => (y * c.width + x) * 4;
    const gi = at(Math.round(input.left * s) + 1, y0);
    const off = (x, y) => { const i = at(x, y); return Math.abs(d[i] - d[gi]) + Math.abs(d[i+1] - d[gi+1]) + Math.abs(d[i+2] - d[gi+2]) > 60; };
    const runs = [];
    let cur = null, blank = 0;
    for (let x = x0; x < x1; x++) {
      let a = -1, b = -1;
      for (let y = y0; y < y1; y++) if (off(x, y)) { if (a < 0) a = y; b = y; }
      if (a < 0) { blank++; continue; }
      if (!cur || blank >= 6) { cur = { x0: x, x1: x, y0: a, y1: b }; runs.push(cur); }
      else { cur.x1 = x; cur.y0 = Math.min(cur.y0, a); cur.y1 = Math.max(cur.y1, b); }
      blank = 0;
    }
    const left = Math.round(input.left * s);
    const glyph = runs.filter((r) => r.x1 < left).pop();
    const ws = runs.filter((r) => r.x1 >= left);
    const wd = ws.length ? ws.reduce((m, r) => ({ x0: m.x0, x1: r.x1, y0: Math.min(m.y0, r.y0), y1: Math.max(m.y1, r.y1) })) : null;
    ok({ glyph, words: wd, runs, field: { x: field.left, y: field.top, w: field.width, h: field.height } });
  };
  img.src = url;
});
</script></body></html>`;
};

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

test("the find field's lens and words share a middle line and the gap, at 390 and 1000 (D663)", async () => {
  if (!CHROME) return;
  const shots = process.env.FINDALIGN_WEB_SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), "ducter-findalign-"));
  const html = join(dir, "probe.html");
  const port = 9800 + Math.floor(Math.random() * 150);
  const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`, `--user-data-dir=${join(dir, "profile")}`, "about:blank"], { stdio: "ignore" });
  const bad: string[] = [];
  const noCjk: string[] = [];
  try {
    const ws = new WebSocket(await cdp(port));
    await new Promise<void>((ok, no) => ((ws.onopen = () => ok()), (ws.onerror = () => no(new Error("ws")))));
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
    let sessionId = "";
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<any>((ok, no) => {
        const n = ++id;
        pend.set(n, { ok, bad: no });
        ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    sessionId = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    await send("Page.enable");
    await send("Runtime.enable");
    for (const w of [390, 1000]) {
      const touch = w < 700;
      for (const lang of ["zh", "en"] as const) {
        for (const dark of [false, true]) {
          for (const typed of [false, true]) {
            writeFileSync(html, probe(w, lang, dark, typed));
            await send("Emulation.setDeviceMetricsOverride", { width: w, height: 240, deviceScaleFactor: 2, mobile: touch, screenWidth: w, screenHeight: 240 });
            await send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
            await send("Page.navigate", { url: `file://${html}` });
            await Bun.sleep(300);
            await send("Runtime.evaluate", { expression: "document.fonts.ready.then(() => true)", awaitPromise: true });
            const png = await send("Page.captureScreenshot", { format: "png" });
            const r = await send("Runtime.evaluate", { expression: `window.__ink("data:image/png;base64,${png.data}")`, awaitPromise: true, returnByValue: true });
            const k = r.result?.value as { glyph?: Run; words?: Run | null; runs: Run[]; field: { x: number; y: number; w: number; h: number } };
            const what = `${w} ${lang} ${dark ? "dark" : "light"} ${typed ? "typed" : "empty"}`;
            if (shots) {
              const name = `web-${w}-${lang}-${dark ? "dark" : "light"}-${typed ? "typed" : "empty"}`;
              writeFileSync(join(shots, `${name}.png`), Buffer.from(png.data, "base64"));
              const f = k.field;
              const crop = await send("Page.captureScreenshot", { format: "png", clip: { x: f.x - 8, y: f.y - 8, width: f.w + 16, height: f.h + 16, scale: 1 } });
              writeFileSync(join(shots, `${name}-field-2x.png`), Buffer.from(crop.data, "base64"));
            }
            // A machine with no CJK font (the Linux CI runner) draws no ink for 找设置: only the lens is
            // found. That says nothing about alignment, so zh is skipped there and said; en still holds.
            if (lang === "zh" && k.runs.length === 1) {
              if (!noCjk.includes(what)) noCjk.push(what);
              continue;
            }
            if (!k.glyph || !k.words) {
              bad.push(`${what}: no lens and words: ${JSON.stringify(k.runs)}`);
              continue;
            }
            const d = (k.glyph.y0 + k.glyph.y1 - k.words.y0 - k.words.y1) / 4;
            if (Math.abs(d) > 1) bad.push(`${what}: the lens's ink middle is ${d} px off the words' (${JSON.stringify(k.glyph)} ${JSON.stringify(k.words)})`);
            const gap = (k.words.x0 - k.glyph.x1 - 1) / 2;
            if (Math.abs(gap - 8) > 1) bad.push(`${what}: ${gap} px from the lens's ink to the first character's, want 8`);
          }
        }
      }
    }
    ws.close();
  } finally {
    proc.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
  if (noCjk.length) console.warn(`find-field-align: no CJK font on this machine; zh not measured (${noCjk.length} cases)`);
  expect(bad).toEqual([]);
}, 120000);

type Run = { x0: number; x1: number; y0: number; y1: number };
