// The 想起了 / Remembered card on the web and phone client, from the real page: before D708's 改
// (the card with Forget and Open only) and after (Fix, its editor, and the corrected reading).
// Drives headless Chrome over CDP against the demo core seeded with DEMO_RECALL=1, at 390 and
// 1180, zh and en, light and dark; each PNG into .shots/memdeep/<phase>/web, under 4096 px.
//
//   MEMDEEP_PHASE=before bun apps/web/shot-memdeep.ts   (needs the pre-D708 web bundle)
//   MEMDEEP_PHASE=after  bun apps/web/shot-memdeep.ts   (after `bun run build:web`)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const PHASE = process.env.MEMDEEP_PHASE === "after" ? "after" : "before";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "memdeep", PHASE, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Demo {
  port: number;
  kill: () => void;
}
async function startDemo(lang: "zh" | "en", port: number): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), `memdeep-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_RECALL: "1", DEMO_RECALL_LONG: "1", DEMO_MEM: "cloud" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.stdout?.on("data", (d: Buffer) => process.env.MEMDEEP_DEBUG && process.stdout.write(d));
  proc.stderr?.on("data", (d: Buffer) => process.env.MEMDEEP_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) {
        if (proc.exitCode !== null) throw new Error(`demo ${lang} exited on port ${port} (is another demo running?)`);
        return { port, kill: () => proc.kill("SIGKILL") };
      }
    } catch {
      /* still starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

async function shot(w: number, lang: "zh" | "en", dark: boolean, demo: Demo, state: "card" | "editor" | "fixed") {
  const profile = mkdtempSync(join(tmpdir(), "memdeep-cdp-"));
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
    await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` });
    await sleep(900);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
    await send("Page.reload", { ignoreCache: true });
    await sleep(2600);
    // The conversation's recall line, then its card.
    const line = await evalJS(`(() => { const bs=[...document.querySelectorAll(".recall-line")].filter((b)=>!/mem-list-line/.test(b.className)&&/想起了|Remembered/.test(b.textContent||"")); if(!bs.length) return false; const b=bs[bs.length-1]; b.scrollIntoView({block:"center"}); b.click(); return true; })()`);
    if (!line) {
      const info = await evalJS(`JSON.stringify({lines:document.querySelectorAll(".recall-line").length,msgs:document.querySelectorAll("[class*=msg],[class*=bubble],[class*=chat-row]").length,text:document.body.innerText.slice(-900),hash:location.hash})`);
      throw new Error(`no recall line at ${w} ${lang}: ${info}`);
    }
    await sleep(450);
    if (!(await evalJS(`!!document.querySelector(".recall-sheet")`))) throw new Error(`no card at ${w} ${lang}`);
    if (state === "card") {
      // Nothing else to do: the card as the person sees it.
    } else {
      if (PHASE !== "after") throw new Error("editor and fixed states are after-only");
      const opened = await evalJS(`(() => { const b=[...document.querySelectorAll(".recall-acts button")].find((x)=>/修改|Fix/.test(x.textContent||"")); if(!b) return false; b.click(); return true; })()`);
      if (!opened) throw new Error(`no Fix at ${w} ${lang}`);
      await sleep(350);
      await evalJS(`document.querySelector(".recall-fix textarea")?.focus()`);
      await sleep(120);
      if (state === "editor") {
        // The field focused with the caret at the end: the whole memory's words, ready to edit.
        await evalJS(`(() => { const i=document.querySelector(".recall-fix textarea"); if(!i) return false; i.focus(); i.setSelectionRange(i.value.length, i.value.length); i.scrollTop=0; return true; })()`);
        await sleep(200);
      } else {
        // All of it, then the corrected words, then Save; the demo's Mem takes it at once.
        // The controlled field: set the exact words the way typing ends up (the native setter),
        // then its input event, then Save; a retry covers a field whose state has not taken yet.
        const text = lang === "zh"
          ? "每周四下午发周报：先给结论和三个关键数字，再列风险和需要大家决定的事，最后是下一步；发给 Nowledge 全组和产品、设计、增长三个小组的负责人。"
          : "The weekly report goes out Thursday afternoons: the conclusion and three key numbers first, then risks and what the team must decide, then next steps; it goes to the whole Nowledge team and the leads of product, design and growth.";
        let saved = false;
        for (let i = 0; i < 8 && !saved; i++) {
          await evalJS(`(() => { const x=document.querySelector(".recall-fix textarea"); if(!x) return false; x.focus(); const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set; set.call(x, ${JSON.stringify(text)}); x.dispatchEvent(new Event("input",{bubbles:true})); return true; })()`);
          await sleep(250);
          saved = await evalJS(`(() => { const b=[...document.querySelectorAll(".recall-acts.fix button")].find((x)=>/改好|Done fixing|Save/.test(x.textContent||"") && !x.disabled); if(!b) return false; b.click(); return true; })()`);
          if (!saved) await sleep(200);
        }
        if (!saved) throw new Error(`no Save at ${w} ${lang}`);
        await sleep(1200);
      }
    }
    await evalJS(`new Promise((ok)=>setTimeout(ok,300))`, true);
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-${w}-${lang}-${dark ? "dark" : "light"}-${state}.png`;
    writeFileSync(join(OUT, name), Buffer.from(png.data, "base64"));
    console.log(name);
  } finally {
    try {
      ws?.close();
    } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

let zh = await startDemo("zh", 7951);
let en = await startDemo("en", 7952);
async function restart(lang: "zh" | "en") {
  if (lang === "zh") {
    zh.kill();
    zh = await startDemo("zh", 7951);
  } else {
    en.kill();
    en = await startDemo("en", 7952);
  }
  await sleep(300);
}
try {
  for (const w of [390, 1180]) {
    for (const lang of ["zh", "en"] as const) {
      for (const dark of [false, true]) {
        const only = process.env.MEMDEEP_ONLY;
        const states: ("card" | "editor" | "fixed")[] = PHASE === "after" ? ["card", "editor", "fixed"] : ["card"];
        for (const state of states) {
          if (only && only !== state) continue;
          // A correction is kept by the home; a fresh core per state keeps every shot the
          // original memory (not the previous shot's correction).
          if (PHASE === "after") await restart(lang);
          await shot(w, lang, dark, lang === "zh" ? zh : en, state);
        }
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
