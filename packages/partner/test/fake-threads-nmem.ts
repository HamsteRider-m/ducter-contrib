#!/usr/bin/env bun
// A FAKE `nmem` for D-PENDING (the conversation's summaries in Nowledge Mem): threads in one JSON
// file, so tests never write to the person's Mem. It implements only what the partner runs:
//   t import --title= --id= -s <source> --idempotency-key= --messages=<json> [--agent-id <id>] [--space <s>]
//   t search -n <n> [--space <s>] -- <query>
// The flags of `t import` are nmem 0.10.128's own (`nmem t import --help`, VERIFIED). Its answer
// shape is a GUESS ({ thread_id, created }); `t search` answers in the shape compactThreads reads
// (threads[] with thread_id, title, source, last_activity, matched_messages[{ role, snippet }]),
// which research/200 saw live. A second import with an id already there keeps one thread (Mem's
// --id upsert is ASSUMED; the partner keeps its own record either way).
//
//   NMEM_FAKE_THREADS=/path/state.json   the state (made on first use)
//   NMEM_FAKE_ARGV_LOG=/path              every call's argv, one JSON line each
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

interface Thread {
  id: string;
  title: string;
  source: string;
  agent?: string;
  space?: string;
  messages: { role: string; content: string }[];
  at: string;
}

const argv = process.argv.slice(2).filter((a) => a !== "--json");
if (process.env.NMEM_FAKE_ARGV_LOG) appendFileSync(process.env.NMEM_FAKE_ARGV_LOG, JSON.stringify(argv) + "\n");
const file = process.env.NMEM_FAKE_THREADS;
if (!file) {
  console.error("NMEM_FAKE_THREADS is not set");
  process.exit(2);
}
const load = (): Thread[] => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Thread[]) : []);
const flag = (name: string): string | undefined => {
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

if (argv[0] === "t" && argv[1] === "import") {
  const id = flag("--id");
  const title = flag("--title") ?? "";
  const raw = flag("--messages");
  if (!id || !raw) {
    console.error("error: --id and --messages are required here");
    process.exit(2);
  }
  const messages = JSON.parse(raw) as Thread["messages"];
  const all = load();
  const had = all.find((t) => t.id === id);
  if (!had) all.push({ id, title, source: flag("-s") ?? "cli", ...(flag("--agent-id") ? { agent: flag("--agent-id") } : {}), ...(flag("--space") ? { space: flag("--space") } : {}), messages, at: new Date().toISOString() });
  writeFileSync(file, JSON.stringify(all, null, 2));
  console.log(JSON.stringify({ thread_id: id, created: !had }));
  process.exit(0);
}

if (argv[0] === "t" && argv[1] === "search") {
  const n = Number(flag("-n") ?? 10);
  const dash = argv.indexOf("--");
  const query = dash >= 0 ? argv.slice(dash + 1).join(" ") : "";
  // Full text, every word must match (research/200: Mem's thread search), case ignored.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = load().filter((t) => words.every((w) => `${t.title}\n${t.messages.map((m) => m.content).join("\n")}`.toLowerCase().includes(w)));
  console.log(
    JSON.stringify({
      threads: hits.slice(0, n).map((t) => ({
        thread_id: t.id,
        title: t.title,
        source: t.source,
        last_activity: t.at,
        matched_messages: t.messages.filter((m) => words.some((w) => m.content.toLowerCase().includes(w))).map((m) => ({ role: m.role, snippet: m.content.slice(0, 200) })),
      })),
    }),
  );
  process.exit(0);
}

console.error(`fake nmem: not implemented: ${argv.join(" ")}`);
process.exit(2);
