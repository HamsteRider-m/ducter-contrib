// The worker's side of task placement (design/system.md "Workers"). The main sends
// requests down the worker's outbound socket; this runs them here, on the worker's disk and
// harnesses: plan/provision the place, run the harness session (OAR), merge, open a PR. Session
// events stream back up. The task's MCP tools still live on the main: their URL is rewritten to
// the main's address and the worker's device token is added (the main's gate accepts a worker
// token beside the task's role token on /mcp, nowhere else).
import type { HarnessEvent, HarnessPort, HarnessSession, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { runCheck } from "@ducter/protocol/src/checks-run.ts";
import type { AcpSession } from "./acp.ts";
import { folderInfo, realGit, type GitRun } from "@ducter/protocol/src/folder-info.ts";
import { archiveWorktree, copyFacts, branchChanges, mergeTaskBranch, openDraftPr, pushForMove, remoteBranchAt, type PrOptions } from "./integrate.ts";
import { wbErrorOf, wbHost, type WbCall, type WbFetch } from "./workbench.ts";
import { expandHome, planMove, planPlace, provisionPlace } from "./places.ts";
import { branchRules } from "./branch-name.ts";
import { createFolderStore } from "./folder.ts";
import { browserSidecar, sidecarWire, type BrowserOptions, type BrowserSidecar, type SidecarInput } from "./browser.ts";
import { basename, join } from "node:path";
import { expandTilde } from "@ducter/protocol/src/os-env.ts";
import { homedir } from "node:os";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { readShown } from "./shown.ts";
import { BROWSE_MAX, folderRoots, insideRoots, listFolders, projectRepos, realFs, type FsLike } from "@ducter/protocol/src/repos.ts";
import { ducterFolder, writeChosenFolder } from "@ducter/protocol/src/ducter-folder.ts";
import { moveDucterFolder } from "@ducter/protocol/src/folder-move.ts";
import { cloneRepo, type GitSpawn } from "@ducter/protocol/src/clone.ts";
import { answerClones } from "@ducter/protocol/src/clones.ts";
import { newProjectFolder } from "@ducter/protocol/src/new-folder.ts";
import { createGitLogin, type GhRun } from "@ducter/protocol/src/git-login.ts";

export interface WorkerHostOptions {
  dataDir: string; // the worker's own ~/.ducter (worktrees, scratch)
  harness: HarnessPort;
  /** The main's http(s) base as this worker reaches it, e.g. https://ducter.example.com */
  mainBase: string;
  deviceToken: string;
  send(frame: object): void;
  gh?: string;
  /** D197 test seam: how folderInfo runs git here. */
  git?: GitRun;
  /** D203 test seam: this computer's home folder and disk, for the repos and browse ops. */
  home?: string;
  /** Test seam: which system's folder naming (default process.platform). */
  platform?: string;
  /** D455 test seam: this computer's environment, for DUCTER_FOLDER_ROOTS (default process.env). */
  env?: Record<string, string | undefined>;
  fs?: FsLike;
  /** D204 test seam: how the clone op runs git here (no network in tests). */
  gitSpawn?: GitSpawn;
  /** D272 test seam: how the gitLogin op runs gh here (never a real sign-in in tests). */
  ghRun?: GhRun;
  /** D157: this computer's browsers for browser places (its Chrome and the agents' own tools,
   *  cua-driver, Ducter's own browser), as the home's runner has them. */
  browser?: BrowserOptions;
  /** D157: more ops the main may call (Ducter's own browser here: core/src/browser/remote.ts). */
  extraOps?: Record<string, (a: any) => Promise<unknown>>;
  /** D157: what this computer can do for tasks now (sent up after 上网 changes here). */
  abilities?: { set(id: "web" | "computer", on: boolean): Promise<{ ok: boolean; reason?: string; detail?: string }> };
  /** D539: the keys Ducter keeps on this computer (key-shelf.ts): its ops, a session's keyRefs, and what a task's events never carry up. */
  keys?: import("@ducter/protocol/src/key-shelf.ts").KeyShelf;
}

export interface WorkerHost {
  handle(frame: { t: string; id?: number; op?: string; args?: any }): Promise<void>;
  /** The socket to the main is gone: close every session (the main resumes them by id later). */
  closeAll(): Promise<void>;
  sessions(): number;
  /** D293: the keys of the sessions it holds (said in the hello after a drop, so the home reattaches them). */
  held(): string[];
  /** D148: ops a restart mustn't cut short (merge, archive, folder undo/keep) running now. */
  critical(): number;
  /** Sessions in the middle of a turn. */
  turning(): number;
  /** D156: sessions on this AI agent in the middle of a turn. */
  turningOn(harness: string): number;
}

/** The ops an update waits for before it restarts this worker (D148 (4)). */
const CRITICAL_OPS = new Set(["merge", "archive", "folderUndo", "folderKeep"]);

/** Main's loopback MCP URL → the main's address as seen from here, plus the device token. */
export function rewriteMcp(spec: SessionSpec, mainBase: string, deviceToken: string): SessionSpec {
  const base = mainBase.replace(/\/+$/, "");
  // D393: Mem carried from the home: its relay and its plugin's copy, on the main's address. They
  // carry their own per-task key (never the device token: a sandbox here must not hold that).
  const home = (raw: string) => {
    try {
      const u = new URL(raw);
      return /^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname) ? base + u.pathname + u.search : raw;
    } catch {
      return raw;
    }
  };
  const env = spec.env?.NMEM_API_URL ? { ...spec.env, NMEM_API_URL: home(spec.env.NMEM_API_URL) } : spec.env;
  return {
    ...spec,
    ...(env ? { env } : {}),
    ...(spec.pluginUrls ? { pluginUrls: spec.pluginUrls.map(home) } : {}),
    mcp: spec.mcp.map((m) => {
      if (!("url" in m)) return m;
      let u: URL;
      try {
        u = new URL(m.url);
      } catch {
        return m;
      }
      if (!/^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname)) return m;
      return { ...m, url: base + u.pathname + u.search, headers: { ...m.headers, "X-Ducter-Device": deviceToken } };
    }),
  };
}

