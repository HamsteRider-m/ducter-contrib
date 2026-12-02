// issue #343 (supersedes D749): Ducter's own ACP client against fake agents written for these
// tests — v1-only, v2-only, both, one that asks permission, one that never answers.
import { join } from "node:path";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { describe, expect, test } from "bun:test";
import type { AcpPermission } from "@ducter/protocol/src/acp.ts";
import { ACP_V2_SPEC } from "@ducter/protocol/src/acp.ts";
import type { HarnessEvent } from "@ducter/protocol/src/internal.ts";
import { acpStart, type AcpSession } from "../src/acp.ts";

const FAKE = join(import.meta.dir, "fixtures/fake-acp-agent.ts");
const BUN = process.execPath;
const tmp = () => mkdtempSync(join(tmpdir(), "acp-test-"));

async function start(mode: string, o: Partial<Parameters<typeof acpStart>[0]> = {}): Promise<AcpSession> {
  const dir = tmp();
  return acpStart({
    command: BUN,
    args: ["run", FAKE, mode],
    cwd: dir,
    prefer: "v2",
    fallback: true,
    env: {},
    mcp: [],
    pluginName: "Fake agent",
    startTimeoutMs: 5_000,
    ...o,
  });
}

/** One consumer per session (HarnessSession.events() allows a single one, as OAR's does). */
const its = new WeakMap<AcpSession, AsyncIterator<HarnessEvent>>();
function itOf(s: AcpSession): AsyncIterator<HarnessEvent> {
  let it = its.get(s);
  if (!it) {
    it = s.events()[Symbol.asyncIterator]();
    its.set(s, it);
  }
  return it;
}

/** Reads the session's events until a turn end (or a timeout), collecting text and tools too. */
async function untilTurnEnd(s: AcpSession, ms = 5_000): Promise<{ events: HarnessEvent[]; text: string; tools: string[]; timedOut: boolean }> {
  const events: HarnessEvent[] = [];
  let timedOut = false;
  const it = itOf(s);
  await Promise.race([
    (async () => {
      for (;;) {
        const r = await it.next();
        if (r.done) return;
        events.push(r.value);
        if (r.value.turnEnd) return;
      }
    })(),
    new Promise<void>((r) => setTimeout(() => ((timedOut = true), r()), ms)),
  ]);
  return {
    events,
    text: events.filter((e) => e.role === "assistant" && e.text).map((e) => e.text).join(""),
    tools: events.filter((e) => e.tool).map((e) => e.tool!.name),
    timedOut,
  };
}

async function waitFor<T>(fn: () => T | undefined, ms = 5_000): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    const v = fn();
    if (v !== undefined) return v;
    await Bun.sleep(20);
  }
  throw new Error("timed out waiting");
}

describe("ACP negotiation", () => {
  test("v2 is offered and taken: version, the pinned spec, and the events map to HarnessEvent", async () => {
    const s = await start("both", { prefer: "v2" });
    expect(s.acp.version).toBe(2);
    expect(s.acp.spec).toBe(ACP_V2_SPEC);
    expect(s.acp.steer).toBe(false);
    expect(s.acp.degraded).toContain("steer");
    await s.send("hello");
    const got = await untilTurnEnd(s);
    expect(got.timedOut).toBe(false);
    expect(got.text).toContain("Hello from the fake agent.");
    expect(got.tools).toContain("read");
    expect(s.busy()).toBe(false);
    await s.close();
  });

  test("a v1-only agent gets v1 when fallback allows, and the prompt response ends the turn", async () => {
    const s = await start("v1-only", { prefer: "v2", fallback: true });
    expect(s.acp.version).toBe(1);
    expect(s.acp.spec).toBeUndefined();
    expect(s.acp.degraded).toContain("resume");
    await s.send("hello");
    const got = await untilTurnEnd(s);
    expect(got.text).toContain("Hello from the fake agent.");
    expect(got.events.some((e) => e.turnEnd)).toBe(true);
    await s.close();
  });

  test("fallback off refuses a version the manifest did not ask for", async () => {
    await expect(acpStart({ command: BUN, args: ["run", FAKE, "v1-only"], cwd: tmp(), prefer: "v2", fallback: false, env: {}, mcp: [], pluginName: "Fake agent", startTimeoutMs: 5_000 })).rejects.toThrow(/fallback is off/);
  });

  test("an agent that never answers initialize is refused, not hung", async () => {
    const t0 = Date.now();
    await expect(start("silent", { startTimeoutMs: 300 })).rejects.toThrow(/timed out/);
    expect(Date.now() - t0).toBeLessThan(5_000);
  });
});

