// The first hour on a bare computer (research/264), walked on the web client against the REAL home
// (`ducter up --headless` from this checkout), as a fresh user would meet it: no Claude Code, no
// Codex, no Mem, nothing signed in. A scratch HOME and data folder, a PATH with no agents, the
// scripted model (DUCTER_SCRIPTED_MODEL=1: Ducter's real tools, canned words), never the person's
// own sign-ins. "Setting up the first agent" is a fake `claude` dropped on that PATH, as the
// installer would leave it, signed in.
//
//   bun apps/web/shot-first-hour.ts --lang en --port 7941 --out .shots/first-hour/before/web
//
// Each step is shot at 390 (a phone) and 1180, light and dark, 2x: NN-step-<w>-<theme>.png.
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { openPage, sleep, type Page } from "./cdp-lite.ts";

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1]! : d;
};
const lang = arg("lang", "en") as "en" | "zh";
const port = Number(arg("port", "7941"));
if (port === 7777) throw new Error("never 7777");
const ROOT = resolve(import.meta.dir, "..", "..");
const OUT = resolve(arg("out", join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "first-hour", "before", "web")));
const only = arg("only", "");
mkdirSync(OUT, { recursive: true });
const zh = lang === "zh";

// ---------- a bare computer ----------
const box = mkdtempSync(join(process.env.FH_SCRATCH ?? tmpdir(), `first-hour-${lang}-`));
const HOME = join(box, "home");
const DATA = join(box, "data");
const BIN = join(box, "bin");
for (const d of [HOME, DATA, BIN]) mkdirSync(d, { recursive: true });
const bunDir = resolve(Bun.which("bun") ?? process.execPath, "..");
const env: Record<string, string> = {
  HOME,
  PATH: `${BIN}:${bunDir}:/usr/bin:/bin:/usr/sbin:/sbin`,
  TERM: "xterm",
  NO_COLOR: "1",
  TZ: zh ? "Asia/Shanghai" : "Europe/London",
  DUCTER_LOCALE: lang,
  DUCTER_DATA_DIR: DATA,
  DUCTER_SCRIPTED_MODEL: "1",
  DUCTER_PUSH: "off",
};
const home = Bun.spawn([process.execPath, join(ROOT, "packages/cli/src/main.ts"), "up", "--headless", "--port", String(port)], { cwd: ROOT, env, stdout: Bun.file(join(box, "home.log")), stderr: Bun.file(join(box, "home.err")) });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 200; i++) {
  try {
    if ((await fetch(`${base}/health`)).ok) break;
  } catch {}
  await sleep(150);
}
console.log(`[first-hour] ${lang} home on ${base}, scratch ${box}`);

// ---------- pages ----------
const variants = [
  { w: 390, h: 844, dark: false },
  { w: 390, h: 844, dark: true },
  { w: 1180, h: 800, dark: false },
  { w: 1180, h: 800, dark: true },
] as const;

async function open(v: { w: number; h: number; dark: boolean }, hash = ""): Promise<Page> {
  const p = await openPage({ width: v.w, height: v.h, dark: v.dark, phone: v.w < 600 });
  await p.send("Page.navigate", { url: `${base}/app` });
  await sleep(500);
  await p.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
  await p.send("Page.navigate", { url: `${base}/app${hash}` });
  await sleep(2200);
  return p;
}

/** Click the smallest visible element whose own text or label is `text`. */
async function click(p: Page, text: string): Promise<boolean> {
  const at = await p.eval<{ x: number; y: number } | null>(`(() => {
    const want = ${JSON.stringify(text)};
    const all = [...document.querySelectorAll("body *")];
    let best = null, area = Infinity;
    for (const el of all) {
      const t = (el.getAttribute("aria-label") || el.innerText || "").trim();
      if (t !== want) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.width * r.height < area) { area = r.width * r.height; best = r; }
    }
    return best ? { x: best.x + best.width / 2, y: best.y + best.height / 2 } : null;
  })()`);
  if (!at) return false;
  // A real tap where it shows (touch on a phone, the mouse elsewhere).
  const phone = await p.eval<boolean>("navigator.maxTouchPoints > 0");
  if (phone) {
    await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at.x, y: at.y }] });
    await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else for (const type of ["mousePressed", "mouseReleased"]) await p.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
  await sleep(500);
  return true;
}

