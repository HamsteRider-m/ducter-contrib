// D-PENDING (research/260): Antigravity's quota, read the way Google documents it and nothing more.
// Google's terms and FAQ (2026-12) permit the unmodified agy headless (`agy -p`) from another
// harness, and its headless page says a slash command the CLI answers itself (`/model`, `/usage`)
// runs as its own standalone `--print` call. So: agy's own `agy models` first (signed out, `/usage`
// would start agy's interactive login and wait), then `agy -p /usage --output-format json`.
// Never OAR's reader: it decodes the account's email from agy's OAuth token file, and Ducter never
// reads where agy keeps its sign-in (D594 (3) stands). No plan or account name, no credits read.
import type { AccountUsage, UsageWindow } from "@ducter/protocol";
import { killTree } from "@ducter/protocol/src/which.ts";

export type AgyExec = (argv: string[], env: Record<string, string>, timeoutMs: number) => Promise<{ code: number; out: string; err: string }>;

/** agy's refusal when no one is signed in (the same words the home's probe reads, D523). */
const SIGNED_OUT = /Please sign in\b/i;
const HOUR_MS = 3_600_000;

export const agyExec: AgyExec = async (argv, env, timeoutMs) => {
  try {
    const p = Bun.spawn(argv, { stdout: "pipe", stderr: "pipe", stdin: "ignore", env });
    const timer = setTimeout(() => killTree(p), timeoutMs);
    const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    clearTimeout(timer);
    return { code, out, err };
  } catch {
    return { code: -1, out: "", err: "" };
  }
};

/** A bucket's window length by agy's own `window` name ("5h", "weekly"); an unknown name has none. */
const windowMs = (w: unknown) => (w === "5h" ? 5 * HOUR_MS : w === "weekly" ? 7 * 24 * HOUR_MS : undefined);

/** agy names a bucket "... Remaining"; Ducter shows what is used, so the word goes. */
const bucketLabel = (raw: unknown) => {
  const s = typeof raw === "string" ? raw.trim().replace(/(?:^|\s+)remaining$/i, "").trim() : "";
  return s || "Limit";
};

/**
 * agy's `/usage` JSON reply as Ducter's windows: `command.data.groups[]` (models that share a
 * limit), each with `buckets[]` of `id`, `name`, `window`, `remaining_fraction`, `reset_time`.
 * Anything else (another status, another command, no usable bucket) is undefined: never guessed.
 */
export function agyUsageOf(reply: unknown, at: string): AccountUsage | undefined {
  const r = reply as { status?: unknown; command?: { name?: unknown; data?: { groups?: unknown } } } | undefined;
  if (r?.status !== "SUCCESS" || r.command?.name !== "usage" || !Array.isArray(r.command.data?.groups)) return undefined;
  const windows: UsageWindow[] = [];
  for (const g of r.command.data.groups as { name?: unknown; buckets?: unknown }[]) {
    const group = typeof g?.name === "string" && g.name.trim() ? g.name.trim() : undefined;
    for (const b of (Array.isArray(g?.buckets) ? g.buckets : []) as { id?: unknown; name?: unknown; window?: unknown; remaining_fraction?: unknown; reset_time?: unknown }[]) {
      const left = b?.remaining_fraction;
      if (typeof left !== "number" || !Number.isFinite(left) || left < 0 || left > 1) continue;
      const reset = typeof b.reset_time === "string" ? Date.parse(b.reset_time) : NaN;
      const ms = windowMs(b.window);
      const name = bucketLabel(b.name);
      windows.push({
        // "5 Hour Limit (Gemini Models)": the clients read the scope in brackets (limitSpan).
        label: group ? `${name} (${group})` : name,
        // Rounding never turns a bucket with quota left into a used-up one.
        used: left > 0 ? Math.min(1 - left, 0.999) : 1,
        ...(typeof b.id === "string" && b.id ? { id: b.id } : {}),
        ...(Number.isFinite(reset) ? { resetsAt: new Date(reset).toISOString() } : {}),
        ...(ms ? { durationMs: ms } : {}),
      });
    }
  }
  return windows.length ? { harness: "antigravity", windows, at } : undefined;
}

/** Antigravity's quota through agy itself: signed in by `agy models`, then `agy -p /usage`. */
export async function readAgyUsage(o: { bin: string; env: Record<string, string>; exec?: AgyExec; timeoutMs?: number; now?: () => Date }): Promise<{ usage?: AccountUsage; why?: "signed_out" | "unavailable" }> {
  const exec = o.exec ?? agyExec;
  const total = o.timeoutMs ?? 30_000;
  const started = Date.now();
  const left = () => Math.max(1_000, total - (Date.now() - started));
  const m = await exec([o.bin, "models"], o.env, left());
  if (m.code !== 0) return { why: SIGNED_OUT.test(`${m.out}\n${m.err}`) ? "signed_out" : "unavailable" };
  const u = await exec([o.bin, "-p", "/usage", "--output-format", "json"], o.env, left());
  let reply: unknown;
  try {
    reply = JSON.parse(u.out.trim());
  } catch {
    return { why: "unavailable" };
  }
  const usage = agyUsageOf(reply, (o.now?.() ?? new Date()).toISOString());
  return usage ? { usage } : { why: "unavailable" };
}
