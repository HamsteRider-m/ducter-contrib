// D-PENDING: the per-turn status blocks go into a session only when they change, keyed like
// Working Memory; [time] every turn; a fresh session (a re-cut) gets them all once; a turn whose
// input never reached the harness commits nothing; each block's size is logged on turn_used.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, ProjectLens } from "../../protocol/src/index.ts";
import { createPartner } from "../src/partner.ts";
import { createStatusGate } from "../src/status-blocks.ts";
import { FakeClock, fakeCore, fakeRunner, type FakeSession } from "./fakes.ts";

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

test("the gate: unchanged held, changed resent, gone said once, reset gives all, no commit keeps the old", () => {
  const g = createStatusGate();
  let p = g.pass([["projects", "[projects] a · b."], ["live", "[live] t1 running. True now."]]);
  expect(p.lines).toEqual(["[projects] a · b.", "[live] t1 running. True now."]);
  expect(p.held).toEqual([]);
  expect(p.sizes.projects).toBeGreaterThan(0);
  g.commit();
  p = g.pass([["projects", "[projects] a · b."], ["live", "[live] t1 running. True now."]]);
  expect(p.lines).toEqual(["[unchanged] [projects], [live]: the latest block of that name above still holds; not repeated."]);
  expect(p.held).toEqual(["projects", "live"]);
  expect(p.sizes.live).toBeGreaterThan(0); // measured whether sent or not
  g.commit();
  p = g.pass([["projects", "[projects] a · b · c."], ["live", ""]]);
  expect(p.lines[0]).toBe("[projects] a · b · c.");
  expect(p.lines[1]).toStartWith("[live] Nothing now");
  g.commit();
  p = g.pass([["projects", "[projects] a · b · c."], ["live", ""]]);
  expect(p.lines).toEqual(["[unchanged] [projects]: the latest block of that name above still holds; not repeated."]);
  // Not committed (the input never reached the harness): the next turn still sends the change.
  g.pass([["projects", "[projects] d."]]);
  p = g.pass([["projects", "[projects] d."]]);
  expect(p.lines).toEqual(["[projects] d."]);
  g.commit();
  g.reset();
  p = g.pass([["projects", "[projects] d."], ["live", ""]]);
  expect(p.lines).toEqual(["[projects] d."]);
});

test("the gate: a computer's free memory alone is no change; its room for heavy work is", () => {
  const g = createStatusGate();
  const dev = (free: string, room = "") => `[devices] local (Ducter's home, memory 7.6 GB (${free} GB free now${room}), 4 cores). True now.`;
  g.pass([["devices", dev("4.8")]]);
  g.commit();
  expect(g.pass([["devices", dev("4.6")]]).held).toEqual(["devices"]);
  g.commit();
  expect(g.pass([["devices", dev("0.4", ", no room for heavy work")]]).lines).toEqual([dev("0.4", ", no room for heavy work")]);
});

function setup(projects: { now: ProjectLens[] }, recutAt?: number) {
  const dir = mkdtempSync(join(tmpdir(), "ducter-status-"));
  dirs.push(dir);
  const clock = new FakeClock();
  const fc = fakeCore(clock, dir);
  fc.core.projectList = () => projects.now;
  const inputs: string[] = [];
  const sizes = [5_000, 6_000, 200_000, 8_000, 9_000];
  const fr = fakeRunner((input: string, s: FakeSession, n: number) => {
    inputs.push(input);
    s.say("好。");
    s.emit({ role: "system", turnEnd: true, usage: { inputTokens: 10, contextTokens: sizes[Math.min(n, sizes.length - 1)], turn: { input: 10, output: 2 } } });
  });
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, prewarm: false, onError: () => {}, spine: false, persistState: false, historyLimit: 4, ...(recutAt ? { recutTokens: recutAt } : {}) });
  const say = async (text: string) => {
    clock.advance(60_000);
    partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text } }));
    await partner.idle();
  };
  const used = () => fc.events.filter((e) => e.kind === "partner_session" && (e.body as Bodies["partner_session"]).event === "turn_used").map((e) => e.body as Bodies["partner_session"]);
  return { fc, fr, partner, say, inputs, used };
}

const lens = (name: string): ProjectLens => ({ key: name, name });

test("in the turn path: an unchanged block is not resent, a changed one is, [time] every turn, and a re-cut session gets them all", async () => {
  const projects = { now: [lens("ducter"), lens("nowledge-mem")] };
  const w = setup(projects, 100_000);
  await w.say("在吗");
  expect(w.inputs[0]).toContain("[projects] ducter");
  expect(w.inputs[0]).toContain("[time]");
  await w.say("继续");
  expect(w.inputs[1]).not.toContain("[projects] ducter");
  expect(w.inputs[1]).toContain("[unchanged] [projects]");
  expect(w.inputs[1]).toContain("[time]");
  projects.now = [lens("ducter"), lens("nowledge-mem"), lens("oar")];
  await w.say("再来"); // the harness reports 200K after this turn: the next one re-cuts
  expect(w.inputs[2]).toContain("[projects] ducter · nowledge-mem · oar");
  await w.say("还在吗");
  expect(w.partner.stats.recuts).toBe(1);
  expect(w.fr.sessions.length).toBe(2);
  // The fresh session has never seen the block: it is sent again, whole.
  expect(w.inputs[3]).toContain("[projects] ducter · nowledge-mem · oar");
  expect(w.inputs[3]).not.toContain("[unchanged]");
  // Logged per turn: C after the turn, every block's size, and the ones held.
  const used = w.used();
  expect(used[0]!.blocks!.projects).toBeGreaterThan(0);
  expect(used[0]!.blocks!.time).toBeGreaterThan(0);
  expect(used[0]!.contextTokens).toBe(5_000);
  expect(used[0]!.blocksHeld).toBeUndefined();
  expect(used[1]!.blocksHeld).toEqual(["projects"]);
  expect(used[2]!.blocksHeld).toBeUndefined();
  await w.partner.close();
});
