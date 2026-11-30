// D710: a corrected memory's past on the web and phone client, from the real page: before (the
// committed pre-D710 bundle: the fixed card/line/row say 你改过 with no day, and nothing shows
// what it replaced) and after (the quiet 改过了 · {day} fact, and the pair behind it on request).
// Drives headless Chrome over CDP against the demo core seeded with DEMO_RECALL=1 DEMO_MEMPAST=1,
// at 390 and 1180, zh and en, light and dark; each PNG into .shots/mempast/<phase>/web, under 4096 px.
//
//   MEMP_PHASE=before bun apps/web/shot-mempast.ts   (the committed bundle, pre-D710)
//   MEMP_PHASE=after  bun apps/web/shot-mempast.ts   (after `bun run build:web`)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const PHASE = process.env.MEMP_PHASE === "after" ? "after" : "before";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "mempast", PHASE, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Demo {
  port: number;
  dataDir: string;
  kill: () => void;
}
/** D710: the demo seeds its corrections after its conversation; a browser that looks before that
 *  caches the pre-seed list for the glance's 2 minutes. Wait for the seed (settings.json holds the
 *  corrections) and warm the glance, so every shot reads the corrected memory. */
async function waitSeeded(demo: Demo, lang: "zh" | "en") {
  const file = join(demo.dataDir, "settings.json");
  for (let i = 0; i < 150; i++) {
    try {
      if (readFileSync(file, "utf8").includes('"corrected"')) break;
    } catch {
      /* still seeding */
    }
    await sleep(100);
  }
  const ws = new WebSocket(`ws://127.0.0.1:${demo.port}/ws`, ["ducter"]);
  try {
    await new Promise<void>((ok, bad) => {
      ws.addEventListener("open", () => ok());
      ws.addEventListener("error", () => bad(new Error("warm socket failed")));
    });
    const want = AFTER_TITLE(lang === "zh");
    await new Promise<void>((ok) => {
      const timer = setTimeout(ok, 15000);
      ws.addEventListener("message", (e) => {
        const f = JSON.parse(String(e.data)) as { t: string; mem?: { glance?: { about?: { title?: string }[] } } };
        if (f.t === "welcome") ws.send(JSON.stringify({ t: "settings" }));
        if (f.t === "settings" && (f.mem?.glance?.about ?? []).some((a) => a.title === want)) {
          clearTimeout(timer);
          ok();
        }
      });
    });
  } catch {
    /* the shot's own waits still say what they saw */
  } finally {
    ws.close();
  }
}

