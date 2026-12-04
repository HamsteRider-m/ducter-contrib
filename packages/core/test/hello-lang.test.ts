// D-PENDING (the hello in the viewer's language): the hello is said before the person's language is
// known, and two apps on one home may speak two languages. The home writes it once, with a
// rendering in every language that has a table; each client shows its own (shownIn). Fakes only:
// a scratch home, fake agent records, a real socket.
import { expect, test } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { shownIn, type Bodies, type LogEvent, type ServerFrame } from "@ducter/protocol";
import { startCore } from "../src/core.ts";
import { firstWords, forgetFirstWordsIn, lookWords } from "../src/first-words.ts";
import { fakeAgents } from "./fake-agents.ts";
import { tempDir } from "./helpers.ts";

const NOW = new Date("2026-11-17T12:30:00Z"); // 20:30 in Shanghai
// The home greets by the real clock's hour: any of the five greetings, in its language.
const ZH_HELLO = /^(早上好|中午好|下午好|晚上好|这么晚还没睡)/;
const EN_HELLO = /^(Good morning|Hi there|Good afternoon|Good evening|Up late)/;

function home() {
  const t = tempDir();
  const h = join(t.dir, "home");
  const data = join(h, ".ducter");
  mkdirSync(data, { recursive: true });
  fakeAgents(h, [{ agent: "claude-code", cwd: "/Users/ada/dev/hawdb", id: "c1", title: "Fix the flaky compaction test", at: new Date(Date.now() - 3_600_000) }]);
  const core = startCore({ dataDir: data, port: 0, batchMs: 5, firstWords: { home: h, env: {} }, deviceProbes: { cua: async () => null, harnesses: async () => [], kind: async () => "laptop" } });
  core.setPartner({ onTrigger: () => {} });
  return { core, done: () => (core.stop(), t.cleanup()) };
}

/** One app's hello in `locale`: the partner's messages it received. */
async function open(core: ReturnType<typeof startCore>, locale: string, client = "web"): Promise<Bodies["ai_msg"][]> {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  ws.send(JSON.stringify({ t: "hello", tz: "Asia/Shanghai", locale, client }));
  for (let i = 0; i < 200 && !frames.some((f) => f.t === "first_screen"); i++) await Bun.sleep(10);
  ws.close();
  return frames
    .filter((f) => f.t === "events")
    .flatMap((f) => (f as { events: LogEvent[] }).events)
    .filter((e) => e.kind === "ai_msg")
    .map((e) => e.body as Bodies["ai_msg"]);
}

test("a zh client on a fresh home reads the hello in zh, and an en client on the same home in en", async () => {
  const { core, done } = home();
  try {
    const zh = await open(core, "zh-CN");
    expect(zh.length).toBe(1);
    expect(shownIn(zh[0]!, "zh-CN").text).toMatch(ZH_HELLO);
    // The second app is English: the same message (said once), its own words.
    const en = await open(core, "en-US", "desktop");
    expect(en.length).toBe(1);
    expect(shownIn(en[0]!, "en-US").text).toMatch(EN_HELLO);
    expect(shownIn(en[0]!, "en-US").first!.starts[0]!.words).toBe("Pick up what I was doing in Claude Code lately");
    expect(shownIn(zh[0]!, "zh-CN").first!.starts[0]!.words).toBe("接着我最近在 Claude Code 里做的事");
    // A language without a table reads English; zh-TW reads zh by the fallback chain.
    expect(shownIn(en[0]!, "ko").text).toMatch(EN_HELLO);
    expect(shownIn(en[0]!, "zh-TW").text).toMatch(ZH_HELLO);
  } finally {
    done();
  }
});

test("an en client first: the Log keeps its words as said, and a zh client still reads zh", async () => {
  const { core, done } = home();
  try {
    const [en] = await open(core, "en");
    expect(en!.text).toMatch(EN_HELLO); // the words as said: what the partner reads back
    const [zh] = await open(core, "zh");
    expect(zh!.text).toBe(en!.text);
    expect(shownIn(zh!, "zh").text).toMatch(ZH_HELLO);
  } finally {
    done();
  }
});

test("a blind hello keeps its blind sentence per language, so the D824 moment strips the right one", () => {
  const out = firstWords({ name: "Ducter", lang: "en", now: NOW, tz: "Asia/Shanghai", projects: [], everyday: [{ zh: "查天气", en: "Check the weather" }], noBrain: true });
  const body: Bodies["ai_msg"] = { text: out.text, first: out.first, ...(out.inLang ? { inLang: out.inLang } : {}) };
  const zh = shownIn(body, "zh");
  expect(zh.first!.blindLine).toContain("贴一个 API 密钥");
  expect(zh.text.endsWith(zh.first!.blindLine!)).toBe(true);
  expect(zh.first!.starts.map((s) => s.words)).toEqual(["查天气"]);
  expect(shownIn(body, "en").first!.blindLine).toBe(out.first.blindLine!);
});

test("forgetting what the records said forgets it in every language", () => {
  const project = { cwd: "/Users/ada/dev/hawdb", name: "hawdb", sessions: [{ agent: "claude-code" as const, id: "c1", cwd: "/Users/ada/dev/hawdb", title: "Fix the flaky compaction test", updatedAt: NOW.toISOString() }] };
  const out = lookWords({ lang: "zh", now: NOW, tz: "Asia/Shanghai", projects: [project as never], agents: ["claude-code"], home: "/Users/ada" });
  expect(JSON.stringify(out.inLang)).toContain("compaction");
  const next = forgetFirstWordsIn({ text: out.text, first: out.first, ...(out.inLang ? { inLang: out.inLang } : {}) }, { home: "/Users/ada" })!;
  expect(JSON.stringify(next)).not.toContain("compaction");
  expect(JSON.stringify(next)).not.toContain("hawdb");
  expect(shownIn(next as Bodies["ai_msg"], "en").text).toBe("What I found in your Claude Code records is forgotten, as you asked.");
});
