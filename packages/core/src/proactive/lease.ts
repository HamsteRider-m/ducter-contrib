// #357 (D-PENDING): one writer of the proactive state per data folder. Two cores on one folder (an
// update's hand-over, an app's own core beside the background one) each ran the morning pass:
// two morning notes 18 s apart, and proactive.json written last-writer-wins, so the first note's
// finds were lost and their decisions stayed open with nothing to settle them.
//
// The lease is a small file beside the state (`proactive.lease`: pid, token, beat). The first
// engine to take it writes; another stands by (no pass, no look, no save) and tries again on its
// tick; when the holder stops, dies or stops beating, the next one takes it and reads what the
// holder wrote before doing anything. Every write checks the lease first, so a holder that lost it
// (a Mac that slept through its beats) stands down instead of writing over the new one.
import { existsSync, openSync, readFileSync, renameSync, rmSync, writeFileSync, closeSync, chmodSync } from "node:fs";
import { join } from "node:path";

export const LEASE_FILE = "proactive.lease";
/** The holder beats at most this often (each tick or pass reads it, a few times an hour). */
export const LEASE_BEAT_MS = 60_000;
/** A lease nobody beat for this long is free, whoever's pid it names (a pid reused, a frozen process). */
export const LEASE_STALE_MS = 20 * 60_000;

interface Rec {
  pid: number;
  token: string;
  at: number;
}

/** Engines alive in this process, by token (two engines in one process are two writers too: tests). */
const LIVE = new Set<string>();

export interface Lease {
  /** Ours now (taking it when it is free or stale). */
  claim(): boolean;
  /** Ours, as the file says right now. */
  held(): boolean;
  release(): void;
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function openLease(dataDir: string, now: () => number): Lease {
  const path = join(dataDir, LEASE_FILE);
  const token = `${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  LIVE.add(token);
  let beat = 0;
  const read = (): Rec | undefined => {
    try {
      const r = JSON.parse(readFileSync(path, "utf8")) as Partial<Rec>;
      return typeof r.pid === "number" && typeof r.token === "string" && typeof r.at === "number" ? (r as Rec) : undefined;
    } catch {
      return undefined;
    }
  };
  const write = (fresh: boolean) => {
    const json = JSON.stringify({ pid: process.pid, token, at: now() } satisfies Rec);
    if (fresh) {
      // No lease yet: create it only if nobody else did in the meantime.
      const fd = openSync(path, "wx", 0o600);
      try {
        writeFileSync(fd, json);
      } finally {
        closeSync(fd);
      }
    } else {
      const tmp = `${path}.${token}.tmp`;
      writeFileSync(tmp, json, { mode: 0o600 });
      chmodSync(tmp, 0o600);
      renameSync(tmp, path);
    }
    beat = now();
  };
  /** Someone else holds it and is there: alive in this process, or a live pid that beat lately. */
  const otherHolds = (r: Rec) => {
    if (r.token === token) return false;
    if (r.pid === process.pid) return LIVE.has(r.token);
    return pidAlive(r.pid) && Math.abs(now() - r.at) < LEASE_STALE_MS;
  };
  return {
    claim() {
      const r = read();
      if (r?.token === token) {
        if (now() - beat >= LEASE_BEAT_MS) write(false);
        return true;
      }
      if (r && otherHolds(r)) return false;
      try {
        write(!r && !existsSync(path));
      } catch {
        return false; // another took it first (the exclusive create lost)
      }
      return read()?.token === token;
    },
    held: () => read()?.token === token,
    release() {
      LIVE.delete(token);
      if (read()?.token === token) rmSync(path, { force: true });
    },
  };
}
