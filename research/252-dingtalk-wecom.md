# 252 · DingTalk and WeCom as chat apps: the route, the wire, and a build brief

Date: 2026-11-29, on `cc-cnchats` (from `main`). Closes the research half of research/247 row 7
and research/243 #5 ("DingTalk and WeCom: C and H in China: their work chat is not reachable";
`channels/` has no adapter). Follows D622 (Feishu / Lark, `design/channels.md` §14), which is the
shape both copy.

Read in the repo: `AGENTS.md`; `design/channels.md` (§1–§9, §14); `design/settings.md` (the Feishu
section); `design/system.md` (Reaching it, From outside); `design/art/LOGOS.md`; research/105 §3
(the WeCom bot noted as "the later alternative"); `packages/core/src/channels/{port,feishu,hub,store,format,outbox,index}.ts`;
`packages/core/test/{fake-feishu.ts,channels-feishu.test.ts,channels-rig.ts,channels-e2e.test.ts}`;
`packages/protocol/src/channels.ts`; `packages/core/src/ws.ts` (the `channel_connect` handler);
`packages/partner/src/partner.ts` (`renderPartners`' chat-app line); `apps/web/src/{channels.tsx,i18n-channels.ts,brand.tsx,setfind.ts,accounts.tsx}`;
`apps/desktop/internal/{views/chats.go,views/accounts.go,views/setfind.go,i18n/channels.go,theme/brand.go,protocol/channels.go}`;
`docs/chat-apps.md`.

Read outside (fetched 2026-11-29 with WebFetch / WebSearch; nothing signed in to, no app or
account created, no third-party code run). Each claim below is tagged:

- **VERIFIED**: read on the owner's own page or the owner's own SDK source today.
- **DOCUMENTED**: written by a third party (a cloud vendor's guide, another product's docs, a forum).
- **INFERRED**: my reasoning, or a fact that a live run still has to confirm.

Sources, with the date each page itself shows:

| # | Source | Owner | Page date |
|---|---|---|---|
| S1 | [DingTalk Stream protocol](https://open-dingtalk.github.io/developerpedia/docs/learn/stream/protocol/) | DingTalk (developerpedia) | © 2025, no revision date |
| S2 | [Create a bot app (Node tutorial)](https://open-dingtalk.github.io/developerpedia/docs/explore/tutorials/stream/bot/nodejs/create-bot/) and [build the bot](https://open-dingtalk.github.io/developerpedia/docs/explore/tutorials/stream/bot/nodejs/build-bot/) | DingTalk | © 2025 |
| S3 | [`dingtalk-stream-sdk-nodejs` `src/constants.ts`](https://github.com/open-dingtalk/dingtalk-stream-sdk-nodejs/blob/main/src/constants.ts) (read only) | DingTalk | main, read 2026-11-29 |
| S4 | [Receive messages](https://help.dingtalk.io/open/development/receive-message.md) | DingTalk help | none |
| S5 | [Bots send 1:1 messages in batches (`oToMessages/batchSend`)](https://help.dingtalk.io/open/development/chatbots-send-one-on-one-chat-messages-in-batches.md) | DingTalk help | none |
| S6 | [Internal app access token](https://help.dingtalk.io/open/development/obtain-the-access-token-of-an-internal-app.md) | DingTalk help | none |
| S7 | [Message types bots send (msgKey)](https://help.dingtalk.io/open/development/robot-message-type.md) | DingTalk help | none |
| S8 | [Configure an enterprise bot](https://help.dingtalk.io/open/dingstart/configure-the-robot-application.md), [bot overview](https://help.dingtalk.io/open/development/development-robot-overview.md) | DingTalk help | none |
| S9 | [Call frequency limits](https://help.dingtalk.io/open/development/call-frequency-limit.md) | DingTalk help | none |
| S10 | [V2EX: Webhook & Stream quotas](https://v2ex.com/t/999302); [Aliyun Q&A naming the official notice](https://developer.aliyun.com/ask/603217) | forum | 2023-12-11; 2024-03-12 |
| S11 | [WeCom smart bot long connection](https://developer.work.weixin.qq.com/document/path/101463) | Tencent WeCom | 2026/10/10 |
| S12 | [WeCom smart bot: receive messages](https://developer.work.weixin.qq.com/document/path/100719) | Tencent WeCom | 2026/10/10 |
| S13 | [WeCom smart bot: passive reply](https://developer.work.weixin.qq.com/document/path/101031), [active reply via response_url](https://developer.work.weixin.qq.com/document/path/101138), [overview](https://developer.work.weixin.qq.com/document/path/101039) | Tencent WeCom | 2026/10/10; 2026/10/10; 2026/04/09 |
| S14 | [Creating a WeCom smart bot, API mode, long connection](https://cloud.tencent.com/document/product/1831/134441) | Tencent Cloud | 2026-10-27 |
| S15 | [`@wecom/aibot-node-sdk` 1.0.7 README](https://cdn.jsdelivr.net/npm/@wecom/aibot-node-sdk@1.0.7/README.md) (MIT, read only) | Tencent WeCom team | 1.0.7 |
| S16 | [WeCom callback configuration](https://developer.work.weixin.qq.com/document/path/90930), [callback encryption](https://developer.work.weixin.qq.com/document/path/91144) | Tencent WeCom | 2024/12/13; 2025/06/25 |
| S17 | [Dify: WeCom channel](https://docs.dify.ai/zh/self-host/use-dify/workspace/channels/wecom.md), [Qwen Code: WeCom callback](https://qwenlm.github.io/qwen-code-docs/zh/users/features/channels/wecom-callback/), [Aliyun article on 可信IP (60020)](https://developer.aliyun.com/article/1591206) | third parties | none |
| S18 | Third-party tutorials on robotCode vs Client ID ([Aliyun OpenClaw](https://developer.aliyun.com/article/1727311), [Aliyun AgentTeams](https://help.aliyun.com/zh/document_detail/3042538.html), [Aliyun OpenSearch](https://help.aliyun.com/zh/open-search/llm-intelligent-q-a-version/dingtalk-enterprise-internal-robot-docking)) | third parties | none |

A note on the hosts: `help.dingtalk.io` writes `api.dingtalk.io` and `open-dev.dingtalk.io`, while
the SDK (S3) and developerpedia (S1, S2) use `api.dingtalk.com` and `open-dev.dingtalk.com`. The
`.io` site looks like DingTalk's international deployment. Its pages are the only machine-readable
copy of the reference, and `open.dingtalk.com` renders in JavaScript and returned only its title.
I take the field names from `.io` and the hosts from the SDK (INFERRED: the two deployments share
one API). The build uses `api.dingtalk.com` and keeps the origin injectable (`base`) as Feishu does.

## 0. The answer in one table

| | DingTalk (钉钉) | WeCom (企业微信) |
|---|---|---|
| The route | The person's own **企业内部应用** with a **机器人** whose messages arrive by **Stream 模式** (VERIFIED S1, S2) | The person's own **智能机器人** in **API 模式**, connected by **长连接** (VERIFIED S11, S14) |
| Public address | None. The home dials out to a WebSocket (VERIFIED S1) | None. The home dials out to `wss://openws.work.weixin.qq.com` (VERIFIED S11) |
| What is pasted | **Client ID** (formerly AppKey) and **Client Secret** (formerly AppSecret) (VERIFIED S2, S6) | **Bot ID** and **Secret** (VERIFIED S11, S14) |
| Who can make it | An admin of a DingTalk organization, or a member granted developer rights (DOCUMENTED S2; INFERRED for the exact roles) | A WeCom admin in the admin console, **or any member in the WeCom app** (VERIFIED S14) |
| Receive | A `CALLBACK` frame on topic `/v1.0/im/bot/messages/get`, JSON (VERIFIED S1, S3, S4) | `aibot_msg_callback`, JSON (VERIFIED S11, S12) |
| Send | `POST /v1.0/robot/oToMessages/batchSend` with an access token (VERIFIED S5) | `aibot_send_msg` on the same socket (VERIFIED S11) |
| Message crypto | None on Stream (TLS only) (VERIFIED S1) | None on the long connection. Media URLs are AES-256-CBC (VERIFIED S11, S12) |
| Edit a sent message | No (only recall within 24 h) (VERIFIED, S5's sibling page) | Only a stream reply, inside 10 minutes of the first send (VERIFIED S11) |
| Buttons | URL-jump action cards only. Callback buttons need interactive cards (VERIFIED S7; owed) | Template cards with a 5 s update window (VERIFIED S11; owed) |
| Limits that matter | Free tiers have monthly quotas, numbers unverified (DOCUMENTED S10) | 30 messages a minute and 1,000 an hour per conversation (VERIFIED S11) |
| The person's id | `senderStaffId` (VERIFIED S4) | `from.userid`, encrypted unless a super admin made the bot (VERIFIED S12) |
| Verdict | Build first. It is Feishu's shape with JSON frames instead of protobuf | Build second. A WebSocket-only adapter, simpler on the wire, with a narrower send surface |

The WeCom **self-built app (自建应用)** is rejected for Ducter (§2.6). It needs a public callback
URL, a fixed trusted egress IP, and, to add that IP, a domain whose ICP filing subject is the
organization.

## 1. DingTalk

### 1.1 The route: an internal app's bot over Stream mode

- **Stream mode needs no public address.** The app registers with
  `POST https://api.dingtalk.com/v1.0/gateway/connections/open` and opens the WebSocket it is
  given (VERIFIED S1). The other receiving mode, **HTTP 模式**, needs "a publicly accessible
  HTTPS endpoint" (VERIFIED S8). Stream is the console's default for a new bot (DOCUMENTED S2).
- **The app type is an internal app (企业内部应用) with the bot capability.** Only enterprise
  (internal) bots and third-party app bots support direct messages. A **custom bot (自定义机器人)**,
  the group webhook kind, "supports external chats and internal group chats, but not direct
  messages" (VERIFIED S8, the overview). So the webhook bot is not a window on a conversation.
- **The credentials.** The app's **Client ID** (formerly AppKey) and **Client Secret** (formerly
  AppSecret), both on the app's **应用信息 / App Info** page (VERIFIED S2). The send API also
  needs a **robotCode** (VERIFIED S5). Third-party tutorials say that for an internal app's bot
  the robotCode equals the Client ID (DOCUMENTED S18). One Aliyun page shows a separate
  **RobotCode** under the bot's configuration (DOCUMENTED S18). The inbound message itself carries
  `robotCode` (VERIFIED S3, S4), so Ducter learns it from the first message and stores it. Until
  then it uses the Client ID. The person pastes two values, as with Feishu (INFERRED, the design).

### 1.2 The Stream wire (VERIFIED S1 unless marked)

1. **Register.** `POST https://api.dingtalk.com/v1.0/gateway/connections/open`, with
   `Content-Type: application/json` and `Accept: application/json`. The body is
   `{clientId, clientSecret, subscriptions: [{type: "CALLBACK", topic: "/v1.0/im/bot/messages/get"}], ua, localIp}`.
   `ua` is `name-sdk-lang/version`; Ducter sends `ducter/<version>`. Only the bot topic is
   subscribed, never the `EVENT` `*` topic: Ducter wants nothing else, and an `EVENT` push asks for
   a `status` answer. The answer is `{endpoint, ticket}`. A ticket is good for 90 seconds and **one**
   connection: never stored, never reused.
2. **Connect.** WebSocket to `${endpoint}?ticket=${ticket}`. Frames are JSON text, not protobuf.
3. **A frame** is `{specVersion: "1.0", type: "SYSTEM" | "EVENT" | "CALLBACK", headers: {topic, contentType, messageId, time, ...}, data: "<a JSON string>"}`.
4. **Ack.** Every frame is answered with
   `{code: 200, headers: {contentType: "application/json", messageId}, message: "OK", data: "{\"response\":null}"}`.
   The answer echoes `messageId`. For the bot topic, `data` is exactly the string `{"response": null}`.
   Bot messages are "fire-forgot": not re-sent on a timeout. Event pushes are re-sent, so the
   client must de-duplicate. Ducter de-duplicates by `msgId` anyway (INFERRED: network jitter
   can still repeat one).
5. **SYSTEM frames.** `ping` carries `{opaque}`; answer at once with the same `opaque` in `data`.
   `disconnect` carries `{reason}` and needs no answer; the server closes the TCP connection
   after 10 quiet seconds. It does this from time to time "for load balancing", so a disconnect is
   normal. The client registers again for a fresh ticket and reconnects.
6. **Several connections are allowed.** Each push goes to one connection chosen at random.
   **Two Ducters on the same app would each see only some of the messages.** DingTalk gives no
   conflict signal, unlike Telegram's 409 or WeCom's `disconnected_event` (INFERRED from "randomly
   chosen"). The docs say that one app belongs to one home. Settings cannot detect a second reader.
7. Not stated anywhere I could read: the ping interval, the ack timeout, a cap on connections.
   The SDK's own keep-alive timing was not read. Ducter answers pings and never sends one
   (INFERRED; a live run owes the idle timeout).

### 1.3 A received message (VERIFIED S4, field names cross-checked with S3)

`data` parses to:

| Field | Meaning | Ducter |
|---|---|---|
| `msgtype` | `text`, `richText`, `picture`, `audio`, `video`, `file` | text and richText now; audio by its transcript; the rest said as a bracket (files owed) |
| `text.content` | the words | the message text |
| `msgId` | encrypted message id | `InMessage.id`; de-dup key |
| `conversationType` | `"1"` direct, `"2"` group | **only `"1"`**; a group is silence |
| `conversationId` | the chat | not used to send (send takes staff ids) |
| `senderStaffId` | the sender's userId in the org ("use senderStaffId as the sender's user ID") | `from.id` and `chat`: the one linked account |
| `senderId` | an encrypted sender id | ignored (it is not what the send API takes) |
| `senderNick` | the sender's name | `from.name` (DingTalk gives a name, unlike Feishu) |
| `senderCorpId`, `chatbotCorpId` | the org ids | logged only; see §1.7 |
| `robotCode` | the bot's code | stored as `robotCode` on first sight |
| `sessionWebhook`, `sessionWebhookExpiredTime` | a reply URL for this chat, and when it expires (ms) | not used (§1.4) |
| `isInAtList`, `atUsers` | @-mentions in a group | unused (groups are silence) |
| `createAt` | ms timestamp | unused |

- **Message content.** `audio` has `recognition`, the speech-to-text result, so a voice note
  arrives as words, as WeChat's do (VERIFIED S4). `richText.richText[]` holds text items and
  picture items (`downloadCode`, `type: "picture"`). `picture`, `file` and `video` carry a
  `downloadCode` for "download the file content received by the bot", which returns a temporary
  URL (VERIFIED S4, S8 links). Person-to-bot chat supports voice, file and video. Person-to-person
  and group @ chats do not (VERIFIED S4).
- **Quotes.** S4 documents no quote or reply field. The SDK's base type has none either (S3).
  So no D236 reply from DingTalk yet (INFERRED; a live run may find one).

### 1.4 Sending: the OpenAPI, not the session webhook

- **Token.** `POST https://api.dingtalk.com/v1.0/oauth2/accessToken` with `{appKey, appSecret}`
  (the Client ID and Secret) returns `{accessToken, expireIn: 7200}`. Calls inside the window
  return the same token. Cache it per app and refresh before 7,200 s (the page suggests 7,000).
  `400 invalidClientIdOrSecret` is a refused key (VERIFIED S6).
- **Send to one person.** `POST https://api.dingtalk.com/v1.0/robot/oToMessages/batchSend`, with
  header `x-acs-dingtalk-access-token`, body `{robotCode, userIds: [staffId], msgKey, msgParam: "<JSON string>"}`
  and permission **`qyapi_robot_sendmsg`**. The answer is
  `{processQueryKey, invalidStaffIdList, flowControlledStaffIdList}` (VERIFIED S5).
  `processQueryKey` is the sent message's id (for read status and recall).
- **Why not the `sessionWebhook`.** It works only until `sessionWebhookExpiredTime`, and only to
  answer. The developerpedia example also sends the access token with it (VERIFIED S2). The
  OpenAPI writes any time the person has a 1:1 chat with the bot. That covers both a turn's answer
  and what Ducter starts itself (§3 of channels.md), so one path is enough (INFERRED).
  `robot.oto.notExist` ("no valid direct-message chat exists") is the error a send gets before the
  person has opened the chat (VERIFIED S5). Pairing makes the person write first, so it never comes
  up in practice.
- **Message types** (VERIFIED S7):

  | msgKey | msgParam |
  |---|---|
  | `sampleText` | `content` |
  | `sampleMarkdown` | `title`, `text` |
  | `sampleImageMsg` | `photoURL` (a URL or media id) |
  | `sampleActionCard` | `title`, `text`, `singleTitle`, `singleURL` |
  | `sampleActionCard2`–`5` | two to five vertical `actionTitleN` / `actionURLN` |
  | `sampleActionCard6` | two horizontal `buttonTitleN` / `buttonUrlN` |
  | `sampleFile`, `sampleAudio`, `sampleVideo` | `mediaId` and friends, from the media upload API |

  Markdown is "a subset": headings, quotes, bold, italic, links, images, `-` and `1.` lists, and
  line breaks need two spaces around `\n` (VERIFIED S7).
- **Ducter sends `sampleText` with `plainText()`** (the Feishu helper in `feishu.ts`: markers gone,
  a link's address kept after its label). There are two reasons (INFERRED). `sampleMarkdown` needs
  a `title`, which DingTalk shows as the notification preview, and Ducter would have to invent
  one. The markdown subset also has odd line breaks. A move to `sampleMarkdown` can come later,
  with its own test.
- **Length.** No official limit was found, apart from the error
  `invalidParameter.msgParam.tooLong`. A third-party article says 20,000 characters for text and
  5,000 for markdown (DOCUMENTED, S7's search result). Ducter uses `maxText: 5000`, a cautious
  limit, and lets the hub split longer messages (INFERRED).
- **Buttons.** The action cards' buttons only open URLs. A tap does not come back to the bot
  (VERIFIED S7). Callback buttons need DingTalk's interactive cards, whose callback topic
  `/v1.0/card/instances/callback` is "待完善" in the protocol doc (VERIFIED S1). So
  `buttons: false`: the hub asks for a typed **好 / 先等等**, as in Feishu. A URL button for
  **在 Ducter 里看看 / Open in Ducter** (`sampleActionCard` `singleURL`) is a small later step
  (todo).
- **Edit.** There is no edit for these messages. The sibling page "batch recall" recalls within
  24 h, at most 20 keys at once (DOCUMENTED, search result citing help.dingtalk.io). So
  `edit: false`, which means no status line, as in WeChat. DingTalk's AI cards stream and update,
  and they are a later step.

### 1.5 Limits and what a free organization can do

- **Rate.** Calls are limited globally per API (no number given) and per public egress IP
  (10,000 calls in 20 s across all APIs, then a 5-minute block). `errcode 90002` means the global
  limit; back off 1 s, 2 s, 4 s (VERIFIED S9). The send answers `flowControlledStaffIdList`, and
  the error codes `send.too.fast` and `send.byToken.tooFast` exist (VERIFIED S5). Ducter maps
  any of these to `RetryAfter` (1 s, then doubling, as the outbox already does).
- **Monthly quotas: not verified.** A 2023 forum post says Webhook and Stream pushes went from
  free and unlimited to 5,000 a month on the free edition and 50,000 on Professional. It links
  three official notices, among them "Webhook&Stream 免费转商业化公告" at
  `open.dingtalk.com/document/orgapp/webhook-stream-free-to-commercialization-announcement`, and
  says internal-app API calls were capped the year before (DOCUMENTED S10). I could not read the
  notices: the page is JavaScript-only, and the `.io` copy is a 404. One person's DMs are tens of
  messages a day (INFERRED), which fits 5,000 a month but not with much room. **The live check
  must read the console's own quota page.** If a quota exists, the docs and Settings say so in one
  line. Ducter must map the quota-exceeded error to `blocked` with words, never a retry loop.
- **Who can make the app.** Anyone can create a DingTalk organization (团队) from the app at no
  cost, and its creator is its main admin (INFERRED: DingTalk's general product; not on a page read
  today). The developer console asks for admin or developer rights. S2 points to a "grant admin"
  guide when the console is out of reach (DOCUMENTED S2). Settings says: **if you can't open the
  console, ask your organization's admin, or create your own team in DingTalk** (INFERRED).

### 1.6 The console steps a person does (the in-app guide)

From S2 (the Chinese labels) and S8 (the English ones). **Owed:** each label checked once in the
real console (`todo.md`), as was owed for Feishu.

1. Open the **开发者后台 / developer console** (`https://open-dev.dingtalk.com`), sign in, choose
   the organization, open **应用开发 / App Development**, and **创建应用 / Create App** (a name and
   a one-line description).
2. Under **机器人与消息推送 / Bot & Message Push** (S8 calls it App Capabilities › Bots), turn on
   **机器人配置 / Bot configuration**. Fill in the name, icon, summary and description, choose
   **Stream 模式 / Stream mode** as the receiving mode, and **发布 / Publish** the bot.
3. Under **权限管理 / Permissions**, add **`qyapi_robot_sendmsg`** (VERIFIED S5 names the scope;
   the menu label is INFERRED).
4. Publish the app version with yourself in its availability (**版本管理与发布 / Version management
   and release**, **可见范围 / visibility**). S8 says the bot publish alone is not enough
   (VERIFIED). The exact labels are INFERRED.
5. Under **应用信息 / App Info** (凭证与基础信息), copy the **Client ID** and **Client Secret**
   and paste them into Ducter (VERIFIED S2).
6. **获得口令 / Get a code**. In DingTalk, search for the bot's name, open its chat and send the
   code. No documented deep link opens an internal bot's chat (none found; INFERRED), so the step
   has words and no button, unlike Feishu's applink.

### 1.7 Identity and what is refused

- **The one person.** The code pairs `senderStaffId` (the linked account's `id` and `chat`).
  `senderNick` becomes the linked name: **和 {name} 连着 / Linked to {name}**, not Feishu's nameless
  line.
- **Refused or ignored:**
  - `conversationType !== "1"` (any group): silence.
  - A message with no `senderStaffId`: it cannot be answered by the OpenAPI, so it is ignored and
    a note is logged (INFERRED: a DM from an org member always carries it; a live run checks it).
  - Anyone but the linked staff id: silence plus the once-a-day stranger line (the hub's rule).
  - Any frame that is not the bot topic, or `SYSTEM`.
  - A message whose `robotCode` differs from the stored one, once one is stored.
- **Ducter never** subscribes to org events, reads the address book, uses a custom (webhook) bot,
  sends as the person, or asks for any scope beyond `qyapi_robot_sendmsg`.
- `senderCorpId` against `chatbotCorpId` is not used as a gate. Both are encrypted in different
  ways in some cases (S4 marks `chatbotCorpId` encrypted). The linked-id check is the gate already
  (INFERRED).

## 2. WeCom (企业微信)

### 2.1 Which bot: the smart bot (智能机器人) over the long connection

- **There are two programmable routes.** One is a self-built app (自建应用) with a callback URL
  (S16). The other is a **smart bot (智能机器人)** in **API mode**, which is either a callback URL
  or a **long connection** (VERIFIED S11, S13). The two smart-bot modes exclude each other: picking
  the callback URL ends the long connection, and the other way round (VERIFIED S11).
- **The long connection needs no public address, no Token and no EncodingAESKey.** "长连接模式无需
  填写 URL、Token 或 Encoding-AESKey" (VERIFIED S14). "长连接模式**无需对消息加解密**" (VERIFIED S11).
- **Any member can make one.** An admin goes to **安全与管理 › 管理工具 › 智能机器人 › 创建机器人**.
  A member, in the WeCom app, goes to **工作台 › 智能机器人应用 › 创建机器人**, then **手动创建** if
  the AI page opens first, then **API 模式创建** (VERIFIED S14). This matters: an employee whose
  company uses WeCom can set it up without asking IT. A fresh user can also register a WeCom
  organization of their own. That registration is free (INFERRED: WeCom's general product; whether
  an unverified (未认证) organization may use smart bots was not found, so a live check owes it).
- **Credentials.** **Bot ID** and **Secret**. The Secret appears behind **点击获取 / Get**
  (VERIFIED S14). They are not the callback mode's Token and EncodingAESKey (VERIFIED S11).

### 2.2 The long-connection wire (VERIFIED S11 unless marked)

- **URL.** `wss://openws.work.weixin.qq.com`. A private deployment has its own, shown in its admin
  console (DOCUMENTED S15). Ducter keeps it injectable (`base`) and does not offer private
  deployments in Settings.
- **Frames** are JSON text: `{cmd, headers: {req_id}, body}`. Answers are
  `{headers: {req_id}, errcode, errmsg}`.
- **Subscribe.** `{cmd: "aibot_subscribe", headers: {req_id}, body: {bot_id, secret}}`. `errcode 0`
  with `errmsg "ok"` is success. Subscribing is rate-protected, so it happens once per connection
  and never in a tight loop.
- **Heartbeat.** `{cmd: "ping", headers: {req_id}}` about every **30 s**. A connection with no
  heartbeat for long is closed.
- **One connection per bot.** A new subscribe kicks the old connection, and the old one first gets
  `aibot_event_callback` with `event.eventtype: "disconnected_event"`. For high availability the
  page says primary/standby, never two at once. **This is Ducter's `conflict`.** On
  `disconnected_event`, the adapter stops, reports `trouble("conflict")`, and does **not**
  reconnect. Without that, two homes on one bot would kick each other forever (INFERRED, the
  design; it matches Telegram's 409 handling).
- **Pushes.**
  - `aibot_msg_callback`: `body` has `msgid`, `aibotid`, `chatid` (groups only), `chattype`
    (`single` | `group`), `from.userid`, `msgtype` (`text`, `image`, `mixed`, `voice`, `file`,
    `video`) and the matching object.
  - `aibot_event_callback`: `body.event.eventtype` is `enter_chat` (the first time today the user
    opens the 1:1 chat), `template_card_event`, `feedback_event` or `disconnected_event`.
- **Replies and pushes.**

  | cmd | When | Body |
  |---|---|---|
  | `aibot_respond_msg` | answering a message callback, echoing its `req_id`, within 24 h | `msgtype`: `stream`, `markdown`, `template_card`, `file`, `image`, `voice`, `video` (**no plain `text`**) |
  | `aibot_respond_welcome_msg` | within 5 s of `enter_chat` | a welcome message |
  | `aibot_respond_update_msg` | within 5 s of `template_card_event` | `{response_type: "update_template_card", template_card}` |
  | `aibot_send_msg` | any time after the user once wrote in that chat | `{chatid: <userid for a 1:1>, chat_type: 1, msgtype: "markdown", markdown: {content}}` (or `template_card`) |

  The `req_id` rules: a reply echoes the callback's `req_id`. Every refresh of one stream reuses it.
  Ducter mints its own for subscribe, ping and `aibot_send_msg`.
- **Streams are the only edit.** The same `stream.id` is sent again with `finish: false` to
  refresh. `finish: true` ends it. All refreshes must happen within 10 minutes of the first.
  "长连接模式下没有流式刷新回调": the developer pushes refreshes itself.
- **Limits.**
  - Replies and pushes together: **30 a minute and 1,000 an hour per conversation**.
  - Media uploads: 30 a minute and 1,000 an hour per bot, 512 KB chunks, up to 100 chunks; an
    upload lives 3 days.
  - Markdown `content`: at most **20,480 bytes**.
- **Media in.** `image.url` and `file.url` are valid for 5 minutes and encrypted with AES-256-CBC
  (PKCS#7; the IV is the first 16 bytes of `aeskey`). The key is the message's own `aeskey`.
  A file can be up to 100 MB (VERIFIED S11, S12).
- Not stated: the error codes beyond `errcode 0`, whether `aibot_send_msg`'s answer carries a
  message id, and the exact frequency-limit errcode. The adapter treats a non-zero `errcode` on a
  send as `refused`, unless a live run maps codes to `token`, `blocked` or `RetryAfter` (INFERRED).

### 2.3 A received message (VERIFIED S12)

- `from.userid` is "plaintext if the bot's creator is a super admin. Otherwise it is encrypted".
  The page says it can be converted through the self-built-app docking doc. Ducter needs no
  conversion: the encrypted userid is stable per bot and is what `aibot_send_msg` takes as
  `chatid` (INFERRED; **the live check's first question**).
- **There is no sender name** in the callback. The linked line is
  **和你的企业微信连着 / Linked to your WeCom**, as Feishu's is.
- `text.content`; `mixed.msg_item[]` (text and image parts); `voice.content` (already transcribed);
  `image.url` / `file.url` (encrypted, 5 minutes). There is no separate mention field. In a group,
  `@Bot` is inline in the text.
- `quote` mirrors the quoted message's content and **carries no message id**. Ducter's hub maps a
  reply by the service's id of a message it sent. So a WeCom quote cannot become a D236 reply
  without matching on text, which "model judges, code guards" rules out as a meaning guess.
  **Owed.** The words still arrive as a plain message (INFERRED).
- `msgid` is "the unique id of each callback; use it to de-duplicate, since retries can repeat".

### 2.4 Sending

- **Ducter sends every part with `aibot_send_msg`**, `chat_type: 1`, `chatid` = the linked userid,
  `msgtype: "markdown"`. Two reasons (INFERRED). It works for a turn's answer and for what Ducter
  starts itself alike, so one path covers both. And `aibot_respond_msg` has no plain-text type and
  needs the callback's `req_id` kept for 24 h.
- **The partner's light Markdown goes through as markdown.** WeCom renders "common markdown"
  (markdown v2: headings, emphasis, lists, quotes, links, code, tables) (VERIFIED S13). The
  adapter escapes nothing beyond what `format.ts`'s parse needs, and keeps a link as `[label](url)`
  (INFERRED; the live check looks at a table and a code block).
- **maxText.** 20,480 UTF-8 bytes; a CJK character is 3 bytes. `caps.maxText` counts UTF-16
  units, so 6,000 keeps the worst case under the limit (6,000 × 3 = 18,000 bytes, plus room for
  `{name}：` and links) (INFERRED, arithmetic).
- **The id a send returns.** The page shows no message id in the answer. The adapter returns its
  own `req_id`, which is unique and good for the outbox's bookkeeping. It never edits by it
  (INFERRED).
- **No reply window** in caps. Unlike WeChat's ClawBot, `aibot_send_msg` needs only that "the user
  has once sent a message in this chat", with no stated time limit (VERIFIED S11). The 24 h window
  applies to `aibot_respond_msg` only. If a live run shows a window for `aibot_send_msg` too, the
  adapter gains `replyWindowMs`, and `hub.reach()` already handles it (INFERRED).
- **Rate.** 30 a minute per conversation is under the outbox's 1 s gap only just: 60 a minute
  would be possible in a burst. The WeCom adapter declares nothing new. Instead `createWecom` keeps
  a small per-chat budget: at most 25 sends in any 60 s, and a send over it throws `RetryAfter`
  for the time left (INFERRED, the design; 25 leaves headroom).
- **Welcome.** `enter_chat` could get a welcome within 5 s. Ducter sends none. It never speaks
  before the person, and a welcome would cost a message of the budget (INFERRED; consistent with
  "silence means success").

### 2.5 The console steps (the in-app guide; VERIFIED S14 unless marked)

1. In the WeCom app, open **工作台 / Workbench › 智能机器人 / Smart bots › 创建机器人 / Create bot**.
   If an AI page opens first, press **手动创建 / Create manually**, then **API 模式创建 / Create in
   API mode**. (An admin can do the same in the admin console: **安全与管理 › 管理工具 › 智能机器人**.)
2. Name the bot (the partner's name is a good choice). Under **可见范围 / Visible to**, add
   yourself. **保存 / Save**.
3. Under **API 配置 / API settings**, choose **使用长连接 / Use a long connection**.
4. Copy the **Bot ID**. Press **点击获取 / Get** beside Secret, copy the **Secret**, and paste
   both into Ducter.
5. **获得口令 / Get a code**. Find the bot in WeCom's **通讯录 / Contacts › 企业创建的 / Created by
   the organization**, press **发消息 / Message** and send it the code (VERIFIED S14 names the
   place).

The English labels above are my translations (WeCom's English UI was not read; INFERRED). The
live check records the real ones.

### 2.6 Why not the self-built app (自建应用), and how Ducter's ways to be reachable fit

- A self-built app receives messages only at a **callback URL** that is "publicly accessible" and
  answers GET (verification) and POST (VERIFIED S16).
  - The callback must answer the verification within 1 s and a message within 5 s.
  - The callback is signed and encrypted. `msg_signature` is the SHA-1 of the sorted token,
    timestamp, nonce and `msg_encrypt`. The AES key is `Base64_Decode(EncodingAESKey + "=")` (32
    bytes). The cipher is AES-256-CBC with the IV from the key's first 16 bytes and PKCS#7 padding
    to 32. The plaintext is 16 random bytes, then a 4-byte network-order length, then the XML, then
    the `receiveid` (the corpid), which must be checked (VERIFIED S16).
  - The credentials are **corpid, agentid, Secret, Token, EncodingAESKey** (DOCUMENTED S17).
- Calling the API from a self-built app needs **企业可信IP / trusted IPs**. Without them the answer
  is `60020 not allow to access from your ip` (DOCUMENTED S17). **Adding a trusted IP first needs
  a verified trusted domain whose ICP filing subject is the company** or an affiliate, proved by a
  file at the domain's root (DOCUMENTED S17, Dify).
- How Ducter's ways to be reachable (`design/system.md`, Reaching it, D228/D265) fare:

  | Way | Callback URL | Trusted IP | Verdict |
  |---|---|---|---|
  | Tailscale (`ducter tailscale`) | No. A tailnet address is not reachable from WeCom's servers | No fixed public egress | Fails |
  | Own domain (`ducter domain`) | Yes, if public and on 80/443 | Only a server with a fixed IP; the domain must be ICP-filed **under the organization's own subject** | Works only for a company that owns and filed the domain and runs Ducter on a fixed-IP server |
  | Cloudflare tunnel (`ducter anywhere on`) | Yes (public HTTPS) | The home's egress is the person's ISP, not fixed; and the tunnel's domain is not ICP-filed under the WeCom organization | Fails the trusted-IP step |
  | SSH tunnel | No | No | Fails |

  So the self-built app is an IT department's integration, not a person's. The smart bot's long
  connection gives the same 1:1 window with none of it (INFERRED, from the rows above).
- Ducter never asks for corpid, agentid, Token or EncodingAESKey, and Settings never mentions them.

### 2.7 Identity and what is refused

- **The one person.** The code pairs `from.userid` (the linked account's `id` and `chat`). The name
  is empty, so the linked line is the nameless one.
- **Refused or ignored:**
  - `chattype !== "single"`: silence.
  - Anyone but the linked userid: silence plus the once-a-day line.
  - `aibotid` other than this bot's.
  - Every event except `disconnected_event` (conflict). `enter_chat`, `template_card_event` and
    `feedback_event` are noted and dropped.
  - A frame whose `cmd` is unknown.
- **Ducter never** uses the callback mode, asks for a corpid, reads contacts, or answers in a
  group. It never sends `to_ai_assistant` (WeCom's own assistant hand-off) (INFERRED).

## 3. Mapping onto `port.ts` and the Feishu adapter

| Piece | Feishu (today) | DingTalk | WeCom |
|---|---|---|---|
| `kind` | `"feishu"` | `"dingtalk"` | `"wecom"` |
| Inbound transport | `POST /callback/ws/endpoint` → WS, protobuf frames | `POST /v1.0/gateway/connections/open` → WS `?ticket=`, JSON frames | WS to a fixed URL, JSON frames, `aibot_subscribe` |
| Ack | protobuf echo + `{"code":200}` within 3 s | JSON `{code:200, headers:{messageId}, data:'{"response":null}'}` | none (pushes are not acked; replies answer by `req_id`) |
| Keep-alive | client ping every `PingInterval` | answer the server's `SYSTEM ping` with its `opaque` | client `ping` every 30 s |
| Reconnect | new endpoint, backoff | new ticket on `disconnect` or close, backoff | backoff; **not** after `disconnected_event` (conflict) |
| Token | `tenant_access_token` | `oauth2/accessToken` (7,200 s) | none (the socket is the auth) |
| Send | `im/v1/messages` text | `robot/oToMessages/batchSend` `sampleText` | `aibot_send_msg` `markdown` |
| Bot info at start | `bot/v3/info` (name, open_id, activate_status) | none: `{id: clientId, name: ""}` | none: `{id: botId, name: ""}` |
| `caps.buttons` | false | false | false |
| `caps.edit` | true | **false** | **false** (streams later) |
| `caps.typing` / `files` / `silent` | false / false / false | false / false / false | false / false / false |
| `caps.maxText` | 20,000 | 5,000 | 6,000 |
| `replyWindowMs` | none | none | none (live check) |
| Identity | `open_id`, no name | `senderStaffId`, `senderNick` | `from.userid`, no name |
| D236 quote | `parent_id` | none documented | `quote` has no id: owed |
| Open-chat link | applink | none (words) | none (words) |
| Store (`ChannelRec`) | `token` = App Secret, `appId`, `domain` | `token` = Client Secret, `appId` = Client ID, **`robotCode?`** | `token` = Secret, `appId` = Bot ID |
| `channel_connect` fields | `appId`, `appSecret`, `domain` | `appId`, `appSecret` (no new protocol field) | `appId`, `appSecret` |
| Trouble mapping | codes → token / setup / blocked / RetryAfter | `invalidClientIdOrSecret` → token; `chatbotId.notAllow.sendOTO`, `invalidParameter.robotCode.notExsit`, missing `qyapi_robot_sendmsg` → setup; `send.forbidden`, `staffId.notExisted`, `invalidStaffIdList` → blocked; `90002`, `send.too.fast`, `flowControlledStaffIdList` → RetryAfter | subscribe `errcode ≠ 0` → token; `disconnected_event` → conflict; send `errcode ≠ 0` → refused (codes owed) |

**What is reused unchanged.**

- `hub.ts`: pairing codes, stranger silence, routes, quiet hours, one claim, the card policy (no
  buttons: the typed 好 / 先等等), Open in Ducter, partner prefixes `{name}：` (D516), `redact`.
- `outbox.ts`: one line per chat, the 1 s gap, `RetryAfter`.
- `store.ts`: the file, 0600, and the code shape.
- `format.ts`: `parseMarkdown` and splitting.
- `feishu.ts`'s exported `plainText()`, which DingTalk uses.

**What is new:**

1. Two adapters (`dingtalk.ts`, `wecom.ts`), each a little smaller than `feishu.ts` (no protobuf).
2. Two kinds through every union. Those are `ChannelKind`, `CHANNEL_KINDS`, the store's `File`,
   the hub's `make`, `connect`, `code`, `view` and the `clientId` regex, `ws.ts`'s kind parse,
   `partner.ts`'s `chat` union and app-name table, and the Go mirrors.
3. `ChannelRec.robotCode`.
4. WeCom's per-chat send budget.
5. The Settings rows.

`hub.connect`'s Feishu branch should become one branch for the three "two pastes" apps. It differs
only in the validator, the domain, and which fields survive a same-bot reconnect. That beats
pasting two more copies (INFERRED; a refactor kept inside the branch, with Feishu's tests as its
guard).

## 4. The tests to write, with fakes only

`packages/core/test/fake-dingtalk.ts` (modelled on `fake-feishu.ts`, `Bun.serve` on port 0):

- `POST /v1.0/oauth2/accessToken` checks `appKey` and `appSecret`, answering
  `{accessToken, expireIn}` or `400 {code:"invalidClientIdOrSecret"}`.
- `POST /v1.0/gateway/connections/open` checks the body (`clientId`, `clientSecret`, exactly one
  `CALLBACK` subscription to `/v1.0/im/bot/messages/get`, a `ua`). It returns
  `{endpoint: "ws://127.0.0.1:<port>/connect", ticket}` and keeps the ticket single-use.
- WS `/connect?ticket=` refuses a reused or unknown ticket. The fake has `push(msg)` (a CALLBACK
  frame), `ping()` (a SYSTEM ping with an `opaque`) and `disconnect()` (a SYSTEM disconnect, then a
  close after a short wait). It records every ack.
- `POST /v1.0/robot/oToMessages/batchSend` records `{robotCode, userIds, msgKey, msgParam}` and
  answers a `processQueryKey`.
- Failures can be injected: a status and body per path, and `flowControlledStaffIdList`.

`packages/core/test/channels-dingtalk.test.ts` checks:

1. Connect tests Client ID and Secret: a bad pair is `token`, and nothing stays connected. A good
   pair registers with exactly the bot topic and opens the socket.
2. Pairing. The code from `senderStaffId` links that person with `senderNick` as the name. A
   second sender and a `conversationType: "2"` message get silence, and the stranger line shows
   once.
3. A DM is a `user_msg` with `via: "dingtalk"` and `clientId: dingtalk:<staffId>:<msgId>`. The
   answer goes out by `batchSend` as `sampleText` whose `content` is plain text (a link keeps its
   address), to `userIds: [staffId]`.
4. `robotCode` is learnt from the first message and used from then on (the Client ID before that).
5. Every CALLBACK is acked with `code: 200`, the same `messageId` and `data: '{"response":null}'`.
   A SYSTEM ping is answered with its `opaque`. A `disconnect` leads to a new registration with a
   fresh ticket, and the old ticket is never sent again.
6. A repeated `msgId` is logged once.
7. A reversible card asks for a typed 好, and the typed 好 decides it. There is no edit (caps).
8. `flowControlledStaffIdList` and `90002` back off and retry. `chatbotId.notAllow.sendOTO` shows
   as `setup` in words, not as a refused key.
9. An `audio` message arrives as its `recognition` text. A `picture` arrives as `[picture]`, and
   its `downloadCode` is never fetched.
10. No log line or error message carries the secret or the access token. The test greps the
    captured console.

`packages/core/test/fake-wecom.ts` (a WS-only `Bun.serve`):

- It checks the first frame is `aibot_subscribe` with `bot_id` and `secret`, answering `errcode 0`
  or `40001`-style refusal (the code is made up and named as such).
- It answers `ping`.
- It has `push(body)` (an `aibot_msg_callback` with a fresh `req_id`), `event(type)` and
  `kick()` (`disconnected_event`, then a close).
- It records `aibot_send_msg` frames and can answer a non-zero `errcode` on demand.

`packages/core/test/channels-wecom.test.ts` checks:

1. A refused subscribe is `token`, and nothing stays connected.
2. Pairing by `from.userid`, with the nameless linked line. A `chattype: "group"` message and a
   second userid get silence.
3. A DM is a `user_msg` with `via: "wecom"` and `clientId: wecom:<userid>:<msgid>`. The answer is
   `aibot_send_msg` with `chat_type: 1`, `chatid` = userid and `msgtype: "markdown"`.
4. A ping goes out on the injected interval (`pingMs`).
5. `kick()` makes the state `cant_connect · conflict`, and the adapter does not reconnect within
   several backoff periods.
6. A plain close (no kick) reconnects and subscribes again.
7. A repeated `msgid` is logged once. `mixed` arrives as its text parts plus `[picture]`, and
   `voice` arrives as its `content`.
8. The 26th send to one chat within 60 s waits (`RetryAfter`). The fake clock or a short window is
   injected.
9. A long answer is split under 6,000 UTF-16 units, and every part is ≤ 20,480 UTF-8 bytes.
10. No log line carries the secret.

The rig and e2e also change:

- `channels-rig.ts` gains `dingtalk` and `wecom` in its `make` and `pair`.
- `channels-e2e.test.ts`'s order assertion becomes
  `["telegram", "slack", "feishu", "dingtalk", "wecom", "wechat"]`.
- `channels-partners.test.ts` gets one prefix case per new kind (the `{name}：` line, since neither
  can show a per-message face).

The web and Mac tests mirror Feishu's (§5 steps 8–9). None of them uses a real account, and no
test reaches the internet.

## 5. Build brief (for dsh): DingTalk first, then WeCom

Each step names files. Words in Settings come from the tables in step 6. Run the change loop
(AGENTS.md): this brief is the evidence. The decision is recorded as **D-PENDING** and numbered
only in the branch's own added lines when merged.

### Phase A: DingTalk

1. **Protocol.**
   - `packages/protocol/src/channels.ts`: add `"dingtalk"` to `ChannelKind`. `CHANNEL_KINDS`
     becomes `["telegram", "slack", "feishu", "dingtalk", "wechat"]` (and `"wecom"` after
     `"dingtalk"` in phase B). This order is the Settings order: work apps together, WeChat last.
   - Extend the head comment, and the `reason: "setup"` comment ("DingTalk: the bot or its send
     permission isn't set up").
   - Mirror in `apps/desktop/internal/protocol/channels.go` (the `Kind` comment). No new frame
     fields: `channel_connect` carries `appId` (the Client ID) and `appSecret` (the Client Secret).
   - `packages/protocol/test`: the kinds list.
2. **Adapter.** `packages/core/src/channels/dingtalk.ts`: `createDingtalk({clientId, clientSecret, robotCode?, onRobotCode, base?, fetch?, WebSocket?, backoffMs?})`.
   - `start` does the following in order:
     1. Get the access token (a refusal is `token`).
     2. Register with `gateway/connections/open`. A refusal there is `setup` only if the token
        passed.
     3. Return `{id: clientId, name: ""}`.
     4. Run a connect loop like Feishu's: a fresh ticket on every reconnect, backoff doubling to
        60 s, and `trouble(undefined)` on open.
   - Frames: a CALLBACK on the bot topic is parsed, filtered (§1.7) and turned into an
     `InMessage`, then acked. Ack after the message is handled or after 2.5 s, whichever comes
     first, as Feishu does. SYSTEM ping is answered. SYSTEM disconnect leads to a reconnect.
     Anything else is acked and dropped.
   - `send` goes through `batchSend` with `sampleText` and `plainText()`, and returns
     `processQueryKey`.
   - `edit` throws `ChannelError("refused")`. It is never called, because `caps.edit` is false.
   - `typing` and `answerTap` are no-ops. `sendFile` throws a refusal ("files aren't sent yet").
   - Errors follow §3's mapping. No error text carries a token or a URL with one.
   - `caps`: `{buttons:false, edit:false, typing:false, files:false, as:false, maxText:5000, maxDownload:0, maxUpload:0, silent:false}`.
   - Export `DINGTALK_TOPIC`, `DINGTALK_SCOPES = ["qyapi_robot_sendmsg"]`,
     `DINGTALK_CONSOLE = "https://open-dev.dingtalk.com"` and `DINGTALK_MAX_TEXT`.
3. **Store, hub, index.**
   - `store.ts`: `dingtalk?: ChannelRec` and `robotCode?: string` on `ChannelRec`, with its comment.
   - `index.ts`: export it.
   - `hub.ts`:
     - `make` gets a `dingtalk` case; `onRobotCode` does `store.patch("dingtalk", {robotCode})`.
     - Fold the Feishu connect branch into one "two pastes" branch with a per-kind validator.
       DingTalk takes a Client ID of 6–64 letters, digits, `_` or `-` and a secret of at least 16
       characters (INFERRED shapes; loose on purpose, and the server is the judge).
     - A same-bot reconnect keeps `linked`, `strangerAt`, `hinted`, `with` and `robotCode`.
     - `code()` gives no link for dingtalk.
     - The `/^(telegram|slack|feishu|dingtalk|wechat):/` regex.
     - The deps hook `dingtalk?: {base, fetch, WebSocket, backoffMs}`.
   - `ws.ts`: the kind parse.
4. **Partner.**
   - `packages/partner/src/partner.ts`: the `chatVia` check and the `chat` union gain
     `"dingtalk"`; the app-name table gets `dingtalk: "DingTalk"`.
   - This is model-facing context but not `persona.ts` and not a tool name or description, so D175
     does not require an eval. Run `bun test packages/partner/test/tool-budget.test.ts` to confirm.
   - Add `via?: "dingtalk"` to `eval/scenarios.ts`'s union only if a scenario uses it. None is
     needed.
5. **Tests.** §4's fake and suite, plus the rig and e2e edits. Run `bun run typecheck` and
   `bun test packages/core/test/channels-*.test.ts`. Full suites run in CI on a draft PR
   (`.shots/ops/pr-ci.sh`), not locally.
6. **Settings, web.** `apps/web/src/channels.tsx` and `apps/web/src/i18n-channels.ts`, with the
   same keys in `apps/desktop/internal/i18n/channels.go`:
   - Load `.claude/skills/ducter-ui/SKILL.md` first. Only shared controls: `Step`, `Field`,
     `LinkBtn`, `Btn`, `Foot`, `Row`, `Head`, `Resting`, `ForgetFoot`, `code.chat-chip`. No new
     control.
   - Add a `TwoPasteSetup` table-driven component for dingtalk (and wecom later): steps, chips,
     the console link, and two `Field`s.
   - Feishu keeps its own component because of the domain `Seg`.
   - `chatName` gets `dingtalk → t("chats.dingtalk")`. The `ready` and `go` branches send `appId`
     and `appSecret`.
   - `linkedWho` uses `chats.linked.who` with `senderNick`. The `Link` code row has `chats.dt.code`
     and `chats.dt.find`, and no open button (there is no link).
   - `needsTokens` includes `reason === "setup"` for dingtalk.
   - The zh/en words:

   | key | zh | en |
   |---|---|---|
   | `chats.dingtalk` | 钉钉 | DingTalk |
   | `chats.dt.who` | 这是你在钉钉里自己的应用：你们的话经过钉钉，组织的管理员可能看得到。我不替你给别人发消息。 | This is your own app in DingTalk: your words go through DingTalk, and your organization's admins may be able to see them. I never message anyone as you. |
   | `chats.dt.step1` | 打开钉钉开发者后台，选你的组织，在「应用开发」里创建一个应用。 | Open DingTalk's developer console, choose your organization, and create an app under App Development. |
   | `chats.dt.step1.none` | 打不开？请组织的管理员给你开发者权限，或在钉钉里建一个自己的团队。 | Can't open it? Ask your organization's admin for developer access, or create a team of your own in DingTalk. |
   | `chats.dt.open` | 打开钉钉开发者后台 | Open DingTalk's console |
   | `chats.dt.step2` | 在「机器人与消息推送」里打开机器人配置，消息接收模式选「Stream 模式」，然后发布。 | Under Bot & Message Push, turn on the bot, choose Stream mode for receiving messages, and publish it. |
   | `chats.dt.step3` | 在「权限管理」里加上这个权限： | Under Permissions, add this one: |
   | `chats.dt.step4` | 在「版本管理与发布」里创建版本并发布，可见范围里选上你自己。 | Under Version Management & Release, create and publish a version; add yourself to who can see it. |
   | `chats.dt.step5` | 在「应用信息」里拷贝 Client ID 和 Client Secret，贴在这里。 | Under App Info, copy the Client ID and Client Secret and paste them here. |
   | `chats.dt.id` | Client ID | Client ID |
   | `chats.dt.secret` | Client Secret | Client Secret |
   | `chats.dt.code` | 在钉钉里搜「%s」，打开和它的对话，把这个口令发给它： | In DingTalk, search for “%s”, open your chat with it and send it this code: |
   | `chats.dt.find` | 找不到？确认上一步的版本已经发布，可见范围里有你。 | Can't find it? Check that the version is published and you're in who can see it. |
   | `chats.bad.setup.dt` | 应用还没设置好：检查机器人是不是 Stream 模式、权限和版本都发布了。 | The app isn't set up yet: check that the bot uses Stream mode and that the permission and version are published. |

   - The chip in step 3 is `qyapi_robot_sendmsg`. Step 1 has the console link and
     `chats.dt.step1.none` as a `small.chat-have` under it.
   - `setfind.ts` and `setfind.go` get `{id: "dingtalk", page: "chats", key: "chats.dingtalk"}`.
7. **Settings, Mac.** `apps/desktop/internal/views/chats.go`:
   - `chatName` maps `dingtalk` to `a.L.T("chats.dingtalk")`.
   - Add a `twoPaste` spec table (console URL, step keys, chips, two field labels and
     placeholders) that `chatConnect` reads for dingtalk (and wecom later), next to Feishu's
     branch.
   - `chatConnectButton` sends `AppID` and `AppSecret`.
   - The `chatLink` code row and `chatCard`'s `needsTokens` change as on the web.
   - Overview's 也能找我 and the pane head read `chatName`, so nothing else changes (D666).
     Check `settings_home.go`'s table comment.
8. **Brand marks.**
   - Neither Simple Icons 13.21.0 nor LobeHub icons 1.75.0 or 1.106.0 has a DingTalk or WeCom
     mark (VERIFIED by listing both packages' files on jsDelivr today).
   - Follow D686's Feishu precedent in `design/art/LOGOS.md`: trace each product's own favicon
     (dingtalk.com; work.weixin.qq.com) to a few paths in the set's 24 viewBox, colours from the
     mark. Add it to `apps/web/src/brand/{dingtalk,wecom}.svg` and the Mac copy in
     `apps/desktop/internal/theme/art/brand/`, which `brand_test.go` keeps equal.
   - Register it in `brand.tsx` `SVGS` and `brandOf`. Also map the oo connector services
     `dingtalk` and `wecom_bot` in `brandOf` and `accounts.go`'s `brandOf`, so Accounts gains the
     same marks. Add a LOGOS.md row naming the source.
   - The marks are the owners' trademarks, used only to say which product a row is, beside its
     name, per D314 and LOGOS.md's rule. If a faithful trace is not ready, the group keeps the
     shared letter tile (**钉** / **D**, **企** / **W**), as Feishu's **F** did before D686.
     Never draw a look-alike.
9. **UI review.**
   - Shots go to `.shots/dingtalk/`: Mac 1280 and 900, web 1400, 390 and 320, zh and en, light and
     dark.
   - States to shoot: resting, steps open, a refused key, setup, a code, linked, a stranger, and
     disconnect asking in place.
   - Do the 2x crops of the tile and the chips. Self-critique per the skill before reporting.
   - The web tests to touch: `apps/web/test/settings-setpolish3.test.ts`, `setfind.test.ts` and
     `conntrue.test.ts` (the chat list), with a new kind case in each.
   - The Go tests: `chats_shots_test.go`, `setfind_test.go` and `setpolish3_test.go`.
   - Run `bun run build:web`, then `gofmt`, `go vet` and the touched Go tests.
10. **Docs and design.**
    - `docs/chat-apps.md`:
      - The description and the intro list name DingTalk.
      - Add a **Connect DingTalk** section in Feishu's shape: the six steps of §1.6 in user words,
        the "no buttons, reply 好 / ok" line, and the direct-messages-only line.
      - Privacy gets "In a work DingTalk, your organization's admins may be able to see what's
        said".
      - Under "Not yet", list DingTalk group chats, pictures, files and buttons.
      - Leave out the quota line unless the live check verifies it.
    - `design/channels.md`:
      - The title and status list it.
      - Add **§15 DingTalk, the person's own internal app over Stream (D-PENDING)**: the moment,
        the route, the frames, the window, no buttons or edits, the card, the same rules, and not
        verified.
      - Add `dingtalk.ts` to §7.
    - `design/settings.md`: a short DingTalk section after Feishu's.
    - `design/product-model.md`: glossary rows for 钉钉 / DingTalk and 企业微信 / WeCom as chat apps.
    - `design/scenarios.md`: the chat-apps scenario's status.
    - `design/todo.md`, under Chat apps:
      - the live check (§6);
      - quotas;
      - `sampleMarkdown`;
      - a URL action card for Open in Ducter;
      - interactive-card buttons;
      - pictures and files by `downloadCode`;
      - quotes;
      - groups;
      - the `.io` deployment;
      - a per-partner app.
    - Run `bun scripts/check-links.ts` and `bun scripts/check-joins.ts`.
11. **Decision.** Add a `D-PENDING` row in `design/decisions.md`, in D622's shape:
    - who, felt before and after;
    - the route (internal app, Stream, two pastes, the OpenAPI send, `robotCode` learnt);
    - what is refused;
    - the caps;
    - the tests;
    - owed and not verified.
    - Then run `nmem m add` once it is merged and numbered.

### Phase B: WeCom (the same steps; only the differences)

1. **Protocol.** `"wecom"` in `ChannelKind`, after `"dingtalk"`, and its Go mirror. Again no new
   fields: `appId` is the Bot ID and `appSecret` the Secret.
2. **Adapter.** `packages/core/src/channels/wecom.ts`:
   `createWecom({botId, secret, url?, WebSocket?, backoffMs?, pingMs?, now?})`.
   - `start` opens the socket, subscribes, and waits for that `req_id`'s answer (≤ 10 s). An
     `errcode ≠ 0` is `token`; no answer is `network`. Then it returns `{id: botId, name: ""}`.
   - It pings every 30 s (`pingMs`) and keeps a `req_id → resolver` map for answers.
   - `aibot_msg_callback` is filtered (§2.7) and turned into an `InMessage`.
   - `disconnected_event` leads to `trouble("conflict")`, then a stop with no reconnect.
   - `send` is `aibot_send_msg` with markdown; it awaits its `req_id` answer and returns that
     `req_id`. The per-chat 25-in-60 s budget raises `RetryAfter`.
   - `caps`: `{buttons:false, edit:false, typing:false, files:false, as:false, maxText:6000, maxDownload:0, maxUpload:0, silent:false}`.
   - Export `WECOM_URL = "wss://openws.work.weixin.qq.com"` and `WECOM_MAX_TEXT`.
3. **Store, hub, ws, partner.** As in A3 and A4, with kind `wecom`.
   - The validator: Bot ID and Secret, each at least 6 non-space characters (INFERRED).
   - Same-bot reconnect keeps the link. `code()` gives no link.
   - The app name is `wecom: "WeCom"`.
   - The hub's `conflict` state already shows in words: the existing `chats.cant.conflict`
     (**另一个程序也在读这个机器人的消息，先关掉它再回来。**) fits as written, so no new key is needed.
     The card offers **连上 / Connect** again.
4. **Tests.** §4's WeCom fake and suite, plus the rig and e2e.
5. **Settings words** (web and Mac, through the same `twoPaste` table):

   | key | zh | en |
   |---|---|---|
   | `chats.wecom` | 企业微信 | WeCom |
   | `chats.wc.who` | 这是你在企业微信里自己的机器人：你们的话经过企业微信，企业的管理员可能看得到。我不替你给别人发消息。 | This is your own bot in WeCom: your words go through WeCom, and your organization's admins may be able to see them. I never message anyone as you. |
   | `chats.wc.step1` | 在企业微信里打开「工作台 › 智能机器人」，创建机器人；先出来的是 AI 页面的话，点「手动创建」，再选「API 模式创建」。 | In WeCom, open Workbench › Smart bots and create a bot; if an AI page opens first, choose Create manually, then Create in API mode. |
   | `chats.wc.step2` | 给它起个名字，可见范围里加上你自己，保存。 | Name it, add yourself to who can see it, and save. |
   | `chats.wc.step3` | 在「API 配置」里选「使用长连接」。 | Under API settings, choose Use a long connection. |
   | `chats.wc.step4` | 拷贝 Bot ID，点「点击获取」拿到 Secret，都贴在这里。 | Copy the Bot ID, press Get beside Secret, and paste both here. |
   | `chats.wc.id` | Bot ID | Bot ID |
   | `chats.wc.secret` | Secret | Secret |
   | `chats.wc.code` | 在企业微信的「通讯录 › 企业创建的」里找到「%s」，点「发消息」，把这个口令发给它： | In WeCom's Contacts, under Created by the organization, find “%s”, press Message and send it this code: |
   | `chats.wc.find` | 找不到？确认可见范围里有你。 | Can't find it? Check that you're in who can see it. |
   | `chats.wc.linked` | 和你的企业微信连着 | Linked to your WeCom |

   Step 1 has no console link: the setup is in the WeCom app. Its aside is a
   `small.chat-have` line, **管理员也可以在管理后台「安全与管理 › 管理工具 › 智能机器人」里建。/ An
   admin can also create it in the admin console under Security & Management › Tools › Smart
   bots.**
6. **Brand mark, UI review, docs, design and decision** as in A8–A11, with **Connect WeCom** in
   `docs/chat-apps.md`.
   - Say plainly in the docs that this is WeCom's **smart bot**, made in the WeCom app, with no
     server address to set up.
   - `channels.md` gets §16, which includes §2.6's table of why not the self-built app.
   - Update `design/todo.md`'s line 1451 ("WeCom's long-connection bot"): it is done and points to
     §16. The still-owed items move there:
     - stream replies as the status line (edit);
     - template-card buttons;
     - media by `aeskey`;
     - quotes;
     - groups;
     - a welcome on `enter_chat`, if ever.

### The D-PENDING entry (a draft for dsh to adapt)

> **D-PENDING. DingTalk and WeCom are chat apps like Feishu: the person's own internal-app bot
> over DingTalk's Stream mode, and the person's own WeCom smart bot over its long connection; two
> pastes each, direct messages from the one linked person only, no public address.**
>
> *Who:* the person whose team lives in DingTalk or WeCom, and the developer whose work is handed
> over there. *Before:* the partner is unreachable from their work chat. *After:* 顺滑, one more
> contact; 放心, nobody else is answered and nothing is said as them.
>
> **DingTalk.**
> - The route: `oauth2/accessToken`, then `gateway/connections/open` for the bot topic only, then
>   a WS with a one-time ticket. Each CALLBACK is acked with code 200 and `{"response":null}`;
>   pings are answered with their opaque; a disconnect means a new ticket.
> - Sending: `robot/oToMessages/batchSend` `sampleText` to `senderStaffId`, with `robotCode`
>   learnt from the first message.
>
> **WeCom.**
> - The route: `wss://openws.work.weixin.qq.com`, `aibot_subscribe {bot_id, secret}`, a ping
>   every 30 s. `aibot_msg_callback` with `chattype: single` only; sending is `aibot_send_msg`
>   markdown to the userid.
> - `disconnected_event` is a conflict, with no reconnect. 25 sends a minute per chat.
>
> **Both.**
> - No buttons (typed 好 / 先等等), no edits, no files yet.
> - Rejected: the WeCom self-built app (a public callback, a trusted IP behind an ICP-filed company
>   domain), DingTalk's custom webhook bot (no DMs) and HTTP mode (a public URL).
> - Evidence: research/252. Owed: the live checks (§6).

## 6. The live check (owed, for the author's own accounts; never run by an agent)

DingTalk:

1. The console's real labels, in the order of §1.6.
2. Whether `qyapi_robot_sendmsg` must be added by hand.
3. That `robotCode` in the message equals the Client ID.
4. That `senderStaffId` is present in a 1:1.
5. The idle timeout with no client ping.
6. The free organization's monthly Stream and API quotas, and the error code when one is over.
7. A 5,000-character text.
8. Whether DingTalk has a quote field.

WeCom:

1. A member-made bot (not a super admin's): that the encrypted `from.userid` works as
   `aibot_send_msg`'s `chatid`, and is the same across the person's phone and desktop.
2. Whether `aibot_send_msg` has a time window.
3. Its answer's fields.
4. The frequency errcode.
5. That an unverified organization can make a smart bot.
6. Markdown rendering of a table and a code block.
7. That a second home's subscribe really sends `disconnected_event`.

Both: the stranger line when a colleague writes, and the time to the first message after publish.

## Implications for Ducter

1. **Both fit the D622 shape with no public address**:
   - DingTalk through Stream mode on the person's own internal-app bot;
   - WeCom through the smart bot's long connection, which a plain member can create in the WeCom
     app.
   No callback, domain, tunnel or Tailscale is involved, so `where.md`'s reach choices are
   untouched.
2. **Build DingTalk first.** Its wire is Feishu's with JSON instead of protobuf, its send API is
   a plain OpenAPI with a token, and it gives the sender's name. WeCom is a WebSocket-only adapter
   with one new rule: a kicked connection is a conflict, never a reconnect loop.
3. **Neither has edits or buttons to start.**
   - The hub's WeChat and Feishu policy (typed 好 / 先等等, Open in Ducter, no status line) carries
     both unchanged.
   - Streams (WeCom), AI cards (DingTalk) and interactive cards are a later, shared step.
4. **The WeCom self-built app is out.** Its trusted-IP rule needs a company's ICP-filed domain,
   which no person's home has. Settings and docs never mention corpid, Token or EncodingAESKey.
5. **Honesty owed:** DingTalk's free-tier quotas and every console label are unverified. The
   docs claim nothing about quotas until a live run reads them.
6. **Marks.** No icon set has either mark. Trace the product's own favicon as D686 did for
   Feishu, else keep a letter tile.

## Summary

The partner can be a direct-message contact in DingTalk and WeCom without a public address.

**DingTalk.** The person makes an internal app (企业内部应用), turns on its bot in Stream mode, adds
`qyapi_robot_sendmsg`, publishes, and pastes the Client ID and Client Secret. The home then:

- gets an access token and registers at `gateway/connections/open` for the bot topic;
- opens the WebSocket with a one-time ticket;
- acks each bot message with `{code:200, data:'{"response":null}'}` and answers pings;
- sends with `robot/oToMessages/batchSend` (`sampleText`) to the sender's `senderStaffId`, learning
  `robotCode` from the message.

**WeCom.** A member creates a smart bot (智能机器人) in API mode with a long connection and pastes
its Bot ID and Secret. The home then:

- subscribes on `wss://openws.work.weixin.qq.com`;
- pings every 30 s;
- takes `aibot_msg_callback` for single chats only;
- sends with `aibot_send_msg` markdown, at 30 a minute and 1,000 an hour per chat;
- treats `disconnected_event` as another computer having the bot.

**What is rejected.** The WeCom self-built app (a public callback plus a trusted IP gated on an
ICP-filed company domain), DingTalk's webhook bot (no DMs) and its HTTP mode (a public URL) are all
rejected.

**The build.** It reuses the hub, outbox, store, format and pairing whole. It adds two adapters,
two kinds and one table-driven "two pastes" setup on web and Mac. It is tested against two fakes.
A live check on real accounts is owed for the console labels, DingTalk's quotas, and WeCom's
encrypted userid as a send target.
