// D-PENDING (where.md §21): a task moving to another account of the same agent on the same computer
// carries its session file into that account's folder, so the session resumes in place, by id.
// Where each agent keeps a session (research/103 §2, VERIFIED on a scratch home):
//   Claude Code: <config folder>/projects/<cwd with every non-alphanumeric as ->/<session id>.jsonl,
//                and a subagent's transcripts in a folder named for the session beside it
//                (DOCUMENTED, research/103 §2);
//   Codex:       <CODEX_HOME>/sessions/YYYY/MM/DD/rollout-<local time>-<thread id>.jsonl, a thread's
//                name in <CODEX_HOME>/session_index.jsonl (DOCUMENTED, research/102).
// A session resumes by id and appends to its own file (research/103 §3, VERIFIED within one
// folder). That a copied file resumes in the other folder is INFERRED (Claude Code looks a session
// up under its config folder's projects; Codex's app-server reads the rollout by id): the live
// check with a real second account is owed (design/todo.md). The file is copied, never moved: the
// folder it leaves keeps its copy, and a move back copies the newer one over it.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export interface CarryFs {
  exists(p: string): boolean;
  list(p: string): string[];
  isDir(p: string): boolean;
  copy(from: string, to: string): void;
  read(p: string): string | undefined;
  append(p: string, text: string): void;
}

export const realCarryFs: CarryFs = {
  exists: (p) => existsSync(p),
  list: (p) => {
    try {
      return readdirSync(p);
    } catch {
      return [];
    }
  },
  isDir: (p) => {
    try {
      return statSync(p).isDirectory();
    } catch {
      return false;
    }
  },
  copy: (from, to) => {
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    cpSync(from, to, { recursive: true, force: true });
  },
  read: (p) => {
    try {
      return readFileSync(p, "utf8");
    } catch {
      return undefined;
    }
  },
  append: (p, text) => {
    mkdirSync(dirname(p), { recursive: true, mode: 0o700 });
    if (existsSync(p)) appendFileSync(p, text);
    else writeFileSync(p, text, { mode: 0o600 });
  },
};

/** The files (and folders) that make one session, as paths relative to its account's folder. */
export function sessionFiles(harness: string, home: string, sessionId: string, fs: CarryFs = realCarryFs): string[] {
  if (!/^[\w-]+$/.test(sessionId)) return [];
  if (harness === "claude-code") {
    const projects = join(home, "projects");
    for (const dir of fs.list(projects)) {
      const file = join(projects, dir, `${sessionId}.jsonl`);
      if (!fs.exists(file)) continue;
      const sub = join(projects, dir, sessionId);
      return [relative(home, file), ...(fs.isDir(sub) ? [relative(home, sub)] : [])];
    }
    return [];
  }
  if (harness === "codex") {
    const sessions = join(home, "sessions");
    const tail = `-${sessionId}.jsonl`;
    // Newest day first: a session is most often from the last few days.
    for (const y of fs.list(sessions).sort().reverse())
      for (const m of fs.list(join(sessions, y)).sort().reverse())
        for (const d of fs.list(join(sessions, y, m)).sort().reverse())
          for (const f of fs.list(join(sessions, y, m, d))) if (f.startsWith("rollout-") && f.endsWith(tail)) return [relative(home, join(sessions, y, m, d, f))];
    return [];
  }
  return [];
}

/**
 * Copies one session from one account's folder into another's, at the same place under it.
 * `carried`: what went; empty when the session wasn't found (the move then starts a session that
 * carries on from the brief and the saved progress, as any move to another agent does).
 */
export function carrySession(o: { harness: string; sessionId: string; from: string; to: string; fs?: CarryFs }): { carried: string[] } {
  const fs = o.fs ?? realCarryFs;
  if (o.from === o.to) return { carried: [] };
  const files = sessionFiles(o.harness, o.from, o.sessionId, fs);
  for (const f of files) fs.copy(join(o.from, f), join(o.to, f));
  // Codex: the thread's name, when it has one, so it reads the same in the other account.
  if (o.harness === "codex" && files.length) {
    const lines = (fs.read(join(o.from, "session_index.jsonl")) ?? "").split("\n").filter((l) => l.includes(o.sessionId));
    const have = fs.read(join(o.to, "session_index.jsonl")) ?? "";
    const add = lines.filter((l) => !have.includes(l));
    if (add.length) fs.append(join(o.to, "session_index.jsonl"), add.join("\n") + "\n");
  }
  return { carried: files };
}
