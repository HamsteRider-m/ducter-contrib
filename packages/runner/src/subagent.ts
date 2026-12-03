// D-PENDING: a subagent's own conversation, read on the computer its task runs on from the record
// its harness keeps there, and said as task_event-shaped events (packages/protocol/src/subagent.ts),
// so the clients build and draw it with the transcript they already have. Read only: nothing here
// writes, renames or locks; a record is never copied into the Log.
//
// Claude Code (VERIFIED, 2.1.335's own path builder): a subagent writes its sidechain to
//   <config>/projects/<project key>/<session id>/subagents/[<subdir>/…]agent-<agent id>.jsonl
// and its task id (OAR's taskId, the tray's job id) is that agent id. Each line is a session record
// (`type` user | assistant | …, `isSidechain: true`, `agentId`, `message` in the API's shape).
// Codex (OAR 0.141's codex tasks: the child thread is the task id and its own session): the child's
// rollout `sessions/YYYY/MM/DD/rollout-<time>-<thread id>.jsonl`, the same records research/103 reads.
import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { LogEvent } from "@ducter/protocol";
import { AGENT_ID, AGENT_READ_CAP, type AgentRead } from "@ducter/protocol/src/subagent.ts";
import { preview, previewInput, thinkingHeadings } from "./normalize.ts";

/** Where each harness keeps its records on this computer. */
export interface AgentRoots {
  claude: string;
  codex: string;
}

export function agentRoots(env: Record<string, string | undefined> = process.env, home = homedir()): AgentRoots {
  return {
    claude: join(env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "projects"),
    codex: join(env.CODEX_HOME || join(home, ".codex"), "sessions"),
  };
}

/** A session the task's agent ran in: its harness and its own id. */
export interface AgentSession {
  harness: string;
  id: string;
}

const ls = (dir: string): string[] => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

/** Found records, by harness and job (a record stays where it was written). */
const found = new Map<string, string>();

/** The record of a subagent `job` of one of `sessions`, or undefined. */
export function agentFile(roots: AgentRoots, sessions: AgentSession[], job: string): { path: string; harness: string } | undefined {
  if (!AGENT_ID.test(job)) return undefined;
  for (const s of sessions) {
    if (!AGENT_ID.test(s.id)) continue;
    const key = `${roots.claude}|${roots.codex}|${s.harness}|${s.id}|${job}`;
    const hit = found.get(key);
    if (hit && existsSync(hit)) return { path: hit, harness: s.harness };
    const path = s.harness === "claude-code" ? claudeFile(roots.claude, s.id, job) : s.harness === "codex" ? codexFile(roots.codex, job) : undefined;
    if (path) {
      found.set(key, path);
      return { path, harness: s.harness };
    }
  }
  return undefined;
}

function claudeFile(projects: string, session: string, job: string): string | undefined {
  const name = `agent-${job}.jsonl`;
  for (const project of ls(projects)) {
    const dir = join(projects, project, session, "subagents");
    if (!existsSync(dir)) continue;
    // Its own folder, or a subdir Claude Code names for a run (workflows nest their agents one level or two).
    const walk = (d: string, depth: number): string | undefined => {
      if (existsSync(join(d, name))) return join(d, name);
      if (depth >= 3) return undefined;
      for (const e of ls(d)) {
        if (e.endsWith(".jsonl") || e.endsWith(".json")) continue;
        const hit = walk(join(d, e), depth + 1);
        if (hit) return hit;
      }
      return undefined;
    };
    const hit = walk(dir, 0);
    if (hit) return hit;
  }
  return undefined;
}

function codexFile(root: string, thread: string): string | undefined {
  const tail = `-${thread}.jsonl`;
  const newest = (d: string, re: RegExp) => ls(d).filter((x) => re.test(x)).sort().reverse();
  for (const y of newest(root, /^\d{4}$/))
    for (const m of newest(join(root, y), /^\d{2}$/))
      for (const d of newest(join(root, y, m), /^\d{2}$/)) {
        const f = ls(join(root, y, m, d)).find((x) => x.startsWith("rollout-") && x.endsWith(tail));
        if (f) return join(root, y, m, d, f);
      }
  return undefined;
}

