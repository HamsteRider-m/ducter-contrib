// Where a task's place lives: this machine, or a worker (design/system.md "Workers").
// PlaceOps is everything the runner does on the machine that holds the place: plan and provision
// the worktree, run the harness session, merge, open a PR. Local ops call places.ts / OAR /
// integrate.ts directly; remote ops send the same calls down the worker's outbound socket
// (WorkerLink), where worker-host.ts runs them. The runner keeps all task state on the main.
import { randomBytes } from "node:crypto";
import type { AcpPermission } from "@ducter/protocol/src/acp.ts";
import { basename } from "node:path";
import type { ShownAsk, ShownFile } from "./shown.ts";
import type { BranchChanges, CopyFacts, FolderChanges, Place } from "@ducter/protocol";
import type { FolderStore } from "./folder.ts";
import type { HarnessEvent, HarnessPort, HarnessSession, NativeEntry, SessionSpec, WorkerLink, WorkerSessionFrame } from "@ducter/protocol/src/internal.ts";
import type { ActionResult, PrOptions } from "./integrate.ts";
import { WbFail, type WbCall, type WbFetch, type WbFetched } from "./workbench.ts";
import type { WbAnswer, WbError } from "@ducter/protocol/src/workbench.ts";
import type { ResolvedPlace } from "./places.ts";
import { remoteStartMs } from "./open-wait.ts";
import { sidecarFromWire, type BrowserSidecar, type SidecarInput, type SidecarWire } from "./browser.ts";
import type { DucterBrowserPort } from "@ducter/protocol/src/internal.ts";

export interface PlaceOps {
  /** Set for a worker; undefined for this machine. */
  device?: { id: string; name: string; online(): boolean; onOnline(fn: () => void): () => void };
  /** D-PENDING: `move`: a task moved here, planned and proven as places.ts planMove (a worker that answers without `fetch` is older and can't). */
  plan(place: Place | undefined, taskId: string, title: string, move?: { origin?: string }): Promise<ResolvedPlace>;
  provision(r: ResolvedPlace): Promise<void>;
  harness: HarnessPort;
  merge(place: Place): Promise<ActionResult>;
  openPr(place: Place, pr?: PrOptions): Promise<ActionResult>;
  /** What the task branch holds that its base doesn't (undefined: can't tell). */
  changes(place: Place): Promise<BranchChanges | undefined>;
  /** After a merge: remove the clean worktree Ducter made, keep the branch (integrate.ts).
   *  unstarted: a task dropped before it was briefed; its branch goes too while it holds nothing. */
  archive(place: Place, o?: { unstarted?: boolean }): Promise<ActionResult & { removed: boolean; bytes?: number; gone?: boolean }>;
  /** D514: what the computer that holds the copy says of it (integrate.ts copyFacts); undefined: it can't tell (an older worker). */
  copyFacts(place: Place): Promise<CopyFacts | undefined>;
  /** D522: what the repository says about naming branches (branch-name.ts branchRules), read where it is; undefined: nothing, or an older worker. */
  branchRules?(place: Place): Promise<string | undefined>;
  /** D142: the copy of a non-git folder, kept on the machine that holds it (folder.ts). */
  folder: FolderOps;
  /** D157: push the task branch before the task moves to another computer (E3). */
  push(place: Place): Promise<ActionResult>;
  /** #371: the branch on origin, read on the computer a task moves to (integrate.ts remoteBranchAt); undefined: it can't tell (an older worker). */
  remoteBranch?(place: Place, branch: string): Promise<{ sha?: string; none?: true; error?: string } | undefined>;
  /** D157: a browser place on a worker, built there with its browsers; absent for this machine. */
  browser?(input: SidecarInput): Promise<BrowserSidecar>;
  /** D206: a file the task shows the user, read where the task runs (shown.ts). */
  shown(a: ShownAsk): Promise<ShownFile>;
  /** D214: the workbench's ops where the working copy is (workbench.ts); a refusal is thrown as WbFail. */
  wb(a: WbCall): Promise<WbAnswer>;
  /** D214: a request for a task's page on a worker (its preview); absent for this machine (the home reaches it itself). */
  wbFetch?(a: WbFetch): Promise<WbFetched>;
}

