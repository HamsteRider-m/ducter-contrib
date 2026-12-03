// A demo core for D-PENDING's 说一声就改 lines in the conversation, made by the partner's own verb
// (core.settingTalk.change, the write setting_change makes): quiet hours changed (Undo), the look
// (this device's own tap), a chat app (opened in Settings), and Agent messaging on as the floor's
// card. No partner runs; the replies are written as the partner would say them.
//   DUCTER_PORT=7981 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-setsaid.ts
// then open http://127.0.0.1:7981/app
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const core = startCore({ ooSource: noOo, persona: { id: "default", name: zh ? "小鸭" : "Duckie", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1", update: { homeName: "home-server" }, bridgeLink: { run: async () => undefined, env: {} } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en", notify: true, quiet: null, peers: { reach: "off", trusted: [], muted: [] } });

const say = (origin: "user" | "partner", text: string, replyTo?: number) =>
  core.log.append({ stream: "channel", origin, kind: origin === "user" ? "user_msg" : "ai_msg", body: origin === "user" ? { text } : { text, ...(replyTo !== undefined ? { replyTo } : {}) } } as never);

const u1 = say("user", zh ? "把 agent 通信打开，让我终端里的 Claude Code 也能找你" : "Turn Agent messaging on so my terminal Claude Code can reach you.");
core.settingTalk.change({ id: "peers", value: "on", replyTo: u1.seq });
say("partner", zh ? "这个会让别的 agent 找到我，要你点一下才开。" : "That lets other agents reach me, so it waits for your tap on the card.", u1.seq);
const u2 = say("user", zh ? "换成深色吧，顺便把 Telegram 连上" : "Switch to dark, and connect my Telegram too.");
core.settingTalk.change({ id: "theme", value: "dark", replyTo: u2.seq });
core.settingTalk.change({ id: "telegram", replyTo: u2.seq });
say("partner", zh ? "深色每台设备各自设，点下面那行就换。Telegram 要用你自己的机器人密钥，得你在设置里连。" : "Each device keeps its own look: tap the line below to switch this one. Telegram needs your own bot key, so that one's yours in Settings.", u2.seq);
// DEMO_STAGE=look ends on the look and the chat app (their lines still fresh); the default goes on to quiet hours.
if (process.env.DEMO_STAGE !== "look") {
  const u3 = say("user", zh ? "晚上 11 点到早上 8 点别吵我" : "Don't ping me between 11pm and 8am.");
  core.settingTalk.change({ id: "quiet", value: "23:00-08:00", replyTo: u3.seq });
  say("partner", zh ? "好，晚上 11 点到早上 8 点我不吵你，醒来一起告诉你。" : "Got it: quiet from 11pm to 8am, and I'll tell you everything after.", u3.seq);
}
console.log(`demo-setsaid on :${process.env.DUCTER_PORT}`);