describe("ACP turns", () => {
  test("session/cancel stops a running turn", async () => {
    const s = await start("slow");
    const it = itOf(s);
    await s.send("go");
    await waitFor(() => (s.busy() ? true : undefined));
    await s.interrupt();
    const seen: HarnessEvent[] = [];
    for (const end = Date.now() + 5_000; Date.now() < end; ) {
      const r = await Promise.race([it.next(), Bun.sleep(50).then(() => undefined)]);
      if (!r || r.done) break;
      seen.push(r.value);
      if (r.value.turnEnd) break;
    }
    expect(seen.some((e) => e.turnEnd)).toBe(true);
    expect(s.busy()).toBe(false);
    await s.close();
  });

  test("resume is used only when the agent advertises it (v2 session/resume; v1 session/load)", async () => {
    const dump = join(tmp(), "methods.json");
    const s = await start("resume", { resumeSessionId: "old", args: ["run", FAKE, "resume", dump] });
    expect(s.id).toBe("old");
    await s.close();
    expect(JSON.parse(readFileSync(dump, "utf8")).methods).toContain("session/resume");

    const dump2 = join(tmp(), "methods2.json");
    const fresh = await start("noresume", { resumeSessionId: "old", args: ["run", FAKE, "noresume", dump2] });
    expect(fresh.acp.resume).toBe(false);
    expect(fresh.id).not.toBe("old");
    await fresh.close();
    expect(JSON.parse(readFileSync(dump2, "utf8")).methods).toContain("session/new");
  });

  test("v1 is held to the v1 schema: agentCapabilities read, mcpServers always sent, session/load to resume", async () => {
    // The fake refuses a v1 session/new or session/load without mcpServers, as a real agent's validation does.
    const s = await start("v1-only", { prefer: "v1", fallback: false });
    expect(s.acp.version).toBe(1);
    expect(s.acp.images).toBe(true); // read from agentCapabilities.promptCapabilities
    await s.close();
    const dump = join(tmp(), "methods.json");
    const r = await start("v1-resume", { prefer: "v1", fallback: false, resumeSessionId: "old", args: ["run", FAKE, "v1-resume", dump] });
    expect(r.acp.resume).toBe(true);
    expect(r.id).toBe("old");
    await r.close();
    const methods = JSON.parse(readFileSync(dump, "utf8")).methods as string[];
    expect(methods).toContain("session/load");
    expect(methods).not.toContain("session/resume");
    expect(methods).not.toContain("session/new");
  });
});

describe("ACP slash commands (available_commands_update, #295's remainder)", () => {
  test("the agent's own announced commands are kept, replaced on each update, malformed ones dropped", async () => {
    const s = await start("commands", { prefer: "v1", fallback: false });
    const first = await waitFor(() => s.commands());
    expect(first.map((c) => c.name)).toEqual(["review", "plan"]);
    expect(first[0]).toEqual({ name: "review", description: "Review the changes in this folder", source: "acp" });
    await s.send("hello");
    await untilTurnEnd(s);
    // The turn's update is the whole list now: a replacement, never a merge.
    expect(s.commands()).toEqual([{ name: "review", description: "Review again", source: "acp" }]);
    await s.close();
  });

  test("no announcement: no commands (nothing is faked)", async () => {
    const s = await start("v1-only", { prefer: "v1", fallback: false });
    await s.send("hello");
    await untilTurnEnd(s);
    expect(s.commands()).toBeUndefined();
    await s.close();
  });

  test("a /command the person types stays the first words; Ducter's preamble goes after it", async () => {
    const s = await start("commands", { prefer: "v1", fallback: false, instructions: "Be brief." });
    await s.send("/review the last change");
    const got = await untilTurnEnd(s);
    expect(got.text).toContain("[got] /review the last change");
    await s.close();
    const p = await start("commands", { prefer: "v1", fallback: false, instructions: "Be brief." });
    await p.send("hello");
    expect((await untilTurnEnd(p)).text).toContain("[got] <instructions>");
    await p.close();
  });
});

describe("the child's PATH", () => {
  test("an absolute command's own folder comes first (an npm agent's node sits beside it); nothing else of the host's", async () => {
    const { childBaseEnv } = await import("../src/acp.ts");
    const env = childBaseEnv({}, "/Users/kestrel/.nvm/versions/node/v22.11.0/bin/kestrel");
    expect(env.PATH!.split(":")[0]).toBe("/Users/kestrel/.nvm/versions/node/v22.11.0/bin");
    expect(env.PATH).toContain("/usr/bin");
    expect(childBaseEnv({}, "kestrel").PATH!.split(":")[0]).toBe("/usr/local/bin");
    expect(childBaseEnv({}, "/opt/homebrew/bin/kestrel").PATH!.split(":").filter((d) => d === "/opt/homebrew/bin")).toHaveLength(1);
  });
});

describe("ACP permissions", () => {
  test("a permission request is held for the person; the answer selects the agent's own option", async () => {
    const s = await start("permission");
    let asked: AcpPermission | undefined;
    s.onPermission((p) => (asked = p));
    await s.send("go");
    const p = await waitFor(() => asked);
    expect(p.title).toBe("Run a command");
    expect(p.options.map((o) => o.name)).toEqual(["Allow", "Don't"]);
    expect(s.pendingPermission()?.options[0]!.id).toBe("allow");
    s.answerPermission("Allow");
    const got = await untilTurnEnd(s);
    expect(got.text).toContain("Allowed.");
    expect(s.acp.permission).toBe(true);
    expect(s.acp.permissionModes).toContain("allow_once");
    await s.close();
  });

  test("an unmatched answer cancels, never approves, and the words wait as the next message", async () => {
    const s = await start("permission-once");
    let asks = 0;
    s.onPermission(() => asks++);
    await s.send("go");
    await waitFor(() => (asks > 0 ? true : undefined));
    s.answerPermission("please just do it");
    const cancelled = await untilTurnEnd(s);
    expect(cancelled.text).toContain("Cancelled.");
    // The held words went as the next prompt, which this fake answers normally.
    await waitFor(() => (asks >= 1 ? true : undefined));
    const next = await untilTurnEnd(s);
    expect(next.text).toContain("Hello from the fake agent.");
    await s.close();
  });

  test("the child sees only the allowlist plus the fixed base", async () => {
    const dump = join(tmp(), "env.json");
    const s = await start("both", { env: { FAKE_TOKEN: "secret-value" }, args: ["run", FAKE, "both", dump] });
    await s.close();
    const env = JSON.parse(readFileSync(dump, "utf8")).env as string[];
    expect(env).toContain("FAKE_TOKEN");
    // Nothing of Ducter's own environment (its keys, its data folder) reached the agent.
    expect(env.filter((k) => !["HOME", "PATH", "TMPDIR", "FAKE_TOKEN"].includes(k))).toEqual([]);
  });
});