/** FolderStore over a promise, so it can live on a worker. */
export interface FolderOps {
  prepare(taskId: string, folder: string): ReturnType<FolderStore["prepare"]>;
  finish(taskId: string): Promise<void>;
  changes(taskId: string, opts?: { files?: boolean }): Promise<FolderChanges | undefined>;
  undo(taskId: string, opts?: { path?: string; force?: boolean }): ReturnType<FolderStore["undo"]>;
  keep(taskId: string): Promise<{ ok: boolean; message: string }>;
}

export function localFolderOps(s: FolderStore): FolderOps {
  return {
    prepare: (id, f) => s.prepare(id, f),
    finish: async (id) => s.finish(id),
    changes: (id, o) => s.changes(id, o),
    undo: (id, o) => s.undo(id, o),
    keep: async (id) => s.keep(id),
  };
}

/** The device a place names; "local", empty, or absent mean this machine. */
export function deviceOf(place: Place | undefined): string | undefined {
  const d = (place as { device?: string } | undefined)?.device?.trim();
  return d && d !== "local" ? d : undefined;
}

/** Thrown when a session or request can't reach its worker. */
export class DeviceOfflineError extends Error {
  readonly offline = true;
  constructor(readonly device: string) {
    super(`${device} is not connected`);
  }
}
export const isOffline = (err: unknown): boolean => Boolean((err as { offline?: boolean } | undefined)?.offline);

/** Turn sent to a task resumed after its worker came back. */
export const DEVICE_BACK =
  "The machine you run on lost its connection to Ducter for a while and is back. Check where the work stands, then continue the task. Report via report_to_main when done, blocked, or needing a decision.";

/** A HarnessSession whose process runs on a worker. Events arrive as WorkerSessionFrames. */
function remoteSession(link: WorkerLink, key: string, init: { sessionId?: string; canSteer: boolean; canStop?: boolean; asks?: boolean }): HarnessSession {
  let id = init.sessionId ?? "";
  // D772: an ACP agent on the worker asking for permission: held here for the person (the
  // runner's own askAcpPermission), answered by the person's next words, sent down as a send.
  let pending: AcpPermission | undefined;
  let onPerm: ((p: AcpPermission) => void) | undefined;
  let busy = false;
  const queue: HarnessEvent[] = [];
  let done: { error?: string; offline?: boolean } | undefined;
  let wake: (() => void) | undefined;
  const linkFns = new Set<(s: "away" | "back") => void>();
  const off = link.onSession(key, (f: WorkerSessionFrame) => {
    // D293: the worker dropped and holds this session, or is back with it: no event, no end.
    if (f.t === "away" || f.t === "back") {
      for (const fn of linkFns) fn(f.t);
      return;
    }
    if (f.t === "perm") {
      pending = f.p;
      onPerm?.(f.p);
      return;
    }
    if (f.t === "ev") {
      busy = f.busy;
      if (f.sessionId) id = f.sessionId;
      queue.push(f.ev);
    } else if (f.t === "end") done = { ...(f.error ? { error: f.error } : {}), ...(f.offline ? { offline: true } : {}) };
    else return;
    wake?.();
  });
  const call = (op: string, args: object) =>
    link.call<{ busy?: boolean }>(op, { key, ...args }).then((r) => {
      if (typeof r?.busy === "boolean") busy = r.busy;
    });
  const asks = init.asks
    ? {
        pendingPermission: () => pending,
        onPermission(fn: (p: AcpPermission) => void) {
          onPerm = fn;
          if (pending) fn(pending);
        },
        answerPermission(words: string) {
          pending = undefined;
          void call("send", { text: words, mode: "steer" }).catch(() => {});
        },
      }
    : {};
  return {
    ...asks,
    get id() {
      return id;
    },
    canSteer: init.canSteer,
    busy: () => busy,
    onLink(fn) {
      linkFns.add(fn);
    },
    async send(text, mode, images, files, inputId) {
      busy = busy || mode === "turn" || mode === undefined;
      // D206: the pictures are files on the home; their bytes go down with the words.
      const pics = images?.length ? await Promise.all(images.map(async (i) => ({ mediaType: i.mediaType, name: basename(i.path), data: Buffer.from(await Bun.file(i.path).arrayBuffer()).toString("base64") }))) : undefined;
      // D259: so do the files the user sent; the worker keeps them and names its own path in the text.
      const docs = files?.length ? await Promise.all(files.map(async (f) => ({ name: f.name, home: f.path, data: Buffer.from(await Bun.file(f.path).arrayBuffer()).toString("base64") }))) : undefined;
      await call("send", { text, mode, ...(pics ? { images: pics } : {}), ...(docs ? { files: docs } : {}), ...(inputId ? { inputId } : {}) });
    },
    interrupt: () => call("interrupt", {}),
    // D521: a worker from D521 on says its session can stop one background job.
    ...(init.canStop ? { stopBackground: (id: string) => call("stopBackground", { id }) } : {}),
    async close() {
      off();
      await link.call("close", { key }, 10_000).catch(() => {});
    },
    async *events() {
      for (;;) {
        while (queue.length) yield queue.shift()!;
        if (done) {
          off();
          if (done.offline) throw new DeviceOfflineError(link.name);
          if (done.error) throw new Error(done.error);
          return;
        }
        await new Promise<void>((r) => (wake = r));
        wake = undefined;
      }
    },
  };
}

