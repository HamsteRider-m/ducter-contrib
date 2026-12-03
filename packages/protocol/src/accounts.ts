// D-PENDING (where.md §21, research/219): the folders Ducter keeps for a second (third…) account of
// an agent on the same computer. Claude Code reads its account from CLAUDE_CONFIG_DIR and Codex
// from CODEX_HOME (harnesses.ts ACCOUNT_HOME_ENV); each extra account is one such folder,
// `<dataDir>/accounts/<agent>/<n>` with n from 2 (the person's own sign-in, in the agent's usual
// folder, is the first). Ducter never looks for the person's own extra folders: their keychain
// names are hashes (research/219 §1), so an account Ducter can run is one it signed in itself.
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ACCOUNT_HOME_ENV, isHarnessId } from "./harnesses.ts";

/** The folder that holds every extra account's folder. */
export const accountsRoot = (dataDir: string): string => join(dataDir, "accounts");

/** The config folder of an agent's n-th account (n ≥ 2). */
export const accountDir = (dataDir: string, harness: string, slot: number): string => join(accountsRoot(dataDir), harness, String(slot));

/** The extra accounts Ducter keeps for this agent here, by number (folders named 2, 3, … only). */
export function accountSlots(dataDir: string, harness: string, list: (p: string) => string[] = (p) => readdirSync(p)): number[] {
  if (!isHarnessId(harness) || !ACCOUNT_HOME_ENV[harness]) return [];
  let names: string[];
  try {
    names = list(join(accountsRoot(dataDir), harness));
  } catch {
    return [];
  }
  return names
    .filter((n) => /^\d+$/.test(n))
    .map(Number)
    .filter((n) => n > 1)
    .sort((a, b) => a - b);
}

/** Makes the next account's folder (owner-only) and returns its number. */
export function newAccountSlot(dataDir: string, harness: string): number {
  const have = accountSlots(dataDir, harness);
  const n = (have.at(-1) ?? 1) + 1;
  mkdirSync(accountDir(dataDir, harness, n), { recursive: true, mode: 0o700 });
  return n;
}

/** Forgets an extra account: its folder goes (the sign-in and the sessions in it with it). */
export function dropAccount(dataDir: string, harness: string, slot: number): void {
  if (slot < 2) return;
  rmSync(accountDir(dataDir, harness, slot), { recursive: true, force: true });
}

/**
 * The variable that points the agent at this account's folder; empty for the person's own sign-in
 * (slot 1 or none) and for an agent with no folder per account.
 */
export function accountEnv(dataDir: string, harness: string, slot: number | undefined): Record<string, string> {
  const name = isHarnessId(harness) ? ACCOUNT_HOME_ENV[harness] : undefined;
  return name && slot && slot > 1 ? { [name]: accountDir(dataDir, harness, slot) } : {};
}

/**
 * The folder an account's sessions live under: an extra account's own, else the agent's usual one
 * (the variable when it is set where Ducter runs, else its default under the home folder).
 */
export function accountHome(dataDir: string, harness: string, slot: number | undefined, env: Record<string, string | null | undefined> = process.env, home: string = homedir()): string | undefined {
  if (slot && slot > 1) return accountDir(dataDir, harness, slot);
  const name = isHarnessId(harness) ? ACCOUNT_HOME_ENV[harness] : undefined;
  if (!name) return undefined;
  return env[name] || join(home, harness === "codex" ? ".codex" : ".claude");
}