/** The records of a file: all of it up to the cap, else its head (the prompt) and its newest part. */
function recordsOf(path: string, size: number): { records: Record<string, unknown>[]; cut?: number } {
  const read = (from: number, n: number): string => {
    let fd: number | undefined;
    try {
      fd = openSync(path, "r");
      const buf = Buffer.alloc(n);
      const got = readSync(fd, buf, 0, n, from);
      return buf.subarray(0, got).toString("utf8");
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  };
  const parse = (text: string, dropFirst: boolean, dropLast: boolean) => {
    const lines = text.split("\n");
    if (dropFirst) lines.shift();
    if (dropLast) lines.pop();
    const out: Record<string, unknown>[] = [];
    for (const l of lines) {
      const s = l.trim();
      if (!s || s[0] !== "{") continue;
      try {
        const v = JSON.parse(s);
        if (v && typeof v === "object") out.push(v);
      } catch {
        /* a line still being written */
      }
    }
    return out;
  };
  if (size <= AGENT_READ_CAP) return { records: parse(read(0, size), false, false) };
  const head = 256 * 1024;
  const tail = AGENT_READ_CAP - head;
  const first = parse(read(0, head), false, true).slice(0, 4);
  const last = parse(read(size - tail, tail), true, false);
  return { records: [...first, ...last], cut: size - head - tail };
}

type Ev = LogEvent<"task_event">;
type Body = Ev["body"];
const s = (v: unknown) => (typeof v === "string" ? v : "");
const o = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);

/** Words a harness put in the prompt for itself (`<system-reminder>`, Codex's `<environment_context>`), never said by anyone. */
const machine = (t: string) => /^\s*<([\w-]+)[\s>][\s\S]*<\/\1>\s*$/.test(t);

class Out {
  events: Ev[] = [];
  private ts = "";
  constructor(private job: string) {}
  at(ts: unknown) {
    if (typeof ts === "string" && ts) this.ts = ts;
  }
  push(body: Omit<Body, "taskId">) {
    this.events.push({ seq: this.events.length + 1, ts: this.ts || new Date(0).toISOString(), persona: "", stream: `agent:${this.job}`, origin: "task", kind: "task_event", body: { taskId: this.job, ...body } as Body });
  }
}

/** What a tool's result said, as text: Claude Code's string or blocks; an image said as one. */
function resultText(c: unknown): string {
  if (typeof c === "string") return c;
  if (!Array.isArray(c)) return "";
  return c.map((p) => (o(p)?.type === "text" ? s(o(p)!.text) : o(p)?.type === "image" ? "[image]" : "")).filter(Boolean).join("\n");
}

/** A Claude Code sidechain as events: the prompt and each later message from the task's agent, its words, its steps (a call with its result), its thinking's headings. */
export function claudeEvents(records: Record<string, unknown>[], job: string, running: boolean): Ev[] {
  const out = new Out(job);
  const open = new Map<string, { name: string; input: unknown; at: string }>();
  let lastMsg = "";
  for (const r of records) {
    if (r.type !== "user" && r.type !== "assistant") continue;
    if (r.isMeta || r.isCompactSummary) continue;
    out.at(r.timestamp);
    const m = o(r.message);
    const content = m?.content;
    if (r.type === "user") {
      const blocks = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content : [];
      const words: string[] = [];
      for (const b of blocks) {
        const x = o(b);
        if (!x) continue;
        if (x.type === "tool_result") {
          const id = s(x.tool_use_id);
          const call = open.get(id);
          open.delete(id);
          const text = resultText(x.content);
          out.push({ role: "tool", tool: { name: call?.name ?? "unknown", ...(call?.input !== undefined ? { input: call.input } : {}), ...(text ? { output: preview(text) } : {}), ok: x.is_error !== true } });
        } else if (x.type === "text" && s(x.text).trim() && !machine(s(x.text))) words.push(s(x.text).trim());
      }
      const text = words.join("\n\n");
      if (/^\[Request interrupted by user[^\]]*\]$/.test(text)) out.push({ role: "system", text: "turn aborted", raw: { kind: "turn_ended", outcome: "aborted" } });
      else if (text) out.push({ role: "user", from: "agent", text });
      lastMsg = "";
      continue;
    }
    const msg = s(m?.id);
    for (const b of Array.isArray(content) ? content : []) {
      const x = o(b);
      if (!x) continue;
      if (x.type === "text" && s(x.text).trim()) {
        // One reply written over several records (a record per block) stays one message.
        const prev = out.events.at(-1);
        if (prev && prev.body.role === "assistant" && !prev.body.thinking && msg && msg === lastMsg) prev.body.text = `${prev.body.text}\n\n${s(x.text).trim()}`;
        else out.push({ role: "assistant", text: s(x.text).trim() });
        lastMsg = msg;
      } else if (x.type === "thinking") {
        const heads = thinkingHeadings(s(x.thinking));
        if (heads.length) out.push({ role: "assistant", thinking: heads });
      } else if (x.type === "tool_use") {
        open.set(s(x.id), { name: s(x.name) || "unknown", input: x.input, at: s(r.timestamp) });
        lastMsg = "";
      }
    }
  }
  // A call still open on one that ended (cut off, stopped) is said without its result; on one still
  // running it is the step under way, which its result says (as the task's own steps are logged).
  if (!running) for (const c of open.values()) (out.at(c.at), out.push({ role: "tool", tool: { name: c.name, ...(c.input !== undefined ? { input: c.input } : {}) } }));
  return out.events;
}