/** "@<device id>:<profile>": a worker's profile in the main's browser host (core/src/browser/remote.ts). */
const workerProfile = (deviceId: string, profile: string) => `@${deviceId}:${profile}`;

/**
 * D157: a worker's browser place. Native and cua-driver browsers run beside the session there;
 * Ducter's own browser there is driven by the main's browser tools over the worker's socket, so
 * the main attaches the task to that worker's profile.
 */
async function remoteBrowser(link: WorkerLink, input: SidecarInput, ducter: DucterBrowserPort | undefined, guard: <T>(p: Promise<T>) => Promise<T>): Promise<BrowserSidecar> {
  const { dataDir, ...rest } = input;
  let w: SidecarWire;
  try {
    w = await guard(link.call<SidecarWire>("browser", { input: rest }, 60_000));
  } catch (err) {
    // A Ducter there from before D157 doesn't know the op.
    if (/unknown op browser/.test(String((err as Error).message))) throw new Error(`browser tasks need a newer Ducter on ${link.name}: update it there`);
    throw err;
  }
  const evidenceDir = `${dataDir}/evidence/${input.taskId}`;
  if (w.driver === "ducter") {
    if (!ducter) throw new Error(`Ducter's browser on ${link.name} can't be driven from here`);
    const profile = workerProfile(link.id, w.profile ?? "default");
    return sidecarFromWire(
      { ...w, evidenceDir },
      {
        async ready() {
          const { mkdirSync } = await import("node:fs");
          mkdirSync(evidenceDir, { recursive: true });
          ducter.attach(input.taskId, { profile, evidenceDir, downloads: w.downloads ?? "" });
        },
        close: () => ducter.release(input.taskId),
      },
    );
  }
  return sidecarFromWire(w, {
    ready: () => guard(link.call<void>("browserReady", { taskId: input.taskId }, 60_000)).then(() => {}),
    close: () => link.call<{ closed: boolean }>("browserClose", { taskId: input.taskId }, 30_000).then((r) => !!r?.closed).catch(() => false),
  });
}

