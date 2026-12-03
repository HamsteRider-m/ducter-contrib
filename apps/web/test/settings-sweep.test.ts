// The settings sweep (2026-12-04): what it fixed, kept from coming back.
// - Accounts: two rows of one source that would read the same say their app (Slack and Slack bot).
// - Partner: 做事的's allowance is one agent per line, each agent's words under its own name; every
//   row of 更多 says where it stands while closed.
// - Phone: a choice under a row with no tile stays inside its card (Tuwa's 每天最多 cut its $5); a
//   card's last line keeps the rows' one left edge; a state row's quiet 查看 stays beside its words.
// - Import: an app not on this computer says so, never a question nobody can answer.
import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rowApp } from "../src/accounts.tsx";
import { TABLES } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const mac = (f: string) => readFileSync(join(import.meta.dir, "../../desktop/internal", f), "utf8");

describe("Accounts: rows that would read the same", () => {
  test("each says its app; a row whose name is its own says nothing more", () => {
    const titles = ["w@nowledge-labs.ai", "weyl.gu@gmail.com", "w@nowledge-labs.ai", "Nowledge Labs, Inc", "Nowledge Labs, Inc", "Nowledge Community"];
    expect(rowApp(titles, 0, "Gmail")).toBe("Gmail");
    expect(rowApp(titles, 2, "日历")).toBe("日历");
    expect(rowApp(titles, 3, "Slack")).toBe("Slack");
    expect(rowApp(titles, 4, "Slack bot")).toBe("Slack bot");
    expect(rowApp(titles, 1, "Gmail")).toBe("");
    expect(rowApp(titles, 5, "Discord bot")).toBe("");
    // An account-less row is titled by its app already: never the app twice.
    expect(rowApp(["Notion", "Notion"], 0, "Notion")).toBe("");
  });
  test("both clients draw it as the row's line", () => {
    expect(src("accounts.tsx")).toContain("line={app || (w.account ? \"\" : undefined)}");
    expect(mac("views/accounts.go")).toContain("rowTitle, app, t.InkMuted");
  });
});

describe("Partner: 做事的 and 更多", () => {
  test("the allowance is one agent per line, and the line is drawn one fact per line", () => {
    const story = src("partner-story.tsx");
    expect(story).toMatch(/const quotaLine = [^\n]*\.join\("\\n"\)/);
    // The list is read by the agents' own index: never filtered before it is.
    expect(story).not.toMatch(/const quotas = [^\n]*\.filter\(Boolean\);/);
    expect(src("controls.tsx")).toContain('line.split("\\n")');
    expect(mac("views/loadout.go")).toContain('strings.Join(quotas, "\\n")');
    expect(mac("views/settings_rows.go")).toContain('strings.Split(line, "\\n")');
  });
  test("every closed row of 更多 has words in both languages, the same on the Mac", () => {
    for (const lang of ["zh", "en"] as const) {
      for (const k of ["handoff.state.off", "newtasks.state.auto", "partner.trust.state", "partner.trust.state.waived"]) {
        const v = TABLES[lang][k];
        expect(v, `${lang} ${k}`).toBeTruthy();
        expect(mac("i18n/settings_more.go")).toContain(JSON.stringify(v));
      }
    }
    const story = src("partner-story.tsx");
    expect(story).toContain('t(s.limitHandoff ? "handoff.row" : "handoff.state.off")');
    expect(story).toContain("line={trustLine}");
    // Settings sweep 2 (D291): where and who, one per line.
    expect(story).toContain('return parts.length ? parts.join("\\n") : t("newtasks.state.auto");');
  });
  test("新任务默认 with nothing set says what happens then", async () => {
    const { A } = await import("../src/app.ts");
    const { strings } = await import("../src/i18n.ts");
    const { newTasksState } = await import("../src/partner-story.tsx");
    const keep = { L: A.L, settings: A.settings };
    try {
      A.L = strings("en");
      A.settings = { name: "Ducter" } as never;
      expect(newTasksState()).toBe(TABLES.en["newtasks.state.auto"]!);
      A.settings = { name: "Ducter", newTasks: {} } as never;
      expect(newTasksState()).toBe(TABLES.en["newtasks.state.auto"]!);
    } finally {
      A.L = keep.L;
      A.settings = keep.settings;
    }
  });
});

