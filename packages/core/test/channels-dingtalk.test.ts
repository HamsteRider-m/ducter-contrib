// D687 (research/252): the partner in the person's own DingTalk internal-app bot over
// Stream mode, against a fake OpenAPI and stream. No real organization, app or account is used.
import { afterEach, expect, test } from "bun:test";
import { channelRig, waitFor } from "./channels-rig.ts";

let rig: ReturnType<typeof channelRig> | undefined;
afterEach(() => {
  rig?.stop();
  rig = undefined;
});

const dingtalkView = () => rig!.hub.view().find((v) => v.kind === "dingtalk")!;
const msgText = (m: { msgParam?: string }) => (m.msgParam ? (JSON.parse(m.msgParam) as { content?: string }).content : undefined);

test("connect tests the Client ID and Secret; a good pair registers the bot topic and opens the stream", async () => {
  rig = channelRig();
  const { hub, dt } = rig;
  expect((await hub.connect("dingtalk", { appId: "", appSecret: "" })).reason).toBe("token");
  expect((await hub.connect("dingtalk", { appId: dt.clientId, appSecret: "short" })).reason).toBe("token");
  expect((await hub.connect("dingtalk", { appId: dt.clientId, appSecret: "wrong-secret-1234567890" })).reason).toBe("token");
  expect(dt.connected()).toBe(false);
  expect((await hub.connect("dingtalk", { appId: dt.clientId, appSecret: dt.clientSecret })).ok).toBe(true);
  await waitFor(() => dt.connected());
  // Exactly the bot topic is subscribed, and the caller names itself.
  const open = dt.calls.find((c) => c.path === "/v1.0/gateway/connections/open" && c.method === "POST")!;
  expect(open.body.subscriptions).toEqual([{ type: "CALLBACK", topic: "/v1.0/im/bot/messages/get" }]);
  expect(String(open.body.ua)).toMatch(/^ducter\//);
  expect((await hub.connect("dingtalk", { appId: dt.clientId, appSecret: "another-wrong-secret-123" })).reason).toBe("token");
});

test("the code links that DingTalk user by senderStaffId with senderNick as the name; strangers and groups get silence", async () => {
  rig = channelRig();
  const { dt } = rig;
  await rig.linked("dingtalk");
  expect(dingtalkView()).toMatchObject({ state: "linked", linked: { name: "小鸭" } });
  const before = dt.sends().length;
  dt.says("st_other", "hi, I'm someone else");
  dt.says("st_wey", "in a group", { conversationType: "2" });
  await new Promise((r) => setTimeout(r, 150));
  await rig.hub.idle();
  expect(dt.sends().length).toBe(before);
  expect(rig.userMsgs()).toEqual([]);
  expect(dingtalkView().strangerAt).toBeTruthy();
});

test("a direct message is a user message via dingtalk; its answer is batchSend sampleText, plain text, to the staff id", async () => {
  rig = channelRig({ zh: false });
  const { hub, dt } = rig;
  await rig.linked("dingtalk");
  const id = dt.says("st_wey", "why is CI red?");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  expect(u).toMatchObject({ text: "why is CI red?", via: "dingtalk", clientId: `dingtalk:st_wey:${id}` });
  const a = rig.say("It fails on **lint**; see [the run](https://ci.example.com/1).", u.seq);
  const sent = await waitFor(() => dt.sends().find((m) => msgText(m)?.startsWith("It fails")));
  expect(sent.userIds).toEqual(["st_wey"]);
  expect(sent.msgKey).toBe("sampleText");
  expect(msgText(sent)).toBe("It fails on lint; see the run (https://ci.example.com/1).");
  await hub.idle();
  expect(rig.userMsgs().some((m) => m.reply?.seq === a.seq)).toBe(false); // no quote yet: DingTalk documents none
});

test("robotCode is learnt from the first message and used from then on", async () => {
  rig = channelRig();
  const { hub, dt } = rig;
  expect((await hub.connect("dingtalk", { appId: dt.clientId, appSecret: dt.clientSecret })).ok).toBe(true);
  await waitFor(() => dt.connected());
  const c = hub.code("dingtalk");
  if (!c.ok) throw new Error("no code");
  dt.says("st_wey", c.code, { robotCode: "rc_learnt_9999" });
  await waitFor(() => dingtalkView().state === "linked");
  await hub.idle();
  // The first send after the pairing already carries the learnt robotCode.
  expect(dt.sends().at(-1)!.robotCode).toBe("rc_learnt_9999");
  dt.says("st_wey", "hello", { robotCode: "rc_learnt_9999" });
  await waitFor(() => rig!.userMsgs().length);
  rig.say("answer", rig.userMsgs().at(-1)!.seq);
  await waitFor(() => dt.sends().length > 1);
  expect(dt.sends().at(-1)!.robotCode).toBe("rc_learnt_9999");
  // A restart re-reads the learnt robotCode from the store and keeps using it.
  await hub.pause();
  await hub.resume();
  await waitFor(() => dt.connected());
  dt.says("st_wey", "again", { robotCode: "rc_learnt_9999" });
  await waitFor(() => rig!.userMsgs().length >= 2);
  rig.say("back", rig.userMsgs().at(-1)!.seq);
  await waitFor(() => dt.sends().length > 2);
  expect(dt.sends().at(-1)!.robotCode).toBe("rc_learnt_9999");
});

test("every CALLBACK is acked with code 200 and the same messageId; a ping is answered with its opaque; a disconnect brings a fresh ticket", async () => {
  rig = channelRig();
  const { hub, dt } = rig;
  await rig.linked("dingtalk");
  const id = dt.says("st_wey", "hello");
  const ack = await waitFor(() => dt.acks.find((a) => a.messageId === id));
  expect(ack.code).toBe(200);
  expect(ack.data).toBe("{\"response\":null}");
  const opaque = dt.ping();
  await waitFor(() => dt.raw.includes(opaque));
  const ticketsBefore = dt.usedTickets();
  const first = ticketsBefore[0]!;
  dt.disconnect();
  await waitFor(() => dt.connected());
  await waitFor(() => dt.usedTickets().length > ticketsBefore.length);
  const after = dt.usedTickets();
  expect(after.filter((t) => t === first)).toHaveLength(1); // the old ticket is never sent again
  expect(after.length).toBeGreaterThanOrEqual(2);
  await hub.idle();
});

test("a repeated msgId is logged once", async () => {
  rig = channelRig();
  const { dt } = rig;
  await rig.linked("dingtalk");
  const id = dt.says("st_wey", "hello once");
  await waitFor(() => rig!.userMsgs().length === 1);
  dt.says("st_wey", "hello once, again", { msgId: id });
  await new Promise((r) => setTimeout(r, 120));
  expect(rig.userMsgs().length).toBe(1);
});

test("a reversible card asks for a typed 好; the typed 好 decides it, and there is no edit", async () => {
  rig = channelRig();
  const { dt, decisions } = rig;
  await rig.linked("dingtalk");
  dt.says("st_wey", "rebase 一下");
  await waitFor(() => rig!.userMsgs().length);
  const decisionId = (rig.ask({ question: "要 rebase 到最新的 main 吗？", goLabel: "rebase" }).body as { decisionId: string }).decisionId;
  const card = await waitFor(() => dt.sends().find((m) => msgText(m)?.startsWith("要 rebase")));
  expect(msgText(card)).toContain("回「好」就rebase");
  expect(msgText(card)).toContain("回「先等等」就先放着");
  await rig.hub.idle();
  const sends = dt.sends().length;
  dt.says("st_wey", "好");
  await waitFor(() => !decisions.isPending(decisionId));
  await new Promise((r) => setTimeout(r, 80));
  expect(dt.sends().length).toBe(sends); // no edit: DingTalk can't change a sent message
});

test("a flow-control answer backs off and retries; a setup refusal shows as setup in words, never a refused key", async () => {
  rig = channelRig();
  const { hub, dt } = rig;
  await rig.linked("dingtalk");
  dt.flowNext("/v1.0/robot/oToMessages/batchSend");
  rig.say("answer", 1);
  await waitFor(() => dt.sends().length >= 2);
  expect(dt.sends().at(-1)!.msgKey).toBe("sampleText");
  // 90002 (the global rate limit) is RetryAfter too, and a missing permission is setup.
  dt.failNext("/v1.0/robot/oToMessages/batchSend", 200, { code: "90002", message: "flow control" });
  const before = dt.sends().length;
  rig.say("answer 2", 2);
  await waitFor(() => dt.sends().length > before);
  dt.failNext("/v1.0/robot/oToMessages/batchSend", 200, { code: "chatbotId.notAllow.sendOTO", message: "no direct chat" });
  dt.says("st_wey", "hi");
  await waitFor(() => rig!.userMsgs().length);
  rig.say("I'll answer", rig.userMsgs().at(-1)!.seq);
  await waitFor(() => hub.view().find((v) => v.kind === "dingtalk")?.state === "cant_connect");
  expect(dingtalkView().reason).toBe("setup");
});

test("an audio message arrives as its transcript; a picture is a bracket and its code is never fetched", async () => {
  rig = channelRig();
  const { dt } = rig;
  await rig.linked("dingtalk");
  dt.says("st_wey", "", { msgtype: "audio", audio: { recognition: "语音转出来的字" } });
  await waitFor(() => rig!.userMsgs()[0] !== undefined);
  expect(rig.userMsgs().at(-1)!.text).toBe("语音转出来的字");
  dt.says("st_wey", "", { msgtype: "picture", picture: { downloadCode: "dc_secret" } });
  await waitFor(() => rig!.userMsgs().length === 2);
  expect(rig.userMsgs().at(-1)!.text).toBe("[picture]");
  expect(dt.calls.some((c) => c.method === "GET")).toBe(false);
});

test("no log line or error message carries the secret or the access token", async () => {
  rig = channelRig();
  const { hub, dt } = rig;
  const logs: string[] = [];
  const info = console.info;
  const warn = console.warn;
  console.info = (...a: unknown[]) => void logs.push(a.join(" "));
  console.warn = (...a: unknown[]) => void logs.push(a.join(" "));
  try {
    await rig.linked("dingtalk");
    dt.says("st_wey", "hello");
    await waitFor(() => rig!.userMsgs().length);
    rig.say("answer", rig.userMsgs().at(-1)!.seq);
    await hub.idle();
    await hub.connect("dingtalk", { appId: dt.clientId, appSecret: "wrong-secret-too-123456" });
  } finally {
    console.info = info;
    console.warn = warn;
  }
  const all = logs.join("\n");
  expect(all).not.toContain(dt.clientSecret);
  expect(all).not.toContain(dt.token);
  expect(all).not.toContain("wrong-secret-too-123456");
});