export function remoteOps(link: WorkerLink, o: { ducter?: DucterBrowserPort } = {}): PlaceOps {
  const guard = <T>(p: Promise<T>) => p.catch((err) => Promise.reject(isOffline(err) ? new DeviceOfflineError(link.name) : err));
  return {
    device: link,
    browser: (input) => remoteBrowser(link, input, o.ducter, guard),
    plan: (place, taskId, title, move) => guard(link.call<ResolvedPlace>("plan", { place, taskId, title, ...(move ? { move } : {}) })),
    provision: (r) => guard(link.call<void>("provision", { resolved: r }, 10 * 60_000)),
    harness: {
      async start(spec: SessionSpec) {
        const key = randomBytes(8).toString("hex");
        // The worker answers start before it sends the session's first frame, on one ordered
        // socket; the answer resolves in a microtask, so the listener is in place in time.
        const r = await guard(link.call<{ sessionId?: string; canSteer: boolean; canStop?: boolean; asks?: boolean }>("start", { key, spec }, remoteStartMs(spec.openWaitMs)));
        return remoteSession(link, key, r);
      },
      // #295: a worker's own agent catalogs, read there: a task's / and the New task card's
      // Where + Who resolve to this computer's installs and folders. An older worker (no op) or
      // a read that failed says undefined, like the local port's.
      inventory: (h, kind, cwd) =>
        guard(link.call<NativeEntry[] | null>("inventory", { harness: h, kind, cwd }, 20_000)).then((r) => r ?? undefined),
      available: async () => [],
    },
    merge: (place) => guard(link.call<ActionResult>("merge", { place }, 5 * 60_000)),
    // An older worker doesn't know "push": the move says so instead of moving half.
    push: (place) => guard(link.call<ActionResult>("push", { place }, 5 * 60_000)).catch((err) => (isOffline(err) ? Promise.reject(err) : { ok: false, message: `${link.name} couldn't push the branch: ${(err as Error).message}` })),
    // #371: an older worker doesn't know "remoteBranch": it can't tell, and the move asks first.
    remoteBranch: (place, branch) => link.call<{ sha?: string; none?: true; error?: string }>("remoteBranch", { place, branch }, 60_000).catch(() => undefined),
    openPr: (place, pr) => guard(link.call<ActionResult>("openPr", { place, ...(pr ? { pr } : {}) }, 5 * 60_000)),
    // An older worker doesn't know "changes": unknown, never an error in a report.
    changes: (place) => link.call<BranchChanges | undefined>("changes", { place }, 10_000).catch(() => undefined),
    // An older worker doesn't know "archive": its worktree stays, as before.
    // D514: an older worker doesn't know "copyFacts": can't tell, so its copies stay.
    copyFacts: (place) => link.call<CopyFacts | undefined>("copyFacts", { place }, 60_000).catch(() => undefined),
    // D522: an older worker doesn't know "branchRules": the branch is named without the repository's convention.
    branchRules: (place) => link.call<string | undefined>("branchRules", { place }, 10_000).then((r) => (typeof r === "string" && r ? r : undefined), () => undefined),
    archive: (place, o) => link.call<ActionResult & { removed: boolean; bytes?: number; gone?: boolean }>("archive", { place, ...(o?.unstarted ? { unstarted: true } : {}) }, 60_000).catch((err) => ({ ok: false, removed: false, message: `Kept the worktree on ${link.name}: ${err instanceof Error ? err.message : String(err)}` })),
    // D206: an older worker doesn't know "shown": the report goes on without that file.
    shown: (a) =>
      guard(link.call<{ name: string; data: string }>("shown", a, 60_000)).then((r) => ({ name: String(r?.name ?? ""), bytes: new Uint8Array(Buffer.from(String(r?.data ?? ""), "base64")) })),
    // D214: an older worker doesn't know "wb": the workbench says it can't be read there.
    wb: async (a) => {
      const r = await guard(link.call<{ ok: true; answer: WbAnswer } | { ok: false; error: WbError; message?: string }>("wb", a, 30_000)).catch((err) => {
        throw isOffline(err) ? new WbFail("offline") : new WbFail("unsupported", (err as Error).message);
      });
      if (!r?.ok) throw new WbFail(r?.error ?? "failed", r?.message);
      return r.answer;
    },
    wbFetch: async (a) => {
      const r = await guard(link.call<{ ok: true; answer: WbFetched } | { ok: false; error: WbError; message?: string }>("wbFetch", a, 70_000)).catch((err) => {
        throw isOffline(err) ? new WbFail("offline") : new WbFail("unsupported", (err as Error).message);
      });
      if (!r?.ok) throw new WbFail(r?.error ?? "failed", r?.message);
      return r.answer;
    },
    // D142: an older worker doesn't know these: it can't keep a copy, so the task asks first.
    folder: {
      prepare: (taskId, folder) => guard(link.call<Awaited<ReturnType<FolderStore["prepare"]>>>("folderPrepare", { taskId, folder }, 10 * 60_000)).catch((err) => (isOffline(err) ? Promise.reject(err) : { ok: false as const, why: "copy_failed" as const, detail: String(err) })),
      finish: (taskId) => link.call<void>("folderFinish", { taskId }, 60_000).catch(() => undefined),
      changes: (taskId, opts) => link.call<FolderChanges | undefined>("folderChanges", { taskId, opts }, 60_000).catch(() => undefined),
      undo: (taskId, opts) => guard(link.call<Awaited<ReturnType<FolderStore["undo"]>>>("folderUndo", { taskId, opts }, 10 * 60_000)),
      keep: (taskId) => guard(link.call<{ ok: boolean; message: string }>("folderKeep", { taskId }, 60_000)),
    },
  };
}
