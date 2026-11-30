// D-PENDING (native feel) shots, from the real web client on the demo home, as a phone (390, touch,
// 2x): a long press on a button (no selection, no callout), a long press on a partner's message
// (Ducter's own menu, then 选择文字 / Select text with the words selected), and the home cut off
// (CDP offline): the last screen at once, then a tap on Send. zh and en, light and dark. "before"
// serves main's app.css in place of this one, so the long press shows what it did.
//   bun apps/web/shot-native-feel.ts            → .shots/native-feel/
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "native-feel");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BEFORE_CSS = execFileSync("git", ["show", `${process.env.NF_BASE ?? "origin/main"}:apps/web/static/app.css`], { cwd: ROOT, maxBuffer: 64 << 20 }).toString();
const only = process.env.NF_ONLY; // e.g. "zh-light" while iterating
const report: Record<string, unknown> = {};

async function startDemo(lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `native-feel-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_MEM: "none" }, stdio: ["ignore", "ignore", "ignore"] });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => (proc.kill("SIGKILL"), rmSync(dataDir, { recursive: true, force: true })) };
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

async function session(lang: "zh" | "en", dark: boolean, port: number, before: boolean) {
  const profile = mkdtempSync(join(tmpdir(), "native-feel-cdp-"));
  const dport = 9200 + Math.floor(Math.random() * 600);
  const chrome = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${dport}`, "about:blank"], { stdio: "ignore" });
  let list: { webSocketDebuggerUrl: string; type: string }[] = [];
  for (let i = 0; i < 80 && !list.length; i++) {
    try {
      list = ((await (await fetch(`http://127.0.0.1:${dport}/json/list`)).json()) as typeof list).filter((t) => t.type === "page");
    } catch {}
    await sleep(100);
  }
  const ws = new WebSocket(list[0]!.webSocketDebuggerUrl);
  await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("ws")))));
  let id = 0;
  const waiters = new Map<number, (v: any) => void>();
  const events: ((m: any) => void)[] = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    if (m.id && waiters.has(m.id)) (waiters.get(m.id)!(m.error ? { __error: m.error } : m.result), waiters.delete(m.id));
    else for (const f of events) f(m);
  };
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<any>((ok, bad) => {
      const n = ++id;
      waiters.set(n, (v) => (v && v.__error ? bad(new Error(`${method}: ${JSON.stringify(v.__error)}`)) : ok(v)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const js = async (expression: string) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  if (before) {
    // main's app.css in place of this branch's: the long press as it was.
    await send("Fetch.enable", { patterns: [{ urlPattern: "*app.css*", requestStage: "Response" }] });
    events.push((m) => {
      if (m.method !== "Fetch.requestPaused") return;
      void send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/css" }], body: Buffer.from(BEFORE_CSS).toString("base64") });
    });
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  await send("Emulation.setLocaleOverride", { locale: lang === "zh" ? "zh-CN" : "en-US" });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/app` });
  await sleep(1000);
  await js(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.paper", ${JSON.stringify(dark ? "dark" : "light")})`);
  await send("Page.reload", { ignoreCache: true });
  for (let i = 0; i < 60; i++) {
    await sleep(200);
    if (await js(`!!document.querySelector(".scroll .bubble")`)) break;
  }
  await sleep(1500);
  const shot = async (name: string) => {
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
    console.log(name);
  };
  const touch = async (x: number, y: number, holdMs: number, end = true) => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await sleep(holdMs);
    if (end) await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  /** A long press through Chrome's own gesture path (what selects a word on a phone). */
  const longPress = (x: number, y: number) => send("Input.synthesizeTapGesture", { x, y, duration: 900, tapCount: 1, gestureSourceType: "touch" });
  /** The centre of the first element matching sel whose box is on the screen. */
  const at = (sel: string, text?: string) =>
    js(`(() => { for (const e of document.querySelectorAll(${JSON.stringify(sel)})) { if (${JSON.stringify(text ?? "")} && !(e.textContent||"").toLowerCase().includes(${JSON.stringify((text ?? "").toLowerCase())})) continue; const b = e.getBoundingClientRect(); if (b.width > 8 && b.height > 8 && b.top > 60 && b.bottom < innerHeight - 10) return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, label: (e.textContent||"").trim().slice(0, 40) }; } return null; })()`);
  const close = () => {
    try {
      ws.close();
    } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  };
  return { send, js, shot, touch, longPress, at, close, sleep };
}

async function run(lang: "zh" | "en", dark: boolean, port: number) {
  const tag = `${lang}-${dark ? "dark" : "light"}`;
  if (only && only !== tag) return;
  for (const before of [true, false]) {
    const s = await session(lang, dark, port, before);
    const phase = before ? "before" : "after";
    try {
      await s.js("getSelection().removeAllRanges()");
      // 1. A long press on a button's words: the header's place, a chip, a card's button.
      for (const [what, sel] of [["button", ".needs-door"], ["words", ".noted-line .mk, .scroll .hint"]] as const) {
        const b = (await s.at(sel)) as { x: number; y: number; label: string } | null;
        if (!b) continue;
        await s.longPress(b.x, b.y);
        await sleep(400);
        const picked = (await s.js("getSelection().toString()")) as string;
        report[`${tag}-${phase}-${what}`] = { label: b.label, selected: picked };
        await s.shot(`longpress-${what}-${tag}-${phase}`);
        await s.js("getSelection().removeAllRanges()");
        await sleep(300);
        await s.js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
        await sleep(300);
      }
      if (before) continue;
      // 2. A long press on a partner's message: Ducter's own menu (D254) ...
      await s.js(`(() => { const b = [...document.querySelectorAll(".scroll .bubble")].find((e) => /hawdb/i.test(e.textContent || "") && !/flush/.test(e.textContent || "")); b?.scrollIntoView({ block: "center" }); })()`);
      await sleep(500);
      const m = (await s.at(".scroll .bubble", "hawdb")) as { x: number; y: number } | null;
      if (m) {
        await s.longPress(m.x, m.y);
        await sleep(500);
        report[`${tag}-message-menu`] = await s.js(`[...document.querySelectorAll('[role="menu"] [role="menuitem"], .menu button')].map(e => (e.textContent||"").trim()).filter(Boolean)`);
        await s.shot(`longpress-message-menu-${tag}`);
        // ... and its 选择文字 / Select text: the words in a sheet, selectable.
        const pick = (await s.at('[role="menuitem"], .menu button', lang === "zh" ? "选择文字" : "Select text")) as { x: number; y: number } | null;
        if (pick) {
          await s.touch(pick.x, pick.y, 60);
          await sleep(600);
          const sel = await s.js(`(() => { const w = document.querySelector(".select-words"); if (!w) return null; const t = w.firstChild && w.firstChild.nodeType === 3 ? w.firstChild : w; const r = document.createRange(); const n = t.nodeType === 3 ? t : t.firstChild; if (!n) return null; r.setStart(n, 0); r.setEnd(n, Math.min(n.textContent.length, ${lang === "zh" ? 14 : 36})); getSelection().removeAllRanges(); getSelection().addRange(r); return { selected: getSelection().toString(), userSelect: getComputedStyle(w).userSelect }; })()`);
          report[`${tag}-select-text`] = sel;
          await sleep(300);
          await s.shot(`select-text-${tag}`);
          await s.js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
          await sleep(500);
        }
      }
      // 3. The home cut off: the page as it stood (never blank), then reloaded with no network: the kept screen at once.
      await s.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      await s.send("Page.reload", {});
      const t0 = Date.now();
      let firstBubble = -1;
      for (let i = 0; i < 40; i++) {
        await sleep(100);
        if (await s.js(`!!document.querySelector(".scroll .bubble")`)) {
          firstBubble = Date.now() - t0;
          break;
        }
      }
      await sleep(3400); // past LINK_QUIET_MS: the header's one line
      report[`${tag}-offline-reload`] = { firstBubbleMs: firstBubble, line: await s.js(`(document.querySelector(".top")?.innerText || "").replace(/\\s+/g, " ").slice(0, 120)`) };
      await s.shot(`offline-last-screen-${tag}`);
      // ... then a tap: words to the partner, sent with the home away (D543's outbox).
      const words = lang === "zh" ? "到站了再看 PR 的评论" : "I'll read the PR comments at the station";
      await s.js(`(() => { const ta = document.querySelector(".composer textarea"); ta.focus(); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set; set.call(ta, ${JSON.stringify(words)}); ta.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await sleep(300);
      const sendBtn = (await s.at(".composer .send, .composer button[type=submit], .composer button.send")) as { x: number; y: number } | null;
      if (sendBtn) await s.touch(sendBtn.x, sendBtn.y, 60);
      else await s.js(`document.querySelector(".composer textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`);
      await sleep(900);
      report[`${tag}-offline-tap`] = await s.js(`(() => { const all = [...document.querySelectorAll(".scroll .user, .scroll .msg")]; const last = all[all.length - 1]; return last ? last.innerText.replace(/\\s+/g, " ").slice(0, 140) : null; })()`);
      await s.shot(`offline-tap-send-${tag}`);
      // ... and a tap on an action (合进 main / Merge to main): D715's busy control at once, then its line.
      await s.js(`document.querySelector(".scroll .tb.act")?.scrollIntoView({ block: "center" })`);
      await sleep(400);
      const act = (await s.at(".scroll .tb.act")) as { x: number; y: number; label: string } | null;
      if (act) {
        await s.touch(act.x, act.y, 60);
        await sleep(500);
        const state = () => s.js(`(() => { const b = [...document.querySelectorAll(".scroll .tb.act, .scroll .busy")].map(e => e.className + " | " + (e.textContent||"").trim().slice(0, 40)); const why = [...document.querySelectorAll(".act-why, .act-fail, [class*=failed], .toast")].map(e => (e.textContent||"").trim().slice(0, 80)).filter(Boolean); return { buttons: b, lines: why }; })()`);
        report[`${tag}-offline-action-busy`] = { label: act.label, ...(await state()) };
        await s.shot(`offline-tap-action-${tag}-busy`);
        await sleep(15500);
        report[`${tag}-offline-action-after`] = await state();
        await s.shot(`offline-tap-action-${tag}-released`);
      }
    } finally {
      s.close();
    }
  }
}

const demos: Record<string, { port: number; kill: () => void }> = {};
try {
  demos.zh = await startDemo("zh", 7981);
  demos.en = await startDemo("en", 7982);
  for (const lang of ["zh", "en"] as const) for (const dark of [false, true]) await run(lang, dark, demos[lang]!.port);
} finally {
  for (const d of Object.values(demos)) d.kill();
}
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
