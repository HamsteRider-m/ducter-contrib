// A demo core for the DingTalk and WeCom Settings rows (D687, research/252): the two new apps
// as they rest, as their steps open, and as they stand connected. Stub adapters only: nothing
// leaves the machine, and no real app, bot or account is used.
//   DUCTER_PORT=7955 DUCTER_DATA_DIR=$(mktemp -d) DEMO_STATE=empty bun apps/web/demo-cnchats.ts
// The person's own state comes from channels.json before the core starts; the setup steps open in
// the page (设置 / Set up), as on a real home.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Channel } from "../../packages/core/src/channels/port.ts";
import { noOo } from "./demo-oo.ts";
import { startCore, stubRunner } from "./demo-core.ts";

const dataDir = process.env.DUCTER_DATA_DIR;
if (!dataDir) throw new Error("set DUCTER_DATA_DIR to a scratch folder");
mkdirSync(dataDir, { recursive: true });
const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const state = process.env.DEMO_STATE ?? "empty";
const stamp = new Date(Date.now() - 6 * 86400_000).toISOString();

// Channels as the home has them: empty, waiting for a one-time code, or linked.
const channels: Record<string, unknown> = { lastRoute: "app" };
const dingtalk = { token: "demo-dingtalk-not-a-secret", appId: "dingdemo12345678", robotCode: "dingdemo12345678", bot: { id: "dingdemo12345678", name: "" } };
const wecom = { token: "demo-wecom-not-a-secret", appId: "bot_demo_wecom_1", bot: { id: "bot_demo_wecom_1", name: "" } };
if (state === "setup" || state === "linked") {
  channels.dingtalk = dingtalk;
  channels.wecom = wecom;
}
if (state === "linked") {
  channels.dingtalk = { ...dingtalk, linked: { id: "st_wey", chat: "st_wey", name: zh ? "小鸭" : "小鸭", at: stamp } };
  channels.wecom = { ...wecom, linked: { id: "u_wey", chat: "u_wey", name: "", at: stamp } };
}
writeFileSync(join(dataDir, "channels.json"), JSON.stringify(channels, null, 2), { mode: 0o600 });

// An adapter that never leaves the machine: it is up with the bot the record names.
const stub = (kind: string, bot: { id: string; name: string }): Channel => ({
  kind: kind as Channel["kind"],
  caps: { buttons: false, edit: false, typing: false, files: false, as: false, maxText: 5000, maxDownload: 0, maxUpload: 0, silent: false },
  start: async () => bot,
  stop() {},
  send: async () => "m1",
  edit: async () => {},
  typing: async () => {},
  answerTap: async () => {},
  sendFile: async () => "m2",
});

const core = startCore({
  dataDir,
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: "127.0.0.1",
  platform: "linux",
  channels: { gapMs: 0, sleep: async () => {}, make: (kind, rec) => stub(kind, rec.bot ?? { id: "b", name: "" }) },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" } as never);
await Bun.sleep(300);
console.log(`[demo-cnchats] http://127.0.0.1:${core.port}/app · ${state} · ${zh ? "zh" : "en"} · data ${dataDir}`);