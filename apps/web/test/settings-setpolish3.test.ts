// D675's five Settings leftovers (2026-11-28 pass, findings 10–14), as the Mac's
// setpolish3_test.go: a count keeps its measure word, Feishu / Lark has its own mark, one update is
// not a list, Memory's empty state is calm, and a long vault name stays one line.
import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { keepClauses } from "../src/format.ts";
import { brandOf } from "../src/brand.tsx";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

test("a count never wraps away from its measure word", () => {
  const head = "我替你锁着 3 组登录信息、2 张卡、2 个密钥；填的时候我看不见，付款都先问你。";
  expect(keepClauses(head)).toContain("2\u00a0个");
  expect(keepClauses("有 12 个任务")).toContain("12\u00a0个");
  expect(keepClauses("用了 3 张卡")).toContain("3\u00a0张");
  // Latin is unchanged; a number with no Han after it is not glued.
  expect(keepClauses("2 cards, 3 keys")).toBe("2 cards, 3\u00a0keys");
});

test("Feishu / Lark is in the brand set, the web's and the Mac's byte for byte", () => {
  const brand = src("brand.tsx");
  expect(brand).toContain('import feishu from "./brand/feishu.svg"');
  expect(brand).toContain("feishu,");
  expect(brandOf("feishu")).toBe("feishu");
  expect(brandOf("lark")).toBe("feishu");
  const svg = readFileSync(join(import.meta.dir, "../src/brand/feishu.svg"), "utf8");
  const mac = readFileSync(join(import.meta.dir, "../../desktop/internal/theme/art/brand/feishu.svg"), "utf8");
  expect(mac).toBe(svg);
  // The product's own three colours, as the drawn set keeps them.
  for (const c of ["#3370FF", "#00D6B9", "#133C9A"]) expect(svg).toContain(c);
});

test("DingTalk and WeCom are in the brand set, the web's and the Mac's byte for byte (D687)", () => {
  const brand = src("brand.tsx");
  expect(brand).toContain('import dingtalk from "./brand/dingtalk.svg"');
  expect(brand).toContain('import wecom from "./brand/wecom.svg"');
  expect(brandOf("dingtalk")).toBe("dingtalk");
  expect(brandOf("wecom_bot")).toBe("wecom");
  const marks: [string, string[]][] = [
    ["dingtalk", ["#005FFF"]],
    ["wecom", ["#0082EF", "#2CB800", "#FFCC00", "#FB6500"]],
  ];
  for (const [name, colours] of marks) {
    const svg = readFileSync(join(import.meta.dir, `../src/brand/${name}.svg`), "utf8");
    const mac = readFileSync(join(import.meta.dir, `../../desktop/internal/theme/art/brand/${name}.svg`), "utf8");
    expect(mac, name).toBe(svg);
    for (const c of colours) expect(svg, name).toContain(c);
  }
});

test("one update is not a list: its row draws no lone ring", () => {
  const u = src("updateall.tsx");
  expect(u).toContain("const marker = items.length > 1;");
  expect(u).toContain("{marker && <Mark state={i.state} />}");
  expect(u).toContain("<Row key={i.key} i={i} marker={marker} />");
  expect(u).toContain("<Row key={i.key} i={i} words marker={marker}");
  expect(u).toContain("marker ? \"\" : \" no-mark\"");
  expect(css).toContain(".ua-row.no-mark { grid-template-columns: minmax(0, 1fr); }");
});

test("Memory's empty state is the partner's calm figure, not the noted line's pebble", () => {
  const m = src("memory.tsx");
  expect(m).toContain('<GRow tile={<Avatar size={40} state="idle" still />} title={t("mem.about.empty")}');
  // The out-of-reach row is a real state and keeps the pebble.
  expect(m).toContain('<GRow tile={<PebbleTile />} title={t(down.title.key');
  for (const f of ["memory_pane.go"]) {
    const g = readFileSync(join(import.meta.dir, "../../desktop/internal/views", f), "utf8");
    expect(g).toContain('a.tileRow(c, "mem-none", func() { a.avatar(c, theme.Idle, 40) }');
    expect(g).toContain('a.L.T("mem.about.empty")');
  }
});