describe("Import: an app that isn't here", () => {
  test("is a fact, never a question", () => {
    for (const lang of ["zh", "en"] as const) expect(TABLES[lang]["imports.avail.away"]).not.toMatch(/[?？]$/);
  });
});

describe("Settings on a phone, rendered in Chrome", () => {
  test("a choice stays in its card, the last line keeps the rows' edge, 查看 stays beside (320 and 390)", async () => {
    const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p) => existsSync(p));
    if (!CHROME) return;
    const { launchChrome } = await import("../../../packages/core/src/browser/chrome.ts");
    const { connectCdp } = await import("../../../packages/core/src/browser/cdp.ts");
    const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-sweep-")), extra: ["--no-sandbox", "--disable-gpu"] });
    const conn = (await connectCdp(chrome.wsUrl))!;
    try {
      const { targetId } = await conn.send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await conn.send("Target.attachToTarget", { targetId, flatten: true });
      // The shape the panes draw (GHead, GRow with Seg, GFoot; Memory's act-under row), with the
      // real stylesheet.
      const html = `<div class="set-page pushed"><section class="set">
        <div class="set-card chat-app g-group" id="tuwa">
          <div class="chat-head"><span class="g-tile"></span><span class="grow"><b>Tuwa</b></span></div>
          <div class="chat-row" id="cap"><span class="grow"><b>每天最多</b><small>到了就不再打，Tuwa 那边也封顶。</small></span>
            <div class="seg" role="radiogroup" id="seg"><button class="seg-opt">$5</button><button class="seg-opt">$10</button><button class="seg-opt">$20</button><button class="seg-opt">$50</button></div></div>
          <div class="chat-foot" id="foot"><small class="grow">每通电话都先问你；开头会说是 AI 在替你打。</small></div>
        </div>
        <div class="set-card chat-app g-group mem-g">
          <div class="chat-row act-under" id="all"><span class="grow"><b>所有记忆都在 Nowledge Mem 里</b></span><button class="btn text sm" id="see">查看</button></div>
        </div></section></div>`;
      for (const w of [320, 390]) {
        await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
        const r = await conn.send(
          "Runtime.evaluate",
          {
            returnByValue: true,
            expression: `(() => { document.head.innerHTML = '<style>' + ${JSON.stringify(css)} + '</style>'; document.body.innerHTML = ${JSON.stringify(html)};
              const b = (id) => document.getElementById(id).getBoundingClientRect();
              const card = b('tuwa'), seg = b('seg');
              const words = document.querySelector('#cap .grow').getBoundingClientRect().left;
              const note = document.querySelector('#foot small').getBoundingClientRect().left;
              const all = document.querySelector('#all .grow').getBoundingClientRect(), see = b('see');
              return { inLeft: seg.left - card.left, inRight: card.right - seg.right, edge: Math.round(note - words), beside: Math.abs((see.top + see.bottom) / 2 - (all.top + all.bottom) / 2) < 12 && see.left > all.left }; })()`,
          },
          sessionId,
        );
        const v = r.result.value as { inLeft: number; inRight: number; edge: number; beside: boolean };
        expect(v.inLeft, `${w}: the choice's left inset`).toBeGreaterThan(0);
        expect(v.inRight, `${w}: the choice's right inset`).toBeGreaterThan(0);
        expect(Math.abs(v.inLeft - v.inRight), `${w}: inset alike on both sides`).toBeLessThan(2);
        expect(v.edge, `${w}: the last line on the rows' edge`).toBe(0);
        expect(v.beside, `${w}: 查看 beside its words`).toBe(true);
      }
    } finally {
      conn.close();
      chrome.proc.kill();
    }
  }, 60000);
});
