// #407 / D-PENDING: how far the person has read, per conversation. Seqs are global across the one
// Log, so a single "read up to" for every conversation let reading partner A's conversation mark
// partner B's unseen item seen. Each conversation stream keeps its own position; an item is seen
// only by a read in the conversation it belongs to. One helper for every reader of read receipts
// (push, a question's countdown after Ask me later, a routine's unread reports).
import type { Bodies, LogEvent } from "@ducter/protocol";
import { partnerOfStream } from "@ducter/protocol/src/partners.ts";

/** The conversation a stream's events are seen in: the stream itself when it is one, else `fallback` (the default's, "channel"). */
export const conversationOf = (stream: string, fallback = "channel"): string => (partnerOfStream(stream) !== undefined ? stream : fallback);

export interface ReadPositions {
  /** Takes a read_receipt into account (any other event is ignored); true when it was one. */
  note(e: LogEvent): boolean;
  /** How far the person has read in this conversation. */
  upTo(conv: string): number;
  /** Whether the event at `seq` has been read in this conversation. */
  seen(conv: string, seq: number): boolean;
}

export function createReadPositions(): ReadPositions {
  const to = new Map<string, number>();
  const upTo = (conv: string) => to.get(conv) ?? 0;
  return {
    note(e) {
      if (e.kind !== "read_receipt") return false;
      to.set(e.stream, Math.max(upTo(e.stream), (e.body as Bodies["read_receipt"]).upToSeq));
      return true;
    },
    upTo,
    seen: (conv, seq) => upTo(conv) >= seq,
  };
}