/** A Codex child thread's rollout as events, in the same shape. */
export function codexEvents(records: Record<string, unknown>[], job: string, running: boolean): Ev[] {
  const out = new Out(job);
  const open = new Map<string, { name: string; input: unknown; at: string }>();
  for (const r of records) {
    if (r.type !== "response_item") continue;
    out.at(r.timestamp);
    const p = o(r.payload);
    if (!p) continue;
    if (p.type === "message") {
      const text = (Array.isArray(p.content) ? p.content : [])
        .map((c) => s(o(c)?.text))
        .filter((t) => t.trim() && !machine(t))
        .join("\n\n")
        .trim();
      if (!text) continue;
      if (p.role === "user") out.push({ role: "user", from: "agent", text });
      else if (p.role === "assistant") out.push({ role: "assistant", text });
    } else if (p.type === "reasoning") {
      const heads = thinkingHeadings((Array.isArray(p.summary) ? p.summary : []).map((x) => s(o(x)?.text)).join("\n"));
      if (heads.length) out.push({ role: "assistant", thinking: heads });
    } else if (p.type === "function_call" || p.type === "custom_tool_call" || p.type === "local_shell_call") {
      const id = s(p.call_id) || s(p.id);
      const input = p.type === "function_call" ? previewInput(s(p.arguments)) : p.type === "custom_tool_call" ? p.input : { cmd: (o(p.action)?.command as unknown[] | undefined)?.join?.(" ") ?? "" };
      open.set(id, { name: p.type === "local_shell_call" ? "local_shell" : s(p.name) || "unknown", input, at: s(r.timestamp) });
    } else if (p.type === "function_call_output" || p.type === "custom_tool_call_output") {
      const id = s(p.call_id);
      const call = open.get(id);
      open.delete(id);
      // Its output, or `{ output, metadata: { exit_code } }` as a JSON string (older builds).
      let text = typeof p.output === "string" ? p.output : resultText(o(p.output)?.content ?? p.output);
      let ok: boolean | undefined;
      try {
        const v = JSON.parse(text);
        if (v && typeof v === "object" && typeof v.output === "string") {
          text = v.output;
          const code = o(v.metadata)?.exit_code;
          if (typeof code === "number") ok = code === 0;
        }
      } catch {}
      const code = /^Exit code: (\d+)/m.exec(text)?.[1];
      if (ok === undefined && code !== undefined) ok = code === "0";
      // The command's own output, without the header Codex puts on it for its model.
      text = text.replace(/^Exit code: \d+\n(?:Wall time: [^\n]*\n)?(?:Output:\n)?/, "");
      out.push({ role: "tool", tool: { name: call?.name ?? "unknown", ...(call?.input !== undefined ? { input: call.input } : {}), ...(text ? { output: preview(text) } : {}), ...(ok !== undefined ? { ok } : {}) } });
    }
  }
  if (!running) for (const c of open.values()) (out.at(c.at), out.push({ role: "tool", tool: { name: c.name, ...(c.input !== undefined ? { input: c.input } : {}) } }));
  return out.events;
}

/** The `agent` op: its record found and read, or nothing new since `size`. Throws `missing` when no record is found. */
export function readAgent(roots: AgentRoots, sessions: AgentSession[], job: string, o2: { size?: number; running?: boolean } = {}): AgentRead {
  const f = agentFile(roots, sessions, job);
  if (!f) throw Object.assign(new Error("missing"), { code: "missing" });
  const size = statSync(f.path).size;
  if (o2.size !== undefined && o2.size === size) return { op: "agent", job, size, same: true };
  const { records, cut } = recordsOf(f.path, size);
  const running = o2.running ?? true;
  const events = f.harness === "codex" ? codexEvents(records, job, running) : claudeEvents(records, job, running);
  return { op: "agent", job, size, events, ...(cut ? { cut } : {}) };
}
