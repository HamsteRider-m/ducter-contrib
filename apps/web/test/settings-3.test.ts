// Settings pass 3 on the web and phone client: D822's switch is found by 找设置 / Find a setting by
// its own words and its synonyms; the update offer's one 更新 comes after what it updates and the
// order it takes, before what it can't reach; an add row says what the thing is for only while its
// list is empty; the night's updates name each computer whole. The Mac's twin is
// apps/desktop/internal/views/settings_3_test.go.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { strings } from "../src/i18n.ts";

const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("Settings pass 3", () => {
  let saved: { L: unknown; settings: unknown };
  beforeAll(async () => {
    const { A } = await import("../src/app.ts");
    saved = { L: A.L, settings: A.settings };
  });
  afterAll(async () => {
    const { A } = await import("../src/app.ts");
    A.L = saved.L as typeof A.L;
    A.settings = saved.settings as typeof A.settings;
  });

  test("D822's switch is found by its own words and its synonyms, in both languages", async () => {
    const { A } = await import("../src/app.ts");
    const { setFind } = await import("../src/setfind.ts");
    for (const [lang, q, syn] of [
      ["zh", "我们聊过的", "聊天记录"],
      ["en", "what we talk about", "chat history"],
    ] as const) {
      A.L = strings(lang);
      expect(setFind(q)[0]?.e.id, `${lang} ${q}`).toBe("memtalk");
      expect(setFind(syn).some((h) => h.e.id === "memtalk"), `${lang} ${syn}`).toBe(true);
    }
  });

  test("the offer's 更新 stands after its list and order, before what it can't reach", () => {
    const ua = src("../src/updateall.tsx");
    const offer = ua.slice(ua.indexOf("if (!p) {"), ua.indexOf("const over = !!p.finishedAt"));
    const at = (s: string) => offer.indexOf(s);
    expect(at('class="ua-list"')).toBeGreaterThan(0);
    expect(at("orderWords(")).toBeGreaterThan(at('class="ua-list"'));
    expect(at('class="ua-act go"')).toBeGreaterThan(at("orderWords("));
    expect(at("notNowNotes(")).toBeGreaterThan(at('class="ua-act go"'));
    expect(offer.split('class="ua-act').length - 1).toBe(1);
  });

  test("an add row says its why only while the list is empty, on both clients", () => {
    const web = src("../src/autofill.tsx");
    expect(web).toContain('{!signins.length && <small>{t("af.signin.why")}</small>}');
    expect(web).toContain('{!cards.length && <small>{t("af.card.why")}</small>}');
    const mac = src("../../desktop/internal/views/autofill.go");
    expect(mac).toContain('afWhy(len(signins), a.L.T("af.signin.why"))');
    expect(mac).toContain('afWhy(len(cards), a.L.T("af.card.why"))');
  });

  test("a line to copy breaks after a path's slash, never inside a name", () => {
    const parts = "curl -fsSL https://ducter.ai/install.sh | sh".split(/(?<=\/)(?!\/)/);
    expect(parts).toEqual(["curl -fsSL https://", "ducter.ai/", "install.sh | sh"]);
    expect(src("../src/lend.tsx")).toContain("text.split(/(?<=\\/)(?!\\/)/)");
  });

  test("the night's updates keep each computer's name whole", async () => {
    const { keepNames } = await import("../src/format.ts");
    expect(keepNames("一台一台地更新：Hetzner Server。Macbook Pro M3、MacBook Air 不自动更新。")).toContain("MacBook Air");
    expect(src("../src/devcard.tsx")).toContain("help={keepNames(nightHelp(list, A.settings))}");
  });
});
