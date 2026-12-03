// D-PENDING (where.md §21): on Your devices, the agent's detail shows another account as an agent
// row (AgentRow) and then the offer 另一个 {agent} 账号 (the shared AddRow, `flush`). Under the same
// agent the offer stands on the agent row's geometry: its ＋ centres on the coin's column and its
// title starts on the account row's title, both within 1px. Laid out in headless Chrome under the
// real app.css, in the device card's detail, at 390 and 1180, zh and en.
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const stat = join(import.meta.dir, "../static");
const css = readFileSync(join(stat, "app.css"), "utf8");
const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p): p is string => !!p && existsSync(p));

// The two components' markup as they draw it (agent-setup.tsx AgentRow, controls.tsx AddRow).
const agentSrc = readFileSync(join(import.meta.dir, "../src/agent-setup.tsx"), "utf8");
const ctlSrc = readFileSync(join(import.meta.dir, "../src/controls.tsx"), "utf8");
const words = {
  zh: { ready: "可以用了", remove: "移除", offer: "另一个 Claude Code 账号", line: "一个账号的额度用完了，就换另一个接着做。" },
  en: { ready: "Ready", remove: "Remove", offer: "Another Claude Code account", line: "When one account's limit runs out, tasks carry on on the other." },
} as const;

const probe = (w: number, lang: "zh" | "en") => {
  const t = words[lang];
  return `<!doctype html><html lang="${lang === "zh" ? "zh-CN" : "en"}" data-theme="light"><head><meta charset="utf-8">
<style>${css}
html,body{margin:0;background:var(--bg)}
#probe{width:${Math.min(w, 560) - 32}px;margin:16px}
</style></head><body>
<div id="probe"><div class="dc-detail">
  <div class="ag-row ready"><div class="ag-head">
    <span class="ag-coin"><span class="coin-art" style="width:36px;height:36px"><img width="36" height="36" alt=""></span></span>
    <span class="ag-t"><b id="title">Claude Code</b><small>wey.gu@work.example</small><small class="ok">${t.ready}</small></span>
    <button class="btn text sm">${t.remove}</button>
  </div></div>
  <button class="set-row set-add flush"><span class="set-tile" aria-hidden="true"><svg id="plus" width="16" height="16" viewBox="0 0 14 14"><path d="M7 2.5v9M2.5 7h9" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></span><span class="grow"><b id="offer">${t.offer}</b><small>${t.line}</small></span></button>
</div></div>
<pre id="out"></pre>
<script>
const r = (q) => document.querySelector(q).getBoundingClientRect();
const coin = r(".ag-coin"), plus = r("#plus"), title = r("#title"), offer = r("#offer");
document.getElementById("out").textContent = JSON.stringify({ coin: coin.left + coin.width / 2, plus: plus.left + plus.width / 2, title: title.left, offer: offer.left });
</script></body></html>`;
};

test("the shared AddRow has the flush option, and the devices card's offer uses it", () => {
  expect(ctlSrc).toContain('class={`set-row set-add${p.flush ? " flush" : ""}`}');
  expect(readFileSync(join(import.meta.dir, "../src/devcard.tsx"), "utf8")).toContain('<AddRow flush label={t("loadout.acct.another"');
  // The probe's agent row is AgentRow's: a 36 coin in .ag-coin, the name in .ag-t's <b>.
  expect(agentSrc).toContain('<Coin harness={h.harness} size={36}');
  expect(agentSrc).toContain('<span class="ag-t">');
});

test.skipIf(!CHROME)("the offer's ＋ centres on the coin and its title starts on the account row's title, within 1px", () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-acct-geo-"));
  try {
    for (const w of [390, 1180]) {
      for (const lang of ["zh", "en"] as const) {
        const f = join(dir, `p-${w}-${lang}.html`);
        writeFileSync(f, probe(w, lang));
        const out = spawnSync(CHROME!, ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${join(dir, "u")}`, `--window-size=${w},900`, "--virtual-time-budget=2000", "--dump-dom", `file://${f}`], { encoding: "utf8", timeout: 30_000 });
        const m = /<pre id="out">([^<]+)<\/pre>/.exec(out.stdout);
        expect(m, `${w} ${lang}: the probe ran`).toBeTruthy();
        const g = JSON.parse(m![1]!.replace(/&quot;/g, '"')) as { coin: number; plus: number; title: number; offer: number };
        expect(Math.abs(g.plus - g.coin), `${w} ${lang}: ＋ ${g.plus} vs coin ${g.coin}`).toBeLessThanOrEqual(1);
        expect(Math.abs(g.offer - g.title), `${w} ${lang}: offer title ${g.offer} vs title ${g.title}`).toBeLessThanOrEqual(1);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);
