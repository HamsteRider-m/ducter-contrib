// #295 (D703): the home's / over the wire — a New task's chosen Where + Who reads that
// computer's own catalog (a worker through its inventory op, mocked by the runner's nativeOn), a
// task's / lists its agent's skills as references, and a picked skill rides task_new.refs into the
// brief, fenced with the skill's description and SKILL.md path on the task's computer.
import { afterEach, expect, test } from "bun:test";
import type { ServerFrame } from "@ducter/protocol";
import type { NativeEntry, Runner } from "@ducter/protocol/src/internal.ts";
import { startCore, type Core } from "../src/core.ts";
import { openTask, tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const SKILL: NativeEntry = { name: "kill-ai-slop", description: "Find and remove AI slop", source: "user", scope: "user", userInvocable: false, path: "/w/.gemini/config/skills/kill-ai-slop/SKILL.md" };

function boot(nativeOn: (h: string, kind: string, device: string, cwd: string) => Promise<NativeEntry[] | undefined>, native?: (id: string) => Promise<{ harness: string; commands?: NativeEntry[]; skills?: NativeEntry[] } | undefined>) {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const briefs: string[] = [];
  core.setRunner({
    nativeOn,
    ...(native ? { native } : {}),
    inventory: async () => [SKILL],
    openTask: async (input: { title: string; brief: string; harness?: string }) => {
      briefs.push(input.brief);
      openTask(core.log, "t9", input.title);
      return core.tasks.get("t9")!;
    },
  } as unknown as Runner);
  return { core, briefs };
}

async function client(core: Core) {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async <T extends ServerFrame>(pred: (f: ServerFrame) => boolean): Promise<T> => {
    for (let i = 0; i < 300; i++) {
      const hit = frames.find(pred);
      if (hit) return hit as T;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  await until((f) => f.t === "on_hand");
  return { send: (f: object) => ws.send(JSON.stringify(f)), until };
}

type Slash = Extract<ServerFrame, { t: "slash_list" }>;

test("#295: a New task's / reads the chosen computer's catalog; a picked skill rides task_new into the brief", async () => {
  const seen: string[][] = [];
  const { core, briefs } = boot(async (h, kind, device, cwd) => {
    seen.push([h, kind, device, cwd]);
    return [SKILL];
  });
  const c = await client(core);
  c.send({ t: "slash_find", id: "s1", harness: "antigravity", device: "w1", cwd: "/w/repo" });
  const list = await c.until<Slash>((f) => f.t === "slash_list" && f.id === "s1");
  expect(seen).toEqual([["antigravity", "skills", "w1", "/w/repo"]]);
  expect(list.harness).toBe("antigravity");
  expect(list.device).toBe("w1");
  expect(list.cwd).toBe("/w/repo");
  // No native commands are offered in a New task: the words become a brief. The skill is a ref.
  expect(list.entries.map((e) => [e.name, e.group, !!e.ref, e.insert])).toEqual([["kill-ai-slop", "skills", true, undefined]]);

  // The person picks it, then starts the task: the brief carries the ref's name, description and
  // SKILL.md path, fenced after their words — a skill to read, never a command.
  c.send({
    t: "task_new",
    words: "use /kill-ai-slop on the landing page",
    harness: "antigravity",
    refs: [{ kind: "skill", id: "kill-ai-slop", label: "kill-ai-slop" }],
    clientId: "n1",
  });
  const res = await c.until((f) => f.t === "task_new_result");
  expect((res as { ok: boolean }).ok).toBe(true);
  expect(briefs).toHaveLength(1);
  expect(briefs[0]!.startsWith("use /kill-ai-slop on the landing page\n\n<ducter-refs>")).toBe(true);
  expect(briefs[0]).toContain("their skill \"kill-ai-slop\"");
  expect(briefs[0]).toContain("Find and remove AI slop");
  expect(briefs[0]).toContain("Its SKILL.md is at /w/.gemini/config/skills/kill-ai-slop/SKILL.md on the computer where this task runs");
});

test("#295: a task's / lists its agent's skills as references, and a sent skill ref resolves with its path", async () => {
  const { core } = boot(
    async () => undefined,
    async () => ({ harness: "antigravity", skills: [SKILL] }),
  );
  openTask(core.log, "t1");
  core.tasks.setState("t1", "working", "hot");
  // The card's agent and computer (the task's own): the / list reads there.
  const card = core.tasks.get("t1")!;
  core.tasks.setState("t1", "working", "hot");
  expect(card.harness).toBe("claude-code"); // the helper's default; the runner answers for it
  const c = await client(core);
  c.send({ t: "slash_find", id: "s2", taskId: "t1" });
  const list = await c.until<Slash>((f) => f.t === "slash_list" && f.id === "s2");
  expect(list.entries.filter((e) => e.group === "skills").map((e) => [e.name, e.ref?.kind])).toEqual([["kill-ai-slop", "skill"]]);
  expect(list.entries.filter((e) => e.group === "task").map((e) => e.name)).toEqual(["pause", "switch", "fork"]);

  // A sent skill ref resolves through the same cache: the task reads the path, not a command.
  const sent: string[] = [];
  core.setRunner({
    native: async () => ({ harness: "antigravity", skills: [SKILL] }),
    send: async (_id: string, text: string) => (sent.push(text), { delivered: "prompted" as const }),
  } as unknown as Runner);
  c.send({ t: "task_send", taskId: "t1", text: "use /kill-ai-slop", refs: [{ kind: "skill", id: "kill-ai-slop", label: "kill-ai-slop" }] });
  await c.until((f) => f.t === "sent");
  expect(sent[0]).toContain("Its SKILL.md is at /w/.gemini/config/skills/kill-ai-slop/SKILL.md");
});

test("#295 phase 3: refsFence is withRefs's block alone; a note keeps only the references still in its words", async () => {
  const { refsFence, withRefs, liveRefs, cleanRefs } = await import("@ducter/protocol/src/mentions.ts");
  const held = [{ kind: "skill" as const, id: "kill-ai-slop", label: "kill-ai-slop", about: "Find and remove AI slop", path: "/w/SKILL.md" }];
  expect(refsFence([])).toBe("");
  expect(withRefs("words", held)).toBe(`words\n\n${refsFence(held)}`);
  expect(refsFence(held).startsWith("<ducter-refs>\n")).toBe(true);
  expect(refsFence(held).endsWith("</ducter-refs>")).toBe(true);
  const refs = cleanRefs([{ kind: "skill", id: "kill-ai-slop", label: "kill-ai-slop" }, { kind: "task", id: "t1", label: "gone" }]);
  expect(liveRefs("先用 kill-ai-slop 过一遍", refs).map((r) => r.id)).toEqual(["kill-ai-slop"]);
});
