// @ducter/runner: HarnessPort over OAR, task places (worktrees), task sessions, event normalization.
export { createRunner, shortId, slashOf, type Slash } from "./runner.ts";
export type { RunnerExt, RunnerOptions } from "./runner.ts";
export { createOarHarnessPort } from "./oar.ts";
export type { OarPortOptions, HarnessSessionExt, RuntimeLoader } from "./oar.ts";
export { registerTaskTools, normalizeReport, reportToMainSchema, checkpointSchema } from "./tools.ts";
export { taskBrief, kickoff, freshRound, NUDGE, backgroundEnded, REOPENED, RESUME_AFTER_RESTART, PRECOMPACT_NOTE, SAVE_BEFORE_COMPACT, afterCompaction } from "./brief.ts";
export { planPlace, provisionPlace, slugify } from "./places.ts";
export { browserSidecar, browserGate, browserBrief, browserDriverPref, nativeBrowserBrief, detectCuaDriver, profileName, socketPath, BROWSER_MCP_NAME } from "./browser.ts";
export type { BrowserOptions, BrowserSidecar, CuaDriverInfo } from "./browser.ts";
export { mergeTaskBranch, openDraftPr, type ActionResult } from "./integrate.ts";
export { remoteOps, deviceOf, isOffline, DeviceOfflineError, DEVICE_BACK, type PlaceOps } from "./remote.ts";
export { compositeHarnessPort, type AcpAgentsPort } from "./acp-harness.ts";
export { createWorkerHost, rewriteMcp, type WorkerHost, type WorkerHostOptions } from "./worker-host.ts";
export { unreachableReason } from "./runner.ts";
export { createKeyShelf, shellVar, keyEnvOk, type KeyShelf, type KeyShelfOptions } from "@ducter/protocol/src/key-shelf.ts";