async function startDemo(lang: "zh" | "en", port: number): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), `memp-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_RECALL: "1", DEMO_MEMPAST: "1", DEMO_MEM: "cloud" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.stdout?.on("data", (d: Buffer) => process.env.MEMP_DEBUG && process.stdout.write(d));
  proc.stderr?.on("data", (d: Buffer) => process.env.MEMP_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) {
        if (proc.exitCode !== null) throw new Error(`demo ${lang} exited on port ${port} (is another demo running?)`);
        return { port, dataDir, kill: () => proc.kill("SIGKILL") };
      }
    } catch {
      /* still starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

// The fixed memory's corrected words and its old words, as the demo seeds them (demo-mem.ts).
const AFTER_TITLE = (zh: boolean) => (zh ? "周报每周四下午发，发给 Nowledge 全组" : "The weekly report goes out Thursday afternoons, to the whole Nowledge team");
const FIXED_WORD = (zh: boolean) => (zh ? "改过了" : "Fixed");

async function shot(w: number, lang: "zh" | "en", dark: boolean, demo: Demo, states: string[]) {
  const profile = mkdtempSync(join(tmpdir(), "memp-cdp-"));
  const port = 9400 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let ws: WebSocket | undefined;
  try {
    let list: { webSocketDebuggerUrl: string }[] = [];
    for (let i = 0; i < 80; i++) {
      try {
        list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { webSocketDebuggerUrl: string }[];
        if (list.length) break;
      } catch {
        /* opening */
      }
      await sleep(100);
    }
    if (!list.length) throw new Error("Chrome did not open its debugger");
    ws = new WebSocket(list[0]!.webSocketDebuggerUrl);
    await new Promise<void>((ok, bad) => {
      ws!.addEventListener("open", () => ok());
      ws!.addEventListener("error", () => bad(new Error("debugger socket failed")));
    });
    let id = 0;
    const waiters = new Map<number, (v: any) => void>();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: unknown };
      if (m.id && waiters.has(m.id)) {
        waiters.get(m.id)!(m.error ?? m.result);
        waiters.delete(m.id);
      }
    });
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<any>((ok, bad) => {
        const n = ++id;
        waiters.set(n, (v) => (v && typeof v === "object" && "code" in v && "message" in v ? bad(new Error(String((v as { message: string }).message))) : ok(v)));
        ws!.send(JSON.stringify({ id: n, method, params }));
      });
    const evalJS = async (expression: string, awaitPromise = false) => (await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true })).result?.value;

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Page.bringToFront");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    const go = async (path: string) => {
      // The language is set on the origin first: a reload would keep it but lose the hash
      // (fromHash clears it once handled), so the second open carries both.
      await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` });
      await sleep(800);
      await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
      await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app${path}` });
      await sleep(2900);
    };
    const snap = async (name: string) => {
      await evalJS(`new Promise((ok)=>setTimeout(ok,250))`, true);
      const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
      console.log(`${name}.png`);
    };
    const has = (sel: string) => evalJS(`!!document.querySelector(${JSON.stringify(sel)})`);
    const text = () => evalJS(`document.body.innerText`);

    // ---- The 想起了 card (the conversation) ----
    await go("");
    for (let i = 0; i < 20 && !(await has(".recall-line")); i++) await sleep(300);
    if (!(await has(".recall-line"))) throw new Error(`no recall line at ${w} ${lang}: ${(await text()).slice(-300)}`);
    await evalJS(`(() => { const bs=[...document.querySelectorAll(".recall-line")].filter((b)=>!/mem-list-line/.test(b.className)); const b=bs[bs.length-1]; b.scrollIntoView({block:"center"}); b.click(); return true; })()`);
    await sleep(500);
    // Wait for the corrected reading (the card fix was seeded at startup), then the fact.
    for (let i = 0; i < 30 && !(await evalJS(`document.body.innerText.includes(${JSON.stringify(FIXED_WORD(lang === "zh"))})`)); i++) await sleep(300);
    await sleep(600);
    if (states.includes("card")) await snap(`web-${w}-${lang}-${dark ? "dark" : "light"}-card`);
    if (PHASE === "after" && states.includes("card-pair")) {
      await evalJS(`(() => { const b=[...document.querySelectorAll(".recall-acts button, .recall-facts button")].find((x)=>/改过了|Fixed/.test(x.textContent||"")); if(!b) return false; b.click(); return true; })()`);
      await sleep(450);
      await snap(`web-${w}-${lang}-${dark ? "dark" : "light"}-card-pair`);
    }

    // ---- Settings › 记忆 rows, and the week's sheet ----
    await go("#settings=memory");
    for (let i = 0; i < 30 && !(await evalJS(`document.body.innerText.includes(${JSON.stringify(AFTER_TITLE(lang === "zh"))})`)); i++) await sleep(300);
    await sleep(700);
    const rowSel = `(() => { const rows=[...document.querySelectorAll(".mem-item")]; const r=rows.find((x)=>(x.textContent||"").includes(${JSON.stringify(AFTER_TITLE(lang === "zh"))})); if(!r) return false; r.scrollIntoView({block:"center"}); return true; })()`;
    if (states.includes("row")) {
      // The corrected row, closed: the quiet fact sits on it (after); nothing (before).
      await evalJS(rowSel);
      await sleep(350);
      await snap(`web-${w}-${lang}-${dark ? "dark" : "light"}-row`);
    }
    if (states.includes("row-open")) {
      await evalJS(`(() => { const r=[...document.querySelectorAll(".mem-item")].find((x)=>(x.textContent||"").includes(${JSON.stringify(AFTER_TITLE(lang === "zh"))})); if(!r) return false; r.scrollIntoView({block:"center"}); r.click(); return true; })()`);
      await sleep(450);
      await snap(`web-${w}-${lang}-${dark ? "dark" : "light"}-row-open`);
    }
    // The week's sheet from the page's head.
    if (states.includes("learned") || states.includes("learned-pair")) {
      const weekLabel = lang === "zh" ? "看看这周的" : "Check this week's";
      // The page may still be re-rendering from the row's open: click again if the sheet hasn't come.
      for (let i = 0; i < 3 && !(await has(".learned-sheet")); i++) {
        await evalJS(`(() => { const b=[...document.querySelectorAll("button,.btn")].find((x)=>(x.textContent||"").trim() === ${JSON.stringify(weekLabel)}); if(!b) return false; b.click(); return true; })()`);
        for (let j = 0; j < 16 && !(await has(".learned-sheet")); j++) await sleep(250);
      }
      if (!(await has(".learned-sheet"))) throw new Error(`no learned sheet at ${w} ${lang}: ${(await text()).slice(-300)}`);
      await sleep(400);
      if (states.includes("learned")) await snap(`web-${w}-${lang}-${dark ? "dark" : "light"}-learned`);
      if (PHASE === "after" && states.includes("learned-pair")) {
        await evalJS(`(() => { const b=[...document.querySelectorAll(".learned-facts button")].find((x)=>/改过了|Fixed/.test(x.textContent||"")); if(!b) return false; b.click(); return true; })()`);
        await sleep(450);
        await snap(`web-${w}-${lang}-${dark ? "dark" : "light"}-learned-pair`);
      }
    }
  } finally {
    try {
      ws?.close();
    } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

let zh = await startDemo("zh", 7961);
let en = await startDemo("en", 7962);
await waitSeeded(zh, "zh");
await waitSeeded(en, "en");
async function restart(lang: "zh" | "en") {
  if (lang === "zh") {
    zh.kill();
    zh = await startDemo("zh", 7961);
    await waitSeeded(zh, "zh");
  } else {
    en.kill();
    en = await startDemo("en", 7962);
    await waitSeeded(en, "en");
  }
  await sleep(300);
}
try {
  const before = ["card", "row", "row-open", "learned"];
  const after = ["card", "card-pair", "row", "row-open", "learned", "learned-pair"];
  for (const w of [390, 1180]) {
    for (const lang of ["zh", "en"] as const) {
      for (const dark of [false, true]) {
        if (process.env.MEMP_W && Number(process.env.MEMP_W) !== w) continue;
        if (process.env.MEMP_LANG && process.env.MEMP_LANG !== lang) continue;
        if (process.env.MEMP_DARK && (process.env.MEMP_DARK === "1") !== dark) continue;
        const only = process.env.MEMP_ONLY;
        // A comma list retakes just the states a change touched (never the whole set).
        const some = (process.env.MEMP_STATES ?? "").split(",").map((x) => x.trim()).filter(Boolean);
        const states = (PHASE === "after" ? after : before).filter((s) => (!only || s === only) && (!some.length || some.includes(s)));
        await restart(lang); // a fresh core per combo keeps every shot the original memory
        await shot(w, lang, dark, lang === "zh" ? zh : en, states);
      }
    }
  }
} finally {
  zh.kill();
  en.kill();
}
process.on("exit", () => {
  zh.kill();
  en.kill();
});
console.log(`--- ${PHASE} web shots done ---`);