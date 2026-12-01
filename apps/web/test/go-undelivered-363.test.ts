// #363: a parked task on a worker couldn't take the person's Go (pi gone from that computer). The
// card says 没能接着做 / Couldn't carry on with the cause; its fixes resume it where it is (never a
// start again from the brief); the step that didn't get through says why inline, never only on
// hover. The Mac's go_undelivered_363_test.go checks the same words.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CantStart } from "@ducter/protocol";
import { noteOf } from "@ducter/protocol/src/transcript.ts";
import { strings } from "../src/i18n.ts";

const PI_GONE: CantStart = { why: "not_installed", computer: "windows-book", what: "pi", harness: "pi", device: "w1", resume: true, detail: "harness pi is not installed" };

async function app(lang: "zh" | "en") {
  const { A } = await import("../src/app.ts");
  A.L = strings(lang);
  return A;
}

describe("#363: a Go that couldn't reach a task that ran", () => {
  test("the card: 没能接着做 / Couldn't carry on, the same cause in the same words; install, switch, try again", async () => {
    const { cantFixes, cantLine, cantHint, cantClause } = await import("../src/cant.tsx");
    await app("zh");
    expect(cantLine(PI_GONE)).toBe("没能接着做：windows-book 上还没装 pi");
    expect(cantClause(PI_GONE)).toBe("windows-book 上还没装 pi");
    await app("en");
    expect(cantLine(PI_GONE)).toBe("Couldn't carry on: pi isn't installed on windows-book");
    expect(cantFixes(PI_GONE).map((f) => [f.act, f.kind])).toEqual([["install", "primary"], ["switch", "secondary"], ["reopen", "secondary"], ["why", "text"]]);
    // The agent's own English line repeats the line: it waits behind 看看为什么, never under the line.
    const { cantDetail, cantMore } = await import("../src/cant.tsx");
    expect(cantDetail(PI_GONE)).toBeUndefined();
    expect(cantMore(PI_GONE)).toBe("harness pi is not installed");
    // Where the agent's words add to the line (an agent that didn't start), they stay under it.
    expect(cantDetail({ ...PI_GONE, why: "agent" })).toBe("harness pi is not installed");
    expect(cantHint(PI_GONE)).toBe("Once it's installed, tap Try again.");
    // An error it met as it came back: no "start afresh" hint (its Try again picks it up where it was).
    expect(cantHint({ ...PI_GONE, why: "other" })).toBeUndefined();
    // A start that never ran keeps its own words.
    expect(cantLine({ ...PI_GONE, resume: false })).toBe("Couldn't start: pi isn't installed on windows-book");
  });

  test("the step: the message that didn't get through says why inline", async () => {
    const raw = { cant: PI_GONE, undelivered: 24 };
    const n = noteOf("delivery failed: could not start the session: Error: harness pi is not installed", raw)!;
    expect(n).toMatchObject({ say: "error_delivery", bad: true, cant: { why: "not_installed", resume: true } });
    const { cantClause } = await import("../src/cant.tsx");
    const A = await app("zh");
    expect(A.L.t("note.error_delivery.why", cantClause(n.cant!))).toBe("消息没送到：windows-book 上还没装 pi");
    await app("en");
    expect(A.L.t("note.error_delivery.why", cantClause(n.cant!))).toBe("The message didn't get through: pi isn't installed on windows-book");
    // The line the transcript draws is that one (not the bare line with the cause on hover).
    const src = readFileSync(join(import.meta.dir, "../src/transcript.tsx"), "utf8");
    expect(src).toContain(`b.say === "error_delivery" && b.cant`);
    // Before #363's runner: a bare line still reads as before.
    expect(noteOf("delivery failed: could not start the session: Error: harness pi is not installed", undefined)).toEqual({ say: "error_delivery", bad: true });
  });
});
