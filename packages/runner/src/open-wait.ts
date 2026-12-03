// D-PENDING: how long a session's opening readbacks may take. An agent that is loading a long
// session (resuming it) answers its first control requests late: 2026-12-02, task 8dnq589f's
// Claude Code on a worker Mac didn't answer get_settings within OAR's fixed 30 s, seven times, on
// a session whose transcript was 68 MB. The wait is a guard against an agent that is truly stuck,
// not a measure of how fast it should be, so an open that loads history waits longer.

/** A fresh open keeps the runtime's own wait (OAR: 30 s per readback). A resume waits this long per readback. */
export const RESUME_OPEN_MS = 180_000;

/** The one retry after an open that took too long, and the fresh session after it: this long per readback. */
export const SLOW_OPEN_MS = 600_000;

/**
 * The open's readback ran past its wait: OAR's own words ("claude did not answer get_settings within
 * 30000 ms, so effort high cannot be confirmed"; the same for initialize, get_status, get_usage).
 * A machine message read by code, never the person's words.
 */
export function slowOpen(message: string): boolean {
  return /\bdid not answer [\w-]+ within \d+ ms\b/.test(message);
}

/** How long a worker's start may take before the home gives up on it: every readback at its wait, and room to launch. */
export function remoteStartMs(openWaitMs: number | undefined): number {
  return Math.max(5 * 60_000, 4 * (openWaitMs ?? 0) + 60_000);
}
