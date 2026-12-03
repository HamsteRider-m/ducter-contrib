// D743 (native feel): the author, 2026-11-30: "手机 app 感觉很不 native … ui 文字都能选，有时候还
// 不小心放大恢复不回来了". Three guards:
//  1. No accidental zoom: the viewport caps the scale, the shell takes `touch-action: manipulation`,
//     and a page zoomed anyway goes back to 1 (zoom.ts).
//  2. Chrome is not text, content is: every shared control (controls.tsx, deny by default: a new
//     control fails here until it is put in a list) is unselectable; message, code, document, file,
//     Select text and field words stay selectable. Checked under the real app.css in headless Chrome,
//     with a mouse and with touch (`pointer: coarse`, the phone apps).
//  3. Edges: the page never rubber-bands as a whole, and nothing flashes grey on a tap.
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { isZoomed, unzoom, VIEWPORT } from "../src/zoom.ts";

const web = join(import.meta.dir, "..");
const css = readFileSync(join(web, "static/app.css"), "utf8");
const html = readFileSync(join(web, "static/index.html"), "utf8");
const registry = readFileSync(join(web, "src/controls.tsx"), "utf8");

/** Interactive controls: never selectable, with a mouse or a finger. */
const CHROME = [
  "Btn", "NavBtn", "PlaceSeg", "PlacesMenu", "LinkBtn", "TextLink", "NeedsDoor", "CountDoor", "AddRow", "Toggle", "How", "DangerButton",
  "MoreButton", "RenameTitle", "CoinButton", "SocketButton", "Chip", "Fold", "StepRow", "ListRow", "BackRow", "Seg", "AppTile", "Pill", "Choice",
  "SelectRow", "MenuRow", "OpenRow", "Switch", "CrumbStep", "OptionRow", "SectionHead", "Tag", "ChipButton", "BackstoryLine", "BackstoryStep",
  "EditRow", "IconBtn", "TrayRow", "WorkHead", "FileChip", "KeyHint", "FactPill", "TaskLink", "TableRow", "SelectionBar", "KeyCaps", "TryBar",
  "TimeCol", "StepNumber", "CountPebble", "CalLeaf", "RailTab", "RowAct", "LookTiles",
];
/** Quiet words around content (facts, a card's notice, a setup step's state, a plugin card): not selectable on a touch screen,
 *  where a long press must never start a selection; a mouse may still drag across them with the content beside them. */
const CHROME_TOUCH = ["Facts", "Notice", "SetupStep", "PluginCard"];
/** Content: the person reads it and copies it, with a mouse and on a phone. */
const CONTENT = ["Field", "TextBox", "FindField", "NumberField", "CodeToCopy", "AskText", "CodeChip"];
/** Drawn marks with no words of their own. */
const ART = ["Chev", "ChoiceMark", "KindMark", "NewDot"];

describe("no accidental zoom", () => {
  test("the viewport caps the scale and keeps the safe area and the keyboard's resize", () => {
    expect(VIEWPORT).toBe("width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content");
    expect(html).toContain(`<meta name="viewport" content="${VIEWPORT}" />`);
    // Never user-scalable=no in the page itself: the shells and the cap do it, and zoom.ts uses it only for a moment.
    expect(html).not.toContain("user-scalable");
  });

  test("the app shell takes touch-action: manipulation (no double-tap zoom, no tap delay)", () => {
    expect(css).toMatch(/html,\nbody \{[^}]*touch-action: manipulation;/);
  });

  test("a zoomed page goes back to 1; a page at 1 is left alone", () => {
    const writes: string[] = [];
    const meta = { content: VIEWPORT, setAttribute: (_: string, v: string) => void writes.push(v) };
    expect(isZoomed({ scale: 1 })).toBe(false);
    expect(isZoomed({ scale: 1.005 })).toBe(false);
    expect(isZoomed({ scale: 1.6 })).toBe(true);
    expect(unzoom({ scale: 1 }, meta, (f) => f())).toBe(false);
    expect(writes).toEqual([]);
    expect(unzoom({ scale: 2 }, meta, (f) => f())).toBe(true);
    expect(writes).toEqual([`${VIEWPORT}, user-scalable=no`, VIEWPORT]);
    expect(unzoom({ scale: 2 }, null, (f) => f())).toBe(false);
    expect(unzoom(null, meta, (f) => f())).toBe(false);
  });

  test("the person's text size is the root's size, never a zoom (D452)", () => {
    expect(css).toMatch(/html \{\n  font-size: calc\(100% \* var\(--text-scale, 1\)\);/);
  });
});

describe("edges", () => {
  test("the page never rubber-bands as a whole, and a tap never flashes grey", () => {
    const rule = css.match(/html,\nbody \{[^}]*\}/)?.[0] ?? "";
    expect(rule).toContain("overscroll-behavior: none;");
    expect(rule).toContain("-webkit-tap-highlight-color: transparent;");
  });
});

