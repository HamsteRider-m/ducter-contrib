// D347: 加一台做事的电脑 / Add a computer for tasks: which step the sheet is on, from what the person chose
// and what the home said (lend frames, packages/core/src/lend.ts). Pure, so tests drive it.
import type { DeviceView, LendFrame, ServerFrame } from "@ducter/protocol";

/** D358: the one-time code a phone, a tablet or another window connects with (the Mac shows it on a sign in its scene). */
export type PairFrame = Extract<ServerFrame, { t: "pair_code" }>;

export type LendKind = "mac" | "linux" | "windows";

/** The sheet's state on the page: open while defined. */
export interface LendState {
  kind?: LendKind;
  /** The code's frame: the asking window's (with its line), merged with the later ones. */
  frame?: LendFrame;
  /** A lend_code is out and its answer not here yet. */
  awaiting?: boolean;
  /** D358: at 加一台设备 / Add a device's first step (what it is for). */
  add?: boolean;
  /** D358: came from that step, so back goes there. */
  fromAdd?: boolean;
  /** D358: connecting a phone, a tablet or a window: the code ("asking" until it comes), and how many were connected when it went out. */
  pair?: PairFrame | "asking";
  pairFrom?: number;
  /** When it was asked (ms): no answer within LEND_WAIT_MS is said, never an endless wait. */
  askedAt?: number;
  /** The home answered the lend_code with an error frame. */
  failed?: boolean;
}

/** How long the line waits for the home before it says it didn't answer (research/127). */
export const LEND_WAIT_MS = 8_000;

export type LendStep = "add" | "pair" | "ask" | "asking" | "failed" | "noaddress" | "line" | "expired" | "joined" | "here";

export function lendStep(l: LendState, now: number): LendStep {
  if (l.add) return "add";
  if (l.pair) return "pair";
  if (!l.kind) return "ask";
  const f = l.frame;
  if (!f) return l.failed || (l.askedAt !== undefined && now - l.askedAt >= LEND_WAIT_MS) ? "failed" : "asking";
  if (f.state === "here") return "here";
  if (f.state === "joined") return "joined";
  if (!f.address || !f.line) return "noaddress";
  if (now >= Date.parse(f.expiresAt)) return "expired";
  return "line";
}

/**
 * The sheet's back row and title, as word keys (research/165: never the same words twice). The first
 * step goes back to 你的设备; a kind's steps are titled by the kind (加一台 Mac) and go back to the
 * question (加一台做事的电脑); the last ones back to 加一台设备.
 */
export function lendHead(l: LendState, step: LendStep): { back: string; title: string } {
  const first = step === "add" || (step === "ask" && !l.fromAdd);
  const back = first ? "devices.title" : l.kind && step !== "joined" && step !== "here" ? "lend.title" : "add.back";
  const title = step === "add" ? "add.title" : step === "pair" ? "add.talk" : l.kind ? `lend.title.${l.kind}` : "lend.title";
  return { back, title };
}

/** Whole minutes the code has left, at least 1 while it still works. */
export function minutesLeft(f: Pick<LendFrame, "expiresAt">, now: number): number {
  return Math.max(1, Math.ceil((Date.parse(f.expiresAt) - now) / 60_000));
}

/**
 * A lend frame from the home into the sheet's state: the asking window takes the waiting frame it
 * asked for; the later ones (joined, here) land only on the same code, keeping the line.
 */
export function applyLend(l: LendState | undefined, f: LendFrame): LendState | undefined {
  if (!l) return l;
  if (f.state === "waiting") return l.awaiting ? { ...l, frame: f, awaiting: false } : l;
  if (!l.frame || l.frame.code !== f.code) return l;
  return { ...l, frame: { ...l.frame, ...f, ...(l.frame.line ? { line: l.frame.line } : {}) } };
}

/** The home answered a lend_code with an error ("lend_code: …"): the sheet says it couldn't make one. */
export function lendError(l: LendState | undefined, message: string): LendState | undefined {
  if (!l?.awaiting || !message.startsWith("lend_code:")) return l;
  return { ...l, awaiting: false, failed: true };
}

/** The lent computer as Devices shows it now: its name, OS word key, and the agents signed in there. */
export function arrived(f: LendFrame, devices: readonly DeviceView[] | undefined): { id?: string; name: string; os?: "linux" | "mac" | "windows"; arch?: string; agents: string[] } {
  const d = f.device ? devices?.find((x) => x.id === f.device) : undefined;
  const p = (d?.platform ?? "").toLowerCase();
  const os = p.startsWith("linux") ? "linux" : p.startsWith("win32") || p.startsWith("windows") ? "windows" : p.startsWith("darwin") || p.includes("mac") ? "mac" : undefined;
  const arch = /-(x64|arm64)$/.exec(p)?.[1];
  return {
    ...(f.device ? { id: f.device } : {}),
    name: d?.name ?? f.name ?? "",
    ...(os ? { os } : {}),
    ...(arch ? { arch } : {}),
    agents: (d?.harnesses ?? []).filter((h) => h.loggedIn).map((h) => h.harness),
  };
}
