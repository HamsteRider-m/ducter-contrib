// Workers dial in at /worker with a worker device token (auth.ts) and stay connected. This file
// is the main's side of that socket: presence (who is online, with which harnesses) and a small
// request/response + session-frame transport (WorkerLink) that the runner uses to place tasks
// on a worker (runner/src/remote.ts; design/system.md "Workers").
import type { ServerWebSocket } from "bun";
import type { WorkerInfo, WorkerLink, WorkerLinks, WorkerSessionFrame } from "@ducter/protocol/src/internal.ts";
import type { Device } from "./auth.ts";
import type { DeviceVia, ReachWay } from "@ducter/protocol/src/reach.ts";
import { parseResources, resourcesMoved } from "@ducter/protocol/src/resources.ts";

/** D293: a worker keeps its sessions this long after its socket drops; the home waits a little longer. */
export const HOLD_MS = 120_000;
const HOLD_SLACK_MS = 15_000;

/** A request to a worker that is (or went) offline. The runner turns it into 连不上 / Can't reach. */
export class WorkerOfflineError extends Error {
  readonly offline = true;
  constructor(name: string) {
    super(`${name} is not connected`);
  }
}

export interface WorkerHello {
  t: "hello";
  name?: string;
  os?: string;
  arch?: string;
  version?: string;
  /** laptop | mini | server: how the device is drawn on Your devices and abilities. */
  kind?: string;
  /** D156: version and how each agent was installed ride along. */
  harnesses?: { id: string; installed: boolean; loggedIn: boolean; version?: string; how?: string; account?: string; installable?: boolean; setup?: import("@ducter/protocol").AgentSetupState; login?: import("@ducter/protocol").AgentLoginState; /** D549 */ trouble?: import("@ducter/protocol").AgentTrouble; /** D772: an ACP agent plugin there, by its plugin name (an older Ducter says neither). */ name?: string; acp?: true }[];
  /** D148: how it updates (self · app · source), and the outcome of its last update when it restarted for one. */
  how?: string;
  /** D187: how "app", and it can ask the app on its Mac to update (app-update.ts). */
  asksApp?: boolean;
  update?: import("./updates.ts").WorkerUpdateFrame;
  /** D157: what it can do for tasks, as its own probes say (上网 with where: chrome | ducter). */
  abilities?: import("@ducter/protocol").DeviceAbility[];
  /** D157: it doesn't sleep (a server, a desktop Mac). */
  alwaysOn?: boolean;
  /** D227: one id per worker process: another one means its Ducter restarted since the last hello. */
  boot?: string;
  /** D227: the agents this process is updating now. */
  agentUpdates?: string[];
  /** D366: where Nowledge Mem stands there (absent from a worker before D366, or before it looked). */
  mem?: import("@ducter/protocol").DeviceMemView;
  /** D377: the person's own agents' records there: their yes, and which agents wrote when (file times alone). */
  records?: import("@ducter/protocol").DeviceRecordsView;
  /**
   * D293: the sessions this worker still holds after its socket dropped (its grace, 2 min): the
   * home reattaches these and ends the rest. Absent (a worker before D293): every session ended.
   */
  held?: string[];
  /** D538: what that computer has and has free (its own look), updated on each heartbeat. */
  resources?: import("@ducter/protocol").DeviceResources;
  /** D204: its Ducter folder and why it is there (env means DUCTER_FOLDER is set there). */
  folder?: { path: string; why?: "env" | "chosen" | "data" | "default" | "fallback" };
}

/** What the main last knew of a worker that isn't connected now. */
export interface WorkerAway {
  lastSeen: string;
  /** The worker said it was going to sleep ({t:"sleep"}) before its socket went. */
  asleep: boolean;
  hello?: WorkerHello;
}

export interface OnlineWorker {
  deviceId: string;
  name: string;
  since: string;
  hello?: WorkerHello;
  /** D293: how it reaches the home now. */
  via?: DeviceVia & { url?: string };
}

export interface WorkerSocketData {
  worker: true;
  device: Device;
  since: string;
  /** D293: how it reached the home (core reads it off the upgrade request). */
  via?: DeviceVia & { url?: string };
}

