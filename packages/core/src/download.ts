// D362: one download Ducter can watch: bytes as they arrive, the whole size when the source says
// it, a stall limit (no bytes for a while) and a whole limit, and a signal for 停止. Written to
// <file>.part and renamed when complete, so a cut-off download never looks finished.
//
// D699: a stalled or dropped transfer can resume from its last byte with a Range request
// (GitHub's release assets support it). Only a 206 carrying a Content-Range that starts where we
// stopped is trusted; a 200 to a Range starts the file over cleanly. The whole limit is optional:
// a release archive leaves it off, so a slow steady link finishes however long it takes, and only
// a real stall ends it.
import { createWriteStream, renameSync, rmSync } from "node:fs";
import type { DownloadOpts, DownloadResult } from "./update.ts";

const DEFAULT_WHOLE_MS = 30 * 60_000;
const DEFAULT_STALL_MS = 120_000;

export async function downloadFile(url: string, file: string, o: DownloadOpts = {}, fetcher: typeof fetch = fetch): Promise<DownloadResult> {
  const part = `${file}.part`;
  // One controller per attempt: an aborted attempt is how a stall or a drop is cut off, and the
  // next attempt needs a live signal. cut always aborts the attempt in flight.
  let ctl = new AbortController();
  let why: "stalled" | "timeout" | "stopped" | undefined;
  const cut = (w: "stalled" | "timeout" | "stopped") => {
    why ??= w;
    ctl.abort();
  };
  if (o.signal?.aborted) return { ok: false, why: "stopped" };
  const onAbort = () => cut("stopped");
  o.signal?.addEventListener("abort", onAbort, { once: true });
  const now = o.now ?? Date.now;
  const started = now();
  // D699: undefined keeps D362's whole limit (an agent's download); 0 means none (a release
  // archive: a stall is the only thing that ends it).
  const wholeMs = o.timeoutMs === undefined ? DEFAULT_WHOLE_MS : o.timeoutMs;
  const whole = wholeMs > 0 ? setTimeout(() => cut("timeout"), wholeMs) : undefined;
  let stall: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(stall);
    stall = setTimeout(() => cut("stalled"), o.stallMs ?? DEFAULT_STALL_MS);
  };
  const clean = () => {
    clearTimeout(stall);
    try {
      rmSync(part, { force: true });
    } catch {}
  };
  const tries = o.resume ? Math.max(1, Math.floor(o.tries ?? 4)) : 1;
  const retryMs = o.retryMs ?? 1000;
  const wait = async (ms: number) => {
    if (ms > 0) await new Promise<void>((res) => setTimeout(res, ms));
  };
  let got = 0;
  let total: number | undefined;
  try {
    for (let attempt = 1; attempt <= tries; attempt++) {
      if (why === "timeout" || why === "stopped") {
        clean();
        return { ok: false, why };
      }
      why = undefined;
      if (o.signal?.aborted) {
        clean();
        return { ok: false, why: "stopped" };
      }
      ctl = new AbortController();
      if (o.signal?.aborted) {
        clean();
        return { ok: false, why: "stopped" };
      }
      arm();
      const headers: Record<string, string> = { "user-agent": "ducter-agents" };
      if (got > 0) headers.range = `bytes=${got}-`;
      let r: Response;
      try {
        r = await fetcher(url, { signal: ctl.signal, headers });
      } catch (err) {
        clearTimeout(stall);
        const w = why;
        if (w === "stopped" || w === "timeout") {
          clean();
          return { ok: false, why: w };
        }
        if (attempt >= tries) {
          clean();
          return w ? { ok: false, why: w } : { ok: false, why: "network", detail: (err as Error).message };
        }
        await wait(retryMs);
        continue;
      }
      // D699: the redirect's final URL is checked too (update.ts's official hosts only).
      if (o.allowUrl && r.url && !o.allowUrl(r.url)) {
        clean();
        return { ok: false, why: "network", detail: `refused a redirect to ${r.url}` };
      }
      // D699: a Range answer is used only when it starts exactly where our file stops. A 200
      // (the server ignored Range) or a 416 starts over cleanly, never on top of the old bytes.
      if (got > 0) {
        if (r.status === 206) {
          const m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/i.exec(r.headers.get("content-range") ?? "");
          if (!m || Number(m[1]) !== got) {
            clearTimeout(stall);
            try {
              await r.body?.cancel();
            } catch {}
            got = 0;
            total = undefined;
            await wait(retryMs);
            continue;
          }
          if (m[3] !== "*") total = Number(m[3]);
        } else if (r.status === 200) {
          // The server ignored Range: use this full body and overwrite the partial file.
          got = 0;
          total = undefined;
        } else if (r.status === 416) {
          // Range not satisfiable (a stale part or a changed asset): ask again from zero.
          clearTimeout(stall);
          try {
            await r.body?.cancel();
          } catch {}
          got = 0;
          total = undefined;
          await wait(retryMs);
          continue;
        }
      }
      if (!r.ok || !r.body) {
        clean();
        return { ok: false, why: "network", detail: `HTTP ${r.status}` };
      }
      const len = Number(r.headers.get("content-length") ?? "");
      const haveLen = Number.isFinite(len) && len > 0;
      if (got === 0) total = haveLen ? len : undefined;
      else if (total === undefined && haveLen) total = got + len;
      o.onBytes?.(got, total);

      const out = createWriteStream(part, { flags: got === 0 ? "w" : "a" });
      let writeErr: Error | undefined;
      out.on("error", (err) => {
        writeErr = err;
        ctl.abort();
      });
      const reader = r.body.getReader();
      let onCut: (() => void) | undefined;
      const aborted = new Promise<never>((_, rej) => {
        onCut = () => rej(new Error("aborted"));
        ctl.signal.addEventListener("abort", onCut, { once: true });
      });
      // A body read abandoned when the abort wins, or an attempt we leave behind, must not turn
      // into an unhandled rejection.
      void aborted.catch(() => {});
      try {
        for (;;) {
          const read = reader.read();
          void read.catch(() => {});
          const { done, value } = await Promise.race([read, aborted]);
          if (done) break;
          arm();
          got += value.byteLength;
          if (!out.write(value)) await Promise.race([new Promise<void>((res, rej) => (out.once("drain", res), out.once("error", rej))), aborted]);
          o.onBytes?.(got, total);
          // D699: tests drive this with a fake clock; production has the timer above too.
          if (wholeMs > 0 && now() - started >= wholeMs) {
            cut("timeout");
            throw new Error("aborted");
          }
        }
        await new Promise<void>((res, rej) => (out.once("error", rej), out.end(() => res())));
      } catch (err) {
        // Flush what did arrive before the drop so the resume continues from those bytes; a write
        // error is the one case where the part file can't be trusted.
        if (writeErr) out.destroy();
        else await new Promise<void>((res) => out.end(() => res()));
        try {
          await reader.cancel();
        } catch {}
        clearTimeout(stall);
        const w = why;
        if (writeErr) {
          clean();
          return { ok: false, why: "network", detail: writeErr.message };
        }
        if (w === "stopped" || w === "timeout") {
          clean();
          return { ok: false, why: w };
        }
        // The last byte arrived before the connection went: the file is whole; the hash decides.
        if (total !== undefined && got >= total) {
          renameSync(part, file);
          return { ok: true, size: got };
        }
        if (attempt >= tries) {
          clean();
          return w ? { ok: false, why: w } : { ok: false, why: "network", detail: (err as Error).message };
        }
        await wait(retryMs);
        continue;
      } finally {
        if (onCut) ctl.signal.removeEventListener("abort", onCut);
      }
      clearTimeout(stall);
      // A body that ended before the length it promised is a drop, not a finished file.
      if (total !== undefined && got !== total) {
        if (attempt >= tries) {
          clean();
          return { ok: false, why: "network", detail: `got ${got} of ${total} bytes` };
        }
        await wait(retryMs);
        continue;
      }
      renameSync(part, file);
      return { ok: true, size: got };
    }
    clean();
    return { ok: false, why: why ?? "network", detail: "no more tries" };
  } finally {
    clearTimeout(whole);
    clearTimeout(stall);
    o.signal?.removeEventListener("abort", onAbort);
  }
}