/** HarnessEvent.raw can hold anything; keep what the runner reads, and only if it's JSON-safe. */
function wireEvent(ev: HarnessEvent): HarnessEvent {
  if (ev.raw === undefined) return ev;
  try {
    JSON.stringify(ev.raw);
    return ev;
  } catch {
    const r = ev.raw as { kind?: unknown; outcome?: unknown };
    return { ...ev, raw: { kind: r?.kind, outcome: r?.outcome } };
  }
}

export function createWorkerHost(o: WorkerHostOptions): WorkerHost {
  // D455: the folders this computer lets the home look through and add (set here, never by the home).
  const roots = folderRoots(o.env ?? process.env, o.home ?? homedir());
  // D204: this computer's Ducter folder, including the path the person chose (folder.json here).
  const thisHome = () => o.home ?? homedir();
  const folderNow = () => ducterFolder({ home: thisHome(), dataDir: o.dataDir, ...(o.platform ? { platform: o.platform } : {}), ...(o.env ? { env: o.env } : {}) });
  const sessions = new Map<string, HarnessSession>();
  // D157: each browser place's browser here, by task (the main reads its tool events).
  const browsers = new Map<string, BrowserSidecar>();
  const harnessOf = new Map<string, string>(); // session key -> its AI agent (D156)
  // D142: the copy of a non-git folder lives here, beside the folder (folder.ts).
  const folders = createFolderStore({ root: join(o.dataDir, "snapshots") });
  folders.sweep();
  // D214: the workbench for the tasks here (their working copies are on this computer).
  const bench = wbHost({ dataDir: o.dataDir, folders });
  /** D206: a picture the home sent with a message, kept in <dataDir>/media-in under its own name. */
  const keepPicture = (i: { name?: unknown; mediaType?: unknown; data?: unknown }) => {
    const name = basename(String(i.name ?? "")).replace(/[^A-Za-z0-9._-]/g, "") || "picture";
    const dir = join(o.dataDir, "media-in");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const path = join(dir, name);
    if (!existsSync(path)) writeFileSync(path, Buffer.from(String(i.data ?? ""), "base64"), { mode: 0o600 });
    return { path, mediaType: String(i.mediaType ?? "image/png") };
  };
  /**
   * D259: a file the user sent, kept here under its own name (one folder per file on the home), and
   * the text's mention of the home's path turned into this worker's.
   */
  const keepFiles = (text: string, files: unknown): string => {
    if (!Array.isArray(files)) return text;
    for (const f of files as { name?: unknown; home?: unknown; data?: unknown }[]) {
      const home = String(f.home ?? "");
      const name = basename(String(f.name ?? "").replace(/\\/g, "/")).replace(/[\u0000-\u001f:]/g, "_").replace(/^\.+/, "").slice(0, 120) || "file";
      const slot = basename(home.slice(0, home.length - basename(home).length - 1)).replace(/[^A-Za-z0-9_-]/g, "") || "f";
      const dir = join(o.dataDir, "media-in", "files", slot);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const path = join(dir, name);
      if (!existsSync(path)) writeFileSync(path, Buffer.from(String(f.data ?? ""), "base64"), { mode: 0o600 });
      if (home) text = text.split(home).join(path);
    }
    return text;
  };
  const busyOf = (s: HarnessSession) => {
    try {
      return Boolean(s.busy());
    } catch {
      return false;
    }
  };
  const idOf = (s: HarnessSession) => {
    try {
      return s.id || undefined;
    } catch {
      return undefined;
    }
  };

  async function pump(key: string, s: HarnessSession) {
    let error: string | undefined;
    try {
      for await (const ev of s.events()) o.send({ t: "ev", key, ev: hideKept(wireEvent(ev)), busy: busyOf(s), sessionId: idOf(s) });
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    if (sessions.get(key) === s) sessions.delete(key);
    o.send({ t: "end", key, ...(error ? { error } : {}) });
  }

  /** D539: a key kept here that a task's command printed never leaves this computer in its events. */
  const hideKept = (ev: HarnessEvent): HarnessEvent => {
    const vs = (o.keys?.values() ?? []).filter((v) => v.length >= 6).map((v) => JSON.stringify(v).slice(1, -1));
    if (!vs.length) return ev;
    const raw = JSON.stringify(ev);
    if (!vs.some((v) => raw.includes(v))) return ev;
    let out = raw;
    for (const v of vs.sort((a, b) => b.length - a.length)) out = out.split(v).join("••••••");
    return JSON.parse(out) as HarnessEvent;
  };

  const need = (key: string) => {
    const s = sessions.get(key);
    if (!s) throw new Error("no such session on this worker (it may have restarted)");
    return s;
  };

  // D272: this computer's GitHub sign-in (one in flight at a time; the home asks start, then wait).
  const gitLogin = createGitLogin(o.ghRun ? { run: o.ghRun } : {});
  const ops: Record<string, (a: any) => Promise<unknown>> = {
    plan: (a) => (a.move ? planMove(a.place, a.taskId, a.title, o.dataDir, a.move) : planPlace(a.place, a.taskId, a.title, o.dataDir)),
    provision: (a) => provisionPlace(a.resolved),
    async start(a) {
      // D539: the keys this task holds here go into its environment here; the home never sent a value.
      const spec = rewriteMcp(a.spec, o.mainBase, o.deviceToken);
      const s = await o.harness.start(o.keys ? o.keys.withKeys(spec) : spec);
      sessions.set(a.key, s);
      harnessOf.set(a.key, String(a.spec?.harness ?? ""));
      // D772: an ACP agent here asking for permission: up to the home, where the person decides.
      const asks = "onPermission" in s;
      if (asks) (s as AcpSession).onPermission((p) => o.send({ t: "perm", key: a.key, p }));
      // Answer first, then stream: the main registers its listener when the answer lands.
      setTimeout(() => void pump(a.key, s), 0);
      return { sessionId: idOf(s), canSteer: s.canSteer, ...(typeof s.stopBackground === "function" ? { canStop: true } : {}), ...(asks ? { asks: true } : {}) };
    },
    async send(a) {
      const s = need(a.key);
      // D772: an open ACP permission request is what the person's words answer, as on the home.
      if ("pendingPermission" in s && (s as AcpSession).pendingPermission()) {
        (s as AcpSession).answerPermission(String(a.text ?? ""));
        return { busy: busyOf(s) };
      }
      // D206: pictures from the home, written here once (by their content-addressed name).
      const images = Array.isArray(a.images) ? a.images.map((i: { name?: unknown; mediaType?: unknown; data?: unknown }) => keepPicture(i)) : undefined;
      // D325: the steer's input id, so its echo matches by id there too (a main before it sends none).
      await s.send(keepFiles(a.text, a.files), a.mode, images?.length ? images : undefined, undefined, typeof a.inputId === "string" ? a.inputId : undefined);
      return { busy: busyOf(s) };
    },
    // D206: a file a task here shows the user (only from its own folders, shown.ts).
    shown: async (a: { path?: unknown; cwd?: unknown; taskId?: unknown }) => {
      const f = readShown({ path: String(a.path ?? ""), cwd: String(a.cwd ?? ""), taskId: String(a.taskId ?? "") }, { dataDir: o.dataDir });
      return { name: f.name, data: Buffer.from(f.bytes).toString("base64") };
    },
    async interrupt(a) {
      await need(a.key).interrupt();
      return {};
    },
    // D521: one background job of a session here, stopped by its agent's own stop.
    async stopBackground(a) {
      const s = need(a.key);
      if (!s.stopBackground) throw new Error("this agent can't stop one job by itself");
      await s.stopBackground(String(a.id ?? ""));
      return {};
    },
    async close(a) {
      const s = sessions.get(a.key);
      sessions.delete(a.key);
      await s?.close().catch(() => {});
      return {};
    },
    merge: (a) => mergeTaskBranch(a.place),
    // D157: a repo task leaving this computer pushes its branch first (E3).
    push: (a) => pushForMove(a.place),
    // #371: a task moving here reads its branch on origin from here (its old computer couldn't push).
    remoteBranch: (a) => remoteBranchAt(a.place, String(a.branch ?? "")),
    openPr: (a) => openDraftPr(a.place, { gh: o.gh, ...(a.pr && typeof a.pr === "object" ? (a.pr as PrOptions) : {}) }),
    changes: (a) => branchChanges(a.place),
    archive: (a) => archiveWorktree(a.place, o.dataDir, { unstarted: a.unstarted === true }),
    // D514: read-only facts about a copy here, for the home's tidy (the removal itself is archive, checked again here).
    copyFacts: (a) => copyFacts(a.place, o.dataDir),
    // D522: what a repository here says about naming branches, for the home's slug writer (read only).
    branchRules: async (a) => (a.place?.kind === "repo" && typeof a.place.repoPath === "string" ? (branchRules(expandHome(a.place.repoPath)) ?? null) : null),
    folderPrepare: (a) => folders.prepare(String(a.taskId), String(a.folder)),
    folderFinish: async (a) => {
      folders.finish(String(a.taskId));
      folders.sweep();
    },
    folderChanges: (a) => folders.changes(String(a.taskId), a.opts),
    // D214: the workbench's ops on a task's working copy here, confined to it (workbench.ts).
    wb: (a: WbCall) => bench.op(a).then((answer) => ({ ok: true, answer }), (e) => ({ ok: false, ...wbErrorOf(e) })),
    wbFetch: (a: WbFetch) => bench.fetch(a).then((answer) => ({ ok: true, answer }), (e) => ({ ok: false, ...wbErrorOf(e) })),
    folderUndo: (a) => folders.undo(String(a.taskId), a.opts),
    folderKeep: async (a) => folders.keep(String(a.taskId)),
    // D112: a waiter's check runs here when the task works on this device (read-only, validated
    // again here: the worker never trusts the main to have checked).
    check: (a) => runCheck(a.spec, a.outputMax ? { outputMax: Math.min(Number(a.outputMax), 1024 * 1024) } : {}),
    // D197: what a folder here is (missing, a folder, or a repo with its branches), so a home
    // elsewhere can add it as a project and offer its branches. Read-only.
    // D455: a computer that set DUCTER_FOLDER_ROOTS lets nothing outside them be added.
    folderInfo: async (a: { path?: unknown }) => {
      const path = String(a.path ?? "");
      if (roots.explicit && path && !insideRoots(expandTilde(path, o.home ?? homedir()), roots.roots, o.fs ?? realFs)) return { exists: false };
      return folderInfo(path, o.git ?? realGit);
    },
    // D204: this computer's Ducter folder and the projects in it (`<folder>/projects/*`), most
    // recently touched first, with each one's origin and default branch (read from its files, no
    // git), so the home's New task card lists them and finds this computer's copy of a repo.
    // Read-only: nothing is made, and nothing outside the Ducter folder is looked at.
    repos: async () => {
      const now = folderNow();
      return { folder: now.path, why: now.why, repos: projectRepos(join(now.path, "projects"), o.fs ?? realFs) };
    },
    // D395: which copies of one repository this computer has (its origin must be that repository;
    // nothing else on the disk is sent), and with probe, whether its git can read it. Read-only.
    clones: async (a: { remote?: unknown; probe?: unknown }) => {
      const home = thisHome();
      return answerClones(a, { home, ducterProjects: join(folderNow().path, "projects"), ...(o.fs ? { fs: o.fs } : {}), ...(o.gitSpawn ? { spawn: o.gitSpawn } : {}) });
    },
    // D204: 从 Git 地址加… / Add from a Git address…: clone into this computer's Ducter folder with
    // its own git sign-in. Only the address comes from the home, checked here again (clone.ts).
    clone: (a: { address?: unknown }) => cloneRepo(a.address, { home: thisHome(), dataDir: o.dataDir, ...(o.platform ? { platform: o.platform } : {}), ...(o.gitSpawn ? { spawn: o.gitSpawn } : {}), ...(o.fs ? { repoFs: o.fs } : {}) }),
    // D272: 新建一个文件夹 here: <Ducter folder>/projects/<name> (one folder name, checked here again).
    newFolder: async (a: { name?: unknown }) => newProjectFolder(a.name, { home: thisHome(), dataDir: o.dataDir, ...(o.platform ? { platform: o.platform } : {}) }),
    // D204 (the person's choice): move this computer's Ducter folder, projects/ and worktrees/ with
    // it, repairing git's worktree paths; then keep the chosen path here. The home checks that no
    // task is running there and records the move in its Log.
    moveFolder: async (a: { path?: unknown }) => {
      const now = folderNow();
      if (now.why === "env") return { ok: false as const, reason: "env" as const, message: "DUCTER_FOLDER is set on this computer, so its Ducter folder can't be changed from here." };
      const r = await moveDucterFolder({ from: now.path, to: String(a.path ?? ""), home: thisHome(), dataDir: o.dataDir, ...(o.gitSpawn ? { spawn: o.gitSpawn } : {}) });
      if (r.ok) writeChosenFolder(o.dataDir, r.path);
      return r;
    },
    // D272: 登录 GitHub here, through this computer's own gh. The token (action token) goes to gh's stdin only.
    gitLogin: async (a: { action?: unknown; token?: unknown }) => {
      switch (a.action) {
        case "start":
          return gitLogin.start();
        case "wait":
          return gitLogin.wait();
        case "cancel":
          return gitLogin.cancel();
        case "token":
          return gitLogin.token(typeof a.token === "string" ? a.token : "");
        default:
          return gitLogin.status();
      }
    },
    // D203: a folder's subfolders here (never its files), for 找一个文件夹… / Find a folder…;
    // confined to this computer's home folder, links resolved first. Read-only.
    browse: async (a: { path?: unknown }) => listFolders(typeof a.path === "string" ? a.path : undefined, o.home ?? homedir(), o.fs ?? realFs, BROWSE_MAX, roots.roots),
    // D202: the models an AI agent's account offers here, with their effort levels, for the home's
    // New task card (token-free; null when it can't say). Read-only.
    models: async (a: { harness?: unknown }) => (await o.harness.models?.(String(a.harness ?? "")).catch(() => undefined)) ?? null,
    // #295: the agent's own commands or skills in a folder on this computer (a task's cwd, or the
    // New task card's Where + Who, defaulting to this computer's home), read here with this
    // computer's installs: the home's / list. Token-free; null when it can't say. Read-only.
    inventory: async (a: { harness?: unknown; kind?: unknown; cwd?: unknown }) =>
      (await o.harness.inventory?.(String(a.harness ?? ""), a.kind === "skills" ? "skills" : "commands", String(a.cwd ?? "").trim() || (o.home ?? homedir())).catch(() => undefined)) ?? null,
    // D157: a browser place on this computer, with this computer's browsers and sign-ins.
    async browser(a: { input?: Omit<SidecarInput, "dataDir"> }) {
      const input = { ...(a.input as SidecarInput), dataDir: o.dataDir };
      if (input.place?.kind !== "browser") throw new Error("not a browser place");
      const sc = await browserSidecar(input, o.browser ?? {});
      if (!sc) throw new Error("this browser place could not be prepared");
      const old = browsers.get(input.taskId);
      browsers.set(input.taskId, sc);
      if (old && old !== sc) await old.close().catch(() => false);
      return sidecarWire(sc);
    },
    async browserReady(a: { taskId?: unknown }) {
      const sc = browsers.get(String(a.taskId ?? ""));
      if (!sc) throw new Error("no browser for that task on this computer (it may have restarted)");
      await sc.ready();
      return {};
    },
    async browserClose(a: { taskId?: unknown }) {
      const id = String(a.taskId ?? "");
      const sc = browsers.get(id);
      browsers.delete(id);
      return { closed: sc ? await sc.close().catch(() => false) : false };
    },
    // D157: 上网 added or removed on this computer's card (from any window of the home).
    async ability(a: { id?: unknown; on?: unknown }) {
      // D235: 用电脑 too, saved here.
      if ((a.id !== "web" && a.id !== "computer") || !o.abilities) return { ok: false, reason: "failed" };
      return o.abilities.set(a.id, a.on === true);
    },
    ...(o.keys?.ops ?? {}),
    ...(o.extraOps ?? {}),
  };

  let inCritical = 0;
  return {
    async handle(f) {
      if (f.t !== "req" || typeof f.id !== "number") return;
      const op = ops[f.op ?? ""];
      const crit = CRITICAL_OPS.has(f.op ?? "");
      if (crit) inCritical++;
      try {
        if (!op) throw new Error(`unknown op ${f.op}`);
        const result = await op(f.args ?? {});
        o.send({ t: "res", id: f.id, ok: true, result: result ?? null });
      } catch (err) {
        o.send({ t: "res", id: f.id, ok: false, error: err instanceof Error ? err.message : String(err) });
      } finally {
        if (crit) inCritical--;
      }
    },
    async closeAll() {
      const all = [...sessions.values()];
      sessions.clear();
      await Promise.all(all.map((s) => s.close().catch(() => {})));
    },
    sessions: () => sessions.size,
    held: () => [...sessions.keys()],
    critical: () => inCritical,
    turning: () => [...sessions.values()].filter(busyOf).length,
    turningOn: (h) => [...sessions.entries()].filter(([k, s]) => harnessOf.get(k) === h && busyOf(s)).length,
  };
}