export interface Workers extends WorkerLinks {
  online(): OnlineWorker[];
  /** Workers seen since the main started that aren't connected now, by device id. */
  away(): Map<string, WorkerAway>;
  /** Runs fn when a worker comes, goes, or says it is going to sleep. */
  onChange(fn: () => void): () => void;
  /** A paired worker got a new name (D84): links, tasks and frames use it from now on. */
  renamed(deviceId: string, name: string): void;
  /** D293: its computer is going to sleep (the Mac app said so on its own socket). */
  sleeping(deviceId: string): void;
  /** D293: the ways to reach the home changed: every connected worker hears them. */
  ways(frame: { t: "ways"; ways: ReachWay[]; key?: string; fp?: string }): void;
  websocket: {
    open(ws: ServerWebSocket<WorkerSocketData>): void;
    close(ws: ServerWebSocket<WorkerSocketData>): void;
    message(ws: ServerWebSocket<WorkerSocketData>, raw: string | Buffer): void;
  };
  stop(): void;
}

type Handlers = { open(ws: any): void; close(ws: any, code?: number, reason?: string): void; message(ws: any, m: string | Buffer): void | Promise<void>; pong?(ws: any): void };

/** D293: every socket is pinged this often, and closed when nothing came from it for DEAD_MS. */
export const PING_MS = 15_000;
export const DEAD_MS = 45_000;
/** Close code for a socket that stopped answering. */
export const CLOSE_SILENT = 4408;

/**
 * D293: liveness for the home's side of every socket. heard() on anything that arrives (a frame,
 * a pong to the WebSocket ping every client answers by itself); sweep() pings the live ones and
 * cuts the ones silent for deadMs (a laptop that changed Wi-Fi leaves its socket half-open).
 */
export function createLiveness(o: { now?: () => number; deadMs?: number } = {}) {
  const now = o.now ?? Date.now;
  const heardAt = new Map<any, number>();
  return {
    heard: (ws: any) => void heardAt.set(ws, now()),
    /** A pong: counts only for a socket this tracks. */
    touch: (ws: any) => void (heardAt.has(ws) && heardAt.set(ws, now())),
    forget: (ws: any) => void heardAt.delete(ws),
    sweep() {
      for (const [ws, at] of heardAt) {
        if (now() - at > (o.deadMs ?? DEAD_MS)) {
          heardAt.delete(ws);
          try {
            if (typeof ws.terminate === "function") ws.terminate();
            else ws.close(CLOSE_SILENT, "no answer");
          } catch {}
        } else
          try {
            ws.ping?.();
          } catch {}
      }
    },
    size: () => heardAt.size,
  };
}

/** Close code sent to a socket whose device was disconnected (`ducter devices disconnect`). */
export const CLOSE_REVOKED = 4401;

/**
 * One Bun.serve socket handler for both kinds: client sockets (ws.ts) and worker sockets.
 * Sockets opened with a device token are re-checked every `sweepMs`: revoking happens in another
 * process (the CLI), so a live socket of a revoked device is closed here with CLOSE_REVOKED, and
 * a worker renamed there takes its new name.
 */
export function splitSockets(
  client: Handlers,
  workers: Workers,
  opts: { isLive?: (deviceId: string) => boolean; nameOf?: (deviceId: string) => string | undefined; sweepMs?: number; pingMs?: number } = {},
): Handlers & { stop(): void; pong(ws: any): void } {
  const alive = createLiveness();
  const pinger = setInterval(() => alive.sweep(), opts.pingMs ?? PING_MS);
  (pinger as any).unref?.();
  const isWorker = (ws: any) => ws.data?.worker === true;
  const withDevice = new Set<any>();
  const timer = opts.isLive
    ? setInterval(() => {
        for (const ws of withDevice) {
          if (!opts.isLive!(ws.data.device.id)) ws.close(CLOSE_REVOKED, "device disconnected");
          // Renamed from the CLI (another process): the worker's links pick up the new name.
          else if (isWorker(ws)) {
            const name = opts.nameOf?.(ws.data.device.id);
            if (name && name !== ws.data.device.name) workers.renamed(ws.data.device.id, name);
          }
        }
      }, opts.sweepMs ?? 10_000)
    : undefined;
  return {
    open: (ws) => {
      alive.heard(ws);
      if (ws.data?.device) withDevice.add(ws);
      return isWorker(ws) ? workers.websocket.open(ws) : client.open(ws);
    },
    close: (ws, code, reason) => {
      alive.forget(ws);
      withDevice.delete(ws);
      return isWorker(ws) ? workers.websocket.close(ws) : client.close(ws, code, reason);
    },
    message: (ws, m) => (alive.heard(ws), isWorker(ws) ? workers.websocket.message(ws, m) : client.message(ws, m)),
    pong: (ws) => alive.touch(ws),
    stop: () => (clearInterval(timer), clearInterval(pinger)),
  };
}

