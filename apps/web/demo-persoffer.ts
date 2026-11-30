// D713 (persoffer): a home with two partners on the morning the offers became theirs.
// Before (DEMO_PERSOFFER_BEFORE=1): every offer is the default partner's, so 小新's conversation
// holds only yesterday's exchange and today it says nothing. After: each partner's own material is
// its own morning note, in its own conversation — the default's in Ducter's, 小新's in 小新's.
// The notes are the real engine's shape (`finds` + one `decision` per find), seeded so the web and
// Mac clients render exactly what the home sends; nothing here is a client change.
//   DUCTER_PORT=7953 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-persoffer.ts
//   DUCTER_PORT=7953 ... DEMO_PERSOFFER_BEFORE=1 bun apps/web/demo-persoffer.ts
import { realClock, startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const before = process.env.DEMO_PERSOFFER_BEFORE === "1";
// The story is yesterday's words and this morning's note: a clock the demo can move back, never the
// person's own files. (A demo reads no real sessions; this only sets the Log's timestamps.)
let skew = 0;
const clock = { now: () => realClock.now() + skew, setTimeout: realClock.setTimeout, clearTimeout: realClock.clearTimeout };
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  partners: true,
  clock,
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.setPartnerFactory(() => ({ onTrigger() {} }));
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const tick = () => Bun.sleep(30);
const H = 3_600_000;
// The person's exchange was yesterday afternoon; the notes are this morning's.
const morning = new Date();
morning.setHours(8, 20, 0, 0);
skew = morning.getTime() - Date.now();
skew -= 20 * H;
const iso = (ms: number) => new Date(ms).toISOString();

// D486: the second partner, what it looks after, in the person's words.
const xin = core.partners.add({
  name: zh ? "小新" : "Xin",
  look: "sage",
  about: zh ? "收集和整理信息，还有每天的 LLM 记忆研究" : "collecting and sorting information, and a daily look at LLM memory research",
});
if (!xin.ok) throw new Error("could not make the second partner");
const xinId = xin.partner.id;
const conv = `channel:${xinId}`;

// Yesterday: the person gave 小新 its standing job, in its own conversation.
const asked = log.append({
  stream: conv,
  origin: "user",
  kind: "user_msg",
  body: { text: zh ? "帮我盯着 LLM 记忆研究，有新东西就整理给我。" : "Keep an eye on LLM memory research and sort what's new for me." },
});
log.append({
  stream: conv,
  origin: "partner",
  kind: "ai_msg",
  body: {
    text: zh ? "好，我每天看一遍，值得看的整理成一页给你。" : "Done. I'll look each day and put what matters on one page.",
    replyTo: asked.seq,
  },
});
await tick();
// The morning: the notes are made at the end of quiet hours, after yesterday's words.
skew += 20 * H;
const now = clock.now();
await tick();

// The default partner's own morning note: its own work, its own conversation.
const dfltFinds = [
  {
    findId: "fp1",
    kind: "next_step",
    text: zh
      ? "0.1.117 合进去了，但站点的下载截图还是上一版的。要我换上新的，再把发布说明对一遍吗？"
      : "0.1.117 is merged, but the site's download shot is still the old one. Want me to replace it and check the release note?",
    origin: zh ? "从 11 月 29 日做完的「0.1.117：changelog、版本号和 web bundle」想到的" : "From “0.1.117: changelog, version and web bundle”, done Nov 29",
    how: [
      { src: "task", what: zh ? "0.1.117：changelog、版本号和 web bundle" : "0.1.117: changelog, version and web bundle", at: iso(now - 30 * H) },
      { src: "github", what: "#578 web: rebuild the bundle", at: iso(now - 2 * H), url: "https://github.com/wey-gu/ducter/pull/578" },
    ],
    decisionId: "dp1",
    goLabel: zh ? "接着做" : "Pick it up",
    offer: true,
  },
  {
    findId: "fp2",
    kind: "loose_end",
    text: zh
      ? "你周三说回头看看 D702 的 review 意见，还没动。要我先理成一张清单吗？"
      : "On Wednesday you said you'd look at the review notes on D702. Want me to sort them into a list first?",
    origin: zh ? "从你 11 月 26 日说的话想到的" : "From what you said on Nov 26",
    how: [{ src: "you", what: zh ? "回头看看 D702 的 review 意见" : "look at the review notes on D702 later", at: iso(now - 100 * H) }],
    decisionId: "dp2",
    goLabel: zh ? "理一下" : "Sort them",
    offer: true,
  },
];
log.append({
  stream: "channel",
  origin: "partner",
  kind: "finds",
  body: { noteId: "np_default", rung: "morning", opening: zh ? "早。" : "Morning.", finds: dfltFinds } as never,
});
for (const f of dfltFinds)
  log.append({
    stream: "channel",
    origin: "partner",
    kind: "decision",
    body: { decisionId: f.decisionId, question: f.text, goLabel: f.goLabel, defaultOption: "hold", reversible: false, findId: f.findId, offer: true },
  });
await tick();

// After: 小新's own morning note, from its own material (the research routine's changed runs and
// the person's own words), in its own conversation, under its name.
if (!before) {
  const xinFinds = [
    {
      findId: "fx1",
      kind: "next_step",
      text: zh
        ? "LLM 记忆研究这两天有三篇新的，其中一篇接着你上次那篇的结论往下走。要我把要点整理进笔记吗？"
        : "Three new LLM memory papers came out in the last two days; one picks up where your last note ended. Want me to sort the key points into your notes?",
      origin: zh ? "从例行「LLM 记忆研究」最近两次的结果想到的" : "From the last two runs of the routine “LLM memory research”",
      how: [
        { src: "task", what: zh ? "LLM 记忆研究 · 12 月 1 日" : "LLM memory research · Dec 1", at: iso(now - 3 * H) },
        { src: "you", what: zh ? "帮我盯着 LLM 记忆研究，有新东西就整理给我。" : "Keep an eye on LLM memory research and sort what's new for me.", at: iso(now - 26 * H) },
      ],
      decisionId: "dx1",
      goLabel: zh ? "整理一下" : "Sort them",
      offer: true,
    },
    {
      findId: "fx2",
      kind: "loose_end",
      text: zh
        ? "你上次说想把对话里提到的偏好单独存一份，一直没做。要我先把它们找出来吗？"
        : "You said you wanted the preferences mentioned in your conversations kept in one place. Want me to find them first?",
      origin: zh ? "从你 11 月 28 日说的话想到的" : "From what you said on Nov 28",
      how: [{ src: "you", what: zh ? "把对话里提到的偏好单独存一份" : "keep the preferences mentioned in the conversations in one place", at: iso(now - 70 * H) }],
      decisionId: "dx2",
      goLabel: zh ? "找出来" : "Find them",
      offer: true,
    },
  ];
  log.append({
    stream: conv,
    origin: "partner",
    kind: "finds",
    persona: xinId,
    body: { noteId: "np_xin", rung: "morning", opening: zh ? "早。" : "Morning.", finds: xinFinds } as never,
  });
  for (const f of xinFinds)
    log.append({
      stream: conv,
      origin: "partner",
      kind: "decision",
      persona: xinId,
      body: { decisionId: f.decisionId, question: f.text, goLabel: f.goLabel, defaultOption: "hold", reversible: false, findId: f.findId, offer: true },
    });
  await tick();
}
core.living.render();

console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir}), ${before ? "before" : "after"}`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
