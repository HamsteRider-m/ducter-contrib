// D687 (research/252): the partner in the person's own WeCom smart bot over its long
// connection, against a fake socket. No real enterprise or bot is used.
import { afterEach, expect, test } from "bun:test";
import { createWecom } from "../src/channels/index.ts";
import { RetryAfter } from "../src/channels/port.ts";
import { channelRig, waitFor } from "./channels-rig.ts";
import { fakeWecom } from "./fake-wecom.ts";

let rig: ReturnType<typeof channelRig> | undefined;
afterEach(() => {
  rig?.stop();
  rig = undefined;
});

const wecomView = () => rig!.hub.view().find((v) => v.kind === "wecom")!;

test("a refused subscribe is token, and nothing stays connected", async () => {
  rig = channelRig();
  const { hub, wc } = rig;
  expect((await hub.connect("wecom", { appId: "short", appSecret: "x" })).reason).toBe("token");
  expect((await hub.connect("wecom", { appId: wc.botId, appSecret: "wrong-secret-123456" })).reason).toBe("token");
  await new Promise((r) => setTimeout(r, 100));
  expect(wc.connected()).toBe(false);
  expect((await hub.connect("wecom", { appId: wc.botId, appSecret: wc.secret })).ok).toBe(true);
  await waitFor(() => wc.connected());
});

test("the code links that WeCom user by from.userid with the nameless line; strangers and groups get silence", async () => {
  rig = channelRig();
  const { wc } = rig;
  await rig.linked("wecom");
  expect(wecomView()).toMatchObject({ state: "linked", linked: { name: "" } });
  const before = wc.sends().length;
  wc.says("u_other", "hi, I'm someone else");
  wc.says("u_wey", "in a group", { chattype: "group" });
  await new Promise((r) => setTimeout(r, 150));
  await rig.hub.idle();
  expect(wc.sends().length).toBe(before);
  expect(rig.userMsgs()).toEqual([]);
  expect(wecomView().strangerAt).toBeTruthy();
});

test("a direct message is a user message via wecom; its answer is aibot_send_msg markdown to the userid", async () => {
  rig = channelRig({ zh: false });
  const { hub, wc } = rig;
  await rig.linked("wecom");
  const id = wc.says("u_wey", "why is CI red?");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  expect(u).toMatchObject({ text: "why is CI red?", via: "wecom", clientId: `wecom:u_wey:${id}` });
  rig.say("It fails on **lint**; see [the run](https://ci.example.com/1).", u.seq);
  const sent = await waitFor(() => wc.sends().map((s) => s.body).find((b) => String(b.markdown?.content ?? "").startsWith("It fails")));
  expect(sent).toMatchObject({ chatid: "u_wey", chat_type: 1, msgtype: "markdown" });
  // WeCom renders markdown, so the light markup goes through as it is.
  expect(sent.markdown?.content).toContain("**lint**");
  expect(sent.markdown?.content).toContain("[the run](https://ci.example.com/1)");
  await hub.idle();
});

test("a ping goes out on the injected interval", async () => {
  rig = channelRig();
  const { wc } = rig;
  await rig.linked("wecom");
  await waitFor(() => wc.pings() > 1); // the rig shortens pingMs to 30
});

test("kick() is a conflict: the adapter stops and does not reconnect", async () => {
  rig = channelRig();
  const { hub, wc } = rig;
  await rig.linked("wecom");
  const before = wc.subscribes();
  wc.kick();
  await waitFor(() => hub.view().find((v) => v.kind === "wecom")?.state === "cant_connect");
  expect(wecomView().reason).toBe("conflict");
  // Several backoff periods later (the rig's is 20 ms): nothing reconnected.
  await new Promise((r) => setTimeout(r, 220));
  expect(wc.subscribes()).toBe(before);
  expect(wc.connected()).toBe(false);
});

