// D-PENDING (task 8dnq589f, 2026-12-02): Claude Code was too slow to pick up a long session, and the
// card said it hit an error as it started (and the partner said "Opus's settings" timed out). The
// card says the literal thing; a new session that carries on is said once in its own words. The
// Mac's slow_open_test.go checks the same words.
import { expect, test } from "bun:test";
import type { CantStart } from "@ducter/protocol";
import { noteOf } from "@ducter/protocol/src/transcript.ts";
import { strings } from "../src/i18n.ts";

const SLOW: CantStart = { why: "slow", computer: "Macbook Pro M3", what: "Claude Code", harness: "claude-code", device: "d1f365f665", resume: true };

async function app(lang: "zh" | "en") {
  const { A } = await import("../src/app.ts");
  A.L = strings(lang);
  return A;
}

test("too slow to pick up the last session: its own words, switch and try again, nothing about the model", async () => {
  const { cantFixes, cantLine, cantDetail, cantMore } = await import("../src/cant.tsx");
  await app("zh");
  expect(cantLine(SLOW)).toBe("没能接着做：Claude Code 在 Macbook Pro M3 上接上次的会话太慢");
  expect(cantLine({ ...SLOW, resume: false })).toBe("没能开始：Claude Code 在 Macbook Pro M3 上启动太慢");
  await app("en");
  expect(cantLine(SLOW)).toBe("Couldn't carry on: Claude Code took too long to pick up the last session on Macbook Pro M3");
  expect(cantLine({ ...SLOW, resume: false })).toBe("Couldn't start: Claude Code took too long to start on Macbook Pro M3");
  expect(cantFixes(SLOW).map((f) => f.act)).toEqual(["switch", "reopen"]);
  expect([cantDetail(SLOW), cantMore(SLOW)]).toEqual([undefined, undefined]);
});

test("the new session that carries on is said once, as that", async () => {
  const b = noteOf("picking up the last session took too long (…); started a new one from the brief and saved progress", { fresh: "slow_open" });
  expect(b).toEqual({ say: "fresh_slow" });
  expect((await app("zh")).L.t("note.fresh_slow")).toBe("接上次的会话太慢，换了个新会话，从保存的进度接着做");
  expect((await app("en")).L.t("note.fresh_slow")).toBe("Picking up the last session took too long; carrying on in a new session from its saved progress");
});
