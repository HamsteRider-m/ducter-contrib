// D687 (research/252): WeCom (企业微信), through the person's own 智能机器人 / smart bot in
// API mode, connected by 长连接 / a long connection. The home dials out — no public address, no
// callback URL, no Token or EncodingAESKey — and the socket itself is the auth:
//   wss://openws.work.weixin.qq.com, aibot_subscribe {bot_id, secret}, a ping every 30 s.
// aibot_msg_callback for a single chat is the person's window; aibot_send_msg (markdown) answers.
// A new subscribe kicks the old connection: disconnected_event is another reader, a conflict with
// no reconnect. The bot talks as itself, never as the person.
//
// The secret rides only in the subscribe frame; no error or log line here ever carries one.
import { randomUUID } from "node:crypto";
import { ChannelError, RetryAfter, type BotInfo, type Channel, type ChannelEvents, type InMessage, type OutPart } from "./port.ts";

export const WECOM_URL = "wss://openws.work.weixin.qq.com";
/** D687: 20,480 UTF-8 bytes is the service's markdown limit; 6,000 UTF-16 units keeps the
 *  worst case (a CJK character is 3 bytes) at 18,000, away from it (research/252 §2.4). */
export const WECOM_MAX_TEXT = 6_000;
/** The per-conversation budget: 25 sends in any 60 s, under the service's 30 (research/252 §2.4). */
const SENDS_PER_WINDOW = 25;
const SEND_WINDOW_MS = 60_000;
/** How long a subscribe or a send's answer may take before it is a network failure. */
const ANSWER_MS = 10_000;

export interface WecomOpts {
  botId: string;
  secret: string;
  /** Tests: the socket address (never the real one). */
  url?: string;
  WebSocket?: typeof WebSocket;
  backoffMs?: number;
  /** Tests: shorten the heartbeat. */
  pingMs?: number;
  /** Tests: the send budget's window and count. */
  sendWindowMs?: number;
  sendsPerWindow?: number;
}

type Json = Record<string, unknown>;

interface WecomFrame {
  cmd?: string;
  headers?: { req_id?: string; [k: string]: unknown };
  errcode?: number;
  errmsg?: string;
  body?: Json;
}

type WecomMessage = {
  msgid?: string;
  aibotid?: string;
  chatid?: string;
  chattype?: string;
  from?: { userid?: string; name?: string };
  msgtype?: string;
  text?: { content?: string };
  mixed?: { msg_item?: { msgtype?: string; text?: { content?: string }; image?: { url?: string } }[] };
  voice?: { content?: string };
  image?: { url?: string };
  file?: { url?: string };
  video?: { url?: string };
  quote?: Json;
};

