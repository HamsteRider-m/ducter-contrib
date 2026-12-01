// D-PENDING (issue #361): a task default per partner. The author's home: two partners, Ducter and
// 小玛 (the GTM growth one), Claude Code and Antigravity signed in on one Mac. 小玛's tasks go to
// Antigravity; Ducter's follow New tasks start. The order a person predicts: an agent named for the
// task, then their rule for that kind of work, then what the task needs, then this partner's own
// default, then New tasks start, then Ducter's own pick. Kimi Code works only when asked (D600): a
// routine's run or a Keep's round of a partner set to it goes to another agent, and the task says
// why. Antigravity no longer does (D-PENDING, research/260): 小玛's routine runs on it.
import { afterEach, describe, expect, test } from "bun:test";
import type { DeviceHarness, RuleView } from "@ducter/protocol";
import { chooseBody, NEW_TASKS, PARTNER_TASKS, type BodyPick, type Computer } from "../src/candidates.ts";
import { cleanTaskAgent, openPartners } from "../src/partners.ts";
import { startCore, type Core } from "../src/core.ts";
import { renderPartners } from "../../partner/src/partner.ts";
import { tempDir } from "./helpers.ts";

const h = (harness: string, o: Partial<DeviceHarness> = {}): DeviceHarness => ({ harness, installed: true, loggedIn: true, canBePartner: harness !== "antigravity", ...o });
const base = { brain: { harness: "claude-code" as const }, taskAccounts: {} };
const mac = (harnesses = [h("claude-code"), h("antigravity"), h("codex")]): Computer[] => [{ id: "local", name: "MacBook", home: true, state: "awake", alwaysOn: false, mac: true, harnesses, web: { on: true, where: "ducter" }, sites: [] }];
const XM = { name: "小玛", agent: "antigravity" };
const pick = (extra: Partial<Parameters<typeof chooseBody>[0]> = {}, settings: object = base) =>
  chooseBody({ work: { title: "写一篇 Ducter 上线的推文草稿", kind: "writing" as const }, computers: mac(), settings: settings as never, rules: [], ...extra }) as BodyPick;

describe("the order (chooseBody)", () => {
  test("小玛's task goes to Antigravity, and says it is the person's default for 小玛", () => {
    const p = pick({ partner: XM });
    expect(p.harness).toBe("antigravity");
    expect(p.why).toMatchObject({ kind: "rule", ruleId: PARTNER_TASKS, text: "小玛" });
  });

  test("Ducter's own task (no default of its own) is Ducter's pick, as before: Claude Code", () => {
    const p = pick();
    expect(p.harness).toBe("claude-code");
    expect(p.why.kind).toBe("default");
  });

  test("this partner's default comes before New tasks start", () => {
    const p = pick({ partner: XM }, { ...base, newTasks: { agent: "codex" } });
    expect(p.harness).toBe("antigravity");
    expect(p.why.ruleId).toBe(PARTNER_TASKS);
    // Ducter's, with no default of its own, follows New tasks start.
    const d = pick({}, { ...base, newTasks: { agent: "codex" } });
    expect(d.harness).toBe("codex");
    expect(d.why.ruleId).toBe(NEW_TASKS);
  });

  test("a rule for that kind of work comes before the partner's default (the more specific word wins)", () => {
    const rule: RuleView = { id: "rule_code", text: "写代码的事 → Claude Code", harness: "claude-code", match: [], kinds: ["code"], createdAt: "2026-11-30T00:00:00Z" };
    const p = pick({ partner: XM, rules: [rule], work: { title: "给落地页加一个 waitlist 表单", kind: "code" } });
    expect(p.harness).toBe("claude-code");
    expect(p.why).toMatchObject({ kind: "rule", ruleId: "rule_code" });
    // Other work of 小玛's still goes to its default.
    expect(pick({ partner: XM, rules: [rule] }).harness).toBe("antigravity");
  });

  test("a never-rule holds: 别用 Antigravity 写代码 moves 小玛's code task, and says so", () => {
    const never: RuleView = { id: "rule_never", text: "别用 Antigravity 写代码", harness: "antigravity", never: true, match: [], kinds: ["code"], createdAt: "2026-11-30T00:00:00Z" };
    const p = pick({ partner: XM, rules: [never], work: { title: "修 CI", kind: "code" } });
    expect(p.harness).not.toBe("antigravity");
    expect(p.why).toMatchObject({ kind: "unavailable", from: "antigravity", blocked: "ruled_out", ruleId: PARTNER_TASKS });
  });

  test("an agent named for the task comes first (the person's own pick, or the partner's from their words)", () => {
    const you = pick({ partner: XM, pinned: { harness: "claude-code" }, pinnedBy: "you" });
    expect(you.harness).toBe("claude-code");
    expect(you.why.kind).toBe("you");
    const said = pick({ partner: XM, pinned: { harness: "codex" } });
    expect(said.harness).toBe("codex");
    expect(said.why.kind).toBe("partner");
  });

  test("what the task needs comes first: a web page goes past Antigravity (it can't be held to the browser's rules), said", () => {
    const p = pick({ partner: XM, needs: { browse: true }, work: { title: "看看竞品官网的定价页", kind: "errand" } });
    expect(p.harness).not.toBe("antigravity");
    expect(p.why).toMatchObject({ kind: "unavailable", from: "antigravity", blocked: "no_web", ruleId: PARTNER_TASKS, text: "小玛" });
  });

  test("the partner's agent signed out: New tasks start's agent next, and the move is said", () => {
    const p = pick({ partner: XM, computers: mac([h("claude-code"), h("antigravity", { loggedIn: false }), h("codex")]) }, { ...base, newTasks: { agent: "codex" } });
    expect(p.harness).toBe("codex");
    expect(p.why).toMatchObject({ kind: "unavailable", from: "antigravity", blocked: "signed_out", ruleId: PARTNER_TASKS });
  });
});

