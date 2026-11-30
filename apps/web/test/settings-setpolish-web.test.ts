// D720 (setpolish-web): the web Settings pass of 2026-11-30, shot at 390 and 1180, zh and en,
// light and dark (.shots/setpolish-web/). Each test is one finding from its critique:
// - a product's name never breaks inside a Chinese line (做好的文件也存进 Nowledge / Mem);
// - Notifications says what a notification is once (the lede), and quiet hours once (the preview);
// - Chat apps: the apps never set up are rows of one group, iMessage's off state among them;
// - To-do sources: a source's filter is one row that opens, its scope as the row's state;
// - Accounts: own-number's 即将推出 is the group's state, at its head, not squeezing its foot;
// - Your devices: the computers that don't update themselves are named plainly, never in 「」;
// - Passwords & cards and This computer: one left edge and one choice column per card
//   (rendered under the real app.css in headless Chrome at 390 and 1180).
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { keepClauses, keepNames } from "../src/format.ts";
import { strings } from "../src/i18n.ts";
import { chatRuns, chatWho } from "../src/channels.tsx";
import { filterState } from "../src/todos.tsx";
import { A } from "../src/app.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const zh = strings("zh");
const en = strings("en");

describe("a name stays whole in a Chinese line", () => {
  test("Nowledge Mem, Claude Code and a computer's name keep their spaces unbroken", () => {
    expect(keepNames("做好的文件也存进 Nowledge Mem")).toBe("做好的文件也存进 Nowledge\u00a0Mem");
    expect(keepNames("Hetzner Server 上的 Claude Code")).toBe("Hetzner\u00a0Server 上的 Claude\u00a0Code");
    expect(keepNames("已连上 Nowledge Mem Cloud")).toBe("已连上 Nowledge\u00a0Mem\u00a0Cloud");
    expect(keepNames("Macbook Pro M3、MacBook Air 不自动更新。")).toBe("Macbook\u00a0Pro\u00a0M3、MacBook\u00a0Air 不自动更新。");
    // English lines wrap as English does; one word alone is untouched.
    expect(keepNames("Save finished files to Nowledge Mem")).toBe("Save finished files to Nowledge Mem");
    expect(keepNames("用 Codex 想事情")).toBe("用 Codex 想事情");
    expect(keepNames("先在 Ada's MacBook Air 的终端里运行这一行。")).toBe("先在 Ada's\u00a0MacBook\u00a0Air 的终端里运行这一行。");
    // The Settings list keeps its lines the same way (在 … 上运行，用 Claude / Code 想事情 at 390).
    expect(src("views.tsx")).toContain("keepClauses(t(`settings.list.${x.page}`))");
    // A row's line is kept the same way.
    expect(keepClauses("任务做完时，报告和文档存进 Nowledge Mem 的「Ducter」文件夹。")).toContain("Nowledge\u00a0Mem");
  });
  test("a row's title is kept by the shared row", () => {
    expect(src("set-grid.tsx")).toMatch(/<b>\{keepNames\(p\.title\)\}<\/b>/);
  });
});

describe("Notifications says each thing once", () => {
  test("the two switches are their titles alone: the lede says what a notification is, the preview says quiet hours", () => {
    const body = src("views.tsx");
    expect(body).not.toContain('t("partner.notify.on.note")');
    expect(body).not.toContain('t("partner.quiet.note")');
  });
});

describe("Chat apps: the ones never set up are one group", () => {
  const v = (kind: string, rest: boolean) => ({ kind, rest });
  test("consecutive resting apps share a group; an app being set up keeps its place between them", () => {
    const runs = chatRuns([v("telegram", false), v("wechat", false), v("slack", true), v("feishu", true), v("dingtalk", true)], (x) => x.rest);
    expect(runs.map((r) => (r.rest ? `[${r.items.map((x) => x.kind).join(",")}]` : r.items[0]!.kind))).toEqual(["telegram", "wechat", "[slack,feishu,dingtalk]"]);
    const split = chatRuns([v("slack", true), v("feishu", false), v("dingtalk", true)], (x) => x.rest);
    expect(split.map((r) => r.items.map((x) => x.kind).join(","))).toEqual(["slack", "feishu", "dingtalk"]);
    expect(split.map((r) => r.rest)).toEqual([true, false, true]);
  });
  test("the group has its heading, and iMessage off is a row in it, said once", () => {
    expect(zh.t("chats.more")).toBe("还能连上");
    expect(en.t("chats.more")).toBe("You can also connect");
    // With nothing connected yet there is no "also" (as To-do sources' 可以加上这些, D589).
    expect(zh.t("chats.more.first")).toBe("可以连上这些");
    expect(en.t("chats.more.first")).toBe("You can connect these");
    expect(src("channels.tsx")).toContain('runs.some((x) => !x.rest) ? "chats.more" : "chats.more.first"');
    expect(zh.t("chats.im.mac.line")).toBe("在 Mac 上的 Ducter 里设置");
    expect(en.t("chats.im.mac.line")).toBe("Set up in Ducter on your Mac");
    expect(src("channels.tsx")).not.toContain('t("chats.im.mac")');
  });
  test("each resting row keeps its app's one trust line under its name, as on the Mac (D719)", () => {
    A.L = zh;
    expect(chatWho({ kind: "telegram" })).toBe(zh.t("chats.tg.who"));
    expect(chatWho({ kind: "slack" })).toBe(zh.t("chats.sl.who"));
    expect(chatWho({ kind: "wechat" })).toBe(zh.t("chats.wx.who"));
    expect(chatWho({ kind: "feishu", domain: "lark" })).toBe(zh.t("chats.fs.who.lark"));
    expect(chatWho({ kind: "dingtalk" })).toBe(zh.t("chats.dt.who"));
    expect(chatWho({ kind: "wecom" })).toBe(zh.t("chats.wc.who"));
    expect(src("channels.tsx")).toContain("title={name} line={chatWho(v)}");
  });
});

