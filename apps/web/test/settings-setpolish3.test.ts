// D675's five Settings leftovers (2026-11-28 pass, findings 10–14), as the Mac's
// setpolish3_test.go: a count keeps its measure word, Feishu / Lark has its own mark, one update is
// not a list, Memory's empty state is calm, and a long vault name stays one line.
import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { keepClauses } from "../src/format.ts";
import { strings } from "../src/i18n.ts";
import { A } from "../src/app.ts";
import { brandOf } from "../src/brand.tsx";
import { accountRowTitle } from "../src/accounts.tsx";
import { chatWhere } from "../src/channels.tsx";
import { importerCanInstall } from "../src/imports.tsx";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const zh = strings("zh");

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

// ---- Batch E: the craft list (2026-12-01 Settings review, ranks 6, 9, 10) ----

test("Plugins shows each look as the real conversation preview, the one in use ringed in accent", () => {
  const m = src("market.tsx");
  // The preview is the Look pane's own conversation, not a wireframe: the person's line and the
  // partner's reply, in that look's tokens (LookStage).
  expect(m).toContain("function LookStage(");
  expect(m).toContain('t("settings.preview.user")');
  expect(m).toContain('t("settings.preview.reply")');
  expect(m).toContain('t("settings.preview.noted")');
  expect(m).toContain("<Stone ");
  expect(m).toContain("<LookStage tokens={r.theme?.tokens}");
  // The miniature is inset evenly from the stage and centred, never cut off at its foot.
  expect(css).toMatch(/\.plug-preview \{[^}]*position:\s*absolute;[^}]*inset:\s*var\(--s3\);/);
  expect(css).not.toMatch(/\.plug-preview \{[^}]*margin-bottom:\s*-/);
  // Chosen is the shared selected ring in accent, never the done green; 正在用 is the one word.
  expect(css).toMatch(/\.plug-card\.on::after \{[^}]*var\(--accent\)/);
  expect(css).not.toMatch(/\.plug-card\.on::after \{[^}]*var\(--done-dot\)/);
  const mt = src("market.tsx");
  expect(mt).not.toContain("<path d=\"M4.5 10.5l3.6");
  expect(mt).toContain('t("plugins.on")');
});

test("Import lists its importers itself, each with 安装; an app not here offers none", () => {
  const im = src("imports.tsx");
  expect(im).toContain("f.available");
  expect(im).toContain('t("plugins.install")');
  expect(im).toContain("importerCanInstall(");
  expect(im).toContain("<ImportSheet />");
  const can = (o: Record<string, unknown>) => importerCanInstall(o as never);
  expect(can({ detected: true })).toBe(true);
  expect(can({ detected: false })).toBe(false);
  expect(can({ detected: true, problem: "hash_mismatch" })).toBe(false);
  // The not-detected row is quiet with where it is instead of an install that brings nothing.
  expect(im).toContain('"imports.avail.away"');
});

test("a resting chat row says where to find the partner, in four words", () => {
  for (const lang of ["zh", "en"] as const) {
    A.L = strings(lang);
    for (const kind of ["telegram", "slack", "wechat", "dingtalk", "wecom"] as const) {
      const w = chatWhere({ kind });
      expect(w.length, `${lang} ${kind}`).toBeLessThan(lang === "zh" ? 16 : 24);
    }
    expect(chatWhere({ kind: "dingtalk" })).toBe(lang === "zh" ? "在钉钉里找我" : "Find me in DingTalk");
  }
  A.L = zh;
  // The privacy line moves to the setup's first step, not the resting row.
  const c = src("channels.tsx");
  expect(c).toContain('title={name} line={chatWhere(v)}');
  expect(c).toMatch(/Step n=\{1\}[\s\S]{0,600}chat-trust/);
});

test("Accounts groups by service: the account is the title, the service is its mark", () => {
  expect(accountRowTitle({ service: "gmail", title: "Gmail", account: "weyl@example.com" } as never, "Gmail")).toBe("weyl@example.com");
  expect(accountRowTitle({ service: "gmail", title: "Gmail" } as never, "Gmail")).toBe("Gmail");
  const a = src("accounts.tsx");
  expect(a).toContain("accountRowTitle(");
  expect(a).toContain("title={accountRowTitle(");
});

