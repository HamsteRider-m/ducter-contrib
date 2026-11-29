// D687 (research/252): DingTalk (钉钉), through the person's own 企业内部应用 / internal
// app's bot in Stream mode. The home dials out — no public address, no webhook, no third-party
// SDK — in Feishu's shape (D622) with JSON frames instead of protobuf:
//   oauth2/accessToken, then gateway/connections/open for the bot topic alone, then a WebSocket
//   with a one-time ticket. Each CALLBACK frame is acked with code 200 and {"response":null};
//   a SYSTEM ping is answered with its opaque; a SYSTEM disconnect means a fresh ticket.
// Sending is the OpenAPI robot/oToMessages/batchSend (sampleText) to the sender's senderStaffId,
// with robotCode learnt from the first message. The app talks as itself, never as the person.
//
// Tokens ride only in the x-acs-dingtalk-access-token header; no error or log line here ever
// carries one.
import { networkInterfaces } from "node:os";
import { DUCTER_VERSION } from "@ducter/protocol/src/version.ts";
import { plainText } from "./feishu.ts";
import { ChannelError, RetryAfter, type BotInfo, type Channel, type ChannelEvents, type InMessage, type OutPart } from "./port.ts";

/** The one bot topic Ducter subscribes to (research/252 §1.2): the bot's direct messages. */
export const DINGTALK_TOPIC = "/v1.0/im/bot/messages/get";
/** D687: what the person asks for when making the app; Settings shows the same name. */
export const DINGTALK_SCOPES = ["qyapi_robot_sendmsg"] as const;
export const DINGTALK_CONSOLE = "https://open-dev.dingtalk.com";
/** The cautious text limit: research/252 §1.4 (no official number; a third party says 20,000). */
export const DINGTALK_MAX_TEXT = 5_000;
/** The access token's life is 7,200 s; refresh a little before it runs out (research/252 §1.4). */
const TOKEN_LIFE_MS = 7_000 * 1000;
/** How long an ack may wait on the message's handling before it goes anyway (as Feishu's 3 s). */
const ACK_SOON_MS = 2_500;

export interface DingtalkOpts {
  clientId: string;
  clientSecret: string;
  /** The bot's robotCode, learnt from the first message, then kept by the caller. */
  robotCode?: string;
  onRobotCode?: (code: string) => void;
  /** Tests: the API origin (never a real one). */
  base?: string;
  fetch?: typeof fetch;
  WebSocket?: typeof WebSocket;
  backoffMs?: number;
}

type Json = Record<string, unknown>;

interface DingtalkFrame {
  specVersion?: string;
  type?: "SYSTEM" | "EVENT" | "CALLBACK";
  headers?: { topic?: string; contentType?: string; messageId?: string; time?: string; [k: string]: unknown };
  data?: string;
}

type DingtalkMessage = {
  senderStaffId?: string;
  senderNick?: string;
  senderCorpId?: string;
  chatbotCorpId?: string;
  conversationType?: string;
  conversationId?: string;
  msgId?: string;
  msgtype?: string;
  robotCode?: string;
  text?: { content?: string };
  richText?: { richText?: { type?: string; text?: string; downloadCode?: string }[] };
  audio?: { recognition?: string };
  picture?: { downloadCode?: string };
  file?: { downloadCode?: string };
  video?: { downloadCode?: string };
};

/** The OpenAPI errors that mean what (research/252 §3; the send codes are the page's own). */
const TOKEN_CODES = new Set(["invalidClientIdOrSecret", "invalidClientId", "Forbidden.AccessDenied.ClientIdOrSecretError"]);
const SETUP_CODES = new Set(["chatbotId.notAllow.sendOTO", "invalidParameter.robotCode.notExsit", "noPermission", "service.noPermission.rpc"]);
const BLOCKED_CODES = new Set(["send.forbidden", "staffId.notExisted", "invalidStaffIdList", "robot.oto.notExist"]);
const RATE_CODES = new Set(["90002", "send.too.fast", "send.byToken.tooFast", "flowControlled"]);

