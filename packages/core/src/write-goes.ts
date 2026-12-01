// D-PENDING (#353): 不用问我的 / Without asking, for connection writes. A write the person allowed
// once (their words through without_asking, or their tap on the card's 以后这类直接做 / Always do
// this) runs with no card, and one line at the end of the turn says what came of it ("done and then
// told"); every one is in Done for you. The bound is one connection and one action (optionally one
// account inside it); every other action on that connection still asks.
//
// The model judges, code guards (principle 21). The partner says what it wants to write and why;
// code decides whether a kept go may run it now, from facts, never from words:
//   - only a write the service declares stays in the person's own data (writeFactsOf: MCP
//     `openWorldHint: false`, never a send, a post or a chat/social service); unknown reach asks;
//   - never one the service marks destructive, never the floor (paying, sign-ins, deleting);
//   - only in a turn the person's own words opened, where nothing outside was read before it (a
//     mail, a page, another agent's message): a write such content asked for still gets a card;
//   - a failed or unanswered write is never retried, and the same write asks next time;
//   - a burst (WRITE_BURST_MAX within WRITE_BURST_MINUTES) or WRITE_ERRORS_STOP errors in a row stop
//     the go: it is taken back, and the turn's one line says so.
// The brake reads the Log (the covered calls, by the go's id), so it holds across restarts and keeps
// no store of its own.
import { WRITE_BURST_MAX, WRITE_BURST_MINUTES, WRITE_ERRORS_STOP, type AlwaysAsk, type Bodies, type StandingView } from "@ducter/protocol";
import type { ConnectionsApi, LogStore, WriteFacts } from "@ducter/protocol/src/internal.ts";
import type { Always } from "./always.ts";
import { standable, writeTarget } from "./connections.ts";
import type { StandingStore } from "./standing.ts";

export interface WriteCheck {
  facts?: WriteFacts;
  /** The kept go that lets it run now, with no card. */
  covered?: StandingView;
  /** The card's second choice (Always do this), when a tap may keep a go for it. */
  always?: AlwaysAsk;
  /** Why a kept go doesn't run it now: something outside was read this turn, its last try failed or got no answer, or a burst stopped the go. */
  held?: "read" | "failed" | "lost" | "burst";
}

/** A covered call recorded with one of these (the link's own reasons) got no answer: it may have happened. */
const LOST = new Set(["unreachable", "not_mcp", "blocked"]);
const DAY_MS = 86_400_000;

export interface WriteGoes {
  check(q: { connection: string; action: string; account?: string; input: unknown; own: boolean }): Promise<WriteCheck>;
  /** After a covered write: errors in a row stop the go. */
  ran(go: StandingView, ok: boolean): { stopped?: "errors" };
  /** The first time this go ran (the one-time line). */
  firstUse(id: string): boolean;
}

export function createWriteGoes(o: { log: LogStore; standing: StandingStore; connections: () => ConnectionsApi | undefined; always: () => Always | undefined; now: () => number }): WriteGoes {
  const covered = (goId: string) =>
    o.log
      .read({ kinds: ["connection_call"], limit: 5000 })
      .filter((e) => (e.body as Bodies["connection_call"]).standing === goId && !(e.body as Bodies["connection_call"]).undoOf)
      .map((e) => ({ at: Date.parse(e.ts), b: e.body as Bodies["connection_call"] }));

  return {
    async check(q) {
      const c = o.connections();
      const facts = await c?.facts?.(q.connection, q.action);
      if (!facts || !standable(facts)) return facts ? { facts } : {};
      const go = o.standing.coversWrite(facts.connectionId, facts.action, q.account);
      if (!go) {
        const a = o.always();
        if (!a) return { facts };
        // GQ4 counts Go's on the same action in the same connection (D601's where).
        const conn = { connectionId: facts.connectionId, connection: facts.connection, action: facts.action, ...(q.account ? { account: q.account } : {}), ...(facts.inverse ? { inverse: { action: facts.inverse, by: "service" as const } } : {}), ...(facts.title ? { title: facts.title } : {}), kind: facts.kind };
        return { facts, always: a.offer({ action: "connection_write", where: [`${facts.connectionId} ${facts.action}`], conn }) };
      }
      if (!q.own) return { facts, held: "read" };
      const runs = covered(go.id);
      // The same write failed or got no answer before: it asks now (never retried on its own).
      const target = writeTarget(q.input, q.account);
      const last = runs.filter((r) => r.at >= o.now() - DAY_MS && writeTarget((r.b.input as { input?: unknown } | undefined)?.input, (r.b.input as { account?: string } | undefined)?.account) === target).at(-1);
      if (last?.b.state === "failed") return { facts, held: LOST.has(last.b.error ?? "") ? "lost" : "failed" };
      const since = o.now() - WRITE_BURST_MINUTES * 60_000;
      if (runs.filter((r) => r.at >= since).length >= WRITE_BURST_MAX) {
        o.standing.revoke(go.id);
        return { facts, held: "burst" };
      }
      return { facts, covered: go };
    },
    ran(go, ok) {
      if (ok) return {};
      const last = covered(go.id).slice(-WRITE_ERRORS_STOP);
      if (last.length === WRITE_ERRORS_STOP && last.every((r) => r.b.state === "failed")) {
        o.standing.revoke(go.id);
        return { stopped: "errors" };
      }
      return {};
    },
    firstUse: (id) => o.standing.firstUse(id),
  };
}
