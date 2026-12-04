// The hello in the viewer's language (D-PENDING), walked on the web client and the Mac app against
// the REAL home (`ducter up --headless` from this checkout) on a bare scratch computer: no agents,
// the scripted model, never the person's own sign-ins. An English page opens the home first (so
// the hello is said in English), then a zh and an en client each read it; then a fake signed-in
// `claude` lands on the PATH and the D824 "can think now" line is read the same way.
//
//   bun apps/web/shot-hello-lang.ts --port 7961 --out .shots/hello-lang
//
// Web shots: <out>/web/NN-step-<lang>-<w>.png at 390 and 1180, 2x, with crops of the hello and the
// canThink line; the Mac's (views/hellolang_test.go) go to <out>/mac.
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { openPage, sleep, type Page } from "./cdp-lite.ts";

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1]! : d;
};
const port = Number(arg("port", "7961"));
if (port === 7777) throw new Error("never 7777");
const ROOT = resolve(import.meta.dir, "..", "..");
const OUT = resolve(arg("out", join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "hello-lang")));
const WEB = join(OUT, "web");
const MAC = join(OUT, "mac");
for (const d of [WEB, MAC]) mkdirSync(d, { recursive: true });

const box = mkdtempSync(join(process.env.FH_SCRATCH ?? tmpdir(), "hello-lang-"));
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
  TZ: "Asia/Shanghai",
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
console.log(`[hello-lang] home on ${base}, scratch ${box}`);

async function open(lang: "zh" | "en" | undefined, w: number, hash = ""): Promise<Page> {
  const p = await openPage({ width: w, height: w < 600 ? 844 : 800, dark: false, phone: w < 600 });
  await p.send("Page.navigate", { url: `${base}/app` });
  await sleep(500);
  if (lang) {
    await p.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
    await p.send("Page.navigate", { url: `${base}/app${hash}` });
  }
  await sleep(2200);
  return p;
}

const crop = async (p: Page, find: string) =>
  p.eval(`(() => { const e = (${find})(); if (!e) return null; const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0 ? { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 16), width: Math.min(r.width + 32, innerWidth), height: r.height + 32 } : null })()`);

async function step(name: string, scrollEnd = false) {
  for (const lang of ["zh", "en"] as const)
    for (const w of [390, 1180]) {
      const p = await open(lang, w);
      try {
        if (scrollEnd) await p.eval(`(() => { for (const el of document.querySelectorAll("*")) { const s = getComputedStyle(el); if ((s.overflowY === "auto" || s.overflowY === "scroll") && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight; } })()`);
        await sleep(400);
        const file = `${name}-${lang}-${w}.png`;
        await p.shot(join(WEB, file));
        const hello = await crop(p, `() => document.querySelector(".partner.first .bubble")`);
        if (hello) await p.shot(join(WEB, `crop-hello-${file}`), hello as never);
        const said = await crop(p, `() => [...document.querySelectorAll(".partner .bubble")].find((b) => /能想事情了|I can think now/.test(b.innerText))`);
        if (said) await p.shot(join(WEB, `crop-canthink-${file}`), said as never);
        const text = await p.eval<string>(`document.querySelector(".partner.first .bubble")?.innerText ?? ""`);
        console.log(`[hello-lang] ${file}: ${text.slice(0, 60).replace(/\n/g, " ")}`);
      } finally {
        await p.close();
      }
    }
}

async function mac(name: string) {
  const go = Bun.spawn(["go", "test", "./internal/views", "-run", "TestHelloLangMacLive", "-count=1", "-v"], {
    cwd: join(ROOT, "apps/desktop"),
    env: { ...process.env, DUCTER_SHOTS: "1", DUCTER_HELLO_LANG_URL: `ws://127.0.0.1:${port}/ws`, DUCTER_HELLO_LANG_STEP: name, DUCTER_HELLO_LANG_DIR: MAC },
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(go.stdout).text();
  const code = await go.exited;
  console.log(`[hello-lang] mac ${name}: exit ${code}\n${out.split("\n").filter((l) => /---|FAIL|ok|Error|error/.test(l)).join("\n")}`);
}

try {
  // An English page opens the fresh home first: the hello is said in English.
  const first = await open(undefined, 1180);
  await first.close();
  await step("01-hello");
  await mac("01-hello");

  // An agent signs in: a fake signed-in `claude` on the PATH, as the installer would leave it.
  writeFileSync(
    join(BIN, "claude"),
    `#!/bin/sh\ncase "$1 $2" in\n  "--version "*) echo "2.1.330 (Claude Code)";;\n  "auth status") echo '{"loggedIn":true,"authMethod":"claude.ai","subscriptionType":"pro"}';;\n  *) echo "fake claude: $*" >&2; exit 1;;\nesac\n`,
  );
  chmodSync(join(BIN, "claude"), 0o755);
  const until = Date.now() + 150_000;
  let said = false;
  while (Date.now() < until && !said) {
    const p = await open("zh", 1180, "#settings=devices");
    await sleep(1500);
    await p.send("Page.navigate", { url: `${base}/app` });
    await sleep(2000);
    said = await p.eval<boolean>(`[...document.querySelectorAll(".partner .bubble")].some((b) => /能想事情了/.test(b.innerText))`);
    await p.close();
    if (!said) await sleep(5000);
  }
  console.log(`[hello-lang] canThink said: ${said}`);
  await step("02-can-think", true);
  await mac("02-can-think");
} finally {
  home.kill("SIGINT");
  await sleep(1500);
  try {
    home.kill("SIGKILL");
  } catch {}
  if (!process.env.FH_KEEP) rmSync(box, { recursive: true, force: true });
}
console.log(`[hello-lang] shots in ${OUT}`);
