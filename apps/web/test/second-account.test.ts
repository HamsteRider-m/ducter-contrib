// D-PENDING (where.md §21): a second subscription on the same computer, on the web. Two accounts of
// one agent are two rows in Partner › 做事的, each line saying whose it is; the allowance is one
// account per line; 另一个 {agent} 账号 / Another {agent} account signs one more in on the agent's own
// sign-in; the conversation says a task moved accounts. The Mac says the same words.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DeviceHarness } from "@ducter/protocol";
import { TABLES } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const mac = (f: string) => readFileSync(join(import.meta.dir, "../../desktop/internal", f), "utf8");
const row = (o: Partial<DeviceHarness>): DeviceHarness => ({ harness: "claude-code", installed: true, loggedIn: true, canBePartner: !o.slot, ...o });

describe("two accounts of one agent", () => {
  test("each row is named by whose it is; one account alone keeps the agent's name", async () => {
    const { A } = await import("../src/app.ts");
    const { strings } = await import("../src/i18n.ts");
    const { accountName } = await import("../src/agent-setup.tsx");
    const { rowName } = await import("../src/partner-story.tsx");
    const keep = A.L;
    try {
      for (const lang of ["zh", "en"] as const) {
        A.L = strings(lang);
        const own = row({ who: "wey@nowledge.co" });
        const other = row({ slot: 2, who: "wey.gu@work.example" });
        const nameless = row({ slot: 3 });
        expect(accountName(other)).toBe("wey.gu@work.example");
        expect(accountName(nameless)).toBe(TABLES[lang]["ag.account.other"]!.replace("%s", "Claude Code"));
        expect(accountName(own)).toBe("Claude Code");
        expect(rowName(own, [own, other])).toBe("wey@nowledge.co");
        expect(rowName(other, [own, other])).toBe("wey.gu@work.example");
        expect(rowName(row({}), [row({}), other])).toBe(TABLES[lang]["loadout.acct.yours.of"]!.replace("%s", "Claude Code"));
        expect(rowName(own, [own])).toBe("Claude Code");
      }
    } finally {
      A.L = keep;
    }
  });

  test("做事的: a row per account, its switch keyed by the account, the offer signing a new one in", () => {
    const p = src("partner-story.tsx");
    const tasks = p.slice(p.indexOf("export function TasksSection"), p.indexOf("export function MoreTier"));
    expect(tasks).toContain("const key = accountKey(h.harness, h.slot);");
    expect(tasks).toContain("[key]: { enabled: v }");
    expect(tasks).toContain('slot: "new"');
    expect(tasks).toContain("<AddRow");
    // The allowance stays one account per line (D817), each named.
    expect(tasks).toContain('t("loadout.quota", rowName(h, ready), quotas[i])');
    expect(tasks).toContain('.join("\\n")');
    // Every sign-in ask from an account's row names its slot.
    expect(src("agent-setup.tsx")).not.toMatch(/\{ harness: h\.harness \}/);
  });

  test("the words exist in both languages, and the Mac says the same", () => {
    const keys = ["loadout.acct.another", "loadout.acct.another.line", "loadout.acct.yours", "loadout.acct.yours.of", "ag.account.other", "ag.account.remove", "note.account", "note.account_other"];
    const macAll = mac("i18n/loadout.go") + mac("i18n/agentsetup.go") + mac("i18n/i18n.go");
    for (const lang of ["zh", "en"] as const) {
      for (const k of keys) {
        const v = TABLES[lang][k];
        expect(v, `${lang} ${k}`).toBeTruthy();
        expect(macAll, `the Mac's ${lang} ${k}`).toContain(JSON.stringify(v));
      }
    }
  });

  test("a task moved to another account says so on the same hairline as a move", async () => {
    const { noteOf } = await import("@ducter/protocol/src/transcript.ts");
    expect(noteOf("", { accountMoved: { harness: "claude-code", to: 2, who: "wey.gu@work.example", carried: [] } })).toMatchObject({ say: "account", name: "wey.gu@work.example" });
    expect(noteOf("", { accountMoved: { harness: "codex", from: 2 } })).toMatchObject({ say: "account_other", name: "Codex" });
    expect(src("transcript.tsx")).toContain('b.say === "account" || b.say === "account_other"');
  });
});
