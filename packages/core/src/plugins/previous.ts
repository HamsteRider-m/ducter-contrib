// D-PENDING (research/257 #3): the previous version of a plugin, kept so the person can go back.
//
// An update moves the installed folder aside to `<dataDir>/plugins/.previous/<id>` (a rename, so
// the bytes are exactly as they were) and the ledger keeps the old record as `previous`, pinned by
// its commit and content hash. Nothing loads a kept folder: the runtimes read only `record.dir`.
// 回到上一个版本 / Go back to the previous version checks the kept folder's hash and swaps it in
// with renames; the version gone back from is dropped. One previous version per plugin; a newer
// update prunes the older one, removal removes both, and a kept folder no record names is pruned
// at start.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { readInstalledLedger } from "./ledger.ts";

/** The folder under `<dataDir>/plugins` where previous versions are kept. */
export const PREVIOUS_FOLDER = ".previous";

/** Where one plugin's previous version is kept. */
export function previousDir(dataDir: string, id: string): string {
  return join(dataDir, "plugins", PREVIOUS_FOLDER, id);
}

/** A record as it was before an update, with when it was set aside. */
export type Kept<R> = Omit<R, "previous" | "latest" | "checkedAt"> & { keptAt: string };

interface Keepable {
  id: string;
  dir: string;
  kind?: "git" | "folder" | "repo";
}

/** Only a copy Ducter made can be kept (an author's own folder changes in place, by design). */
export function canKeep(dataDir: string, r: Keepable): boolean {
  return (r.kind === "git" || r.kind === "repo") && r.dir.startsWith(join(dataDir, "plugins") + "/") && existsSync(r.dir);
}

/**
 * Moves the installed folder aside as the previous version and returns the record as it was. An
 * older previous version is pruned (one per plugin). Undefined when there is nothing to keep, and
 * then the caller replaces the folder as before.
 */
export function keepPrevious<R extends Keepable>(dataDir: string, record: R, at: string): Kept<R> | undefined {
  if (!canKeep(dataDir, record)) return undefined;
  const to = previousDir(dataDir, record.id);
  mkdirSync(join(dataDir, "plugins", PREVIOUS_FOLDER), { recursive: true, mode: 0o700 });
  rmSync(to, { recursive: true, force: true });
  renameSync(record.dir, to);
  const snap = JSON.parse(JSON.stringify(record)) as R & { previous?: unknown; latest?: unknown; checkedAt?: unknown };
  delete snap.previous;
  delete snap.latest;
  delete snap.checkedAt;
  return { ...(snap as Omit<R, "previous" | "latest" | "checkedAt">), dir: to, keptAt: at };
}

/** Puts a kept folder back where it was, when the new version could not be put in place. */
export function restoreKept(dataDir: string, id: string, dir: string): void {
  const from = previousDir(dataDir, id);
  if (!existsSync(from)) return;
  rmSync(dir, { recursive: true, force: true });
  renameSync(from, dir);
}

/**
 * Swaps the kept version in: its files must still hash to its pin. The live folder is renamed
 * aside, the kept one renamed into its place, and only then is the version gone back from dropped;
 * a failure puts the live folder back, so the plugin is never left without one.
 */
export function swapToPrevious(dataDir: string, id: string, dir: string, hash: string, hashOf: (dir: string) => string): { ok: true } | { ok: false; error: "no_previous" | "hash_mismatch" | "rollback_failed"; detail?: string } {
  const kept = previousDir(dataDir, id);
  if (!existsSync(kept)) return { ok: false, error: "no_previous" };
  try {
    if (hashOf(kept) !== hash) return { ok: false, error: "hash_mismatch", detail: "the kept version's files changed after it was set aside" };
  } catch (e) {
    return { ok: false, error: "hash_mismatch", detail: (e as Error).message };
  }
  const aside = `${kept}.from`;
  rmSync(aside, { recursive: true, force: true });
  try {
    renameSync(dir, aside);
  } catch (e) {
    return { ok: false, error: "rollback_failed", detail: (e as Error).message };
  }
  try {
    renameSync(kept, dir);
  } catch (e) {
    renameSync(aside, dir);
    return { ok: false, error: "rollback_failed", detail: (e as Error).message };
  }
  rmSync(aside, { recursive: true, force: true });
  return { ok: true };
}

/** Removes one plugin's kept version (a removal, or a record that no longer has one). */
export function dropPrevious(dataDir: string, id: string): void {
  rmSync(previousDir(dataDir, id), { recursive: true, force: true });
}

/** Removes every kept folder no ledger record names as its previous version. Never throws. */
export function prunePrevious(dataDir: string): void {
  const root = join(dataDir, "plugins", PREVIOUS_FOLDER);
  if (!existsSync(root)) return;
  try {
    const ledger = readInstalledLedger(dataDir);
    for (const name of readdirSync(root)) {
      if (ledger[name]?.previous) continue;
      rmSync(join(root, name), { recursive: true, force: true });
    }
  } catch {
    /* a folder that can't be read is left for the next start */
  }
}
