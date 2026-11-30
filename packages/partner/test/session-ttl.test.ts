// D733: a warm session's threshold is the harness's own cache TTL and sign-in, not a fixed
// 55 minutes: Claude Code 5 min on an API key (1 h when asked for) and 1 h on a subscription;
// Codex's warmth lives in its thread; anything unknown keeps the 55-minute fallback.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HarnessId } from "../../protocol/src/index.ts";
import { createPartner } from "../src/partner.ts";
import { FakeClock, fakeCore, fakeRunner } from "./fakes.ts";

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
  delete process.env.ENABLE_PROMPT_CACHING_1H;
});

function setup(harness: HarnessId, home: { id: string; loggedIn: boolean; billing?: "plan" | "usage" }[] | undefined) {
  const dir = mkdtempSync(join(tmpdir(), "ducter-ttl-"));
  dirs.push(dir);
  const clock = new FakeClock();
  const fc = fakeCore(clock, dir);
  if (home) fc.core.homeDevice = () => ({ name: "home", harnesses: home });
  const fr = fakeRunner((_i, s) => {
    s.say("好。");
    s.end();
  });
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, prewarm: false, onError: () => {}, spine: false, persistState: false, harness, recutTokens: 10_000_000 });
  const say = async (text: string) => {
    clock.advance(60_000);
    partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text } }));
    await partner.idle();
  };
  return { clock, fc, fr, partner, say };
}

test("Claude Code on an API key: cold after 6 minutes", async () => {
  const w = setup("claude-code", [{ id: "claude-code", loggedIn: true, billing: "usage" }]);
  await w.say("在吗");
  const sessions = w.fr.sessions.length;
  w.clock.advance(6 * 60_000);
  w.partner.onTrigger(w.fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "还在吗" } }));
  await w.partner.idle();
  expect(w.fr.sessions.length).toBe(sessions + 1);
  expect(w.fr.sessions.at(-2)!.closed).toBe(true);
  await w.partner.close();
});

test("Claude Code on a subscription: warm at 30 minutes, cold after an hour", async () => {
  const warm = setup("claude-code", [{ id: "claude-code", loggedIn: true, billing: "plan" }]);
  await warm.say("在吗");
  warm.clock.advance(30 * 60_000);
  warm.partner.onTrigger(warm.fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "还在吗" } }));
  await warm.partner.idle();
  expect(warm.fr.sessions.length).toBe(1);

  const cold = setup("claude-code", [{ id: "claude-code", loggedIn: true }]);
  await cold.say("在吗");
  cold.clock.advance(61 * 60_000);
  cold.partner.onTrigger(cold.fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "还在吗" } }));
  await cold.partner.idle();
  expect(cold.fr.sessions.length).toBe(2);
  await warm.partner.close();
  await cold.partner.close();
});

test("Claude Code on an API key asks for one hour with ENABLE_PROMPT_CACHING_1H", async () => {
  process.env.ENABLE_PROMPT_CACHING_1H = "1";
  const w = setup("claude-code", [{ id: "claude-code", loggedIn: true, billing: "usage" }]);
  await w.say("在吗");
  w.clock.advance(30 * 60_000);
  w.partner.onTrigger(w.fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "还在吗" } }));
  await w.partner.idle();
  expect(w.fr.sessions.length).toBe(1);
  await w.partner.close();
});

test("Codex: the thread stays warm past any idle gap", async () => {
  const w = setup("codex", [{ id: "codex", loggedIn: true }]);
  await w.say("在吗");
  w.clock.advance(3 * 60 * 60_000);
  w.partner.onTrigger(w.fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "还在吗" } }));
  await w.partner.idle();
  expect(w.fr.sessions.length).toBe(1);
  await w.partner.close();
});

test("a harness with no known TTL keeps the 55-minute fallback", async () => {
  const w = setup("pi", [{ id: "pi", loggedIn: true }]);
  await w.say("在吗");
  w.clock.advance(56 * 60_000);
  w.partner.onTrigger(w.fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "还在吗" } }));
  await w.partner.idle();
  expect(w.fr.sessions.length).toBe(2);
  await w.partner.close();
});