type Gated = { pass: true; via: "local" } | { pass: true; via: "device"; device: Device };

/**
 * Routes that concern devices, after the gate let the request through. Returns undefined when
 * the path isn't one of them. A worker token opens only /worker; a client token never does.
 */
export function deviceRoutes(req: Request, g: Gated, srv: { upgrade(req: Request, o: { data: WorkerSocketData }): boolean }, workers: Workers, via?: () => DeviceVia & { url?: string }): Response | "upgraded" | undefined {
  const path = new URL(req.url).pathname;
  if (path === "/worker") {
    if (g.via !== "device" || g.device.kind !== "worker") return new Response("this device joined as an app; to run tasks here, join with: ducter worker <address> --code <code>", { status: 403 });
    const v = via?.();
    return srv.upgrade(req, { data: { worker: true, device: g.device, since: new Date().toISOString(), ...(v ? { via: v } : {}) } }) ? "upgraded" : new Response("upgrade failed", { status: 400 });
  }
  if (g.via === "device" && g.device.kind === "worker" && path !== "/mcp") return new Response("workers only use /worker and /mcp", { status: 403 });
  if (path === "/devices/online") {
    if (g.via !== "local") return new Response("not found", { status: 404 });
    return Response.json({ workers: workers.online() });
  }
}

