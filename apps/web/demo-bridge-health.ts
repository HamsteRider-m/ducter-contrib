// D757 (research/258 item 3): a demo core for the mailbox health, read-only: one state each.
// No nmem runs: a scripted stand-in answers the read-only checks as nmem 0.10.121 would, the home's
// own connection and (in one state) a second home's are seeded into Mem's list, and one exchange is
// seeded into the Log so 上一条 … 到 says three minutes ago.
//   DUCTER_PORT=7471 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STAGE=two bun apps/web/demo-bridge-health.ts
// DEMO_STAGE:
//   healthy   one home reads the mailbox (its own place), the last message arrived 3 minutes ago
//   two       the same, and a second home's connection reads the same mailbox: 只留这台
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const stage = process.env.DEMO_STAGE ?? "healthy";
const SPACE = "6f1c0d2e-8b4a-4d1e-9c3f-2a7b5e0d9c11";
const MAC = "ducter-on-mac-def456";
const now = Date.now();
const MIN = 60_000;
const ok = (j: unknown) => ({ code: 0, out: JSON.stringify(j), err: "" });
const conn = { connection_id: "00000000-0000-4000-8000-000000000001", agent_id: "ducter", identity_birth: "00000000-0000-4000-8000-000000000900", client_label: "ducter", state: "active", space_id: SPACE };
const mac = { connection_id: "00000000-0000-4000-8000-000000000002", agent_id: "ducter", identity_birth: "00000000-0000-4000-8000-000000000901", client_label: MAC, state: "active", space_id: SPACE };
const run = async (args: string[]) => {
  const a = args.join(" ");
  if (args[0] === "--version") return ok("nmem 0.10.121");
  if (a.includes("help")) return { code: 0, out: "Options:\n  -j, --json\n  --agent-context <NAME>", err: "" };
  if (a === "status") return ok({ status: "healthy", backend: "cloud" });
  if (a === "bridge setup") return ok({ state: "selection_needed", candidates: [{ id: SPACE, label: "Only me", kind: "personal", readers: 1, write_default: true }] });
  if (a.includes("connections connect")) {
    conn.client_label = args[args.indexOf("--context") + 1] ?? "ducter";
    return ok({ state: "connected", agent_context: conn.client_label, connection: conn, selection: { scope: { space_id: SPACE }, address: { agent_id: "ducter" } } });
  }
  if (a.includes("bridge setup")) return ok({ state: "ready", endpoint: { address: { agent_id: "ducter" } } });
  if (a.includes("connections list")) return ok({ schema_version: 1, connections: [conn, ...(stage === "two" ? [mac] : [])], next_connection_id: null });
  if (a.includes("contacts")) return ok({ cards: [] });
  if (a.includes("agents show")) return ok({ agent: { source_app: "other" } });
  return { code: 2, out: "", err: "demo: not scripted" };
};
const sys = { which: () => undefined, exists: () => false, read: () => undefined, list: () => [], real: (p: string) => p, home: "/Users/demo", platform: "darwin" as const, uid: 501 };
// The core's clock is set back while the arrival is seeded, so 上一条 says three minutes ago.
let shift = 0;
const clock = { now: () => Date.now() + shift, setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms), clearTimeout: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
const core = startCore({
  clock,
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  bridgeLink: { run: run as never, env: {}, sys, exec: async () => new Promise<never>(() => {}) },
  deviceProbes: {
    cua: async () => ({ missing: "no" }),
    native: async () => undefined,
    harnesses: async () => [
      { harness: "claude-code", installed: true, loggedIn: true, version: "2.1.319", how: "installer" },
      { harness: "codex", installed: true, loggedIn: true, version: "0.168.0", how: "npm" },
    ],
    kind: async () => "laptop",
  },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.persona.mem = { agentId: "ducter", owned: true };
core.settings.setMemState("connected");
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
// The home is already connected: one record, read-only from here on (never a connect in the demo).
const dataDir = process.env.DUCTER_DATA_DIR ?? "";
if (dataDir) {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, "bridge-connection.json"), JSON.stringify({ context: conn.client_label, agentId: "ducter", spaceId: SPACE, spaceLabel: "Only me", connectionId: conn.connection_id, confirmed: true, at: new Date(now).toISOString() }));
}

// One exchange, seeded into the past: the agent handed work three minutes ago, and it became a task.
const codex = { from: "another agent", mine: true, agent: "Codex", role: zh ? "Mem 协作" : "Mem helper", selfNamed: true, space: SPACE };
const title = zh ? "重跑 PR #412 的 benchmark" : "Rerun the benchmark for PR #412";
shift = -3 * MIN;
log.append({ stream: "channel", origin: "peer", kind: "bridge_msg", body: { direction: "in", messageId: "m-in-1", ...codex, sentAt: new Date(now - 3 * MIN).toISOString(), text: zh ? "PR #412 合进去之后帮我重跑一遍 benchmark，看 p99 有没有回退。" : "Once PR #412 is in, rerun the benchmark and see whether p99 regressed.", linked: true, first: true } });
log.append({ stream: "task:t_bench", origin: "partner", kind: "task_open", body: { taskId: "t_bench", title, project: "HawDB", place: { kind: "none" }, harness: "codex", brief: "x" } });
log.append({ stream: "channel", origin: "partner", kind: "bridge_msg", body: { direction: "out", messageId: "m-claim-1", to: "another agent", ...codex, text: zh ? `接下了，开了任务「${title}」。` : `On it: task "${title}".`, inReplyTo: "m-in-1", taskId: "t_bench", opId: "c1", state: "sent" } as never });
shift = 0;
console.log(`[demo] bridge-health stage=${stage} lang=${zh ? "zh" : "en"} on ${core.port}`);
