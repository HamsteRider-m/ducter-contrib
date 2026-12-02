// #371 (HamsteRider-m): the reporter's home as a demo core. The home (a Mac, pi, Claude Code and
// Codex signed in) and a Worker PC (Windows) whose user profile was lost, so no agent is left on it.
// A code task on the Worker PC couldn't carry on (pi isn't installed there any more), and a folder
// task waits there. Their 换谁来做 / Switch sheets: the code task is offered the Mac (its branch is
// pushed first); the folder task greys the Mac with the folder's own reason. Real core and real
// web client; the runner is the stub, the worker a socket that says hello.
//   DUCTER_PORT=7371 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-issue371.ts
//   then open /app#task=t_csv or /app#task=t_notes
import { DEMO_HOME, startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { Bodies, Place } from "@ducter/protocol";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: "127.0.0.1",
  deviceProbes: {
    cua: async () => ({ version: "0.44.0" }),
    native: async () => undefined,
    harnesses: async () => [
      { harness: "pi", installed: true, loggedIn: true },
      { harness: "claude-code", installed: true, loggedIn: true },
      { harness: "codex", installed: true, loggedIn: true },
    ],
    kind: async () => "laptop",
  },
  update: { homeName: DEMO_HOME, autoEveryMs: 0 } as any,
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });

// The Worker PC, doing tasks for the home, with nothing signed in any more (its profile was wiped).
const pc = core.devices.redeem(core.devices.createCode({ kind: "worker" }).code, { name: "Worker PC", platform: "win32-x64" }) as { token: string; device: { id: string } };
const ws = new WebSocket(`ws://127.0.0.1:${core.port}/worker`, { headers: { "x-forwarded-for": "203.0.113.9", authorization: `Bearer ${pc.token}` } } as any);
await new Promise<void>((r) => (ws.onopen = () => r()));
ws.send(JSON.stringify({ t: "hello", os: "win32", arch: "x64", kind: "laptop", version: "0.1.147", alwaysOn: true, abilities: [], harnesses: [{ id: "pi", installed: false, loggedIn: false }] }));
await Bun.sleep(150);

const log = core.log;
const open = (id: string, title: string, place: Place, harness: string) => {
  log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "", place, harness, brief: title, ...(zh ? { language: "zh" } : { language: "en" }) } });
  log.append({ stream: `task:${id}`, origin: "system", kind: "body_selected", body: { taskId: id, harness, why: { kind: "you", where: { device: "Worker PC", kind: "you" } } } as Bodies["body_selected"] });
};
open("t_csv", w("修好订单的 CSV 导出", "Fix the order CSV export"), { kind: "repo", device: "Worker PC", repoPath: "C:\\Users\\mx\\dev\\shop", branch: "ducter/fix-csv-export", worktree: "C:\\Users\\mx\\Ducter\\worktrees\\shop\\fix-csv-export", baseBranch: "main", hasRemote: true }, "pi");
core.tasks.setState("t_csv", "failed", "parked", w("没能接着做：Worker PC 上没装 pi", "Couldn't carry on: pi isn't installed on Worker PC"), { why: "not_installed", computer: "Worker PC", what: "pi", device: pc.device.id, harness: "pi", resume: true });
open("t_notes", w("整理这周的会议笔记", "Tidy this week's meeting notes"), { kind: "folder", device: "Worker PC", path: "C:\\Users\\mx\\Documents\\notes" }, "pi");
core.tasks.setState("t_notes", "needs_you", "parked");
console.log(`[demo] READY http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
