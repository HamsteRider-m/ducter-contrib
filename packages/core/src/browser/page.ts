// One task tab as the browser tools and the fill see it (D-PENDING): Ducter's scripts run in an
// isolated world of its own (Page.createIsolatedWorld), so the page's scripts can't see them or
// change what they call; and each [number] is the browser's own node id (backendNodeId), held by
// the home in the task's TaskBrowser, never an attribute written into the page. A number stays
// with its node while the document lives; the node gone, changed, or a new document: stale.
import type { RefState, TaskBrowser } from "./host.ts";
import { MARK, QUIET_EXPRESSION, readExpression, SIG_FUNCTION } from "./reader.ts";

export type Send = (method: string, params?: object) => Promise<any>;

export interface ReadResult {
  title: string;
  url: string;
  lines: string[];
  more: boolean;
  /** A viewport read: how many lines of the page it left out. */
  below?: number;
}

export interface Page {
  send: Send;
  targetId: string;
  refs: RefState;
  /** An expression in Ducter's world, by value. */
  eval<T = any>(expression: string): Promise<T>;
  /** The page as text with [numbers]; `viewport` keeps only what is on screen. */
  read(o?: { maxLines?: number; viewport?: boolean }): Promise<ReadResult>;
  /** The element behind [n], checked to be the one that was read; else stale. */
  el(ref: number): Promise<{ objectId: string; node: number }>;
  /** A function on an element (`this`), by value. */
  call<T = any>(objectId: string, fn: string, args?: unknown[]): Promise<T>;
  /** How long the page has been quiet (no DOM change, no request finishing), in ms. */
  quiet(): Promise<{ quiet: number; ready: string }>;
  /** Mark [n]'s node as filled from saved (D191). */
  markFilled(node: number): void;
  release(): Promise<void>;
}

const GROUP = "ducter";

export const stale = (ref: number, why: string) => new Error(`[${ref}] is stale: ${why}. browser_read again and use the new number.`);

function threw(r: any): Error | undefined {
  if (!r?.exceptionDetails) return undefined;
  return new Error(`the page threw: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? "error"}`.slice(0, 300));
}

export function refsOf(tb: TaskBrowser, targetId: string): RefState {
  const all = (tb.refs ??= new Map());
  let r = all.get(targetId);
  // Numbers run on across the task's tabs and pages: an old one never names a new element.
  if (!r) all.set(targetId, (r = { counter: (tb.refCounter ??= { n: 0 }), byNode: new Map(), nodes: new Map(), filled: new Set() }));
  return r;
}

const reset = (r: RefState, loader: string | undefined) => {
  r.loader = loader;
  r.world = undefined;
  r.byNode.clear();
  r.nodes.clear();
  r.filled.clear();
};