describe("an agent that works only when asked (D600: Kimi Code)", () => {
  const KM = { name: "小玛", agent: "kimi" };
  const withKimi = () => mac([h("claude-code"), h("kimi"), h("codex")]);
  test("a run of 小玛's routine (nobody asked in the moment) goes to another agent, with the reason", () => {
    const p = pick({ partner: KM, unattended: true, computers: withKimi(), work: { title: "每周一 9:00 的增长周报" } });
    expect(p.harness).not.toBe("kimi");
    expect(p.why).toMatchObject({ kind: "unavailable", from: "kimi", blocked: "direct_only", ruleId: PARTNER_TASKS, text: "小玛" });
  });

  test("New tasks start on Kimi Code: a routine's run goes elsewhere too (never woken on a timer)", () => {
    const p = pick({ unattended: true, computers: withKimi() }, { ...base, newTasks: { agent: "kimi" } });
    expect(p.harness).not.toBe("kimi");
    expect(p.why).toMatchObject({ kind: "unavailable", from: "kimi", blocked: "direct_only", ruleId: NEW_TASKS });
  });

  test("a task the person asked for in the conversation still goes to Kimi Code", () => {
    expect(pick({ partner: KM, computers: withKimi() }).harness).toBe("kimi");
  });

  test("the only agent works only when asked: an unattended run finds nobody (the routine says so)", () => {
    expect(chooseBody({ work: { title: "x" }, computers: mac([h("kimi")]), settings: base as never, rules: [], partner: KM, unattended: true })).toBeUndefined();
  });

  test("D-PENDING: Antigravity takes 小玛's routine run, and a run when New tasks start names it", () => {
    expect(pick({ partner: XM, unattended: true, work: { title: "每周一 9:00 的增长周报" } })).toMatchObject({ harness: "antigravity", why: { kind: "rule", ruleId: PARTNER_TASKS, text: "小玛" } });
    expect(pick({ unattended: true }, { ...base, newTasks: { agent: "antigravity" } }).harness).toBe("antigravity");
  });
});

describe("the setting (partners.json)", () => {
  test("cleanTaskAgent keeps an agent that does tasks; anything else is none", () => {
    expect(cleanTaskAgent("antigravity")).toBe("antigravity");
    expect(cleanTaskAgent("claude-code")).toBe("claude-code");
    expect(cleanTaskAgent("nope")).toBeUndefined();
    expect(cleanTaskAgent(3)).toBeUndefined();
  });

  test("kept across a restart; null is New tasks start again; the first partner's is New tasks start itself", () => {
    const t = tempDir();
    try {
      const log = { read: () => [], append: () => ({}) } as never;
      const ps = openPartners({ dataDir: t.dir, log, persona: { id: "default", name: "Ducter" }, on: true });
      const r = ps.add({ name: "小玛", about: "GTM growth hacker" });
      const id = r.ok ? r.partner.id : "";
      expect(ps.set(id, { taskAgent: "antigravity" }).ok).toBe(true);
      const again = openPartners({ dataDir: t.dir, log, persona: { id: "default", name: "Ducter" }, on: true });
      expect(again.get(id)?.taskAgent).toBe("antigravity");
      expect(again.set(id, { taskAgent: "nope" })).toEqual({ ok: false, error: "unknown" });
      expect(again.set("default", { taskAgent: "codex" })).toEqual({ ok: false, error: "unknown" });
      expect(again.set(id, { taskAgent: null }).ok).toBe(true);
      expect(again.get(id)?.taskAgent).toBeUndefined();
    } finally {
      t.cleanup();
    }
  });
});

