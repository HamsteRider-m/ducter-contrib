// D-PENDING (design/memory.md "The conversation in Nowledge Mem"): the partner's conversation,
// findable from the person's other AI tools, only when they turned it on.
//
// What goes: each closed part's frozen digest (D123), rendered as one summary, saved as a Mem
// thread under the persona (`nmem t import`, source "ducter", the persona's identity and Space). It
// is never the chat's lines: the digest already keeps what exists and what binds, and the person's
// own words only as the short anchors the digest copied.
//
// What never goes, decided by code from typed facts (invariants, never meaning; principle 21):
//   - a part that closed before the switch was turned on (no backfill);
//   - a part with someone else's words in it: a chat app's thread, a forwarded message, something
//     shared in from another app. The digest was written over every line and is frozen, so it can't
//     be cut down to the person's own side afterwards; the whole part stays here;
//   - a part whose summary holds anything key-shaped (the same strict check memory_add refuses with);
//   - anything at all while memory is off or the switch is off.
// Idempotent by part: every part is settled once in the spine store (sent, or why it stayed), and the
// thread id is stable for the part, so a retry Mem already took is the same thread.
import { createHash } from "node:crypto";
import type { Bodies, LogEvent } from "../../../protocol/src/index.ts";
import type { LogStore, SpineStore } from "../../../protocol/src/internal.ts";
import { redactWith } from "../../../protocol/src/redact.ts";
import type { MemoryClient, MemThread } from "../memory.ts";
import type { SegmentDigest } from "./digest.ts";

/** Why a part stayed here, as the spine store keeps it. "sent:<id>" when it went. */
export type KeptWhy = "others" | "secret" | "refused";

/** At most this many parts go in one sweep (a sweep runs after each spine run and on its timer). */
export const SWEEP_MAX = 4;

/** Whether any of the person's lines in a part carries words someone else wrote. */
export function othersWords(events: readonly LogEvent[]): boolean {
  return events.some((e) => {
    if (e.kind !== "user_msg") return false;
    const b = e.body as Bodies["user_msg"];
    return !!(b.thread || b.forwarded || b.shared);
  });
}

/** Whether text holds anything key-shaped (the strict check what reaches a task and memory_add use). */
export function keyShaped(text: string): boolean {
  return redactWith(text, () => "", { strict: true }) !== text;
}

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1) + "…";
};

/** The part's thread id: stable for the persona, the part and its range (so a second home's S0001 is another thread). */
export function threadId(persona: string, d: Pick<SegmentDigest, "id" | "from" | "to" | "t0">): string {
  const h = createHash("sha256").update(`${persona}|${d.id}|${d.from}|${d.to}|${d.t0}`).digest("hex").slice(0, 12);
  const p = persona.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24) || "p";
  return `ducter-${p}-${d.id.replace(/[^A-Za-z0-9]/g, "")}-${h}`;
}

/**
 * One part as a Mem thread: a title from its first topic, and one message with the summary. The
 * labels are English (Mem's reader may be any tool); the digest's own words stay as written.
 * The last line is the provenance: the persona, the part and its Log range.
 */
