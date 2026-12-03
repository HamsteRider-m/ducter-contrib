// Regression checks for Settings at phone width (390px):
// - Overview's agent line never starts with a leading comma when chat apps are also linked
// - keepClauses glues CJK punctuation to preceding Latin/digits/brackets, not only Han
// - BrandMark has a global base rule so icons inside .map-mark (OOMOL card) stay centred and never overflow
// - Update-all list resets default ul padding; CopyLine aligns $ with its command
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { keepClauses } from "../src/format.ts";
import { settingsHome } from "../src/i18n-settings.ts";
import { partnersWords } from "../src/i18n-partners.ts";
import { pluginWords } from "../src/i18n-plugins.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const settingsHomeSrc = readFileSync(join(import.meta.dir, "../src/settings-home.tsx"), "utf8");

describe("Settings at 390px phone width", () => {
  test("no Overview string starts with leading punctuation, and PhoneBrief uses standalone agent words", () => {
    for (const lang of ["zh", "en"] as const) {
      for (const [k, v] of Object.entries(settingsHome[lang])) {
        expect(v, `${lang} ${k}`).not.toMatch(/^[，。、；：！？,.;:]/);
      }
    }
    expect(settingsHomeSrc).not.toContain('t(chats ? "home.reach.and"');
    expect(settingsHomeSrc).toContain('t("home.reach.agents"');
  });

  test("keepClauses glues CJK punctuation after Latin, digits and closing brackets", () => {
    expect(keepClauses("Hetzner Server，一直开着")).toContain("Server\u2060，");
    expect(keepClauses("Nowledge Mem 0.7.34，可更新到 0.7.37")).toContain("34\u2060，"); // the version is held whole too (settings sweep 2)
    expect(keepClauses("叫「Ducter」，我记下的都用这个名字")).toContain("」\u2060，");
    expect(keepClauses("免打扰时段（23:00 到 08:00）里，空闲时依次更新。")).toContain("08:00\u2060）");
  });

  test("BrandMark has a global base rule so OOMOL card marks align and never overflow vertically", () => {
    expect(css).toMatch(/^\.brand-mark \{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*line-height:\s*0;/m);
    expect(css).toMatch(/^\.brand-mark > svg \{[^}]*display:\s*block;[^}]*width:\s*100%;[^}]*height:\s*100%;/m);
    expect(css).toMatch(/^\.ua-list \{[^}]*list-style:\s*none;[^}]*padding:\s*0;/m);
    expect(css).toMatch(/^\.ua-row\.queued \{[^}]*align-self:\s*stretch;/m);
    expect(css).toMatch(/^\.lend-copy \.lend-cmd \{[^}]*display:\s*flex;/m);
  });

  test("a pushed Settings page has one way back: its own back row, not a second close in the paper", () => {
    expect(css).toMatch(/\.sheet > \.set-page\.pushed ~ \.sheet-close \{[^}]*display: none;/);
  });

  test("the phone's Settings list has one exit too: ‹ 对话 at its head, no 关闭 under the last row (D801)", () => {
    // Outside any media query, so it holds at 390 as on a wide sheet.
    const top = css.replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^{}]*\}/g, "");
    expect(top).toMatch(/\n\.settings-sheet \.sheet > \.sheet-close \{[^}]*display: none;/);
  });

  test("the looks' promise is said once, by the group note, never on every card (D731)", () => {
    expect(pluginWords.zh["plugins.shelf.looks.note"]).toContain("不读");
    expect(pluginWords.en["plugins.shelf.looks.note"]).toContain("reads nothing");
    expect(pluginWords.zh["plugins.touch.look"]).toBeUndefined();
    expect(partnersWords.zh["partners.help"]).not.toContain("名字");
    expect(partnersWords.en["partners.help"]).not.toContain("name");
  });

  test("Partner default note is one voice and never instructs (Batch D)", () => {
    expect(partnersWords.zh["loadout.brain.default.note"]).not.toContain("修改");
    expect(partnersWords.zh["loadout.brain.default.note"]).not.toContain("Ducter");
    expect(partnersWords.en["loadout.brain.default.note"]).not.toContain("Change");
  });
});
