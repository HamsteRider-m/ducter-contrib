// D-PENDING: 说一声就改 / a setting changed by saying it. The partner's setting_change goes through
// the settings store's own set (the write the Settings UI's settings_set makes), says it with a line
// that offers Undo, turns a change on D61's floor into a card the person taps, and never changes a
// sign-in, key or pairing: a line opens it in Settings instead.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { SETTING_TALK } from "@ducter/protocol/src/setting-talk.ts";
import { startCore, type Core } from "../src/core.ts";
import { parseRange, SETTABLE } from "../src/setting-talk.ts";
import { tempDir } from "./helpers.ts";

let t: ReturnType<typeof tempDir>;
let core: Core;
beforeAll(() => {
  t = tempDir();
  core = startCore({ dataDir: join(t.dir, "data"), port: 0, push: false, batchMs: 5 });
});
afterAll(async () => {
  await core.stop();
  t.cleanup();
});

const lines = () => core.log.read({ kinds: ["setting_said"], limit: 100 }).map((e) => ({ seq: e.seq, ...(e.body as Bodies["setting_said"]) }));
const cards = () => core.log.read({ kinds: ["decision"], limit: 100 }).map((e) => e.body as Bodies["decision"]).filter((d) => d.setting);

describe("what can be set, as facts", () => {
  test("the list names each setting with what it is, its value now and its values", () => {
    const l = core.settingTalk.list() as { canSet: { id: string; now: string; values: string; what: string }[]; otherVerb: Record<string, string>; onlyInSettings: { ids: string; how: string } };
    const quiet = l.canSet.find((x) => x.id === "quiet")!;
    expect(quiet.now).toBe(core.settings.get().quiet ? `${core.settings.get().quiet!.start}-${core.settings.get().quiet!.end}` : "off");
    expect(quiet.values).toContain("HH:MM-HH:MM");
    expect(l.canSet.map((x) => x.id).sort()).toEqual(Object.keys(SETTABLE).sort());
    expect(l.otherVerb.thinks).toBe("brain_switch");
    expect(l.onlyInSettings.ids).toContain("telegram");
  });

  test("a range is two clock times, said loosely", () => {
    expect(parseRange("23:00-08:00")).toEqual({ start: "23:00", end: "08:00" });
    expect(parseRange("23 to 7:30")).toEqual({ start: "23:00", end: "07:30" });
    expect(parseRange("25:00-08:00")).toBeUndefined();
    expect(parseRange("tonight")).toBeUndefined();
  });
});

describe("a change said, through Settings' own write", () => {
  test("quiet hours: set, a line with Undo under the reply, and Undo puts it back once", () => {
    core.settings.set({ quiet: null });
    const r = core.settingTalk.change({ id: "quiet", value: "23:00-08:00", replyTo: 7 });
    expect(r).toMatchObject({ ok: true, was: "off", now: "23:00-08:00" });
    expect(core.settings.get().quiet).toMatchObject({ start: "23:00", end: "08:00" });
    const said = lines().at(-1)!;
    expect(said).toMatchObject({ id: "quiet", did: "set", replyTo: 7, undo: { quiet: null } });
    expect(core.settingTalk.undo(said.seq)).toBe(true);
    expect(core.settings.get().quiet).toBeNull();
    expect(lines().at(-1)).toMatchObject({ id: "quiet", did: "undone", of: said.seq, replyTo: 7 });
    // Taken back once: a second tap changes nothing.
    expect(core.settingTalk.undo(said.seq)).toBe(false);
  });

  test("a notification kind off, and the wait: values only from the setting's own choices", () => {
    expect(core.settingTalk.change({ id: "proactive", value: "off" })).toMatchObject({ ok: true, now: "off" });
    expect(core.settings.get().proactive).toBe("off");
    const before = lines().length;
    expect(core.settingTalk.change({ id: "wait", value: "45" })).toMatchObject({ ok: false });
    expect(core.settingTalk.change({ id: "proactive", value: "sometimes" })).toMatchObject({ ok: false });
    expect(lines().length).toBe(before);
    expect(core.settingTalk.change({ id: "wait", value: "60 min" })).toMatchObject({ ok: true, now: "60" });
  });

  test("already so: nothing changes and no line", () => {
    core.settings.set({ notify: true });
    const before = lines().length;
    expect(core.settingTalk.change({ id: "notify", value: "on" })).toMatchObject({ ok: true, already: true });
    expect(lines().length).toBe(before);
  });
});

describe("D61's floor and what talk never changes", () => {
  test("Agent messaging off goes at once; on again is a card, applied only by the person's Go", async () => {
    expect(core.settingTalk.change({ id: "peers", value: "off" })).toMatchObject({ ok: true, now: "off" });
    expect(core.settings.get().peers?.reach).toBe("off");
    const r = core.settingTalk.change({ id: "peers", value: "on" });
    expect(r).toMatchObject({ ok: true, card: true });
    expect(core.settings.get().peers?.reach).toBe("off");
    const card = cards().at(-1)!;
    expect(card).toMatchObject({ defaultOption: "hold", reversible: false, setting: { id: "peers" } });
    expect(card.defaultAt).toBeUndefined();
    core.decisions.decide(card.decisionId, "go");
    await Bun.sleep(5);
    expect(core.settings.get().peers?.reach).toBe("own");
  });

  test("a chat app is never set by talk: a line opens it in Settings, nothing changes", () => {
    const r = core.settingTalk.change({ id: "telegram", value: "on" });
    expect(r).toMatchObject({ ok: false, where: true });
    expect(lines().at(-1)).toMatchObject({ id: "telegram", did: "where" });
  });

  test("another verb's setting points there and logs nothing", () => {
    const before = lines().length;
    expect(core.settingTalk.change({ id: "thinks", value: "codex" })).toMatchObject({ ok: false });
    expect(String(core.settingTalk.change({ id: "thinks", value: "codex" }).error)).toContain("brain_switch");
    expect(lines().length).toBe(before);
  });

  test("the look is each device's own: a line the person taps on the device", () => {
    expect(core.settingTalk.change({ id: "theme", value: "dark" })).toMatchObject({ ok: true, device: true });
    expect(lines().at(-1)).toMatchObject({ id: "theme", did: "device", to: "dark" });
    expect(core.settingTalk.change({ id: "theme", value: "purple" })).toMatchObject({ ok: false });
  });
});

describe("one index", () => {
  // Every id either client's Find a setting index has is said here, and nothing else: a new switch
  // in either index fails until it says how talk changes it.
  test("the talk table names exactly the ids of the web's and the Mac's Find a setting", () => {
    const root = join(import.meta.dir, "..", "..", "..");
    const web = [...readFileSync(join(root, "apps/web/src/setfind.ts"), "utf8").matchAll(/\{ id: "([a-z0-9]+)"|^\s+id: "([a-z0-9]+)",$/gm)].map((m) => m[1] ?? m[2]);
    const mac = [...readFileSync(join(root, "apps/desktop/internal/views/setfind.go"), "utf8").matchAll(/\{id: "([a-z0-9]+)"/g)].map((m) => m[1]);
    expect(web.length).toBeGreaterThan(40);
    expect(mac.length).toBeGreaterThan(40);
    expect(Object.keys(SETTING_TALK).sort()).toEqual([...new Set([...web, ...mac])].sort() as string[]);
    for (const id of Object.keys(SETTABLE)) expect(SETTING_TALK[id]?.how).toBe("set");
  });
});