describe("To-do sources: a filter waits behind one row", () => {
  test("its state says the scope, in the person's words", () => {
    A.L = zh;
    expect(filterState({ kind: "github", repos: [] } as never)).toBe("所有仓库");
    expect(filterState({ kind: "github", repos: ["acme/web"] } as never)).toBe("acme/web");
    expect(filterState({ kind: "github", repos: ["acme/web", "acme/api", "acme/ops"] } as never)).toBe("3 个仓库");
    expect(filterState({ kind: "obsidian", folder: "", label: "" } as never)).toBe("整个库");
    expect(filterState({ kind: "obsidian", folder: "Work", label: "" } as never)).toBe("Work");
    expect(filterState({ kind: "obsidian", folder: "Work", label: "#todo" } as never)).toBe("Work 里带 #todo 的");
    expect(filterState({ kind: "obsidian", folder: "", label: "#todo" } as never)).toBe("带 #todo 的");
    A.L = en;
    expect(filterState({ kind: "github", repos: ["a/b", "c/d"] } as never)).toBe("2 repositories");
    expect(filterState({ kind: "obsidian", folder: "", label: "" } as never)).toBe("The whole vault");
    expect(filterState({ kind: "obsidian", folder: "Work", label: "#todo" } as never)).toBe("#todo in Work");
    A.L = zh;
  });
  test("the fields live under an OpenRow", () => {
    const body = src("todos.tsx");
    expect(body).toMatch(/<OpenRow tile=\{<Tile \/>\} title=\{t\("todos\.scope"\)\}/);
  });
});

describe("Accounts: calls from your own number", () => {
  test("what is coming soon is a row with its name; its why is one short line beside 即将推出", () => {
    const body = src("own-phone.tsx");
    expect(body).toMatch(/<GRow title=\{t\("own\.away\.speak"\)\} line=\{t\("own\.away\.why", v\.where\)\}>\s*<Tag/);
    expect(body).not.toContain('<GFoot note={t("own.away.why"');
    expect(zh.t("own.away.speak")).toBe("我替你在电话里说");
    expect(zh.t("own.away.why", "Hetzner Server")).toBe("手机得插在你身边的电脑上；Hetzner Server 是服务器。");
    expect(en.t("own.away.why", "Hetzner Server")).toBe("The phone has to be plugged into a computer beside you; Hetzner Server is a server.");
  });
});

describe("Agent messaging: received on another computer", () => {
  test("a short title and one line, never a bold two-line sentence", () => {
    // Batch D: the row is the partner's own voice: 我的消息, with the other home as the only name.
    expect(zh.t("peers.elsewhere.title", "另一台电脑")).toBe("我的消息在另一台电脑上收");
    expect(zh.t("peers.elsewhere.line")).toBe("这台不用再收。");
    expect(en.t("peers.elsewhere.title", "another computer")).toBe("My messages go to another computer");
    expect(src("memory.tsx")).toContain('t(away ? "peers.elsewhere.away" : "peers.elsewhere.title", otherWhere(b))');
  });
});

describe("Your devices: who doesn't update itself is said plainly", () => {
  test("no 「」 around the computers' names", () => {
    expect(zh.t("settings.versions.night.others", "Macbook Pro M3、MacBook Air")).toBe("Macbook Pro M3、MacBook Air 不自动更新。");
    expect(en.t("settings.versions.night.others", "Macbook Pro M3, MacBook Air")).toBe(" Macbook Pro M3, MacBook Air don't auto-update.");
  });
});