export function threadOf(d: SegmentDigest, o: { persona: string; name: string }): MemThread {
  const day = (iso: string) => iso.slice(0, 10);
  const gist = d.toc[0]?.gist || d.narrative || "Conversation";
  const out: string[] = [];
  const span = day(d.t0) === day(d.t1) ? day(d.t0) : `${day(d.t0)} to ${day(d.t1)}`;
  out.push(`Summary of a conversation with ${o.name}, the person's partner in Ducter (${span}). The conversation itself stays in Ducter.`);
  if (d.narrative) out.push("", d.narrative);
  if (d.toc.length) {
    out.push("", "Topics:");
    for (const r of d.toc) out.push(`- ${r.gist}${r.keys.length ? ` (${r.keys.join(", ")})` : ""}`);
  }
  if (d.decisions.length) {
    out.push("", "Decided:");
    for (const x of d.decisions) out.push(`- ${x.text}${x.why ? ` (why: ${x.why})` : ""}`);
  }
  if (d.superseded.length) {
    out.push("", "Changed:");
    for (const c of d.superseded) out.push(`- ${c.old} became ${c.new}`);
  }
  if (d.anchors.length) {
    out.push("", "In the person's own words:");
    for (const a of d.anchors) out.push(`> ${a.quote.replace(/\n+/g, " ")}`);
  }
  if (d.opened.length) {
    out.push("", "Still open then:");
    for (const x of d.opened) out.push(`- ${x.who === "me" ? `${o.name} owed` : "Waiting on the person"}: ${x.text}`);
  }
  out.push("", `From Ducter: persona ${o.persona}, part ${d.id}, Log #${d.from} to #${d.to}.`);
  return { id: threadId(o.persona, d), title: clip(`${o.name}: ${gist}`, 100), messages: [{ role: "assistant", content: out.join("\n") }] };
}

export interface ToMemDeps {
  log: LogStore;
  store: SpineStore;
  /** The memory client (gated by the memory switch); absent saveThread: this Mem can't take threads. */
  memory: () => MemoryClient;
  /** The Log seq the switch was turned on at, or undefined while it (or memory itself) is off. */
  from: () => number | undefined;
  persona: () => { id: string; name: string };
  onError?: (err: unknown) => void;
}

export interface ToMem {
  /** Settle the parts due: send what may go, record what stays and why. Resolves when this run is over. */
  sweep(): Promise<void>;
  idle(): Promise<void>;
}

export function createToMem(d: ToMemDeps): ToMem {
  let running: Promise<void> | null = null;
  const partEvents = (from: number, to: number): LogEvent[] => {
    const out: LogEvent[] = [];
    let at = from;
    for (;;) {
      const page = d.log.read({ stream: "channel", kinds: ["user_msg"], fromSeq: at, limit: 500 });
      for (const e of page) {
        if (e.seq > to) return out;
        out.push(e);
      }
      if (page.length < 500) return out;
      at = page[page.length - 1]!.seq + 1;
    }
  };
  async function run(): Promise<void> {
    const from = d.from();
    const mem = d.memory();
    if (from === undefined || !mem.saveThread || !d.store.memSettled || !d.store.memSettle) return;
    const settled = d.store.memSettled();
    const due = d.store
      .list()
      .filter((r) => r.kind === "segment" && r.toSeq > from && !settled.has(r.id))
      .sort((a, b) => a.fromSeq - b.fromSeq);
    let sent = 0;
    for (const r of due) {
      if (sent >= SWEEP_MAX) return;
      // Turned off while this run went: stop at once.
      if (d.from() === undefined) return;
      const seg = r.body as SegmentDigest;
      if (othersWords(partEvents(r.fromSeq, r.toSeq))) {
        d.store.memSettle(r.id, "others");
        continue;
      }
      const p = d.persona();
      const th = threadOf(seg, { persona: p.id, name: p.name });
      if (keyShaped(`${th.title}\n${th.messages.map((m) => m.content).join("\n")}`)) {
        d.store.memSettle(r.id, "secret");
        continue;
      }
      const res = await mem.saveThread(th);
      sent++;
      if (res.ok) {
        d.store.memSettle(r.id, `sent:${res.id ?? th.id}`);
        continue;
      }
      // Mem not there, signed out or not answering: the next sweep tries again (same thread id).
      if (res.reason === "unavailable" || res.reason === "not_configured") return;
      d.store.memSettle(r.id, "refused");
    }
  }
  return {
    sweep() {
      if (!running)
        running = run()
          .catch((err) => d.onError?.(err))
          .finally(() => {
            running = null;
          });
      return running;
    },
    async idle() {
      while (running) await running;
    },
  };
}
