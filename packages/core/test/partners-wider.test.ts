// D713 (persoffer): the wider gatherer is asked once per partner and reads that partner's own
// material only — its conversation and its tasks — while the default partner's counts the home's
// own too. Every lead the engine spots is stamped with its owner, so a partner's offer is spoken by
// that partner (proactive-partners.test.ts covers the speaking).
import { afterEach, expect, test } from "bun:test";
import type { Lead } from "../src/proactive/wider.ts";
import { FakeClock } from "../src/clock.ts";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const HOUR = 3_600_000;

function home(clock: FakeClock) {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, partners: true, clock });
  core.setPartner({ onTrigger: () => {} });
  core.setPartnerFactory(() => ({ onTrigger: () => {} }));
  stops.push(() => core.stop());
  stops.push(t.cleanup);
  return core;
}

/** The person's own words in a partner's conversation (its own stream). */
function said(core: Core, stream: string, text: string) {
  core.log.append({ stream, origin: "user", kind: "user_msg", body: { text } });
}

test("wider asks for each partner's own conversation, and each lead carries its owner", async () => {
  const clock = new FakeClock(Date.parse("2026-11-30T00:00:00Z"));
  const core = home(clock);
  core.settings.set({ proactive: "useful" });
  core.partners.add({ name: "小新" });

  const saw: { who?: string; leads: Lead[] }[] = [];
  core.proactive.setModels({
    spotter: async (leads) => {
      saw.push({ who: leads[0]?.owner, leads });
      return { spots: [], tokens: 0 };
    },
  });

  // The default partner's own conversation, and 小新's own: each says something to get to later.
  said(core, "channel", "回头看看那个 PR，有空整理一下");
  said(core, "channel:p2", "回头研究一下 LLM 记忆那篇论文");
  clock.advance(21 * HOUR);
  await core.proactive.morning();

  expect(saw.length).toBe(2); // one gather per partner
  const dflt = saw.find((s) => s.leads.length > 0 && s.leads.every((l) => l.owner === undefined))!;
  const xin = saw.find((s) => s.leads.some((l) => l.owner === "p2"))!;
  expect(dflt.leads.every((l) => l.owner === undefined)).toBe(true);
  expect(xin.leads.every((l) => l.owner === "p2")).toBe(true);
  // The default's conversation's words are never 小新's leads, and 小新's never the default's.
  expect(dflt.leads.some((l) => l.what.includes("LLM 记忆"))).toBe(false);
  expect(dflt.leads.some((l) => l.what.includes("PR"))).toBe(true);
  expect(xin.leads.some((l) => l.what.includes("LLM 记忆"))).toBe(true);
  expect(xin.leads.some((l) => l.what.includes("PR"))).toBe(false);
});

test("a partner's finished task is its own lead; default's stays the default's", async () => {
  const clock = new FakeClock(Date.parse("2026-11-30T00:00:00Z"));
  const core = home(clock);
  core.settings.set({ proactive: "useful" });
  core.partners.add({ name: "小新" });

  // 小新's own task, opened in its own conversation, finished with something it noticed.
  core.partnerView("p2").log.append({
    stream: "channel",
    origin: "partner",
    kind: "task_open",
    body: { taskId: "t_xin", title: "scan the LLM papers", project: "", place: { kind: "none" }, harness: "claude-code", brief: "Do it." },
  });
  core.log.append({ persona: "p2", stream: "task:t_xin", origin: "task", kind: "report", body: { taskId: "t_xin", state: "done", summary: "I also noticed the memory guide still says v1.", questions: [], evidence: [] } });
  core.tasks.setState("t_xin", "done_claimed", "hot");
  core.tasks.setState("t_xin", "done", "parked");

  // The default partner's own task, same shape.
  core.log.append({ stream: "task:t_def", origin: "partner", kind: "task_open", body: { taskId: "t_def", title: "Ship the release", project: "", place: { kind: "none" }, harness: "codex", brief: "Ship it." } });
  core.log.append({ stream: "task:t_def", origin: "task", kind: "report", body: { taskId: "t_def", state: "done", summary: "I also noticed the docs say v0.", questions: [], evidence: [] } });
  core.tasks.setState("t_def", "done_claimed", "hot");
  core.tasks.setState("t_def", "done", "parked");
  // C's report reaction (decisions.ts) reconciles in a microtask; settle it before the morning.
  await Bun.sleep(1);
  for (const id of ["t_xin", "t_def"]) {
    core.tasks.setState(id, "done_claimed", "hot");
    core.tasks.setState(id, "done", "parked");
  }

  const saw: { who?: string; leads: Lead[] }[] = [];
  core.proactive.setModels({
    spotter: async (leads) => {
      saw.push({ who: leads[0]?.owner, leads });
      return { spots: [], tokens: 0 };
    },
  });
  await core.proactive.morning();

  expect(saw.length).toBe(2);
  const dflt = saw.find((s) => s.leads.some((l) => l.what.includes("Ship the release")))!;
  const xin = saw.find((s) => s.leads.some((l) => l.owner === "p2"))!;
  expect(dflt.leads.some((l) => l.what.includes("Ship the release"))).toBe(true);
  expect(dflt.leads.some((l) => l.what.includes("LLM papers"))).toBe(false);
  expect(xin.leads.some((l) => l.what.includes("scan the LLM papers"))).toBe(true);
  expect(xin.leads.some((l) => l.what.includes("Ship the release"))).toBe(false);
});