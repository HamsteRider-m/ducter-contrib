// D-PENDING: the per-turn status blocks (pinned, apps, devices, projects, partners, live, keeps,
// helpers, your agents' mail) go into a session only when they change, keyed like Working Memory
// (D368). An appended block never breaks the prompt cache, but an unchanged one re-sent every turn
// is growth: measured on hel (2026-11-30, 30 turns) the blocks were ~1.15K of a median 1.8K-token
// turn, and keyed this way ~0.7K a turn of it was a repeat. `[time]` stays every turn
// (partner.ts). A fresh session (re-cut, cold start, a new harness) and a resumed one start empty,
// so each gets every block once; a turn whose input never reached the harness commits nothing.
import { estTokens } from "./spine/digest.ts";

export const STATUS_BLOCKS = ["pinned", "apps", "devices", "projects", "partners", "live", "keeps", "helpers", "mail"] as const;
export type StatusBlock = (typeof STATUS_BLOCKS)[number];

/** How each block is called in its own first words, for the lines this module writes. */
const LABEL: Record<StatusBlock, string> = {
  pinned: "pinned",
  apps: "apps",
  devices: "devices",
  projects: "projects",
  partners: "partners",
  live: "live",
  keeps: "keeps",
  helpers: "helpers",
  mail: "your agents' mail",
};

/**
 * What counts as a change. The free memory a computer measures moves every turn (on hel 28 of 29
 * turns differed only there); whether it has room for heavy work is in the words beside it and
 * still counts.
 */
const KEY: Partial<Record<StatusBlock, (text: string) => string>> = {
  devices: (t) => t.replace(/\d+(?:\.\d+)? GB free now/g, "GB free now"),
};

export interface StatusPass {
  /** The lines this turn carries, in order. */
  lines: string[];
  /** Each block rendered this turn and its rough tokens, sent or not (logged on turn_used). */
  sizes: Partial<Record<StatusBlock, number>>;
  /** The blocks not sent because the session already has them. */
  held: StatusBlock[];
}

export interface StatusGate {
  /** A new session (fresh or resumed): every block is given again. */
  reset(): void;
  /** This turn's blocks, by name and rendered text ("" when there is none now). */
  pass(blocks: readonly (readonly [StatusBlock, string])[]): StatusPass;
  /** The turn's input reached the harness: what it carried is now the session's. */
  commit(): void;
}

export function createStatusGate(): StatusGate {
  let given = new Map<StatusBlock, string>();
  let pending: Map<StatusBlock, string> | undefined;
  return {
    reset() {
      given = new Map();
      pending = undefined;
    },
    pass(blocks) {
      const next = new Map(given);
      const lines: string[] = [];
      const held: StatusBlock[] = [];
      const sizes: Partial<Record<StatusBlock, number>> = {};
      for (const [name, text] of blocks) {
        if (text) sizes[name] = estTokens(text);
        const key = text ? (KEY[name]?.(text) ?? text) : "";
        if (key === (given.get(name) ?? "")) {
          if (text) held.push(name);
          continue;
        }
        if (text) {
          lines.push(text);
          next.set(name, key);
        } else {
          lines.push(`[${LABEL[name]}] Nothing now: the [${LABEL[name]}] block an earlier turn gave no longer holds.`);
          next.delete(name);
        }
      }
      if (held.length) lines.push(`[unchanged] ${held.map((n) => `[${LABEL[n]}]`).join(", ")}: the latest block of that name above still holds; not repeated.`);
      pending = next;
      return { lines, sizes, held };
    },
    commit() {
      if (pending) given = pending;
      pending = undefined;
    },
  };
}
