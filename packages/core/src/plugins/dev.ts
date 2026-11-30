// D-PENDING (research/257 #4): `ducter plugin dev <dir>`, a look author's loop. The home wears a
// local folder's look over the active one (nothing installed, the ledger and `theme-state.json`
// untouched), watches the folder, and wears it again on every save, so every client re-skins live.
// A save that doesn't pass is said to the CLI and the last good look stays on. Stop (the CLI's
// Ctrl+C or `--stop`, Settings' 停止, a look picked in Settings, or the CLI's socket closing)
// returns to the look in use before.
//
// Who may start it: only the CLI on the home's own computer, holding the home's dev key (a random
// file kept 0600 beside the data, readable by the person's own account and nothing paired). The
// socket checks that (ws.ts); this module only keeps the watch and the one owner.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, renameSync, watch as fsWatch, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ServerFrame } from "@ducter/protocol";
import type { ThemeAnswer, ThemeRuntime } from "./theme.ts";

export const DEV_KEY_FILE = "plugin-dev.key";

type DevAnswer = Extract<ServerFrame, { t: "plugin_dev_answer" }>;
export type DevSay = (f: DevAnswer) => void;
export type DevStopBy = NonNullable<DevAnswer["by"]>;

/** The home's dev key, if it made one. */
export function readDevKey(dataDir: string): string | undefined {
  try {
    const k = readFileSync(join(dataDir, DEV_KEY_FILE), "utf8").trim();
    return /^[0-9a-f]{64}$/.test(k) ? k : undefined;
  } catch {
    return undefined;
  }
}

/** Makes the home's dev key once (0600), and returns it. */
export function ensureDevKey(dataDir: string): string {
  const have = readDevKey(dataDir);
  if (have) return have;
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const k = randomBytes(32).toString("hex");
  const file = join(dataDir, DEV_KEY_FILE);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${k}\n`, { mode: 0o600 });
  try {
    chmodSync(tmp, 0o600);
  } catch {
    /* Windows keeps its own ACLs */
  }
  renameSync(tmp, file);
  return k;
}

export interface DevLookOptions {
  dataDir: string;
  themes: ThemeRuntime;
  /** Calls `on` after a change in the folder; returns a close. Real: fs.watch, recursive. */
  watch?: (dir: string, on: () => void) => () => void;
  /** The wait after the last change before the folder is read (an editor writes in bursts). */
  debounceMs?: number;
}

export interface DevLook {
  /** Wears `dir` and watches it; `owner` is the CLI's socket, `say` reaches it. */
  start(dir: string, say: DevSay, owner: object): ThemeAnswer;
  /** Takes the dev look off and tells its CLI why. False when none was on. */
  stop(by: DevStopBy): boolean;
  /** The owner's socket closed: stop only if it still owns the dev look. */
  release(owner: object): boolean;
  keyOk(key: unknown): boolean;
  /** The home is stopping: the watch ends, nothing is said. */
  close(): void;
}

const realWatch = (dir: string, on: () => void) => {
  const w = fsWatch(dir, { recursive: true }, () => on());
  w.on("error", () => {});
  return () => w.close();
};

const nameOf = (a: ThemeAnswer, themes: ThemeRuntime) => themes.devLook()?.name ?? (a.name ? { en: a.name } : undefined);

export function createDevLook(o: DevLookOptions): DevLook {
  const key = ensureDevKey(o.dataDir);
  const watch = o.watch ?? realWatch;
  const wait = o.debounceMs ?? 120;
  let on: { dir: string; say: DevSay; owner: object; unwatch: () => void; timer?: ReturnType<typeof setTimeout> } | undefined;

  const end = () => {
    if (!on) return undefined;
    const was = on;
    on = undefined;
    if (was.timer) clearTimeout(was.timer);
    try {
      was.unwatch();
    } catch {
      /* already closed */
    }
    return was;
  };

  const reload = (cur: NonNullable<typeof on>) => {
    if (on !== cur) return;
    const a = o.themes.devWear(cur.dir);
    const name = nameOf(a, o.themes);
    cur.say({ t: "plugin_dev_answer", op: "reload", ok: a.ok, ...(name ? { name } : {}), ...(a.error ? { error: a.error } : {}), ...(a.detail ? { detail: a.detail } : {}) });
  };

  const stop = (by: DevStopBy) => {
    const was = end();
    const off = o.themes.devStop();
    if (was) {
      try {
        was.say({ t: "plugin_dev_answer", op: "stopped", ok: true, by });
      } catch {
        /* its socket is gone */
      }
    }
    return !!was || off;
  };

  return {
    start(dir, say, owner) {
      const a = o.themes.devWear(dir);
      if (!a.ok) return a;
      if (on && on.owner !== owner) {
        const was = end()!;
        try {
          was.say({ t: "plugin_dev_answer", op: "stopped", ok: true, by: "another" });
        } catch {
          /* gone */
        }
      } else end();
      const at = o.themes.devLook()?.dir ?? dir;
      const cur: NonNullable<typeof on> = { dir: at, say, owner, unwatch: () => {} };
      on = cur;
      try {
        cur.unwatch = watch(at, () => {
          if (on !== cur) return;
          if (cur.timer) clearTimeout(cur.timer);
          if (wait <= 0) return reload(cur);
          cur.timer = setTimeout(() => reload(cur), wait);
        });
      } catch {
        /* no watch: worn once; the CLI can run again */
      }
      return a;
    },
    stop,
    release(owner) {
      if (!on || on.owner !== owner) return false;
      end();
      o.themes.devStop();
      return true;
    },
    keyOk(k) {
      if (typeof k !== "string" || k.length !== key.length) return false;
      return timingSafeEqual(Buffer.from(k), Buffer.from(key));
    },
    close() {
      end();
    },
  };
}
