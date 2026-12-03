// Settings leftovers (D-PENDING): the look section's one title on both clients (the glossary's
// 外观 / Look); the look tiles' arrows, Up and Down by row; a refused move said in the screens'
// language from its reason code (the runner's English only in the task's steps); 文件存到哪 / Where
// files are kept found by Find a setting, landing on the Mem group's heading when its row isn't shown.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TABLES } from "../src/i18n.ts";

const macI18n = (f: string) => readFileSync(join(import.meta.dir, "../../desktop/internal/i18n", f), "utf8");
/** One key's words in a Mac table (`zhX` or `enX`), as Go writes them. */
const macWord = (file: string, lang: "zh" | "en", key: string): string | undefined => {
  const s = macI18n(file);
  for (const m of s.matchAll(/var\s+(\w+)\s*=\s*Table\{/g)) {
    if (!m[1]!.toLowerCase().startsWith(lang)) continue;
    const body = s.slice(m.index!);
    const block = body.slice(0, body.indexOf("\n}"));
    const hit = new RegExp(`"${key.replace(/\./g, "\\.")}":\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(block);
    if (hit) return JSON.parse(`"${hit[1]}"`);
  }
  return undefined;
};

describe("the look section's title", () => {
  test("is the glossary's 外观 / Look on both clients", () => {
    const glossary = readFileSync(join(import.meta.dir, "../../../design/product-model.md"), "utf8");
    expect(glossary).toContain("**外观 / Look**");
    for (const lang of ["zh", "en"] as const) {
      const web = TABLES[lang]["settings.look.themes"];
      const mac = macWord("settings.go", lang, "settings.look.group");
      expect(web, `${lang}: web`).toBe(lang === "zh" ? "外观" : "Look");
      expect(mac, `${lang}: Mac`).toBe(web);
    }
  });
});

describe("the look tiles' Up and Down", () => {
  test("move a row to the nearest tile across; one row moves one tile, wrapping", async () => {
    const { lookRowStep } = await import("../src/look-step.ts");
    // Two to a row (a phone): 0 1 / 2 3 / 4.
    const grid = [{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 0, y: 130 }, { x: 150, y: 130 }, { x: 0, y: 260 }];
    expect(lookRowStep(grid, 1, 1)).toBe(3);
    expect(lookRowStep(grid, 3, -1)).toBe(1);
    expect(lookRowStep(grid, 3, 1)).toBe(4);
    expect(lookRowStep(grid, 4, 1)).toBe(-1);
    expect(lookRowStep(grid, 0, -1)).toBe(-1);
    // One row: a radio group's own Up and Down.
    const row = [{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 300, y: 0 }];
    expect(lookRowStep(row, 0, 1)).toBe(1);
    expect(lookRowStep(row, 0, -1)).toBe(2);
    expect(lookRowStep(row, 2, 1)).toBe(0);
  });

  test("Left and Right move one tile, Up and Down by row, in the web's handler", () => {
    const src = readFileSync(join(import.meta.dir, "../src/controls.tsx"), "utf8");
    const body = src.slice(src.indexOf("export function LookTiles"), src.indexOf("export function LookTiles") + 1200);
    expect(body).toContain('e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1');
    expect(body).toContain("lookRowStep(");
  });
});

describe("a refused move, in the screens' language", () => {
  const WHYS = ["no_repo", "other_origin", "no_origin", "diverged", "unreachable", "older", "not_here", "other"] as const;

  test("every reason code has zh and en words on both clients, the same words", () => {
    for (const lang of ["zh", "en"] as const) {
      for (const k of ["move.refused", ...WHYS.map((w) => `move.no.${w}`)]) {
        const web = TABLES[lang][k];
        expect(web, `${lang} ${k}`).toBeTruthy();
        expect(macWord("loadout.go", lang, k), `${lang} ${k} on the Mac`).toBe(web!);
        expect(web!).not.toContain(" · ");
      }
    }
  });

  test("the Switch sheet's line says the code's words, never the runner's English", async () => {
    const { strings } = await import("../src/i18n.ts");
    const { moveRefusedWords } = await import("../src/move-refused.ts");
    const zh = strings("zh");
    const plain = (s: string) => s.replace(/ /g, " ").replace(/⁠/g, "");
    const said = zh.t("who.failed", moveRefusedWords(zh, { why: "no_repo", to: "MacBook Pro M3", from: "hel" }));
    expect(plain(said)).toBe("没能更换：MacBook Pro M3 上没有它的代码。它还在 hel 上，原样没动。");
    expect(plain(said)).not.toMatch(/[A-Za-z]{4,} [a-z]{3,}/); // no English sentence, names apart
    const en = strings("en");
    expect(plain(en.t("who.failed", moveRefusedWords(en, { why: "unreachable", to: "haswell", from: "MacBook Pro M3" })))).toBe("Didn't switch: haswell can't be reached right now. It stays on MacBook Pro M3, as it was.");
    // A code from a newer home: the steps say why.
    expect(moveRefusedWords(zh, { why: "later_one" as never, to: "hel", from: "haswell" })).toBe("hel 没能接手，原因写在任务的步骤里。它还在 haswell 上，原样没动。");
  });

  test("a computer's name filled into the line never breaks inside itself, in either language", async () => {
    const { strings } = await import("../src/i18n.ts");
    const { moveRefusedWords } = await import("../src/move-refused.ts");
    const names = ["MacBook Pro M3", "Wey's Mac mini", "dev-box/2", "hel.local"];
    for (const lang of ["zh", "en"] as const) {
      const L = strings(lang);
      for (const why of WHYS) {
        for (const n of names) {
          const s = moveRefusedWords(L, { why, to: n, from: n });
          // The name as drawn: no ordinary space, and a joiner on each side of a hyphen, slash or dot.
          const whole = n.replace(/ /g, " ").replace(/[-/.]/g, (x) => `⁠${x}⁠`);
          expect(s.split(whole).length - 1, `${lang} ${why} ${n}`).toBeGreaterThanOrEqual(2); // {to} and {from}
          expect(s.includes(n) && n.includes(" "), `${lang} ${why} ${n}: a breakable space inside the name`).toBe(false);
        }
      }
    }
  });

  test("rendered narrow in Chrome, the name stays on one line (zh and en)", async () => {
    const { existsSync, mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p) => existsSync(p));
    if (!CHROME) return;
    const { launchChrome } = await import("../../../packages/core/src/browser/chrome.ts");
    const { connectCdp } = await import("../../../packages/core/src/browser/cdp.ts");
    const { strings } = await import("../src/i18n.ts");
    const { moveRefusedWords } = await import("../src/move-refused.ts");
    const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "move-name-")), extra: ["--no-sandbox", "--disable-gpu"] });
    const conn = (await connectCdp(chrome.wsUrl))!;
    try {
      const { targetId } = await conn.send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await conn.send("Target.attachToTarget", { targetId, flatten: true });
      for (const lang of ["zh", "en"] as const) {
        const L = strings(lang);
        const text = L.t("who.failed", moveRefusedWords(L, { why: "no_origin", to: "haswell", from: "MacBook Pro M3" }));
        // Every width from 160 to 520: the name's words share one line box.
        const split = await conn.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => { const out = []; for (let w = 160; w <= 520; w += 4) { const p = document.createElement('p'); p.style.cssText = 'width:' + w + 'px;font:700 13px system-ui;margin:0'; p.textContent = ${JSON.stringify(text)}; document.body.replaceChildren(p); const t = p.firstChild; const at = t.data.indexOf('MacBook'); const r = document.createRange(); r.setStart(t, at); r.setEnd(t, at + 'MacBook Pro M3'.length); if (r.getClientRects().length > 1 && new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) out.push(w); } return out; })()`,
        }, sessionId);
        expect(split.result.value, `${lang}: widths where the name splits`).toEqual([]);
      }
    } finally {
      conn.close();
      chrome.proc.kill();
    }
  }, 60000);

  test("the app says a refusal by its code, and keeps the message only without one", () => {
    const src = readFileSync(join(import.meta.dir, "../src/app.ts"), "utf8");
    expect(src).toContain('this.L.t("who.failed", f.moveRefused ? moveRefusedWords(this.L, f.moveRefused) : (f.message ?? ""))');
  });
});