export function createWecom(o: WecomOpts): Channel {
  const WS = o.WebSocket ?? WebSocket;
  const url = o.url ?? WECOM_URL;
  const botId = o.botId.trim();
  const secret = o.secret.trim();
  let running = false;
  let kicked = false; // another connection took the bot: never reconnect
  let sock: WebSocket | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let seq = 0;
  const pending = new Map<string, { resolve: () => void; reject: (e: Error) => void }>();
  const sends = new Map<string, number[]>(); // chat → the send times inside the window

  const note = (what: string) => console.info(`[wecom] ${what}`);
  const rid = () => `ducter-${++seq}-${randomUUID().slice(0, 8)}`;

  /** One answer to our req_id (a subscribe, a ping's or a send's), or a network failure in time. */
  const answer = (id: string, ms = ANSWER_MS): Promise<void> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new ChannelError("network", "WeCom didn't answer"));
      }, ms);
      pending.set(id, {
        resolve: () => {
          clearTimeout(timer);
          pending.delete(id);
          resolve();
        },
        reject: (e) => {
          clearTimeout(timer);
          pending.delete(id);
          reject(e);
        },
      });
    });

  const write = (frame: { cmd: string; body?: Json; req_id?: string }): void => {
    if (sock?.readyState !== 1) throw new ChannelError("network", "WeCom's connection isn't open");
    sock.send(JSON.stringify({ cmd: frame.cmd, headers: { req_id: frame.req_id ?? rid() }, ...(frame.body ? { body: frame.body } : {}) }));
  };

  const textOf = (m: WecomMessage): string | undefined => {
    if (m.msgtype === "text") return m.text?.content;
    if (m.msgtype === "voice") return m.voice?.content; // already transcribed by WeCom
    if (m.msgtype === "mixed") {
      // Text and picture parts; a picture is said as a bracket, never guessed.
      return (m.mixed?.msg_item ?? [])
        .map((it) => (it.msgtype === "image" ? "[picture]" : it.msgtype === "text" ? (it.text?.content ?? "") : ""))
        .filter((s) => s !== "")
        .join("\n");
    }
    if (m.msgtype === "image") return "[picture]";
    if (m.msgtype === "file") return "[file]";
    if (m.msgtype === "video") return "[video]";
    return undefined;
  };

  const onMsg = async (m: WecomMessage, on: ChannelEvents) => {
    if (!m.msgid || !m.from?.userid) return note("ignored: a message with no sender or id");
    if (m.aibotid && botId && m.aibotid !== botId) return note("ignored: another bot's message");
    if (m.chattype !== "single") return note(`ignored: a message (${m.chattype ?? "?"})`);
    const text = textOf(m) ?? "";
    if (!text.trim()) return note("ignored: a message with no words");
    note("received: a direct message");
    await on.message({
      id: m.msgid,
      // The userid is stable per bot and is what aibot_send_msg takes as chatid (research/252 §2.3).
      chat: m.from.userid,
      from: { id: m.from.userid, name: "" },
      direct: true,
      text,
    });
  };

  const onEvent = (body: Json, on: ChannelEvents) => {
    const type = (body.event as { eventtype?: string } | undefined)?.eventtype;
    if (type === "disconnected_event") {
      // A new subscribe kicked this one: another program reads the bot. Report and never reconnect.
      kicked = true;
      running = false;
      on.trouble("conflict");
      note("another connection took the bot: stopping");
      if (ping) clearInterval(ping), (ping = undefined);
      sock?.close();
      return;
    }
    note(`ignored: event ${type ?? "(none)"}`); // enter_chat, template_card_event, feedback_event
  };

  const handle = (raw: unknown, on: ChannelEvents) => {
    let frame: WecomFrame;
    try {
      frame = JSON.parse(String(raw)) as WecomFrame;
    } catch {
      return note("ignored: a socket message that isn't JSON");
    }
    const id = frame.headers?.req_id;
    if (frame.errcode !== undefined && id) {
      const p = pending.get(id);
      if (p) {
        if (frame.errcode === 0) p.resolve();
        else p.reject(new ChannelError(frame.errcode === 40001 ? "token" : "refused", `WeCom: ${frame.errmsg || `error ${frame.errcode}`}`));
      }
      return;
    }
    if (frame.cmd === "aibot_msg_callback" && frame.body) return void onMsg(frame.body as WecomMessage, on).catch((err) => console.warn("[wecom] a message:", (err as Error).message));
    if (frame.cmd === "aibot_event_callback" && frame.body) return onEvent(frame.body, on);
    // A ping's answer is an errcode frame above; any other cmd is unknown.
    note(`ignored: cmd ${frame.cmd ?? "(none)"}`);
  };

  const subscribe = async (ws: WebSocket): Promise<void> => {
    const id = rid();
    const p = answer(id);
    ws.send(JSON.stringify({ cmd: "aibot_subscribe", headers: { req_id: id }, body: { bot_id: botId, secret } }));
    await p;
  };

  const beat = (ws: WebSocket) => {
    if (ping) clearInterval(ping);
    ping = setInterval(() => {
      if (ws.readyState !== 1) return;
      const id = rid();
      void answer(id).catch(() => {}); // a late heartbeat answer changes nothing
      try {
        ws.send(JSON.stringify({ cmd: "ping", headers: { req_id: id } }));
      } catch {
        /* the close handles it */
      }
    }, o.pingMs ?? 30_000);
  };

  const open = (): Promise<WebSocket> =>
    new Promise((resolve, reject) => {
      const ws = new WS(url);
      ws.onopen = () => resolve(ws);
      ws.onerror = () => reject(new ChannelError("network", "WeCom can't be reached"));
    });

  /** Wait on a socket's close, clearing the heartbeat as it goes. */
  const waitClose = (ws: WebSocket): Promise<void> =>
    new Promise((resolve) => {
      ws.onclose = () => {
        if (ping) clearInterval(ping), (ping = undefined);
        resolve();
      };
    });

  /** Watch for a close; reconnect with a fresh subscribe unless it was the conflict. */
  const follow = async (on: ChannelEvents, first: WebSocket) => {
    let ws = first;
    let pause = o.backoffMs ?? 2_000;
    for (;;) {
      await waitClose(ws);
      if (!running || kicked) return;
      // Back off, and keep trying until a socket is subscribed again (or the token is refused).
      let up = false;
      while (running && !kicked && !up) {
        await new Promise((r) => setTimeout(r, pause));
        if (!running || kicked) return;
        try {
          const next = await open();
          next.onmessage = (m: MessageEvent) => handle(m.data, on);
          next.onerror = () => {};
          await subscribe(next);
          ws = next;
          sock = next;
          beat(next);
          up = true;
          pause = o.backoffMs ?? 2_000;
          on.trouble(undefined);
        } catch (err) {
          if (err instanceof ChannelError && err.trouble === "token") {
            on.trouble("token");
            running = false;
            return;
          }
          on.trouble("network");
          pause = Math.min(pause * 2, 60_000);
        }
      }
      if (!running || kicked) return;
    }
  };

  return {
    kind: "wecom",
    // Text only, no buttons or edits (a stream reply could edit, owed), no files yet.
    caps: { buttons: false, edit: false, typing: false, files: false, as: false, maxText: WECOM_MAX_TEXT, maxDownload: 0, maxUpload: 0, silent: false },
    async start(on) {
      running = true;
      kicked = false;
      let ws: WebSocket | undefined;
      try {
        ws = await open();
        ws.onmessage = (m: MessageEvent) => handle(m.data, on);
        await subscribe(ws);
      } catch (err) {
        running = false;
        ws?.close();
        throw err instanceof ChannelError ? err : new ChannelError("network", "WeCom's connection didn't open");
      }
      sock = ws;
      beat(ws);
      void follow(on, ws);
      return { id: botId, name: "" };
    },
    stop() {
      running = false;
      if (ping) clearInterval(ping), (ping = undefined);
      sock?.close();
      sock = undefined;
    },
    async send(chat, p: OutPart) {
      const now = Date.now();
      const window = o.sendWindowMs ?? SEND_WINDOW_MS;
      const limit = o.sendsPerWindow ?? SENDS_PER_WINDOW;
      const times = (sends.get(chat) ?? []).filter((t) => now - t < window);
      sends.set(chat, times);
      if (times.length >= limit) throw new RetryAfter(times[0]! + window - now);
      const id = rid();
      const answerP = answer(id);
      // aibot_send_msg: markdown to a 1:1 chat, any time after the person once wrote there.
      write({ cmd: "aibot_send_msg", req_id: id, body: { chatid: chat, chat_type: 1, msgtype: "markdown", markdown: { content: p.text } } });
      await answerP;
      times.push(now);
      return id;
    },
    // caps.edit is false, so the hub never calls this; the refusal keeps the interface honest.
    async edit() {
      throw new ChannelError("refused", "WeCom messages can't be edited yet");
    },
    async typing() {},
    async answerTap() {},
    async sendFile() {
      throw new ChannelError("refused", "WeCom: files aren't sent yet");
    },
  };
}