test("the password mask and the never-varying 已存 column are out", () => {
  const af = src("autofill.tsx");
  expect(af).not.toContain("af-dots");
  expect(af).not.toContain("x.hint ?? t(\"af.key.kept\")");
  expect(af).not.toContain('<span class="g-state">\n                  {x.hint');
  // A use history with nothing is a group's note under its title, not a card with an empty tile.
  expect(af).toContain('<p class="g-note">{t("af.uses.none")}</p>');
  expect(af).not.toContain('t("af.uses.none.title")');
});

test("the unbuilt own-number act is one row: its clay, its title, 即将推出 as the quiet line", () => {
  const own = src("own-phone.tsx");
  expect(own).toContain('name={t("own.title")}');
  expect(own).toContain('line={t("own.away.soon")}');
  expect(own).not.toContain("own.away.soon.row");
  expect(own).not.toContain("own.away.how");
  expect(own).not.toContain('<Tag text={t("own.away.soon")} />');
  // The phrase is said once: the head's title, never again in a second row.
  expect(zh.t("own.title")).toBe("用你自己的号码打");
  expect(zh.t("own.away.soon")).toBe("即将推出");
  const todos = src("todos.tsx");
  expect(todos).not.toContain("todos.jira.line");
});

test("Look offers 更多外观, opening Plugins' shelf for more", () => {
  const p = src("plugins.tsx");
  expect(p).toContain('t("settings.look.more")');
  expect(p).toContain('page: "plugins"');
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

// Batch E, the lead's review: one left edge in each look's card (the title, its one line, 正在用 and
// the 预览 row), and the preview miniature centred with even padding on all four sides. The real
// app.css, the card's own classes, at 390 and 1180.
const lookCard = (name: string, on: boolean) => `<article class="plug-card${on ? " on" : ""}">
  <div class="plug-art">
    <div class="plug-preview" style="--mw-bg:#F6EFE7;--mw-line:#E3D7C8;--mw-user:#EDB488;--mw-on-user:#3B2414;--mw-partner:#FFFCF7;--mw-on-partner:#3B2414;--mw-muted:#8A7A69">
      <span class="stone" style="width:34px;height:34px" aria-hidden="true"><span style="display:block;width:100%;height:100%;border-radius:50%;background:#C9642A"></span></span>
      <span class="pp-talk">
        <span class="pp-you">明天早上提醒我看 PR</span>
        <span class="pp-reply">好，明天 9:00 叫你。</span>
        <span class="pp-noted">记下了：明天 9:00 提醒看 PR</span>
      </span>
    </div>
  </div>
  <div class="plug-words"><span class="plug-name-row"><b class="plug-name">${name}</b></span><span class="plug-char"><span class="plug-char-words">暖色，默认</span></span></div>
  <div class="plug-foot">${
    on
      ? '<span class="plug-on" role="status">正在用</span>'
      : '<span class="g-acts"><button class="btn text sm"><span class="lbl">预览</span></button><button class="btn secondary sm"><span class="lbl">安装</span></button></span>'
  }</div>
</article>`;

function lookPage(w: number): string {
  const inner = w === 390 ? 326 : 380;
  return `<div style="width:${w}px;padding:20px">
  <div class="plug-grid" style="width:${inner}px;grid-template-columns:minmax(0,1fr)">
    ${lookCard("Pebble", false)}
    ${lookCard("苔", true)}
  </div>
</div>`;
}

if (browser) {
  for (const w of [390, 1180]) {
    test(`a look card's children share one left x, and its preview is centred at ${w}`, () => {
      const dir = mkdtempSync(join(tmpdir(), "ducter-setE-look-"));
      try {
        const file = join(dir, `look-${w}.html`);
        const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><style>${css}</style></head><body style="margin:0">${lookPage(w)}<pre id="result"></pre><script>
{
  const cards = [...document.querySelectorAll(".plug-card")];
  const card = (name) => cards.find((c) => c.querySelector(".plug-name").textContent === name);
  const x = (el) => el.getBoundingClientRect().left;
  const off = card("Pebble");
  const on = card("苔");
  const art = off.querySelector(".plug-art").getBoundingClientRect();
  const preview = off.querySelector(".plug-preview").getBoundingClientRect();
  const talk = off.querySelector(".pp-talk").getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(off.querySelector(".plug-preview")).paddingLeft);
  const stone = off.querySelector(".stone").getBoundingClientRect();
  const r = (c, sel) => c.querySelector(sel).getBoundingClientRect();
  const insets = [preview.left - art.left, preview.top - art.top, art.right - preview.right, art.bottom - preview.bottom];
  document.getElementById("result").textContent = JSON.stringify({
    w: ${w},
    title: x(off.querySelector(".plug-name")),
    char: x(off.querySelector(".plug-char-words")),
    preview: x(off.querySelector(".plug-foot .btn.text .lbl")),
    onTitle: x(on.querySelector(".plug-name")),
    on: x(on.querySelector(".plug-on")),
    insets,
    pad,
    topGap: talk.top - preview.top - pad,
    bottomGap: preview.bottom - pad - talk.bottom,
    inside: preview.top >= art.top - .5 && preview.bottom <= art.bottom + .5 && preview.left >= art.left - .5 && preview.right <= art.right + .5,
    stoneInside: stone.top >= preview.top && stone.bottom <= preview.bottom,
    noOverflow: off.querySelector(".plug-preview").scrollHeight <= off.querySelector(".plug-preview").clientHeight + 1,
    textPad: parseFloat(getComputedStyle(off.querySelector(".plug-foot .btn.text")).paddingLeft),
    textPull: parseFloat(getComputedStyle(off.querySelector(".plug-foot .btn.text")).marginLeft),
    footPad: parseFloat(getComputedStyle(off.querySelector(".plug-foot")).paddingLeft),
    wordsPad: parseFloat(getComputedStyle(off.querySelector(".plug-words")).paddingLeft),
  });
}
</script></body></html>`;
        writeFileSync(file, html);
        const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(dir, `profile-${w}`)}`, "--virtual-time-budget=2000", `--window-size=${w + 40},1000`, "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 30000, maxBuffer: 32 * 1024 * 1024 });
        const out = `${run.stdout ?? ""}`;
        const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(out);
        if (!m) throw new Error(`Chrome drew no result at ${w} (status ${run.status}):\n${out.slice(-1200)}\n${run.stderr?.slice(-1200) ?? ""}`);
        const got = JSON.parse(m[1]!.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) as {
          title: number; char: number; preview: number; onTitle: number; on: number;
          insets: number[]; pad: number; topGap: number; bottomGap: number; inside: boolean; stoneInside: boolean; noOverflow: boolean; textPad: number; textPull: number; footPad: number; wordsPad: number;
        };
        // One left edge: the title, its line, the 预览 words, and 正在用 on the chosen card.
        for (const [name, v] of [["line", got.char], ["预览", got.preview]] as const) {
          expect(Math.abs(v - got.title), `${w}: the ${name} starts at ${v}, the title at ${got.title}`).toBeLessThanOrEqual(1);
        }
        expect(Math.abs(got.on - got.onTitle), `${w}: 正在用 starts at ${got.on}, the title at ${got.onTitle}`).toBeLessThanOrEqual(1);
        // The text button keeps its hit area, its words on the title's x (the foot pulls the
        // button's own side padding left, never the words).
        expect(got.textPad).toBe(10);
        expect(got.textPull).toBe(-10);
        expect(got.footPad).toBe(got.wordsPad);
        // The miniature is inset evenly on all four sides, fully inside the stage, and its talk is
        // centred in the panel (never jammed against the foot, never with an empty top).
        for (const inset of got.insets) expect(Math.abs(inset - got.pad), `${w}: preview insets ${got.insets}`).toBeLessThanOrEqual(0.6);
        expect(got.inside).toBe(true);
        expect(got.stoneInside).toBe(true);
        expect(got.noOverflow).toBe(true);
        expect(Math.abs(got.topGap - got.bottomGap), `${w}: talk is not centred (${got.topGap} top, ${got.bottomGap} bottom)`).toBeLessThanOrEqual(1);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }, 30000);
  }
}