describe("文件存到哪 / Where files are kept, found", () => {
  test("is indexed, landing on the Mem group's heading when its row isn't shown", async () => {
    const { SET_INDEX } = await import("../src/setfind.ts");
    const e = SET_INDEX.find((x) => x.key === "memfile.place.row");
    expect(e, "memfile.place.row indexed").toBeTruthy();
    expect(e!.page).toBe("memory");
    expect(e!.near).toBe("mem.group");
    // The heading is drawn from that key by the Mem group's head, which every Memory pane with Mem on draws.
    expect(readFileSync(join(import.meta.dir, "../src/mem-setup.tsx"), "utf8")).toContain('name={t("mem.group")}');
    const nots = readFileSync(join(import.meta.dir, "setfind.test.ts"), "utf8");
    expect(nots).not.toContain('"memfile.place.row":');
  });

  test("its words find it in either language", async () => {
    const { A } = await import("../src/app.ts");
    const { strings } = await import("../src/i18n.ts");
    for (const lang of ["zh", "en"] as const) {
      A.L = strings(lang);
      const f = await import("../src/setfind.ts");
      for (const q of ["文件存到哪", "where files", "Space"]) expect(f.setFind(q).map((h) => h.e.id), `${lang}: ${q}`).toContain("memplace");
      f.jumpTo(f.SET_INDEX.find((x) => x.id === "memplace")!);
      expect(f.SFState.land).toMatchObject({ id: "memplace", page: "memory", near: "nowledge mem" });
      f.SFState.land = undefined;
    }
  });
});
