// D705 (issue 284): a demo core for picking among several "Only me" places when Mem lists them
// with no mark (nmem 0.10.125, self-hosted remote, answers `bridge setup` with `state:
// "selection_needed"` and the places as candidates). No nmem runs: a scripted stand-in answers the
// read-only checks. The pick is a local write of the home's; the connect still runs only on the
// person's go (here, by itself, as the person's own home does once ready — DEMO_BY_ITSELF=1).
//   DUCTER_PORT=7797 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STAGE=pick bun apps/web/demo-mem-pick.ts
// DEMO_STAGE: pick (several "Only me" places, none marked: the setup's place step asks, with each
//   place as a choice; #settings=peers) · picked (the same home with the pick remembered
//   (DEMO_PICK=<id>): the place step is done with the picked place and the mailbox joins: the
//   after of the pick, as the person's own home connects by itself; #settings=peers).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startCore } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const stage = process.env.DEMO_STAGE ?? "pick";
const byItself = process.env.DEMO_BY_ITSELF === "1" || stage === "picked";
// DEMO_SLOW=1 holds the read-only look so the moment after a pick (its row checked, the step
// working) can be shot, as it is in a real home where the look takes a second.
const slow = process.env.DEMO_SLOW === "1";
// Mem's own default name twice (a person who made two and left both as "Only me"), and one they
// named; the facts are what a candidate can carry, so the two default-named places still differ.
const now = Date.now();
const day = 86_400_000;
const PERSONAL = [
  { id: "personal-4e742092-837d-4438-a2b3-55ada58d8e65", label: "Only me", kind: "personal", readers: 1, write_default: false, memory_count: 1284, updated_at: new Date(now - 3 * day).toISOString() },
  { id: "personal-9c1f0a3b-2d4e-4f5a-8b6c-7d8e9f0a1b2c", label: "Only me", kind: "personal", readers: 1, write_default: false, memory_count: 37, updated_at: new Date(now - 2 * 3_600_000).toISOString() },
  { id: "personal-2f8e6d1a-4b6c-4d7e-8f90-a1b2c3d4e5f6", label: "Notes", kind: "personal", readers: 1, write_default: false, updated_at: new Date(now - 3 * day).toISOString() },
];
// The reporter's shape: several team places beside the personal ones, none marked. The "nospace"
// stage lists the team places only: the view the old core showed for several unmarked personal
// places (its no_space line, "make one in Mem"), kept for the before shots.
const TEAM = [
  { id: "default", label: "Before the team", kind: "default", readers: 6, write_default: false },
  { id: "dev-team", label: "dev team", kind: "team", readers: 7, write_default: false },
];
const CANDIDATES = [...TEAM, ...(stage === "nospace" ? [] : PERSONAL)];

const ok = (j: unknown) => ({ code: 0, out: JSON.stringify(j), err: "" });
const HOLD_MS = 2600; // the person's own home connects by itself after the pick: hold the answer so the after reads
let made: { connection_id: string; agent_id: string; state: string; client_label: string } | undefined;
const run = async (args: string[]) => {
  const a = args.join(" ");
  if (args[0] === "--version") return ok("nmem 0.10.125");
  if (a.includes("bridge connections --help")) return { code: 0, out: "", err: "" };
  if (a === "status") {
    if (slow) await Bun.sleep(400);
    return ok({ status: "healthy", mode: "remote", backend: "local", api_url: "https://mem.example.com/remote-api" });
  }
  if (a === "bridge setup") {
    if (slow) await Bun.sleep(2000);
    return ok({ state: "selection_needed", detail: "Choose the exact Space for Bridge. No identity, credential or mailbox was created.", next: "Choose one of candidates.", candidates: CANDIDATES, note: "Name the Space explicitly by its id." });
  }
  if (a === "bridge inbox --help") return ok("List incoming identity mail across currently authorized Spaces\n\nOptions:\n      --watch");
  if (a === "bridge connections list --help") return ok("Options:\n      --include-activity");
  if (a.includes("bridge connections list")) return ok({ schema_version: 2, connections: made ? [made] : [], next_connection_id: null, activity_available: true });
  if (a.includes("bridge connections connect")) {
    // The person's tap (here: the own home's connect) is the only write; hold it briefly so the
    // "joining" after-state of the pick can be shot (the pane's own words stay live meanwhile).
    await Bun.sleep(HOLD_MS);
    const space = args[args.indexOf("--space-id") + 1];
    const agent = args[args.indexOf("--agent-id") + 1];
    const ctx = args[args.indexOf("--context") + 1];
    made = { connection_id: "00000000-0000-4000-8000-0000000000c1", agent_id: agent, state: "active", client_label: ctx };
    return ok({ state: "connected", agent_context: ctx, connection: made, selection: { scope: { space_id: space }, address: { agent_id: agent } }, registration_confirmed: true });
  }
  if (a.startsWith("--agent-context") && a.includes("bridge setup")) return ok({ state: "enable_needed", endpoint: { scope: { space_id: process.env.DEMO_PICK ?? "personal-2f8e6d1a-4b6c-4d7e-8f90-a1b2c3d4e5f6" }, address: { custodian_id: "member-demo", agent_id: "ducter" } }, detail: "This connection is authorized as this Agent in this Space." });
  return { code: 2, out: "", err: "demo: not scripted" };
};
const sys = { which: () => undefined, exists: () => false, read: () => undefined, list: () => [], real: (p: string) => p, home: "/Users/demo", platform: "darwin" as const, uid: 501 };

// The remembered pick (a local write of the home's, made in Settings by the person's tap): the
// "picked" home starts with it, as a restart after the pick would. Written before the core starts,
// so its first look already resolves the place (never a pick_space flash).
if (stage === "picked") {
  const pick = process.env.DEMO_PICK ?? "personal-2f8e6d1a-4b6c-4d7e-8f90-a1b2c3d4e5f6";
  const dir = process.env.DUCTER_DATA_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "bridge-space-pick.json"), JSON.stringify({ spaceId: pick, at: new Date(now).toISOString() }, null, 2) + "\n");
  }
}

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  bridgeByItself: byItself,
  bridgeLink: { run: run as never, env: {}, sys, exec: async () => new Promise<never>(() => {}) },
  deviceProbes: {
    cua: async () => ({ missing: "no" }),
    native: async () => undefined,
    harnesses: async () => [
      { harness: "claude-code", installed: true, loggedIn: true, version: "2.1.319", how: "installer" },
      { harness: "codex", installed: true, loggedIn: true, version: "0.168.0", how: "npm" },
    ],
  },
});

console.log(`[demo] up at http://127.0.0.1:${core.port}/app (stage ${stage}${stage === "picked" ? `, pick ${process.env.DEMO_PICK ?? "personal-2f8e6d1a-4b6c-4d7e-8f90-a1b2c3d4e5f6"}` : ""}, ${zh ? "zh" : "en"})`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
await new Promise(() => {});