// ---------- geometry, under the real app.css ----------

const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p): p is string => !!p && existsSync(p));

const seg = (id: string, opts: string[]) =>
  `<div class="seg" id="${id}" role="radiogroup">${opts.map((o, i) => `<button class="${i === 0 ? "on" : ""}">${o}</button>`).join("")}</div>`;

const probe = (w: number) => `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;height:auto;background:var(--bg)}
#probe{margin:0 auto;width:${w < 700 ? 390 : 608}px;max-width:100%}
</style></head><body>
<div id="probe" class="set-page pushed">
  <section class="set"><h3>密钥</h3>
    <div class="set-card">
      <label class="switch col" id="keys-switch"><span>让任务向你要密钥<small>任务要密钥时，在对话里问你要。</small></span><input type="checkbox" role="switch" checked></label>
      <button class="set-row" id="key-row"><span class="af-mark"></span><span class="grow"><b id="key-title">DigitalOcean 部署用的令牌</b><small>DO_TOKEN</small></span></button>
    </div>
  </section>
  <section class="set">
    <div class="set-card choice-col">
      <div class="chat-row flat"><span class="grow"><b>浅色和深色</b></span>${seg("s1", ["跟随系统", "浅色", "深色"])}</div>
      <div class="chat-row flat"><span class="grow"><b>打开的任务</b><small>紧凑：头像缩到标题旁边，一屏多看几行。</small></span>${seg("s2", ["宽松", "紧凑"])}</div>
      <div class="chat-row flat"><span class="grow"><b>界面语言</b><small>只改这里的界面；回你用的语言在「伙伴」里。</small></span>${seg("s3", ["跟随系统", "中文", "English"])}</div>
    </div>
  </section>
</div>
<script>
window.__align = () => {
  const bad = [];
  const x = (s) => document.querySelector(s).getBoundingClientRect();
  const sw = document.querySelector('#keys-switch > span').getBoundingClientRect().left;
  const col = x('#key-title').left;
  if (Math.abs(sw - col) > 1) bad.push('keys switch words ' + sw.toFixed(1) + ' vs the card text column ' + col.toFixed(1));
  const lefts = ['#s1', '#s2', '#s3'].map((s) => x(s).left);
  const rights = ['#s1', '#s2', '#s3'].map((s) => x(s).right);
  if (Math.max(...lefts) - Math.min(...lefts) > 1) bad.push('choice tracks start at ' + lefts.map((v) => v.toFixed(1)).join(', '));
  if (Math.max(...rights) - Math.min(...rights) > 1) bad.push('choice tracks end at ' + rights.map((v) => v.toFixed(1)).join(', '));
  return bad;
};
</script></body></html>`;

async function cdp(port: number) {
  for (let i = 0; i < 100; i++) {
    try {
      const v = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl: string };
      if (v.webSocketDebuggerUrl) return v.webSocketDebuggerUrl;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error("Chrome's debugging port never answered");
}

describe("one left edge, one choice column", () => {
  test("the keys switch keeps the card's text column; a card's choice tracks share one column (390 and 1180)", async () => {
    if (!CHROME) return;
    const dir = mkdtempSync(join(tmpdir(), "ducter-setpolish-web-"));
    const html = join(dir, "probe.html");
    const port = 9100 + Math.floor(Math.random() * 400);
    const proc = spawn(CHROME, [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run",
      "--no-default-browser-check", "--hide-scrollbars", `--remote-debugging-port=${port}`,
      `--user-data-dir=${join(dir, "profile")}`, "about:blank",
    ], { stdio: "ignore" });
    try {
      await cdp(port);
      const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const page = targets.find((t) => t.type === "page")!;
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("socket")))));
      let id = 0;
      const wait = new Map<number, (v: any) => void>();
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data));
        if (m.id && wait.has(m.id)) (wait.get(m.id)!(m.result), wait.delete(m.id));
      };
      const send = (method: string, params: object = {}) => new Promise<any>((ok) => (wait.set(++id, ok), ws.send(JSON.stringify({ id, method, params }))));
      const out: string[] = [];
      for (const w of [390, 1180]) {
        writeFileSync(html, probe(w));
        await send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: false });
        await send("Page.navigate", { url: `file://${html}` });
        await Bun.sleep(500);
        const r = await send("Runtime.evaluate", { expression: "window.__align()", returnByValue: true });
        // At 390 the tracks drop under their words at the text column's width: they share edges too.
        for (const b of (r.result.value as string[]) ?? []) out.push(`${w}: ${b}`);
      }
      ws.close();
      expect(out).toEqual([]);
    } finally {
      proc.kill();
    }
  }, 30000);
});