test("a plain close reconnects and subscribes again", async () => {
  rig = channelRig();
  const { hub, wc } = rig;
  await rig.linked("wecom");
  const before = wc.subscribes();
  wc.drop();
  await waitFor(() => wc.subscribes() > before);
  await waitFor(() => wc.connected());
  await waitFor(() => hub.view().find((v) => v.kind === "wecom")?.state === "linked");
});

test("a repeated msgid is logged once; mixed is its text parts plus [picture]; voice is its content", async () => {
  rig = channelRig();
  const { wc } = rig;
  await rig.linked("wecom");
  const id = wc.says("u_wey", "hello once");
  await waitFor(() => rig!.userMsgs().length === 1);
  wc.says("u_wey", "hello once, again", { msgid: id });
  await new Promise((r) => setTimeout(r, 120));
  expect(rig.userMsgs().length).toBe(1);
  wc.push({ from: { userid: "u_wey" }, msgtype: "mixed", mixed: { msg_item: [{ msgtype: "text", text: { content: "看图" } }, { msgtype: "image", image: { url: "https://example.com/a.png" } }] } });
  await waitFor(() => rig!.userMsgs().length === 2);
  expect(rig.userMsgs().at(-1)!.text).toBe("看图\n[picture]");
  wc.push({ from: { userid: "u_wey" }, msgtype: "voice", voice: { content: "语音转出来的字" } });
  await waitFor(() => rig!.userMsgs().length === 3);
  expect(rig.userMsgs().at(-1)!.text).toBe("语音转出来的字");
});

test("the 26th send to one chat inside the window waits (RetryAfter)", async () => {
  const wc = fakeWecom();
  const ch = createWecom({ botId: wc.botId, secret: wc.secret, url: wc.url, backoffMs: 20 });
  try {
    await ch.start({ message: async () => {}, tap: async () => {}, trouble: () => {} });
    for (let i = 0; i < 25; i++) await ch.send("u_wey", { text: `message ${i + 1}` });
    const err = await ch.send("u_wey", { text: "the 26th" }).catch((e) => e);
    expect(err).toBeInstanceOf(RetryAfter);
    expect((err as RetryAfter).ms).toBeGreaterThan(0);
    expect(wc.sends().length).toBe(25); // the 26th never left
  } finally {
    ch.stop();
    wc.stop();
  }
});

test("a long answer is split under 6,000 UTF-16 units, and every part is at most 20,480 UTF-8 bytes", async () => {
  rig = channelRig();
  const { wc } = rig;
  await rig.linked("wecom");
  wc.says("u_wey", "长一点");
  await waitFor(() => rig!.userMsgs().length);
  rig.say("测".repeat(13_000), rig.userMsgs().at(-1)!.seq);
  await waitFor(() => wc.sends().filter((s) => s.body.markdown?.content?.includes("测")).length >= 2);
  await rig.hub.idle();
  const parts = wc.sends().map((s) => String(s.body.markdown?.content ?? "")).filter((c) => c.includes("测"));
  expect(parts.length).toBeGreaterThan(1);
  for (const p of parts) {
    expect(p.length).toBeLessThanOrEqual(6_000);
    expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(20_480);
  }
});

test("no log line carries the secret", async () => {
  rig = channelRig();
  const { hub, wc } = rig;
  const logs: string[] = [];
  const info = console.info;
  const warn = console.warn;
  console.info = (...a: unknown[]) => void logs.push(a.join(" "));
  console.warn = (...a: unknown[]) => void logs.push(a.join(" "));
  try {
    await rig.linked("wecom");
    wc.says("u_wey", "hello");
    await waitFor(() => rig!.userMsgs().length);
    rig.say("answer", rig.userMsgs().at(-1)!.seq);
    await hub.idle();
    await hub.connect("wecom", { appId: wc.botId, appSecret: "wrong-secret-123456" });
  } finally {
    console.info = info;
    console.warn = warn;
  }
  const all = logs.join("\n");
  expect(all).not.toContain(wc.secret);
  expect(all).not.toContain("wrong-secret-123456");
});