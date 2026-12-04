// D-PENDING (research/266): the Keep page's one file fact (规则写在 / Rules live in: the repository,
// the path, the commit) and the file's line among the rounds, from the real web client against
// demo-keep-spec.ts, in headless Chrome at 390 and 1180, zh and en, light and dark, 2x; each page
// whole and its rules card cropped. Into .shots/keep-spec/web.
//
//   DUCTER_PORT=7266 DUCTER_DATA_DIR=<scratch> bun apps/web/demo-keep-spec.ts   # prints the keep id
//   KEEP_ID=kp_… DUCTER_PORT=7266 [SHOT_TAG=wait-go] bun apps/web/shot-keep-spec.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const ROOT = join(import.meta.dir, "..", "..");
const PORT = Number(process.env.DUCTER_PORT ?? 7266);
const KEEP = process.env.KEEP_ID;
const TAG = process.env.SHOT_TAG ? `-${process.env.SHOT_TAG}` : "";
if (!KEEP) throw new Error("KEEP_ID is needed (the demo prints it)");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "keep-spec", "web");
mkdirSync(OUT, { recursive: true });

for (const w of [390, 1180]) {
  for (const lang of ["zh", "en"] as const) {
    for (const dark of [false, true]) {
      const page = await openPage({ width: w, height: w < 600 ? 844 : 900, dark, phone: w < 600 });
      try {
        await page.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app` });
        await sleep(600);
        await page.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
        await page.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app#keep=${KEEP}/full` });
        await sleep(200);
        await page.send("Page.reload");
        const label = lang === "zh" ? "规则写在" : "Rules live in";
        if (!(await page.waitText(label, 10_000))) throw new Error(`no file row at ${w} ${lang} ${dark}: ${(await page.eval<string>("document.body.innerText")).slice(0, 600)}`);
        await sleep(500);
        const name = `web${TAG}-${w}-${lang}-${dark ? "dark" : "light"}`;
        // The rules card, from its first row (the file) through its last; then the page whole.
        const box = await page.eval<{ x: number; y: number; width: number; height: number } | null>(`(() => {
          const row = [...document.querySelectorAll("a.edit-row")].find((a) => a.textContent.includes(${JSON.stringify(label)}));
          if (!row) return null;
          row.scrollIntoView({ block: "center" });
          const card = row.parentElement;
          const r = card.getBoundingClientRect();
          return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(r.width + 16, ${w}), height: Math.min(r.height + 16, 820) };
        })()`);
        await sleep(300);
        if (box) await page.shot(join(OUT, `${name}-rules.png`), box);
        await page.shot(join(OUT, `${name}.png`));
        // The rounds: the file's lines (bound, then the commit that changed the cap).
        const lineLabel = lang === "zh" ? "按 4be0c1d 的文件" : "The file at 4be0c1d";
        const lineBox = await page.eval<{ x: number; y: number; width: number; height: number } | null>(`(() => {
          const el = [...document.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.textContent.includes(${JSON.stringify(lineLabel)}))[0];
          if (!el) return null;
          el.scrollIntoView({ block: "center" });
          let n = el;
          for (let i = 0; i < 4 && n.parentElement; i++) n = n.parentElement;
          const r = n.getBoundingClientRect();
          return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 60), width: Math.min(r.width + 16, ${w}), height: Math.min(r.height + 120, 600) };
        })()`);
        await sleep(300);
        if (lineBox) await page.shot(join(OUT, `${name}-round.png`), lineBox);
        console.log(`${name}${box ? "" : " (no rules crop)"}${lineBox ? "" : " (no round line)"}`);
      } finally {
        await page.close();
      }
    }
  }
}