async function say(p: Page, text: string) {
  await p.eval(`(() => { const t = document.querySelector("textarea"); t && t.focus(); })()`);
  await p.send("Input.insertText", { text });
  await sleep(250);
}
async function enter(p: Page) {
  await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
  await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await sleep(400);
}
const scrollTop = (p: Page) => p.eval(`(() => { for (const el of document.querySelectorAll("*")) { const s = getComputedStyle(el); if ((s.overflowY === "auto" || s.overflowY === "scroll") && el.scrollHeight > el.clientHeight) el.scrollTop = 0; } window.scrollTo(0, 0); })()`);

/** Shoot one step on every variant; `prep` runs on each fresh page first. */
async function step(name: string, hash: string, prep?: (p: Page, v: (typeof variants)[number]) => Promise<void>) {
  if (only && !name.startsWith(only)) return;
  for (const v of variants) {
    const p = await open(v, hash);
    try {
      if (prep) await prep(p, v);
      await sleep(300);
      const file = `${name}-${lang}-${v.w}-${v.dark ? "dark" : "light"}.png`;
      await p.shot(join(OUT, file));
      // A tight crop of each fix this walk checks, where it is on screen (the door on the key card).
      // Tight crops of each fix this walk checks, where it is on screen (research/264 findings 5, 7, 9, 12).
      for (const [sel, tag] of [[".key-agent", "agent"], [".key-route-acts", "routes"], [".partner.first .bubble", "hello"], [".pane-says", "says"], [".plist .li-row", "home-row"], [".lend-body", "pair"]] as const) {
        const box = await p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0 ? { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 16), width: Math.min(r.width + 32, innerWidth), height: r.height + 32 } : null })()`);
        if (box) await p.shot(join(OUT, `crop-${tag}-${file}`), box as never);
      }
      // The canThink line (the last partner bubble, once said).
      const said = await p.eval(`(() => { const all = [...document.querySelectorAll(".partner .bubble")]; const e = all.find((b) => /${zh ? "能想事情了" : "I can think now"}/.test(b.innerText)); if (!e) return null; const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 16), width: r.width + 32, height: r.height + 32 } : null })()`);
      if (said) await p.shot(join(OUT, `crop-canthink-${file}`), said as never);
    } finally {
      await p.close();
    }
  }
  console.log(`[first-hour] ${name}`);
}

const text = async (hash = "") => {
  const p = await open(variants[2], hash);
  const t = await p.eval<string>("document.body.innerText");
  await p.close();
  return t;
};

try {
  // 01: the first open. Where the conversation lands, then its top.
  await step("01-first-open", "");
  await step("01-first-open-top", "", async (p) => void (await scrollTop(p)));

  // 02: naming the partner: Settings › Partner (the web's only place for it).
  await step("02-name", "#settings=partner");

  // 03: the first message, with nothing to think with (D440). The person taps a suggestion.
  const ask = zh ? "这个周末带家人去附近哪儿玩？" : "Somewhere nearby for the family this weekend?";
  if (!only) {
    const p = await open(variants[2]);
    await say(p, ask);
    await p.shot(join(OUT, `03-first-message-typed-${lang}-1180-light.png`));
    await enter(p);
    await p.waitText(zh ? "这句我先记下了" : "I've kept this", 15000);
    await sleep(800);
    await p.close();
  }
  await step("03-first-message", "");

  // 04: the first nudge to bring an agent: what the conversation offers after the kept line.
  await step("04-nudge", "", async (p) => {
    await p.eval(`window.scrollBy(0, 10000)`);
  });

  // 05: setting up the first agent: Your devices, this computer's card, before.
  await step("05-agent-setup", "#settings=devices");
  // The installer finishes and the person signs in: a fake `claude` that is signed in.
  writeFileSync(
    join(BIN, "claude"),
    `#!/bin/sh\ncase "$1 $2" in\n  "--version "*) echo "2.1.330 (Claude Code)";;\n  "auth status") echo '{"loggedIn":true,"authMethod":"claude.ai","subscriptionType":"pro"}';;\n  *) echo "fake claude: $*" >&2; exit 1;;\nesac\n`,
  );
  chmodSync(join(BIN, "claude"), 0o755);
  // The home reads its agents again within a minute (devices.ts, 60 s); a look at Your devices asks now.
  if (!only) {
    const until = Date.now() + 150_000;
    let answered = false;
    while (Date.now() < until && !answered) {
      const t = await text("#settings=devices");
      answered = /Claude Code/.test(t) && !(zh ? /没装|未安装/ : /not installed|Install/i).test(t.split("Claude Code")[1]?.slice(0, 80) ?? "");
      const c = await text("");
      if ((zh ? /收到|演示/ : /Got it|Scripted/).test(c)) break;
      await sleep(5000);
    }
  }
  await step("05-agent-ready", "#settings=devices");
  await step("05-agent-ready-conv", "", async (p) => void (await p.eval(`window.scrollBy(0, 10000)`)));
  // research/264 finding 5: the hello once the home can think (its blind line gone), from the top.
  await step("05-agent-ready-conv-top", "", async (p) => void (await scrollTop(p)));

  // 06: the first task.
  const taskAsk = zh ? "开个任务，把下载文件夹按类型整理一下" : "Make it a task: sort my Downloads folder by type";
  if (!only) {
    // Two devices watch the task finish live (the first-result line is said only for that).
    const phone = await open(variants[1]);
    const p = await open(variants[2]);
    await say(p, taskAsk);
    await enter(p);
    await p.waitText(zh ? "我去做" : "On it", 30000);
    await sleep(600);
    await p.shot(join(OUT, `06-first-task-ack-${lang}-1180-light.png`));
    const said = zh ? "第一个任务做完了" : "Your first task is done";
    for (const [pg, v] of [[p, "1180-light"], [phone, "390-dark"]] as const) {
      if (!(await pg.waitText(said, 90000))) console.log(`[first-hour] no first-result line on ${v}`);
      await sleep(500);
      await pg.shot(join(OUT, `07-first-result-${lang}-${v}.png`));
      const box = await pg.eval(`(() => { const r = document.querySelector(".first-result")?.getBoundingClientRect(); return r ? { x: r.x - 12, y: r.y - 12, width: r.width + 24, height: r.height + 24 } : null })()`);
      if (box) await pg.shot(join(OUT, `crop-07-first-result-${lang}-${v}.png`), box as never);
      await pg.close();
    }
  }
  await step("06-first-task", "");
  await step("06-first-task-tasks", "#onhand");

  // 07: the first report.
  if (!only) {
    const until = Date.now() + 60_000;
    while (Date.now() < until && !(zh ? /做完了|第一个任务/ : /done|first task/i).test(await text("#onhand"))) await sleep(2000);
    await sleep(4000);
  }
  await step("07-first-report", "", async (p) => void (await p.eval(`window.scrollBy(0, 10000)`)));
  await step("07-first-report-tasks", "#onhand");

  // 08: Settings for the first time; 09: Memory's empty state; 10: the phone.
  await step("08-settings", "#settings");
  await step("09-memory", "#settings=memory");
  // 10: the phone: Your devices › Add a device › To talk with {name}: the code to scan.
  await step("10-phone-add", "#settings=devices", async (p) => {
    await click(p, zh ? "加一台设备" : "Add a device");
    await sleep(600);
  });
  await step("10-phone-pair", "#settings=devices", async (p) => {
    await click(p, zh ? "加一台设备" : "Add a device");
    await sleep(600);
    await click(p, zh ? "用它和 Ducter 说话" : "To talk with Ducter");
    await sleep(1500);
  });
} finally {
  home.kill("SIGINT");
  await sleep(1500);
  try {
    home.kill("SIGKILL");
  } catch {}
  if (!process.env.FH_KEEP) rmSync(box, { recursive: true, force: true });
}
console.log(`[first-hour] shots in ${OUT}`);
