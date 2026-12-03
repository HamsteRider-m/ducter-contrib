// #395: the page a task hands back in demo-file.ts (DEMO_PAGE=1): a coverage report of
// packages/protocol, made from a real `bun test --coverage packages/protocol/test` table, the way an
// agent writes one: one self-contained HTML file, its styles and its sorting script inside it.
//   bun test --coverage packages/protocol/test 2>&1 | grep -E "^\s*(All files|packages/protocol/src)" > cov.txt
//   bun apps/web/demo-files/make-coverage-html.ts cov.txt > apps/web/demo-files/coverage-protocol.html
import { readFileSync } from "node:fs";

const rows = readFileSync(process.argv[2]!, "utf8")
  .trim()
  .split("\n")
  .map((l) => l.split("|").map((s) => s.trim()))
  .map(([file, fn, ln, un]) => ({ file: file!.replace("packages/protocol/src/", ""), fn: Number(fn), ln: Number(ln), un: un ?? "" }));
const all = rows.find((r) => r.file === "All files")!;
const files = rows.filter((r) => r !== all);
const low = files.filter((r) => r.ln < 50).length;
const full = files.filter((r) => r.ln === 100).length;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const band = (n: number) => (n >= 90 ? "hi" : n >= 60 ? "mid" : "lo");
const bar = (n: number) => `<span class="bar ${band(n)}"><i style="width:${n}%"></i></span>`;

process.stdout.write(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Coverage: packages/protocol</title>
<style>
:root { --ink: #1d2430; --soft: #5b6573; --line: #e3e7ee; --hi: #2f9e6b; --mid: #d39a1c; --lo: #d0503c; font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: var(--ink); }
body { margin: 0; background: #fff; }
header { padding: 28px 32px 18px; border-bottom: 1px solid var(--line); }
h1 { margin: 0 0 4px; font-size: 22px; }
.sub { color: var(--soft); font-size: 13px; }
.cards { display: flex; flex-wrap: wrap; gap: 12px; padding: 18px 32px; }
.card { flex: 1 1 140px; border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
.card b { display: block; font-size: 24px; font-variant-numeric: tabular-nums; }
.card span { color: var(--soft); font-size: 12px; }
main { padding: 0 32px 40px; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); vertical-align: middle; }
th { position: sticky; top: 0; background: #f7f8fa; font-size: 12px; color: var(--soft); cursor: pointer; user-select: none; white-space: nowrap; }
th[aria-sort]::after { content: " ▾"; }
th[aria-sort=ascending]::after { content: " ▴"; }
td.n { text-align: right; width: 72px; }
td.f { font-family: ui-monospace, Menlo, monospace; font-size: 13px; }
td.u { color: var(--soft); font-family: ui-monospace, Menlo, monospace; font-size: 12px; max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar { display: inline-block; width: 90px; height: 8px; border-radius: 4px; background: #eef0f4; overflow: hidden; vertical-align: middle; }
.bar i { display: block; height: 100%; }
.bar.hi i { background: var(--hi); } .bar.mid i { background: var(--mid); } .bar.lo i { background: var(--lo); }
footer { padding: 0 32px 32px; color: var(--soft); font-size: 13px; }
a { color: #2f6fd0; }
@media (max-width: 600px) { header, .cards, main, footer { padding-left: 16px; padding-right: 16px; } td.u, th.u { display: none; } .bar { width: 48px; } }
</style>
</head>
<body>
<header>
<h1>Coverage: packages/protocol</h1>
<div class="sub">bun test --coverage packages/protocol/test, ${files.length} files</div>
</header>
<section class="cards">
<div class="card"><b>${all.ln.toFixed(2)}%</b><span>lines</span></div>
<div class="card"><b>${all.fn.toFixed(2)}%</b><span>functions</span></div>
<div class="card"><b>${full}</b><span>files at 100%</span></div>
<div class="card"><b>${low}</b><span>files under 50%</span></div>
</section>
<main>
<table id="t">
<thead><tr><th data-k="file">File</th><th data-k="ln" aria-sort="descending">Lines</th><th></th><th data-k="fn">Functions</th><th class="u">Uncovered lines</th></tr></thead>
<tbody>
${files.map((r) => `<tr><td class="f">${esc(r.file)}</td><td class="n">${r.ln.toFixed(2)}</td><td>${bar(r.ln)}</td><td class="n">${r.fn.toFixed(2)}</td><td class="u" title="${esc(r.un)}">${esc(r.un)}</td></tr>`).join("\n")}
</tbody>
</table>
</main>
<footer>Made for <a href="https://github.com/wey-gu/ducter/issues/395">#395</a>. Click a column to sort.</footer>
<script>
(function () {
  var t = document.getElementById("t"), body = t.tBodies[0];
  var key = { file: 0, ln: 1, fn: 3 };
  t.tHead.addEventListener("click", function (e) {
    var th = e.target.closest("th[data-k]"); if (!th) return;
    var down = th.getAttribute("aria-sort") !== "descending";
    t.tHead.querySelectorAll("th").forEach(function (h) { h.removeAttribute("aria-sort"); });
    th.setAttribute("aria-sort", down ? "descending" : "ascending");
    var i = key[th.dataset.k], rows = Array.prototype.slice.call(body.rows);
    rows.sort(function (a, b) { var x = a.cells[i].textContent, y = b.cells[i].textContent; var n = i ? x - y : x.localeCompare(y); return down ? -n : n; });
    rows.forEach(function (r) { body.appendChild(r); });
  });
  t.tHead.querySelector("th[data-k=ln]").click();
})();
</script>
</body>
</html>
`);
