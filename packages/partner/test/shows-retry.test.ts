// D746: a task's shown files count as shown only once a message carrying them is in the
// conversation. A turn that fails on the partner's own agent (its usage limit) and runs again on
// the next agent still carries them. Fakes only, as brain-hold.test.ts.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrainHold } from "../../core/src/brain-hold.ts";
import { FakeClock } from "../../core/src/clock.ts";
import { createMediaStore } from "../../core/src/media.ts";
import type { Bodies, LogEvent } from "../../protocol/src/index.ts";
import { createPartner } from "../src/index.ts";
import { FakeClock as PartnerClock, fakeCore, fakeMemory, fakeRunner, type FakeSession } from "./fakes.ts";

const START = Date.parse("2026-11-21T11:30:00Z");
const RESET = "2026-11-21T12:53:00.000Z";
const LIMIT_WORDS = "You've hit your limit · resets 8:53pm (Asia/Shanghai)";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

test("a turn that fails and runs again on the next agent still shows the task's files (D746)", async () => {
  const clock = new FakeClock(START);
  const dir = mkdtempSync(join(tmpdir(), "ducter-shows-retry-"));
  const fc = fakeCore(new PartnerClock(), dir);
  const media = createMediaStore(dir);
  fc.core.media = media;
  const ran: string[] = [];
  const fr = fakeRunner(async (_input: string, s: FakeSession) => {
    ran.push(s.spec.harness);
    if (s.spec.harness === "claude-code") {
      s.emit({ role: "system", text: `turn failed (quota): ${LIMIT_WORDS}`, turnEnd: true, raw: { kind: "turn_ended", outcome: "failed", failure: "quota", resetsAt: RESET, reason: LIMIT_WORDS } });
      return;
    }
    s.say("两份草稿都好了。");
    s.end();
  });
  fr.bindCards(fc.cards);
  const hold = createBrainHold({ log: fc.core.log, clock, base: () => "claude-code", home: () => [{ harness: "claude-code", loggedIn: true }, { harness: "codex", loggedIn: true }] });
  fc.core.brainHold = hold;
  const partner = createPartner(fc.core, fr.runner, { now: () => clock.now(), persistState: false, prewarm: false, settleMs: 0, onError: () => {}, memory: fakeMemory().memory, bridge: null });
  stops.push(() => partner.close(), () => hold.stop());
  fc.cards.set("t9", { taskId: "t9", persona: "p1", title: "PR 草稿", project: "", place: { kind: "none" }, harness: "codex", attention: "done", residency: "hot", openedAt: "", updatedAt: "" });
  const md = media.put(new TextEncoder().encode("# Add the Sage theme\n"), { files: true, name: "pr.en.md", from: { taskId: "t9" } });
  partner.onTrigger(fc.core.log.append({ stream: "task:t9", origin: "task", kind: "report", body: { taskId: "t9", state: "done", summary: "两份草稿在附件。", questions: [], evidence: [], media: [md] } }));
  for (let i = 0; i < 5; i++) {
    await partner.idle();
    await Bun.sleep(5);
  }
  expect(ran).toEqual(["claude-code", "codex"]);
  const said = fc.events.filter((e: LogEvent) => e.stream === "channel" && e.kind === "ai_msg").map((e: LogEvent) => e.body as Bodies["ai_msg"]);
  expect(said.flatMap((m) => m.media ?? []).map((m) => m.id)).toEqual([md.id]);
});
