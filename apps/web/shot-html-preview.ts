// #395: an HTML file read as its page in the file viewer, in headless Chrome over CDP: the task's
// coverage report rendered and as its source, and the release notes the person sent (its font from
// the web doesn't load, and the viewer says so); at 1180 and 390, zh and en, light and dark, 2x,
// into .shots/html-preview/web. It also checks, in the real app: the frame's sandbox, the switch,
// and a link clicked inside the page opening outside (a new tab with no opener), nothing inside.
//
//   bun run build:web && bun apps/web/shot-html-preview.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "html-preview", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, "/usr/bin/google-chrome"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const checks: string[] = [];
const check = (ok: boolean, what: string) => {
  checks.push(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) process.exitCode = 1;
};

async function demo(lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `html-preview-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo-file.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_PAGE: "1" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => (proc.kill("SIGKILL"), rmSync(dataDir, { recursive: true, force: true })) };
    } catch {}
    await sleep(120);
  }
  throw new Error("demo did not start");
}

async function session() {
  const prof = mkdtempSync(join(tmpdir(), "html-preview-cdp-"));
  const chrome = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--hide-scrollbars", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "about:blank"], { stdio: "ignore" });
  let wsUrl = "";
  for (let i = 0; i < 300 && !wsUrl; i++) {
    try {
      const [p, path] = readFileSync(join(prof, "DevToolsActivePort"), "utf8").split("\n");
      if (p && path) wsUrl = `ws://127.0.0.1:${p.trim()}${path.trim()}`;
    } catch {}
    if (!wsUrl) await sleep(100);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((ok) => (ws.onopen = () => ok()));
  let id = 0;
  const pend = new Map<number, (v: any) => void>();
  const events: any[] = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(String(m.data));
    if (msg.id && pend.has(msg.id)) pend.get(msg.id)!(msg.error ? { error: msg.error } : msg.result), pend.delete(msg.id);
    else events.push(msg);
  };
  const raw = (method: string, params: Record<string, unknown> = {}, sessionId?: string) =>
    new Promise<any>((ok) => {
      const n = ++id;
      pend.set(n, ok);
      ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  return { raw, events, close: () => (ws.close(), chrome.kill("SIGKILL"), rmSync(prof, { recursive: true, force: true })) };
}

async function shoot(lang: "zh" | "en", port: number) {
  const s = await session();
  try {
    for (const w of [1180, 390]) {
      for (const dark of [false, true]) {
        const { targetId } = await s.raw("Target.createTarget", { url: "about:blank" });
        const { sessionId } = await s.raw("Target.attachToTarget", { targetId, flatten: true });
        const sc = (m: string, p: Record<string, unknown> = {}) => s.raw(m, p, sessionId);
        const js = async (e: string) => (await sc("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.value;
        await sc("Page.enable");
        await sc("Runtime.enable");
        await sc("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
        await sc("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: w < 500 });
        await sc("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
        await sc("Page.navigate", { url: `http://127.0.0.1:${port}/app` });
        await sleep(900);
        await js(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.notify.asked", "1")`);
        await sc("Page.reload", { ignoreCache: true });
        await sleep(2600);
        const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
        const snap = async (name: string) => {
          await sleep(500);
          const png = await sc("Page.captureScreenshot", { format: "png" });
          writeFileSync(join(OUT, `${name}-${tag}.png`), Buffer.from(png.data, "base64"));
        };
        // The conversation with both pages' cards.
        await js(`document.querySelector('[data-file]')?.scrollIntoView({block:"end"})`);
        await snap("conversation");
        // The task's report, rendered.
        const opened = await js(`(() => { const c = [...document.querySelectorAll('[data-file]')].find((e) => /coverage|覆盖率/.test(e.textContent)); c?.click(); return !!c; })()`);
        check(opened, `${tag}: the report's card opens`);
        await sleep(1800);
        const sb = await js(`(() => { const f = document.querySelector('.fv-page-frame'); return f && { sandbox: f.getAttribute('sandbox'), src: f.getAttribute('src') }; })()`);
        check(sb?.sandbox === "allow-scripts" && /&page=1$/.test(sb?.src ?? ""), `${tag}: the page in a frame sandboxed "allow-scripts" at its page address (${JSON.stringify(sb)})`);
        await snap("report-rendered");
        // A link clicked inside the page opens outside: recorded at window.open, the frame unmoved.
        if (w === 1180 && !dark) {
          await js(`window.__opened = []; window.open = (...a) => (window.__opened.push(a), null)`);
          const frameSession = s.events.filter((e) => e.method === "Target.attachedToTarget" && e.params.targetInfo.type === "iframe").pop()?.params.sessionId;
          if (frameSession) {
            await s.raw("Runtime.evaluate", { expression: `document.querySelector("footer a").click()`, userGesture: true }, frameSession);
            await sleep(400);
            const o = await js(`window.__opened`);
            check(JSON.stringify(o) === JSON.stringify([["https://github.com/wey-gu/ducter/issues/395", "_blank", "noopener,noreferrer"]]), `${tag}: a link in the page opens outside (${JSON.stringify(o)})`);
            const still = (await s.raw("Runtime.evaluate", { expression: "location.pathname + location.search.replace(/k=[^&]*/, 'k=…')", returnByValue: true }, frameSession)).result?.value;
            check(/^\/media\/[0-9a-f]{64}\?k=…&page=1$/.test(still ?? ""), `${tag}: the frame stays on the page (${still})`);
          } else check(false, `${tag}: no frame target to click in`);
        }
        // 看原文: its source, with colours and line numbers.
        await js(`document.querySelector('.fv-toggle')?.click()`);
        await sleep(600);
        const src = await js(`({ frame: !!document.querySelector('.fv-page-frame'), code: !!document.querySelector('.fv-code'), label: document.querySelector('.fv-toggle')?.textContent })`);
        check(!src.frame && src.code && src.label === (lang === "zh" ? "看排版" : "Show formatted"), `${tag}: 看原文 shows the source (${JSON.stringify(src)})`);
        await snap("report-source");
        await js(`document.querySelector('.fv-toggle')?.click()`);
        await sleep(400);
        check(await js(`!!document.querySelector('.fv-page-frame')`), `${tag}: 看排版 brings the page back`);
        await js(`document.querySelector('.fv-x')?.click()`);
        await sleep(700);
        // The release notes the person sent: its web font doesn't load, said once.
        await js(`(() => { const c = [...document.querySelectorAll('[data-file]')].find((e) => /release-notes/.test(e.textContent)); c?.click(); })()`);
        await sleep(1800);
        const out = await js(`document.querySelector('.fv-out')?.textContent`);
        check(!!out, `${tag}: the sent page says what doesn't load (${out})`);
        await snap("sent-rendered");
        await sc("Target.closeTarget", { targetId });
        console.log(tag);
      }
    }
  } finally {
    s.close();
  }
}

for (const [lang, port] of [["zh", 7843], ["en", 7844]] as const) {
  const d = await demo(lang, port);
  try {
    await shoot(lang, d.port);
  } finally {
    d.kill();
  }
}
console.log(checks.join("\n"));