export function createDingtalk(o: DingtalkOpts): Channel {
  const f = o.fetch ?? fetch;
  const WS = o.WebSocket ?? WebSocket;
  const base = (o.base ?? "https://api.dingtalk.com").replace(/\/+$/, "");
  const clientId = o.clientId.trim();
  const clientSecret = o.clientSecret.trim();
  let running = false;
  let sock: WebSocket | undefined;
  let robotCode = o.robotCode?.trim() || "";
  let token: { value: string; until: number } | undefined;

  const note = (what: string) => console.info(`[dingtalk] ${what}`);
  /** The home's LAN address, as the Stream SDK sends it; a loopback fallback when there is none. */
  const localIp = () => Object.values(networkInterfaces()).flat().find((n) => n && n.family === "IPv4" && !n.internal)?.address ?? "127.0.0.1";

  const apiError = (code: string, msg: string, method: string): never => {
    if (TOKEN_CODES.has(code)) throw new ChannelError("token", "DingTalk refused the Client ID or Client Secret");
    if (RATE_CODES.has(code)) throw new RetryAfter(1000);
    if (SETUP_CODES.has(code)) throw new ChannelError("setup", `DingTalk: ${msg || code} (${method})`);
    if (BLOCKED_CODES.has(code)) throw new ChannelError("blocked", `DingTalk: ${msg || code} (${method})`);
    throw new ChannelError("refused", `DingTalk: ${msg || `error ${code}`} (${method})`);
  };

  /** POST a JSON body; a body read, a JSON answer, status and code mapped by apiError. */
  const post = async <T extends Json>(path: string, body: Json, o: { accessToken?: string } = {}): Promise<T> => {
    let res: Response;
    let j: { code?: string; message?: string } & T;
    try {
      res = await f(`${base}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json", ...(o.accessToken ? { "x-acs-dingtalk-access-token": o.accessToken } : {}) },
        body: JSON.stringify(body),
      });
      j = (await res.json()) as typeof j;
    } catch {
      throw new ChannelError("network", `DingTalk can't be reached (${path.split("?")[0]})`);
    }
    if (j.code && j.code !== "0") return apiError(String(j.code), String(j.message ?? ""), path.split("?")[0]!);
    if (!res.ok && !j.code) throw new ChannelError("refused", `DingTalk answered ${res.status} (${path.split("?")[0]})`);
    return j;
  };

  const accessToken = async (): Promise<string> => {
    if (token && Date.now() < token.until) return token.value;
    const j = await post<{ accessToken?: string; expireIn?: number }>("/v1.0/oauth2/accessToken", { appKey: clientId, appSecret: clientSecret });
    if (!j.accessToken) throw new ChannelError("token", "DingTalk gave no access token");
    token = { value: j.accessToken, until: Date.now() + (Number(j.expireIn ?? 7200) - 200) * 1000 };
    return token.value;
  };

  /** The WebSocket address and its one-time ticket, for the bot topic alone (research/252 §1.2). */
  const register = async (): Promise<{ url: string }> => {
    const j = await post<{ endpoint?: string; ticket?: string }>("/v1.0/gateway/connections/open", {
      clientId,
      clientSecret,
      subscriptions: [{ type: "CALLBACK", topic: DINGTALK_TOPIC }],
      ua: `ducter/${DUCTER_VERSION}`,
      localIp: localIp(),
    });
    if (!j.endpoint || !j.ticket) throw new ChannelError("setup", "DingTalk gave no stream address");
    const sep = j.endpoint.includes("?") ? "&" : "?";
    return { url: `${j.endpoint}${sep}ticket=${encodeURIComponent(j.ticket)}` };
  };

  /** The ack for a frame: code 200, the same messageId, the bot topic's exact data. */
  const ackOf = (frame: DingtalkFrame): string =>
    JSON.stringify({ code: 200, headers: { contentType: "application/json", ...(frame.headers?.messageId ? { messageId: frame.headers.messageId } : {}) }, message: "OK", data: "{\"response\":null}" });

  const textOf = (m: DingtalkMessage): string | undefined => {
    if (!m.msgtype) return undefined;
    if (m.msgtype === "text") return m.text?.content;
    if (m.msgtype === "audio") return m.audio?.recognition; // the speech-to-text result, as WeChat's
    if (m.msgtype === "richText") {
      // Text and picture items; a picture is said as a bracket, never guessed.
      const parts: string[] = [];
      for (const item of m.richText?.richText ?? []) {
        if (item.type === "picture") parts.push("[picture]");
        else if (item.text) parts.push(item.text);
      }
      return parts.join("\n");
    }
    // Files and pictures: said as a bracket; the downloadCode is never fetched (owed).
    if (m.msgtype === "picture" || m.msgtype === "file" || m.msgtype === "video") return "[picture]";
    return undefined;
  };

  const onFrame = async (frame: DingtalkFrame, on: ChannelEvents) => {
    const { headers } = frame;
    if (frame.type === "SYSTEM") {
      // A ping is answered with its opaque; a disconnect needs no answer and the server closes.
      if (headers?.topic === "ping") {
        let opaque = "";
        try {
          opaque = (JSON.parse(frame.data ?? "{}") as { opaque?: string }).opaque ?? "";
        } catch {
          /* no opaque */
        }
        if (sock?.readyState === 1) sock.send(opaque);
      }
      return;
    }
    if (frame.type !== "CALLBACK") return note(`ignored: a ${frame.type ?? "?"} frame`);
    if (headers?.topic !== DINGTALK_TOPIC) return note(`ignored: topic ${headers?.topic ?? "?"}`);
    // An unparseable payload is dropped; it is acked below like any other frame.
    let m: DingtalkMessage | undefined;
    try {
      m = JSON.parse(frame.data ?? "") as DingtalkMessage;
    } catch {
      note("ignored: a payload that isn't JSON");
    }
    const work = (async () => {
      if (!m) return;
      if (!m.msgId || !m.senderStaffId) return note("ignored: a message with no sender or id");
      if (m.conversationType !== "1") return note(`ignored: a message (${m.conversationType ?? "?"})`);
      // The bot's robotCode is learnt here and used for sending from now on (research/252 §1.1).
      if (m.robotCode && m.robotCode !== robotCode) {
        robotCode = m.robotCode;
        o.onRobotCode?.(robotCode);
      }
      const text = textOf(m) ?? "";
      if (!text.trim()) return note("ignored: a message with no words");
      note("received: a direct message");
      await on.message({
        id: m.msgId,
        // senderStaffId is the person's userId in the org and what batchSend takes (research/252 §1.3).
        chat: m.senderStaffId,
        from: { id: m.senderStaffId, name: m.senderNick ?? "" },
        direct: true,
        text,
      });
    })().catch((err) => console.warn("[dingtalk] a message:", (err as Error).message));
    // The bot topic is fire-forgot: ack once handled, or soon, so the frame is not sent again.
    await Promise.race([work, new Promise<void>((r) => setTimeout(r, ACK_SOON_MS))]);
    if (sock?.readyState === 1) sock.send(ackOf(frame));
  };

  const connect = async (on: ChannelEvents, firstUrl?: string) => {
    let pause = o.backoffMs ?? 2_000;
    let next = firstUrl;
    while (running) {
      let url = next;
      next = undefined;
      if (!url) {
        try {
          url = (await register()).url; // a fresh ticket on every reconnect
        } catch (err) {
          if (err instanceof ChannelError && err.trouble === "network") {
            on.trouble("network");
            await new Promise((r) => setTimeout(r, err instanceof RetryAfter ? err.ms : pause));
            pause = Math.min(pause * 2, 60_000);
            continue;
          }
          if (err instanceof ChannelError && (err.trouble === "token" || err.trouble === "setup")) on.trouble(err.trouble);
          else on.trouble("network");
          running = false;
          return;
        }
      }
      const closed = new Promise<void>((resolve) => {
        const ws = new WS(url!);
        sock = ws;
        ws.onopen = () => {
          pause = o.backoffMs ?? 2_000;
          on.trouble(undefined);
        };
        ws.onmessage = (m: MessageEvent) => {
          let frame: DingtalkFrame | undefined;
          try {
            frame = JSON.parse(String(m.data)) as DingtalkFrame;
          } catch {
            return note("ignored: a socket message that isn't JSON");
          }
          void onFrame(frame, on).catch((err) => console.warn("[dingtalk] a frame:", (err as Error).message));
        };
        ws.onclose = () => resolve();
        ws.onerror = () => {};
      });
      await closed;
      sock = undefined;
      if (running) await new Promise((r) => setTimeout(r, 250));
    }
  };

  return {
    kind: "dingtalk",
    // Text only, no buttons (DingTalk's cards' buttons open URLs and never come back; a typed
    // 好 / 先等等 answers a reversible card), no edits (no status line), no files yet.
    caps: { buttons: false, edit: false, typing: false, files: false, as: false, maxText: DINGTALK_MAX_TEXT, maxDownload: 0, maxUpload: 0, silent: false },
    async start(on) {
      await accessToken(); // a refusal here is the key's
      let url: string;
      try {
        url = (await register()).url;
      } catch (err) {
        // The token passed; a refusal now is the app's setup (the bot, its permission, a version).
        if (err instanceof ChannelError && err.trouble === "network") throw err;
        if (err instanceof ChannelError && err.trouble === "token") throw err;
        throw new ChannelError("setup", "DingTalk's bot isn't set up: enable the bot in Stream mode and publish it");
      }
      running = true;
      void connect(on, url).catch((err) => console.warn(`[dingtalk] the stream stopped: ${(err as Error).message}`));
      return { id: clientId, name: "" };
    },
    stop() {
      running = false;
      sock?.close();
      sock = undefined;
    },
    async send(chat, p: OutPart) {
      const content = plainText(p.text) || "…";
      const j = await post<{ processQueryKey?: string; invalidStaffIdList?: string[]; flowControlledStaffIdList?: string[] }>(
        "/v1.0/robot/oToMessages/batchSend",
        { robotCode: robotCode || clientId, userIds: [chat], msgKey: "sampleText", msgParam: JSON.stringify({ content }) },
        { accessToken: await accessToken() },
      );
      // A flow-controlled staff id is a rate limit, not a refusal: wait a second and try again.
      if (j.flowControlledStaffIdList?.length) throw new RetryAfter(1000);
      return j.processQueryKey ?? "";
    },
    // caps.edit is false, so the hub never calls this; the refusal keeps the interface honest.
    async edit() {
      throw new ChannelError("refused", "DingTalk messages can't be edited");
    },
    async typing() {},
    async answerTap() {},
    async sendFile() {
      throw new ChannelError("refused", "DingTalk: files aren't sent yet");
    },
  };
}