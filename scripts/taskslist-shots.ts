// Pictures of 任务 / Tasks — the list and the overview — from the real web client, for
// .shots/taskslist/{before,after}. Chrome's own DevTools protocol drives it: the page is the app
// the home serves, its localStorage says this device's view and language, and the 来自 / From
// filter is pressed in the page. Not a second renderer: what is captured is what a person sees.
//
//   TASKSLIST_URL_ZH=http://127.0.0.1:7851/app TASKSLIST_URL_EN=http://127.0.0.1:7852/app \
//     TASKSLIST_OUT=.shots/taskslist/before TASKSLIST_PHASE=before bun scripts/taskslist-shots.ts
//
// The phase picks the filter control's name: before, the board's own 来自 chips; after, the one
// 筛选 control with the counts. Everything else is the same page.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const phase = (process.env.TASKSLIST_PHASE ?? "before") as "before" | "after";
const out = resolve(process.env.TASKSLIST_OUT ?? `.shots/taskslist/${phase}`);
const urls = {
  zh: process.env.TASKSLIST_URL_ZH ?? "http://127.0.0.1:7851/app",
  en: process.env.TASKSLIST_URL_EN ?? "http://127.0.0.1:7852/app",
};
const chrome = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter((x): x is string => !!x && existsSync(x))[0];
if (!chrome) throw new Error("no Chrome here for the web pictures");

const shot = async (w: number, lang: "zh" | "en", dark: boolean, filter: boolean, mode: "list" | "overview", name: string, menu = "") => {
  const dir = join(tmpdir(), `ducter-taskslist-${process.pid}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(dir, { recursive: true });
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = Bun.spawn([chrome, "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, "about:blank"], { stdout: "ignore", stderr: "ignore" });
  let ws: WebSocket | undefined;
  try {
    let list: { webSocketDebuggerUrl: string }[] = [];
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/list`);
        list = (await r.json()) as { webSocketDebuggerUrl: string }[];
        if (list.length) break;
      } catch {
        /* Chrome is still opening */
      }
      await Bun.sleep(100);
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
    const evalJS = async (expression: string, awaitPromise = false) =>
      (await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true })).result?.value;

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: urls[lang] });
    await Bun.sleep(900);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.onhand.mode", ${JSON.stringify(mode)}); localStorage.removeItem("ducter.onhand.lens"); localStorage.removeItem("ducter.onhand.listkeys");`);
    await send("Page.reload", { ignoreCache: true });
    await Bun.sleep(1300);
    await send("Page.navigate", { url: `${urls[lang]}#onhand/full` });
    await Bun.sleep(1000);
    // The app's own row: wait for On hand, then for its rows or its one empty state.
    await evalJS(
      `new Promise((ok) => { const t = Date.now(); const tick = () => { if (document.querySelector(".onhand-list")) return ok(true); if (Date.now() - t > 12000) return ok(false); requestAnimationFrame(tick); }; tick(); })`,
      true,
    );
    if (filter) {
      const clicked = await evalJS(
        phase === "before"
          ? `(() => { const b = [...document.querySelectorAll(".src-chip")].find((x) => /GitHub/.test(x.textContent || "")); if (!b) return false; b.click(); return true; })()`
          : `(() => { const b = document.querySelector(".list-toolbar .filter-open"); if (!b) return false; b.click(); return true; })()`,
      );
      if (!clicked) throw new Error(`no filter control at ${w} ${lang}`);
      await Bun.sleep(250);
      if (phase !== "before") {
        const opened = await evalJS(`(() => { const b = [...document.querySelectorAll(".dmenu button")].find((x) => /来自|From/.test(x.textContent || "") && !/GitHub/.test(x.textContent || "")); if (!b) return false; b.click(); return true; })()`);
        if (!opened) throw new Error(`no source dimension in the filter at ${w} ${lang}`);
        await Bun.sleep(250);
        const picked = await evalJS(`(() => { const b = [...document.querySelectorAll(".dmenu button")].find((x) => /GitHub/.test(x.textContent || "")); if (!b) return false; b.click(); return true; })()`);
        if (!picked) throw new Error(`no GitHub row in the filter at ${w} ${lang}`);
      }
      await Bun.sleep(500);
    }
    if (menu === "filter") {
      await evalJS(`document.querySelector(".list-toolbar .filter-open")?.click()`);
      await Bun.sleep(350);
    } else if (menu === "row") {
      await evalJS(`(() => { const r = document.querySelector(".otable .lrow"); if (!r) return false; const b = r.getBoundingClientRect(); r.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: b.left + 80, clientY: b.top + 12 })); return true; })()`);
      await Bun.sleep(350);
    } else if (menu === "keys") {
      await evalJS(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "?", bubbles: true }))`);
      await Bun.sleep(450);
    }
    // Let the clay settle (an arrival's ring, a row's fade), then take the window.
    await evalJS(`new Promise((ok) => setTimeout(ok, 350))`, true);
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    writeFileSync(join(out, name), Buffer.from(png.data, "base64"));
    console.log(name);
  } finally {
    try {
      ws?.close();
    } catch {}
    proc.kill();
  }
};

mkdirSync(out, { recursive: true });
for (const w of [1180, 390, 320]) {
  for (const lang of ["zh", "en"] as const) {
    for (const dark of [false, true]) {
      await shot(w, lang, dark, true, "list", `web-taskslist-${w}-${lang}-${dark ? "dark" : "light"}-filter-on.png`);
      if (!dark) await shot(w, lang, dark, false, "list", `web-taskslist-${w}-${lang}-light-filter-off.png`);
    }
  }
}
await shot(1180, "zh", false, true, "overview", "web-taskslist-1180-zh-light-overview-filter-on.png");
await shot(1180, "en", false, true, "overview", "web-taskslist-1180-en-light-overview-filter-on.png");
if (process.env.TASKSLIST_MENUS) {
  await shot(1180, "zh", false, false, "list", "web-taskslist-1180-zh-light-filter-menu.png", "filter");
  await shot(1180, "zh", false, false, "list", "web-taskslist-1180-zh-light-row-menu.png", "row");
  await shot(1180, "zh", false, false, "list", "web-taskslist-1180-zh-light-keys.png", "keys");
}