// Settings Batch D guard (design/reviews/2026-12-01-settings.md, "Batch D"): D592's retired control
// words never return as a button in either client's Settings zh tables, the partner never names
// itself "Ducter" in a pane whose head speaks as 我, and 怎么说话's two rows read as one voice.
// The Mac's tables are read from the Go sources (the web's i18n tables mirror them; a test keeps
// them equal), so the guard covers both clients from one place.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const webSrc = join(import.meta.dir, "../src");
const macI18n = join(import.meta.dir, "../../desktop/internal/i18n");

/** The Settings panes' zh tables on the web: the modules that hold Settings words. */
const WEB_SETTINGS_MODULES: string[] = [
  "i18n-settings.ts", "i18n-memory.ts", "i18n-partners.ts", "i18n-plugins.ts", "i18n-workermem.ts",
  "i18n-delight.ts", "i18n-imports.ts", "i18n-channels.ts", "i18n-autofill.ts", "i18n-todos.ts",
  "i18n-voice.ts", "i18n-phone.ts", "i18n-handset.ts", "i18n-starts.ts",
];
/** i18n.ts holds many surfaces; only the Settings keys are in this guard. */
const WEB_SETTINGS_KEY = /^(settings\.|need\.|say\.|home\.|acct\.|call\.|proactive\.|setfind\.|loadout\.|memp\.|partner\.)/;
/** The Mac's Settings i18n files. */
const MAC_SETTINGS_FILES: string[] = [
  "settings.go", "settings_home.go", "settings_more.go", "settings_craft.go", "settings_d475.go",
  "partners.go", "loadout.go", "memory.go", "memplugin.go", "plugins.go", "workermem.go", "phone.go",
  "accounts.go", "agentsetup.go", "starts.go", "ia.go", "setfind.go", "delight.go", "imports.go",
  "channels.go", "autofill.go", "todos.go", "handset.go", "i18n.go",
];

/** Every zh string of the Settings tables, web and Mac, as `{ client, key, zh }`. */
async function settingsZh(): Promise<{ client: string; key: string; zh: string }[]> {
  const out: { client: string; key: string; zh: string }[] = [];
  for (const f of WEB_SETTINGS_MODULES) {
    const mod = await import(join(webSrc, f.replace(/\.ts$/, "")));
    for (const [name, v] of Object.entries(mod)) {
      if (!v || typeof v !== "object" || !("zh" in v) || !("en" in v)) continue;
      for (const [k, zh] of Object.entries((v as { zh: Record<string, string> }).zh)) out.push({ client: `web ${f}`, key: k, zh });
    }
  }
  const big = await import(join(webSrc, "i18n.ts"));
  for (const [name, v] of Object.entries(big)) {
    if (!v || typeof v !== "object" || !("zh" in v) || !("en" in v)) continue;
    for (const [k, zh] of Object.entries((v as { zh: Record<string, string> }).zh)) {
      if (WEB_SETTINGS_KEY.test(k)) out.push({ client: `web i18n.ts`, key: k, zh });
    }
  }
  for (const f of MAC_SETTINGS_FILES) {
    const s = readFileSync(join(macI18n, f), "utf8");
    for (const m of s.matchAll(/var\s+(\w+)\s*=\s*Table\{/g)) {
      const name = m[1]!;
      if (/en/i.test(name)) continue; // zh first; a name with "en" is the English map
      const after = s.slice(m.index!);
      const end = after.indexOf("\n}", 0);
      const block = end < 0 ? after : after.slice(0, end);
      for (const p of block.matchAll(/"((?:[a-z]|\d|[\w.-]+)+)":\s*"((?:[^"\\]|\\.)*)"/g)) {
        out.push({ client: `mac ${f}`, key: p[1]!, zh: p[2]! });
      }
    }
  }
  return out;
}