export function openPage(send: Send, tb: TaskBrowser, targetId: string): Page {
  const refs = refsOf(tb, targetId);
  const loader = async (): Promise<string | undefined> => (await send("Page.getFrameTree").catch(() => undefined))?.frameTree?.frame?.loaderId;
  const world = async (fresh = false): Promise<number | undefined> => {
    if (!fresh && refs.world) return refs.world;
    const r = await send("Page.createIsolatedWorld", { frameId: targetId, worldName: "ducter", grantUniveralAccess: false }).catch(() => undefined);
    refs.world = typeof r?.executionContextId === "number" ? r.executionContextId : undefined;
    return refs.world;
  };
  /** Runtime.evaluate in Ducter's world; a world that went with its document is made again once. */
  const evaluate = async (expression: string, byValue: boolean): Promise<any> => {
    for (let attempt = 0; ; attempt++) {
      const contextId = await world(attempt > 0);
      try {
        const r = await send("Runtime.evaluate", { expression, returnByValue: byValue, awaitPromise: true, objectGroup: GROUP, ...(contextId ? { contextId } : {}) });
        const e = threw(r);
        if (e) throw e;
        return r?.result;
      } catch (e) {
        if (attempt === 0 && contextId && /context/i.test((e as Error).message)) continue;
        throw e;
      }
    }
  };
  const call = async (objectId: string, fn: string, args: unknown[] = []) => {
    const r = await send("Runtime.callFunctionOn", { objectId, functionDeclaration: fn, arguments: args.map((value) => ({ value })), returnByValue: true, awaitPromise: true });
    const e = threw(r);
    if (e) throw e;
    return r?.result?.value;
  };

  const page: Page = {
    send,
    targetId,
    refs,
    eval: async (expression) => (await evaluate(expression, true))?.value,
    async read(o = {}) {
      const v = (await evaluate(readExpression(o.maxLines ?? 600, !!o.viewport), true))?.value;
      if (!v) throw new Error("the page couldn't be read");
      const l = await loader();
      if (l !== refs.loader) {
        const w = refs.world;
        reset(refs, l);
        refs.world = w; // the world the read just ran in is this document's
      }
      // Each element the read handed back, to the browser's own node id.
      const count = Number(v.count) || 0;
      const nodes: (number | undefined)[] = [];
      if (count) {
        try {
          const arr = await evaluate("globalThis.__ducterEls", false);
          if (arr?.objectId) {
            const props = await send("Runtime.getProperties", { objectId: arr.objectId, ownProperties: true });
            const items = ((props?.result ?? []) as any[]).filter((p) => /^\d+$/.test(p.name) && p.value?.objectId);
            const ids = await Promise.all(items.map((p) => send("DOM.describeNode", { objectId: p.value.objectId }).then((d: any) => d?.node?.backendNodeId as number | undefined).catch(() => undefined)));
            items.forEach((p, k) => (nodes[Number(p.name)] = ids[k]));
          }
        } finally {
          await send("Runtime.releaseObjectGroup", { objectGroup: GROUP }).catch(() => {});
        }
      }
      const sigs: string[] = Array.isArray(v.sigs) ? v.sigs.map(String) : [];
      const re = new RegExp(`\\[${MARK}(\\d+)${MARK}\\]`, "g");
      const lines = (Array.isArray(v.lines) ? v.lines.map(String) : []).map((line: string) => {
        let filled = false;
        const out = line.replace(re, (_m, i: string) => {
          const node = nodes[Number(i)];
          if (node == null) return "[?]";
          let ref = refs.byNode.get(node);
          if (ref == null) refs.byNode.set(node, (ref = ++refs.counter.n));
          refs.nodes.set(ref, { node, sig: sigs[Number(i)] ?? "" });
          filled ||= refs.filled.has(node);
          return `[${ref}]`;
        });
        // D191: a field filled from saved stays hidden even if the page dropped its mark.
        return filled && !out.includes("(filled from saved") ? out.replace(/ = ".*"$/, "") + " (filled from saved; hidden)" : out;
      });
      return { title: String(v.title ?? ""), url: String(v.url ?? ""), lines, more: !!v.more, ...(o.viewport ? { below: Number(v.below) || 0 } : {}) };
    },
    async el(ref) {
      const have = refs.nodes.get(ref);
      if (!have) {
        if (ref <= refs.counter.n) throw stale(ref, "it was on a page this tab has left, or in another tab");
        throw new Error(`there is no [${ref}] in what you've read of this page: browser_read, then use a number from it`);
      }
      const l = await loader();
      if (l && refs.loader && l !== refs.loader) throw stale(ref, "this tab has gone to another page since you read it");
      let objectId: string | undefined;
      for (let attempt = 0; attempt < 2 && !objectId; attempt++) {
        const contextId = await world(attempt > 0);
        const r = await send("DOM.resolveNode", { backendNodeId: have.node, objectGroup: GROUP, ...(contextId ? { executionContextId: contextId } : {}) }).catch(() => undefined);
        objectId = r?.object?.objectId;
      }
      if (!objectId) throw stale(ref, "it is no longer on the page");
      const sig = await call(objectId, SIG_FUNCTION).catch(() => null);
      if (sig == null) throw stale(ref, "it is no longer on the page");
      if (sig !== have.sig) throw stale(ref, "it changed since you read it (the page re-drew it, or it now says something else)");
      return { objectId, node: have.node };
    },
    call,
    async quiet() {
      return ((await page.eval(QUIET_EXPRESSION).catch(() => undefined)) as { quiet: number; ready: string } | undefined) ?? { quiet: 0, ready: "loading" };
    },
    markFilled: (node) => void refs.filled.add(node),
    release: () => send("Runtime.releaseObjectGroup", { objectGroup: GROUP }).then(() => {}, () => {}),
  };
  return page;
}