test("a vault's name is one element on one line, cut with an ellipsis", () => {
  const t = src("todos.tsx");
  expect(t).toContain('class="src-name" title={name} aria-label={name} dir="auto"');
  expect(t).toContain("<SourceName name={name} />");
  expect(t).toContain("<SourceName name={x.name} />");
  expect(css).toMatch(/\.chat-head \.src-name \{[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/);
});

// ---- The rendered geometry at 390 and 1180 (headless Chrome, the real app.css) ----
function chrome(): string | undefined {
  const home = process.env.HOME ?? "";
  const paths = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", `${home}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, "/usr/bin/google-chrome", "/usr/bin/chromium"].filter((p): p is string => !!p);
  for (const p of paths) if (existsSync(p)) return p;
  for (const n of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
    const found = Bun.which(n);
    if (found) return found;
  }
  return undefined;
}

const longName = "个人知识库（工作、生活和读书笔记）";
const head = "我替你锁着 3 组登录信息、2 张卡、2 个密钥；填的时候我看不见，付款都先问你。";

function page(w: number): string {
  const inner = w === 390 ? 290 : 720;
  return `<div class="shot" style="width:${w}px">
  <div class="pane-says" style="width:${inner}px"><span class="ps-words" style="display:block"><p class="ps-say">${keepClauses(head)}</p></span></div>
  <section class="set-card chat-app"><div class="chat-row tiled"><span class="avatar" style="width:40px;height:40px" role="img" aria-label="Ducter 在呢"><span style="display:block;width:100%;height:100%;border-radius:50%;background:var(--accent)"></span></span><span class="grow"><b>我还不太了解你</b><small>说一句「记住，周报改成周五下午发」就会记下来。</small></span></div></section>
  <section class="set-card chat-app" style="width:${inner}px"><div class="chat-head"><span class="g-tile mark brand"></span><span class="grow"><b class="src-name" title="${longName}" aria-label="${longName}" dir="auto">${longName}</b><small>个人知识库 里没做完的待办</small></span></div></section>
</div>`;
}

const browser = chrome();
if (!browser) {
  test.skip("the count, Memory's empty row and the vault name fit 390 and 1180 (no Chrome or Chromium here)", () => {});
} else {
  for (const w of [390, 1180]) {
    test(`the count, Memory's empty row and the vault name fit ${w} (rendered in Chrome)`, () => {
      const dir = mkdtempSync(join(tmpdir(), "ducter-setpolish3-"));
      try {
        const file = join(dir, `setpolish3-${w}.html`);
        const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><style>${css}</style></head><body style="margin:0">${page(w)}<pre id="result"></pre><script>
{
  const bad = [];
  const shot = document.querySelector(".shot");
  const box = shot.getBoundingClientRect();
  for (const el of shot.querySelectorAll(".pane-says, .chat-row, .chat-head, .avatar, .src-name")) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1)) bad.push(el.className + " " + r.left.toFixed(1) + ".." + r.right.toFixed(1));
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && !el.classList.contains("src-name")) bad.push(el.className + " scrollWidth " + el.scrollWidth + " > " + el.clientWidth);
  }
  const p = document.querySelector(".ps-say");
  const node = p.firstChild;
  const text = node.textContent;
  const at = text.lastIndexOf("2");
  const one = document.createRange(); one.setStart(node, at); one.setEnd(node, at + 1);
  const two = document.createRange(); two.setStart(node, at + 2); two.setEnd(node, at + 3);
  const a = one.getBoundingClientRect(), b = two.getBoundingClientRect();
  const name = document.querySelector(".src-name");
  const nr = name.getBoundingClientRect();
  const lh = parseFloat(getComputedStyle(name).lineHeight) || 20;
  document.getElementById("result").textContent = JSON.stringify({
    w: ${w}, bad,
    countTogether: Math.abs(a.top - b.top) < 1,
    memDot: shot.querySelectorAll(".mem-dot").length,
    avatars: shot.querySelectorAll(".chat-row .avatar").length,
    nameOneLine: nr.height <= lh * 1.35,
    nameCut: name.scrollWidth > name.clientWidth + 1,
    nameEllipsis: getComputedStyle(name).textOverflow === "ellipsis" && getComputedStyle(name).overflowX !== "visible" && getComputedStyle(name).whiteSpace === "nowrap",
    nameFull: name.title === ${JSON.stringify(longName)} && name.getAttribute("aria-label") === ${JSON.stringify(longName)},
  });
}
</script></body></html>`;
        writeFileSync(file, html);
        const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(dir, `profile-${w}`)}`, "--virtual-time-budget=2000", `--window-size=${w + 40},1000`, "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
        const out = `${run.stdout ?? ""}`;
        const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(out);
        if (!m) throw new Error(`Chrome drew no result at ${w} (status ${run.status}):\n${out.slice(-1200)}\n${run.stderr?.slice(-1200) ?? ""}`);
        const got = JSON.parse(m[1]!.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) as { bad: string[]; countTogether: boolean; memDot: number; avatars: number; nameOneLine: boolean; nameCut: boolean; nameEllipsis: boolean; nameFull: boolean };
        expect(got.bad).toEqual([]);
        expect(got.countTogether).toBe(true);
        expect(got.memDot).toBe(0);
        expect(got.avatars).toBe(1);
        expect(got.nameOneLine).toBe(true);
        expect(got.nameFull).toBe(true);
        // Whether the name overflows depends on the fonts where the test runs (CI's Linux Chrome is narrower):
        // it is always one line, and ends in an ellipsis whenever it is cut.
        expect(got.nameEllipsis).toBe(true);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
}
