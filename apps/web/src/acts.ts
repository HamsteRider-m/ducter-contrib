// D715 (tapnow): the book of taps that sent an action, so every caller gets the same
// response. A tap begins here with its own id (the request carries it; action_result echoes it),
// is busy in the frame it lands in, and stays busy until its own outcome arrives, its item
// leaves, core says no (a one-line why, tappable again), or 15 s pass (a gentle line, never a
// stuck spinner). While a key is busy a second tap of it is ignored. The Mac's actions.go is the
// same book; the guards on both sides fail a view that sends an action around it.

/** How long a tap may stay busy with no word from core before it is released with a gentle line. */
export const ACT_WAIT_MS = 15_000;

export interface ActState {
  id: string;
  at: number;
  /** The last line it came back with; absent while it waits. */
  err?: string;
}

export class Acts {
  private byKey = new Map<string, ActState>();
  private seq = 0;

  /** begin marks a tap in flight and returns its id, or undefined when it already is in flight:
   *  a second tap of the same control sends nothing. A tap that came back with no starts anew. */
  begin(key: string, now: number): string | undefined {
    const st = this.byKey.get(key);
    if (st && !st.err) return undefined;
    const id = `act-${now.toString(36)}-${(++this.seq).toString(36)}`;
    this.byKey.set(key, { id, at: now });
    return id;
  }

  /** busy says whether the control at key is in flight now. */
  busy(key: string): boolean {
    const st = this.byKey.get(key);
    return !!st && !st.err;
  }

  /** err is the line under a control that came back with no; undefined while it waits. */
  err(key: string): string | undefined {
    return this.byKey.get(key)?.err;
  }

  /** id is the key's tap in flight, for a caller matching by hand. */
  id(key: string): string | undefined {
    const st = this.byKey.get(key);
    return st && !st.err ? st.id : undefined;
  }

  /** idOf is the key's last tap's id, in flight or let go (native feel: taking an unsent one back). */
  idOf(key: string): string | undefined {
    return this.byKey.get(key)?.id;
  }

  /** done ends a tap with its outcome (or because its item is gone). */
  done(key: string): void {
    this.byKey.delete(key);
  }

  /** fail ends a tap with core's no (or with why not), tappable again under the line. */
  fail(key: string, why?: string, fallback = "That didn't go through."): void {
    const st = this.byKey.get(key);
    if (st) st.err = why?.trim() || fallback;
  }

  /** resolve matches an answer to the tap that made it, by the id it echoes. */
  resolve(id: string | undefined, ok: boolean, why?: string, fallback?: string): string | undefined {
    if (!id) return undefined;
    for (const [key, st] of this.byKey) {
      if (st.id !== id) continue;
      if (ok) this.byKey.delete(key);
      else st.err = why?.trim() || fallback || "That didn't go through.";
      return key;
    }
    return undefined;
  }

  /** sweep releases every tap core never answered, with the gentle line; it returns their keys. */
  sweep(now: number, line: string, wait = ACT_WAIT_MS): string[] {
    const out: string[] = [];
    for (const [key, st] of this.byKey) {
      if (st.err) continue;
      if (now - st.at > wait) {
        st.err = line;
        out.push(key);
      }
    }
    return out;
  }

  /** clear forgets every tap: a reconnection means no outcome is coming. */
  clear(): void {
    this.byKey.clear();
  }
}