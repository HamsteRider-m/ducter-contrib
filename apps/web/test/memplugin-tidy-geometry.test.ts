// D683: the remembered tidy row (上次没理成 + 看看 + 再试一次) keeps its words and both actions
// inside the card at 390 and 1180, under the real app.css. The actions sit beside the words or
// below them, never over them; the line keeps a real column; nothing runs past the card.
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

function chrome(): string | undefined {
  const home = process.env.HOME ?? "";
  for (const p of [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", `${home}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, "/usr/bin/google-chrome", "/usr/bin/chromium"]) if (p && existsSync(p)) return p;
  for (const n of ["google-chrome", "chromium"]) {
    const found = Bun.which(n);
    if (found) return found;
  }
  return undefined;
}

const row = (w: number) => `<div class="set-page pushed" data-w="${w}" style="width:${w < 700 ? w - 32 : 608}px">
  <section class="set"><h3>Nowledge Mem</h3>
    <div class="set-card chat-app g-group"><div class="chat-row tiled">
      <span class="g-tile"></span>
      <span class="grow"><b>hel 上的 Codex</b><small>上次没理成：任务做完了，检查还是原样</small></span>
      <span class="g-acts"><button type="button" class="btn text sm"><span class="lbl">看看</span></button><button type="button" class="btn secondary sm"><span class="lbl">再试一次</span></button></span>
    </div></div>
  </section></div>`;

const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><style>${css}
body{margin:0;background:var(--bg);font-family:var(--font)}.shot{width:100%;padding:16px;box-sizing:border-box;display:flex;justify-content:center}
</style></head><body>${[390, 1180].map((w) => `<div class="shot" style="width:${w}px">${row(w)}</div>`).join("")}
<pre id="result"></pre><script>
{
  const bad = [];
  for (const page of document.querySelectorAll(".set-page")) {
    const w = page.dataset.w;
    const card = page.querySelector(".chat-row");
    const words = page.querySelector(".grow").getBoundingClientRect();
    const line = page.querySelector("small").getBoundingClientRect();
    const btns = [...page.querySelectorAll(".btn")].map((b) => b.getBoundingClientRect());
    if (card.scrollWidth > card.clientWidth + 1) bad.push({ w, why: "row scrolls " + card.scrollWidth + " > " + card.clientWidth });
    if (words.width < 110) bad.push({ w, why: "words squeezed to " + words.width });
    if (line.width < 100 || !line.height) bad.push({ w, why: "line squeezed to " + line.width });
    for (const b of btns) {
      const cardR = card.getBoundingClientRect();
      if (b.left < words.right - 1 && b.top < words.bottom - 1) bad.push({ w, why: "action over the words" });
      if (b.right > cardR.right + 1 || b.left < cardR.left - 1) bad.push({ w, why: "action past the card" });
      if (b.height < 36) bad.push({ w, why: "action shorter than 36" });
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push({ w, why: "page scrolls sideways" });
  }
  document.getElementById("result").textContent = JSON.stringify({ widths: [...document.querySelectorAll(".set-page")].map((p) => p.dataset.w), bad });
}
</script></body></html>`;

const browser = chrome();
if (!browser) {
  test.skip("the remembered tidy row fits 390 and 1180 (no Chrome or Chromium here)", () => {});
} else {
  test("the remembered tidy row fits 390 and 1180 (rendered in Chrome)", () => {
    const dir = mkdtempSync(join(tmpdir(), "ducter-memtidy-row-"));
    const file = join(dir, "row.html");
    const profile = join(dir, "profile");
    try {
      writeFileSync(file, html);
      const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, "--virtual-time-budget=2000", "--window-size=1200,900", "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
      const out = `${run.stdout ?? ""}`;
      const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(out);
      if (!m) throw new Error(`Chrome drew no result (status ${run.status}):\n${out.slice(-1200)}\n${run.stderr?.slice(-1200) ?? ""}`);
      const got = JSON.parse(m[1]!.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) as { widths: string[]; bad: { w: string; why: string }[] };
      expect(got.widths).toEqual(["390", "1180"]);
      expect(got.bad).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