describe("chrome is not text, content is", () => {
  test("every shared control is in exactly one list (deny by default)", () => {
    const names = [...registry.matchAll(/^export function (\w+)/gm)].map((m) => m[1]!);
    const listed = [...CHROME, ...CHROME_TOUCH, ...CONTENT, ...ART];
    expect(listed.length).toBe(new Set(listed).size);
    expect([...names].sort()).toEqual([...listed].sort());
  });

  test("under the real app.css, with a mouse and with touch", async () => {
    const CHROME_BIN = [
      process.env.CHROME_PATH,
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
    ].find((p): p is string => !!p && existsSync(p));
    if (!CHROME_BIN) return;
    const built = await Bun.build({
      entrypoints: [join(import.meta.dir, "native-feel-probe.tsx")],
      target: "browser",
      format: "esm",
      tsconfig: join(web, "tsconfig.json"),
      define: { "process.env.NODE_ENV": '"production"' },
    });
    if (!built.success) throw new AggregateError(built.logs, "the probe didn't build");
    const dir = mkdtempSync(join(tmpdir(), "ducter-native-feel-"));
    writeFileSync(join(dir, "probe.js"), await built.outputs[0]!.text());
    writeFileSync(
      join(dir, "probe.html"),
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="${VIEWPORT}"><style>${css}</style></head><body><div id="app"></div><script type="module" src="probe.js"></script></body></html>`,
    );
    const proc = spawn(CHROME_BIN, [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check",
      "--allow-file-access-from-files", "--remote-debugging-port=0", `--user-data-dir=${join(dir, "profile")}`, "about:blank",
    ], { stdio: "ignore" });
    try {
      // Chrome picks its own port and writes it to DevToolsActivePort (a random port can be taken,
      // D663); a loaded CI runner can take well over 10 s to start it.
      let wsUrl = "";
      for (let i = 0; i < 300 && !wsUrl; i++) {
        try {
          const [p, path] = readFileSync(join(dir, "profile", "DevToolsActivePort"), "utf8").split("\n");
          if (p && path) wsUrl = `ws://127.0.0.1:${p.trim()}${path.trim()}`;
        } catch {}
        if (!wsUrl) await Bun.sleep(100);
      }
      if (!wsUrl) throw new Error("headless Chrome did not start in 30 s");
      const ws = new WebSocket(wsUrl);
      await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("ws")))));
      let id = 0;
      const pend = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
      ws.onmessage = (m) => {
        const msg = JSON.parse(String(m.data));
        const p = msg.id && pend.get(msg.id);
        if (p) (pend.delete(msg.id), msg.error ? p.bad(new Error(JSON.stringify(msg.error))) : p.ok(msg.result));
      };
      const raw = (method: string, params: Record<string, unknown> = {}, sessionId?: string) =>
        new Promise<any>((ok, bad) => {
          const n = ++id;
          pend.set(n, { ok, bad });
          ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
        });
      const read = (touch: boolean) => `(() => {
        const sel = (el) => getComputedStyle(el).userSelect || getComputedStyle(el).webkitUserSelect;
        // Every element in a control that holds words of its own (a text node with letters).
        const worded = (root) => [root, ...root.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
        const out = { coarse: matchMedia('(pointer: coarse)').matches, missing: [], chrome: [], content: {} };
        for (const name of ${JSON.stringify([...CHROME, ...CHROME_TOUCH])}) {
          const box = document.querySelector('[data-c="' + name + '"]');
          if (!box || !box.firstElementChild) { out.missing.push(name); continue; }
          const touchOnly = ${JSON.stringify(CHROME_TOUCH)}.includes(name);
          if (touchOnly && !${touch}) continue;
          for (const el of worded(box)) if (sel(el) !== 'none') out.chrome.push(name + ' <' + el.tagName.toLowerCase() + ' class="' + el.className + '"> ' + sel(el));
        }
        const pick = {
          Field: '[data-c=Field] input', TextBox: '[data-c=TextBox] textarea, [data-c=TextBox] input', FindField: '[data-c=FindField] input',
          NumberField: '[data-c=NumberField] input', CodeToCopy: '[data-c=CodeToCopy] code', AskText: '[data-c=AskText] .ask-said',
          CodeChip: '[data-c=CodeChip] code', selectWords: '#select-words', fileCode: '#file-code .tx', doc: '#doc p', docHead: '#doc h1',
          transcript: '#transcript p', composer: '#composer', bubble: '#bubble-md p', bubbleCode: '#bubble-code pre', plain: '#plain',
        };
        for (const [k, q] of Object.entries(pick)) { const el = document.querySelector(q); out.content[k] = el ? sel(el) : 'missing'; }
        return out;
      })()`;
      for (const touch of [false, true]) {
        const { targetId } = await raw("Target.createTarget", { url: "about:blank" });
        const { sessionId } = await raw("Target.attachToTarget", { targetId, flatten: true });
        const sc = (m: string, p: Record<string, unknown> = {}) => raw(m, p, sessionId);
        await sc("Page.enable");
        await sc("Runtime.enable");
        await sc("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: touch });
        if (touch) await sc("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await sc("Page.navigate", { url: `file://${join(dir, "probe.html")}` });
        let r: any;
        for (let i = 0; i < 50; i++) {
          await Bun.sleep(100);
          r = (await sc("Runtime.evaluate", { expression: `window.__ready ? ${read(touch)} : null`, returnByValue: true })).result?.value;
          if (r) break;
        }
        expect(r, "the probe never drew").toBeTruthy();
        const how = touch ? "touch" : "mouse";
        expect(r.coarse, `${how}: pointer: coarse`).toBe(touch);
        expect(r.missing, `${how}: controls the probe didn't draw`).toEqual([]);
        expect(r.chrome, `${how}: selectable chrome`).toEqual([]);
        const c = r.content as Record<string, string>;
        for (const k of ["Field", "TextBox", "FindField", "NumberField", "AskText", "selectWords", "fileCode", "doc", "docHead", "transcript", "composer"])
          expect([how, k, c[k] === "text" || c[k] === "auto" ? "selectable" : c[k]]).toEqual([how, k, "selectable"]);
        // A code to copy is picked whole (D599), a code chip is code.
        expect([how, c.CodeToCopy]).toEqual([how, "all"]);
        expect([how, c.CodeChip === "none" || c.CodeChip === "missing" ? c.CodeChip : "ok"]).toEqual([how, "ok"]);
        // A partner's message: selectable with a mouse (D236's part, #307's Quote); on a touch screen a long press is
        // Ducter's own menu and 选择文字 / Select text gives the words their own sheet (D254), where Quote lives too.
        expect([how, "bubble", c.bubble]).toEqual([how, "bubble", touch ? "none" : "auto"]);
        expect([how, "bubble code", c.bubbleCode]).toEqual([how, "bubble code", touch ? "none" : "auto"]);
        // Plain words of the app's own (an empty state, a heading): deny by default on a touch screen.
        expect([how, "plain", c.plain]).toEqual([how, "plain", touch ? "none" : "auto"]);
        await raw("Target.closeTarget", { targetId });
      }
      ws.close();
    } finally {
      proc.kill();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