export function createWorkers(opts: {
  personaName: () => string;
  now?: () => Date;
  /** Paired devices by id or name, for links to workers that are offline right now. */
  find?: (idOrName: string) => Device | undefined;
  /** D148: a worker said how its update goes (a frame, or the outcome in its hello). */
  onUpdate?: (deviceId: string, name: string, f: import("./updates.ts").WorkerUpdateFrame) => void;
  /** D156: a worker said how an agent update goes. */
  onAgentUpdate?: (deviceId: string, name: string, f: import("./agents.ts").WorkerAgentFrame) => void;
  /**
   * D227: a worker said hello; restarted when it is another process than the last hello's (its
   * boot id, or for a worker from before D227 another version than it said last).
   */
  onHello?: (deviceId: string, name: string, hello: WorkerHello, o: { restarted: boolean }) => void;
  /** D293: what the welcome carries besides: the ways to reach the home and its key. */
  welcome?: () => { ways?: ReachWay[]; key?: string; fp?: string };
  /** D293: how long a dropped worker's sessions are held for it (HOLD_MS plus a little). */
  holdMs?: number;
  /** D-PENDING: what a worker sees of the conversations handed to Ducter there (its hello, then a `handovers` frame per change). */
  onHandovers?: (deviceId: string, items: unknown) => void;
}): Workers {
  const now = opts.now ?? (() => new Date());
  type Live = { ws: ServerWebSocket<WorkerSocketData>; hello?: WorkerHello };
  const live = new Map<string, Live>();
  const gone = new Map<string, WorkerAway>();
  const sleeping = new Set<string>();
  /** D538: the look each worker's card last showed (clients hear a new one only when it moved). */
  const shownRes = new Map<string, import("@ducter/protocol").DeviceResources>();
  const changeFns = new Set<() => void>();
  const changed = () => {
    for (const fn of changeFns) queueMicrotask(fn);
  };
  const send = (ws: ServerWebSocket<WorkerSocketData>, f: object) => ws.send(JSON.stringify(f));

  // Per worker: pending requests, session listeners, online listeners. Kept across reconnects.
  interface State {
    device: Device;
    pending: Map<number, { resolve(v: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>;
    sessions: Map<string, (f: WorkerSessionFrame) => void>;
    onOnline: Set<() => void>;
    link: WorkerLink;
    /** The last hello's boot id and version (D227), kept across reconnects. */
    boot?: string;
    version?: string;
    /** D293: its socket dropped with sessions open; they end when this fires unless it is back. */
    hold?: ReturnType<typeof setTimeout>;
  }
  const states = new Map<string, State>();
  let nextId = 0;
  // The paired name is the worker's name: a hello can't rename it (or claim another worker's tasks).
  const nameOf = (st: State) => st.device.name;

  function stateFor(device: Device): State {
    let st = states.get(device.id);
    if (st) return st;
    const s: State = {
      device,
      pending: new Map(),
      sessions: new Map(),
      onOnline: new Set(),
      link: undefined as unknown as WorkerLink,
    };
    s.link = {
      id: device.id,
      get name() {
        return nameOf(s);
      },
      online: () => Boolean(live.get(device.id)?.hello),
      call<T>(op: string, args: unknown, timeoutMs = 120_000): Promise<T> {
        const l = live.get(device.id);
        if (!l?.hello) return Promise.reject(new WorkerOfflineError(nameOf(s)));
        const id = ++nextId;
        return new Promise<T>((resolve, reject) => {
          const timer = setTimeout(() => {
            s.pending.delete(id);
            reject(new Error(`${nameOf(s)} didn't answer ${op} in ${Math.round(timeoutMs / 1000)} s`));
          }, timeoutMs);
          s.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
          send(l.ws, { t: "req", id, op, args });
        });
      },
      onSession(key, fn) {
        s.sessions.set(key, fn);
        return () => s.sessions.get(key) === fn && s.sessions.delete(key);
      },
      onOnline(fn) {
        s.onOnline.add(fn);
        return () => s.onOnline.delete(fn);
      },
    } as WorkerLink;
    states.set(device.id, s);
    return s;
  }

  /** Fail what was in flight: its answer, if any, went with the socket. */
  function failPending(st: State) {
    for (const [id, p] of st.pending) {
      clearTimeout(p.timer);
      p.reject(new WorkerOfflineError(nameOf(st)));
      st.pending.delete(id);
    }
  }

  /** The sessions are gone for good: end every remote session (offline), but those in keep. */
  function lost(st: State, keep?: Set<string>) {
    clearTimeout(st.hold);
    st.hold = undefined;
    failPending(st);
    for (const [key, fn] of [...st.sessions]) {
      if (keep?.has(key)) continue;
      st.sessions.delete(key);
      fn({ t: "end", key, offline: true, error: `${nameOf(st)} disconnected` });
    }
  }

  /**
   * D293: the socket is gone, but the worker may be back within its grace with its sessions still
   * running: say so to each session (away), and end them only if it isn't back in time.
   */
  function away(st: State) {
    failPending(st);
    if (!st.sessions.size) return;
    for (const [key, fn] of st.sessions) fn({ t: "away", key });
    clearTimeout(st.hold);
    st.hold = setTimeout(() => lost(st), opts.holdMs ?? HOLD_MS + HOLD_SLACK_MS);
    (st.hold as any).unref?.();
  }

  return {
    online: () =>
      [...live.values()].map(({ ws, hello }) => ({
        deviceId: ws.data.device.id,
        name: ws.data.device.name,
        since: ws.data.since,
        ...(hello ? { hello } : {}),
        ...(ws.data.via ? { via: ws.data.via } : {}),
      })),
    away: () => new Map(gone),
    renamed(deviceId, name) {
      const st = states.get(deviceId);
      if (st) st.device.name = name;
      const l = live.get(deviceId);
      if (l) l.ws.data.device.name = name;
      if (l?.hello) l.hello.name = name;
      const g = gone.get(deviceId);
      if (g?.hello) g.hello.name = name;
      changed();
    },
    onChange(fn) {
      changeFns.add(fn);
      return () => changeFns.delete(fn);
    },
    sleeping(deviceId) {
      if (!live.has(deviceId) || sleeping.has(deviceId)) return;
      sleeping.add(deviceId);
      changed();
    },
    ways(frame) {
      for (const { ws, hello } of live.values()) if (hello) send(ws, frame);
    },
    link(device) {
      const byLive = [...live.values()].find((l) => l.ws.data.device.id === device || l.ws.data.device.name === device);
      const d = byLive?.ws.data.device ?? [...states.values()].find((st) => st.device.id === device || st.device.name === device)?.device ?? opts.find?.(device);
      if (!d || d.kind !== "worker") return undefined;
      return stateFor(d).link;
    },
    list(): WorkerInfo[] {
      const info = (id: string, name: string, online: boolean, hello: WorkerHello, asleep?: boolean): WorkerInfo => {
        const web = hello.abilities?.find((a) => a.id === "web");
        return {
          id,
          name,
          online,
          ...(asleep ? { asleep: true } : {}),
          ...(hello.os ? { os: hello.os } : {}),
          ...(hello.arch ? { arch: hello.arch } : {}),
          ...(hello.harnesses ? { harnesses: hello.harnesses } : {}),
          ...(web?.state === "on" && web.where ? { web: web.where } : {}),
          ...(hello.alwaysOn != null ? { alwaysOn: hello.alwaysOn } : hello.kind ? { alwaysOn: hello.kind !== "laptop" } : {}),
          // D538: its memory now, for the partner's [devices] line (only while it is connected).
          ...(online && hello.resources ? { resources: hello.resources } : {}),
        };
      };
      const up = [...live.values()].filter((l) => l.hello).map(({ ws, hello }) => info(ws.data.device.id, ws.data.device.name, true, hello!));
      // D157: a worker that is away still runs tasks when it's back (asleep: a task can wait for it).
      const away = [...gone.entries()].filter(([id, g]) => g.hello && !live.has(id)).map(([id, g]) => info(id, states.get(id)?.device.name ?? g.hello!.name ?? id, false, g.hello!, g.asleep));
      return [...up, ...away];
    },
    websocket: {
      open(ws) {
        // A second connection from the same worker replaces the first.
        const old = live.get(ws.data.device.id);
        live.set(ws.data.device.id, { ws });
        sleeping.delete(ws.data.device.id);
        if (old) {
          old.ws.close(4000, "replaced");
          // D293: the same worker on a new socket (it changed networks before the old one died):
          // its sessions wait for the hello, which says which it still has.
          away(stateFor(ws.data.device));
        }
      },
      close(ws) {
        const entry = live.get(ws.data.device.id);
        if (entry?.ws !== ws) return;
        live.delete(ws.data.device.id);
        gone.set(ws.data.device.id, { lastSeen: now().toISOString(), asleep: sleeping.delete(ws.data.device.id), ...(entry.hello ? { hello: entry.hello } : {}) });
        away(stateFor(ws.data.device));
        changed();
      },
      message(ws, raw) {
        let f: any;
        try {
          f = JSON.parse(String(raw));
        } catch {
          return send(ws, { t: "error", message: "invalid JSON" });
        }
        const st = stateFor(ws.data.device);
        if (f?.t === "hello") {
          const entry = live.get(ws.data.device.id);
          if (entry?.ws !== ws) return;
          entry.hello = f as WorkerHello;
          // D538: its look as it said hello (a worker before D538 sends none).
          const res = parseResources(f.resources);
          if (res) (entry.hello.resources = res), shownRes.set(ws.data.device.id, res);
          else delete entry.hello.resources;
          gone.delete(ws.data.device.id);
          const restarted = typeof f.boot === "string" && st.boot !== undefined ? st.boot !== f.boot : st.version !== undefined && typeof f.version === "string" && st.version !== f.version;
          st.boot = typeof f.boot === "string" ? f.boot : undefined;
          st.version = typeof f.version === "string" ? f.version : undefined;
          // D293: back within its grace: the sessions it still holds carry on, the rest end. A
          // worker from before D293 says nothing of them: it closed them all when it dropped.
          if (st.hold || st.sessions.size) {
            const held = Array.isArray(f.held) ? new Set<string>(f.held.filter((k: unknown) => typeof k === "string")) : undefined;
            lost(st, held);
            if (held) for (const [key, fn] of st.sessions) fn({ t: "back", key });
          }
          // D778 (fencing): a session it still holds that no task here listens for (the task
          // moved to another agent or computer while it was away, or the home restarted) is
          // nobody's: it is closed there, so it never runs on or reports late.
          if (Array.isArray(f.held))
            for (const key of f.held) if (typeof key === "string" && !st.sessions.has(key)) send(ws, { t: "req", id: `orphan:${key}`, op: "close", args: { key } });
          send(ws, { t: "welcome", personaName: opts.personaName(), deviceId: ws.data.device.id, at: now().toISOString(), ...(opts.welcome?.() ?? {}) });
          for (const fn of st.onOnline) queueMicrotask(fn);
          changed();
          if (f.update?.t === "update") opts.onUpdate?.(ws.data.device.id, nameOf(st), f.update);
          opts.onHello?.(ws.data.device.id, nameOf(st), f as WorkerHello, { restarted });
          if (Array.isArray(f.handovers)) opts.onHandovers?.(ws.data.device.id, f.handovers);
        } else if (f?.t === "ping") {
          send(ws, { t: "pong" });
          // D538: the computer's own look on its heartbeat: kept for placement on every beat, told
          // to the clients only when it moved enough to show.
          const entry = live.get(ws.data.device.id);
          const res = f.res ? parseResources(f.res) : undefined;
          if (entry?.hello && res) {
            entry.hello.resources = res;
            if (resourcesMoved(shownRes.get(ws.data.device.id), res)) shownRes.set(ws.data.device.id, res), changed();
          }
        }
        // The worker's OS is putting it to sleep: when its socket goes, it is 睡着了 / Asleep,
        // not 连不上 / Can't reach (A3: "Asleep" only when the device told us).
        else if (f?.t === "sleep") sleeping.add(ws.data.device.id), changed();
        else if (f?.t === "update") opts.onUpdate?.(ws.data.device.id, nameOf(st), f);
        // D156: an agent update on that worker, and its agents as they are after it.
        else if (f?.t === "agent_update") opts.onAgentUpdate?.(ws.data.device.id, nameOf(st), f);
        // D157: its abilities changed (上网 added or removed there, its browser installed).
        else if (f?.t === "abilities") {
          const entry = live.get(ws.data.device.id);
          if (entry?.hello && Array.isArray(f.abilities)) (entry.hello.abilities = f.abilities), changed();
        }
        // D366: Nowledge Mem there changed (installed, signed in, its agents connected).
        else if (f?.t === "mem") {
          const entry = live.get(ws.data.device.id);
          if (entry?.hello && f.mem && typeof f.mem === "object") (entry.hello.mem = f.mem), changed();
        }
        // D377: the yes for the person's own agents' records there was given or taken back.
        else if (f?.t === "records") {
          const entry = live.get(ws.data.device.id);
          if (entry?.hello && f.records && typeof f.records === "object") (entry.hello.records = f.records), changed();
        }
        // D-PENDING: the conversations handed to Ducter there, as that computer sees them now.
        else if (f?.t === "handovers") opts.onHandovers?.(ws.data.device.id, f.items);
        else if (f?.t === "agents") {
          const entry = live.get(ws.data.device.id);
          if (entry?.hello && Array.isArray(f.harnesses)) (entry.hello.harnesses = f.harnesses), changed();
        }
        else if (f?.t === "res") {
          const p = st.pending.get(f.id);
          if (!p) return;
          st.pending.delete(f.id);
          clearTimeout(p.timer);
          if (f.ok) p.resolve(f.result);
          else p.reject(new Error(String(f.error ?? "worker error")));
        } else if (f?.t === "ev" || f?.t === "end" || f?.t === "cdp" || f?.t === "perm") {
          st.sessions.get(f.key)?.(f as WorkerSessionFrame);
          if (f.t === "end") st.sessions.delete(f.key);
          else if (f.t === "cdp" && f.closed) st.sessions.delete(f.key);
        } else send(ws, { t: "error", message: `unknown frame ${f?.t}` });
      },
    },
    stop() {
      for (const { ws } of live.values()) ws.close(1001, "shutting down");
      live.clear();
      for (const st of states.values()) clearTimeout(st.hold);
    },
  };
}