test("D592's retired control words are not a button on either client's Settings zh tables", async () => {
  const retired = new Set(["去看看", "看看", "装上", "试试", "换一个"]);
  const seen = await settingsZh();
  expect(seen.length).toBeGreaterThan(1500);
  const hits = seen.filter((s) => retired.has(s.zh));
  expect(hits.map((h) => `${h.client} ${h.key}`)).toEqual([]);
});

/**
 * The partner-voice keys of Memory, Agent messaging and Partner: the partner speaks as 我 there, so
 * a key's slot is never filled with its own name. `notPartner` lists the slots that belong to
 * something else (a home's name, a space's label); every other %-slot is rendered as "Ducter" and
 * must not survive. A key with no slots still fails if it names the partner in its own words.
 */
const PARTNER_KEYS: Record<string, number[]> = {
  "settings.lede.memory": [],
  "settings.lede.peers": [],
  "mem.first.title": [],
  "mem.hero.on": [],
  "mem.hero.off": [],
  "mem.about.ask": [],
  "mem.tools.note": [],
  "mem.peers.row": [],
  "mem.rules.note": [],
  "peers.switch": [],
  "peers.switch.title": [],
  "peers.switch.off": [],
  "peers.switch.on": [],
  "peers.joining": [],
  "peers.pic.alt": [],
  "peers.names.title": [],
  "peers.stuck.title": [],
  "peers.stuck.line": [],
  "peers.notices.title": [],
  "peers.notices.line": [],
  "peers.none": [],
  // These keep the other home's name (slot 1); the partner itself never fills a slot.
  "peers.elsewhere": [1],
  "peers.elsewhere.title": [1],
  "peers.elsewhere.away": [1],
  "peers.elsewhere.ask": [1],
  "peers.twice.title": [1],
  "peers.twice.ask": [1],
  "peers.twice.stuck": [1],
  "peers.st.relay": [],
  "peers.st.relay.one": [],
  "loadout.brain.default.note": [],
};

/** Fills every %-slot not in `keep` with "Ducter"; a kept slot becomes "X". */
function render(s: string, keep: number[]): string {
  return s
    .replace(/%\[(\d+)\]s/g, (_m, n: string) => (keep.includes(Number(n)) ? "X" : "Ducter"))
    .replace(/%s/g, () => (keep.includes(1) ? "X" : "Ducter"))
    .replace(/%d/g, "1");
}

test("the partner never names itself Ducter in a pane whose head says 我", async () => {
  const byKey = new Map<string, { client: string; zh: string }[]>();
  for (const s of await settingsZh()) byKey.set(s.key, [...(byKey.get(s.key) ?? []), s]);
  const found = Object.keys(PARTNER_KEYS).filter((k) => !byKey.has(k));
  expect(found).toEqual([]); // every guarded key is still a key on both clients
  for (const [key, keep] of Object.entries(PARTNER_KEYS)) {
    const both = byKey.get(key)!;
    for (const { client, zh } of both) {
      expect(render(zh, keep).includes("Ducter"), `${client} ${key}: "${zh}" names the partner`).toBe(false);
    }
  }
});

test("one device word set and one place: the retired forms are gone", async () => {
  const seen = await settingsZh();
  const bad = seen.filter((x) => x.zh.includes("借给任务用") || x.zh.includes("「设备」里"));
  expect(bad.map((x) => `${x.client} ${x.key}`)).toEqual([]);
});

test("怎么说话's two rows read as one voice: the languages the person writes in are yours", async () => {
  const byKey = new Map<string, { client: string; zh: string }[]>();
  for (const s of await settingsZh()) byKey.set(s.key, [...(byKey.get(s.key) ?? []), s]);
  for (const { client, zh } of byKey.get("settings.langs.row") ?? []) {
    expect(zh, `${client} settings.langs.row must not switch person inside the group`).toBe("你用的语言");
  }
  for (const { zh } of byKey.get("partner.langs.auto") ?? []) {
    expect(zh, "the guess-again row is the person's, 你, not 我").toBe("按你写的话猜");
  }
});