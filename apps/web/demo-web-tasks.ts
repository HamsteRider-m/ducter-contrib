// A demo core for issue #365 (web-page tasks and Use it for tasks): one MacBook that browses, with
// Antigravity, pi and DeepSeek Harness signed in. Antigravity is on; DeepSeek Harness has Use it for
// tasks off, so turning pi off leaves no AI agent that can work on web pages (the partner's word says
// so). DEMO_FAILED=1 turns pi off too and puts the failure a web-page task gets then in the
// conversation, as the partner writes it from the real choice's facts in the person's language.
// Real core and real web client; the runner is a stub.
//   DUCTER_PORT=7871 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-web-tasks.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { DeviceHarness } from "@ducter/protocol";
import { refusalTitled, type Refusal } from "@ducter/protocol/src/refusal.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
if (!process.env.DUCTER_DATA_DIR) throw new Error("set DUCTER_DATA_DIR to a scratch folder");

const harnesses: DeviceHarness[] = [
  { harness: "antigravity", installed: true, loggedIn: true, canBePartner: false, billing: "plan", version: "1.5.20", how: "installer" },
  { harness: "pi", installed: true, loggedIn: true, canBePartner: true, billing: "usage", version: "0.71.0", how: "npm" },
  { harness: "deepseek-harness", installed: true, loggedIn: true, canBePartner: true, billing: "usage", version: "0.3.0", how: "npm" },
];

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), native: async () => "Chrome 157", harnesses: async () => harnesses, kind: async () => "laptop" },
  update: { homeName: "MacBook", autoEveryMs: 0 } as never,
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
const failed = !!process.env.DEMO_FAILED;
core.settings.set({
  language: zh ? "zh" : "en",
  brain: { harness: "pi" },
  taskAccounts: { "deepseek-harness": { enabled: false }, ...(failed ? { pi: { enabled: false } } : {}) },
} as never);

if (failed) {
  // Wait for the devices frame to know the browser, then ask the real choice.
  await Bun.sleep(800);
  const title = zh ? "读一下这篇发布说明" : "Read the release notes page";
  const ask = zh ? "帮我读一下这个网页，看看新版本改了什么" : "Read this page and tell me what changed in the new version";
  const r = (await core.loadout.choose({ title, place: { kind: "browser", profile: "default" }, needs: { browse: true } } as never)) as { none?: string; said?: Refusal };
  if (!r.none || !r.said) throw new Error("the demo's web-page task found an agent");
  core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: ask } });
  core.log.append({ stream: "channel", origin: "partner", kind: "job_status", body: { jobId: "j1", text: refusalTitled(zh ? "zh" : "en", title, r.said), state: "failed" } });
  console.log(`[demo-web-tasks] ${r.none}`);
}
console.log(`demo-web-tasks on ${core.url} · ${zh ? "zh" : "en"}`);