describe("through core", () => {
  let stops: (() => Promise<void> | void)[] = [];
  afterEach(async () => {
    for (const s of stops.reverse()) await s();
    stops = [];
  });
  const boot = async (): Promise<Core> => {
    const t = tempDir();
    const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, partners: true, push: false, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [h("claude-code"), h("antigravity")], kind: async () => "laptop" } });
    stops.push(t.cleanup, () => core.stop());
    core.setPartner({ onTrigger: () => {} });
    core.setPartnerFactory(() => ({ onTrigger: () => {} }));
    for (let i = 0; i < 100 && !core.devicesView.harnessesNow(); i++) await Bun.sleep(10);
    return core;
  };

  test("a task opened for 小玛 goes to its default; Ducter's doesn't; a routine's run of 小玛's goes elsewhere", async () => {
    const core = await boot();
    const r = core.partners.add({ name: "小玛" });
    const id = r.ok ? r.partner.id : "";
    core.partners.set(id, { taskAgent: "antigravity" });
    const xm = (await core.loadout.choose({ title: "写一篇推文草稿", persona: id })) as any;
    expect(xm).toMatchObject({ harness: "antigravity", why: { kind: "rule", ruleId: PARTNER_TASKS, text: "小玛" } });
    const mine = (await core.loadout.choose({ title: "写一篇推文草稿", persona: "default" })) as any;
    expect(mine.harness).toBe("claude-code");
    // D-PENDING: a routine's run of 小玛's goes to Antigravity too (no longer direct-only).
    const run = (await core.loadout.choose({ title: "每周一的增长周报", persona: id, unattended: true })) as any;
    expect(run).toMatchObject({ harness: "antigravity", why: { kind: "rule", ruleId: PARTNER_TASKS } });
  });

  test("new_tasks with partner: 「小玛的活都用 Antigravity」 sets 小玛's own; names checked; New tasks start untouched", async () => {
    const core = await boot();
    const r = core.partners.add({ name: "小玛" });
    const id = r.ok ? r.partner.id : "";
    const call = (args: object) => core.mcp.call({ role: "partner" }, "new_tasks", args) as Promise<any>;
    const ok = await call({ partner: "小玛", agent: "antigravity" });
    expect(ok).toMatchObject({ ok: true, partner: "小玛", agent: "antigravity" });
    expect(ok.note).not.toContain("works only when the user asks"); // D-PENDING: Antigravity no longer
    expect(core.partners.get(id)?.taskAgent).toBe("antigravity");
    expect(core.settings.get().newTasks).toBeUndefined();
    expect((await call({ partner: "小新", agent: "codex" })).error).toContain('No partner called "小新"');
    expect((await call({ partner: "Ducter", agent: "codex" })).error).toContain("New tasks start");
    expect((await call({ partner: "小玛", where: "local", agent: "codex" })).error).toContain("only which AI agent");
    expect(core.partners.get(id)?.taskAgent).toBe("antigravity");
    expect((await call({ partner: "小玛", agent: "auto" })).ok).toBe(true);
    expect(core.partners.get(id)?.taskAgent).toBeUndefined();
  });
});

test("the [partners] line says whose tasks go where", () => {
  const list = [
    { id: "default", name: "Ducter", asks: 0 },
    { id: "p_xm", name: "小玛", about: "GTM growth hacker", asks: 0, taskAgent: "antigravity" },
  ];
  const fromDucter = renderPartners({ me: "default", list }, { harness: "claude-code" });
  expect(fromDucter).toContain("小玛 (looks after: \"GTM growth hacker\"), its tasks go to Antigravity");
  expect(fromDucter).toContain("whom one's tasks go to: new_tasks with partner");
  const fromXm = renderPartners({ me: "p_xm", list }, { harness: "claude-code" });
  expect(fromXm).toContain("Your tasks go to Antigravity by the user's setting for you");
});
