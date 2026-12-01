// D-PENDING (research/260): Antigravity's quota through agy's own `agy -p /usage`, after `agy models`
// says it is signed in. No agy runs: a fake exec answers the way agy 1.5 does (OAR's observed reply
// shape). Never OAR's reader (it reads agy's token file); Kimi Code and OpenCode stay unread (D600).
import { expect, test } from "bun:test";
import type { Runtime } from "@botiverse/oar/browser";
import { agyUsageOf, readAgyUsage, type AgyExec } from "../src/agy-usage.ts";
import { createOarHarnessPort } from "../src/oar.ts";

const AT = "2026-12-01T10:00:00.000Z";
const REPLY = {
  status: "SUCCESS",
  conversation_id: "",
  num_turns: 0,
  command: {
    name: "usage",
    data: {
      groups: [
        {
          name: "Gemini Models",
          buckets: [
            { id: "gemini-5h", name: "5 Hour Limit Remaining", window: "5h", remaining_fraction: 0.62, reset_time: "2026-12-01T13:00:00Z" },
            { id: "gemini-weekly", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: 0.9, reset_time: "2026-12-05T00:00:00Z" },
          ],
        },
        { name: "Claude and GPT models", buckets: [{ id: "cg-weekly", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: 0 }] },
      ],
    },
  },
};

function fakeAgy(answers: { models: { code: number; out?: string; err?: string }; usage?: { code: number; out: string } }) {
  const calls: string[][] = [];
  const exec: AgyExec = async (argv) => {
    calls.push(argv);
    if (argv[1] === "models") return { out: "", err: "", ...answers.models };
    if (argv[1] === "-p" && answers.usage) return { err: "", ...answers.usage };
    return { code: 1, out: "", err: "unexpected" };
  };
  return { exec, calls };
}

test("agy's /usage reply: a window per bucket, used = 1 − remaining, the group in brackets, the word Remaining dropped", () => {
  const u = agyUsageOf(REPLY, AT)!;
  expect(u.harness).toBe("antigravity");
  expect(u.at).toBe(AT);
  expect(u.plan).toBeUndefined();
  expect(u.account).toBeUndefined();
  expect(u.windows).toEqual([
    { label: "5 Hour Limit (Gemini Models)", used: 0.38, id: "gemini-5h", resetsAt: "2026-12-01T13:00:00.000Z", durationMs: 5 * 3_600_000 },
    { label: "Weekly Limit (Gemini Models)", used: 0.09999999999999998, id: "gemini-weekly", resetsAt: "2026-12-05T00:00:00.000Z", durationMs: 7 * 24 * 3_600_000 },
    { label: "Weekly Limit (Claude and GPT models)", used: 1, id: "cg-weekly", durationMs: 7 * 24 * 3_600_000 },
  ]);
});

test("anything but agy's own usage answer reads as nothing, never a guess", () => {
  expect(agyUsageOf({ ...REPLY, status: "ERROR" }, AT)).toBeUndefined();
  expect(agyUsageOf({ ...REPLY, command: { name: "model", data: REPLY.command.data } }, AT)).toBeUndefined();
  expect(agyUsageOf({ status: "SUCCESS", command: { name: "usage", data: { groups: [{ name: "x", buckets: [{ remaining_fraction: 1.4 }] }] } } }, AT)).toBeUndefined();
  expect(agyUsageOf(undefined, AT)).toBeUndefined();
});

test("signed in: `agy models`, then `agy -p /usage --output-format json`, nothing else run", async () => {
  const f = fakeAgy({ models: { code: 0, out: "gemini-3.8-flash\n" }, usage: { code: 0, out: JSON.stringify(REPLY) } });
  const r = await readAgyUsage({ bin: "/home/a/.local/bin/agy", env: { HOME: "/home/a" }, exec: f.exec, now: () => new Date(AT) });
  expect(f.calls).toEqual([
    ["/home/a/.local/bin/agy", "models"],
    ["/home/a/.local/bin/agy", "-p", "/usage", "--output-format", "json"],
  ]);
  expect(r.usage?.windows).toHaveLength(3);
});

test("signed out: agy's own refusal, and /usage is never run (it would start agy's login and wait)", async () => {
  const f = fakeAgy({ models: { code: 1, err: "Please sign in to use Antigravity." } });
  expect(await readAgyUsage({ bin: "agy", env: {}, exec: f.exec })).toEqual({ why: "signed_out" });
  expect(f.calls).toEqual([["agy", "models"]]);
});

test("no answer from Google, or a reply that isn't JSON: unavailable, never signed out", async () => {
  const off = fakeAgy({ models: { code: 1, err: "dial tcp: lookup cloudcode-pa.googleapis.com: no such host" } });
  expect(await readAgyUsage({ bin: "agy", env: {}, exec: off.exec })).toEqual({ why: "unavailable" });
  const text = fakeAgy({ models: { code: 0 }, usage: { code: 0, out: "Models & Quota\n Gemini Models 62%" } });
  expect(await readAgyUsage({ bin: "agy", env: {}, exec: text.exec })).toEqual({ why: "unavailable" });
});

test("the port reads Antigravity through agy itself; Kimi Code and OpenCode are still never read (D600)", async () => {
  const f = fakeAgy({ models: { code: 0 }, usage: { code: 0, out: JSON.stringify(REPLY) } });
  let oarReader = 0;
  const rt = {
    installation: async () => ({ kind: "available", via: "executable", command: "/fake/agy" }),
    accountUsage: async () => {
      oarReader++;
      return { kind: "available", windows: [] };
    },
  } as unknown as Runtime;
  const port = createOarHarnessPort({ loadRuntime: async () => rt, agyExec: f.exec, dataDir: "/nonexistent-ducter-test" });
  const r = await port.accountUsage!("antigravity");
  expect(r.usage?.harness).toBe("antigravity");
  expect(r.usage?.windows.map((w) => w.id)).toEqual(["gemini-5h", "gemini-weekly", "cg-weekly"]);
  expect(f.calls.map((c) => c[0])).toEqual(["/fake/agy", "/fake/agy"]);
  expect(oarReader).toBe(0);
  expect(await port.accountUsage!("kimi")).toEqual({ why: "unsupported" });
  expect(await port.accountUsage!("opencode")).toEqual({ why: "unsupported" });
  expect(oarReader).toBe(0);
});

test("the clients word each window from its span and its group (limitSpan)", async () => {
  const { limitSpan } = await import("@ducter/protocol/src/context-meter.ts");
  const [five, week] = agyUsageOf(REPLY, AT)!.windows;
  expect(limitSpan(five!)).toEqual({ span: "hours", n: 5, model: "Gemini Models" });
  expect(limitSpan(week!)).toEqual({ span: "days", n: 7, model: "Gemini Models" });
});
