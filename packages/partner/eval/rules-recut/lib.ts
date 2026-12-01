// The week as a real Log and the three seeds the arms start from, without a model: shared by the
// fake test (test/rules-recut.test.ts) and the report (run.ts) for the seed sizes.
import { join } from "node:path";
import { openLog } from "../../../core/src/log.ts";
import type { LogEvent } from "../../../protocol/src/index.ts";
import { renderHistoryLine, renderProjection, type RenderCtx } from "../../src/render.ts";
import { estTokens } from "../../src/spine/digest.ts";
import { createSpine } from "../../src/spine/spine.ts";
import { earlierUserWords, fillTrimmed, renderYourWords } from "../../src/your-words.ts";
import { weeks, type WeekLine } from "./corpus.ts";
import { RULES_CUT, RULES_EPOCH, rulesWriter } from "./writer.ts";

export type Arm = "today" | "words" | "trim";
export const ARMS: Arm[] = ["today", "words", "trim"];

export interface Seeds {
  seed: Record<Arm, string>;
  tokens: Record<Arm, number>;
  /** Each rule's words, and where it is in each arm's seed (none: only log_search reaches it). */
  rules: { rule: string; text: string; at: Record<Arm, "words" | "window" | "digest" | "none"> }[];
  digests: number;
  windowStart: Record<Arm, number>;
}

export async function seedsFor(dir: string, lang: "zh" | "en"): Promise<Seeds> {
  const week: WeekLine[] = weeks[lang];
  let now = Date.parse("2026-11-23T09:00:00+08:00");
  const log = openLog({ path: join(dir, `week-${lang}.db`), persona: "eval", clock: { now: () => now } });
  let lastUser = 0;
  let lastDay = 1;
  for (const l of week) {
    if (l.day !== lastDay) (now = Date.parse("2026-11-23T09:00:00+08:00") + (l.day - 1) * 86_400_000), (lastDay = l.day);
    now += 4 * 60_000;
    if (l.user) lastUser = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: l.user } }).seq;
    else log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: l.ai!, replyTo: lastUser } as never });
  }
  const ctx: RenderCtx = { taskTitle: () => undefined, decision: () => undefined };
  const line = (e: LogEvent) => renderHistoryLine(e, ctx);
  const spine = createSpine({ log, store: log.spine, writer: rulesWriter(week), line, now: () => now + 3 * 3600_000, cut: RULES_CUT, epochAfter: RULES_EPOCH.after, epochSize: RULES_EPOCH.size, onError: (e) => console.error("[spine]", e) });
  for (let k = 0; k < 40; k++) {
    const n = spine.stats.written;
    await spine.poke();
    if (spine.stats.written === n) break;
  }
  const v = spine.view();
  const anchors = new Set(spine.digests().flatMap((d) => d.anchors.map((a) => a.at)));
  const words = (before: number) => {
    const got = earlierUserWords(log, before, { redact: (t) => t });
    return renderYourWords(got.lines, new Set([...got.protect, ...anchors]));
  };
  const head = log.head() + 1;
  const today = renderProjection(v.window, [], ctx, { earlier: v.earlier, ledger: v.ledger, ...(v.gap ? { gap: v.gap } : {}) });
  const yw = words(v.window[0]?.seq ?? head);
  const withWords = renderProjection(v.window, [], ctx, { earlier: v.earlier, ledger: v.ledger, ...(v.gap ? { gap: v.gap } : {}), ...(yw ? { yourWords: yw } : {}) });
  const shown = fillTrimmed(log, v.window, line);
  const gap = v.gap && shown[0] && v.gap.from < shown[0].seq ? { from: v.gap.from, to: Math.min(v.gap.to, shown[0].seq - 1) } : undefined;
  const ywT = words(shown[0]?.seq ?? head);
  const trimmed = renderProjection(shown, [], ctx, { earlier: v.earlier, ledger: v.ledger, ...(gap ? { gap } : {}), ...(ywT ? { yourWords: ywT } : {}), trim: true });
  const seed: Record<Arm, string> = { today, words: withWords, trim: trimmed };
  const part = (s: string, open: string, close: string) => (s.includes(open) ? s.slice(s.indexOf(open), s.indexOf(close)) : "");
  const where = (s: string, text: string): "words" | "window" | "digest" | "none" =>
    part(s, "<your_words>", "</your_words>").includes(text) ? "words" : part(s, "<conversation_so_far>", "</conversation_so_far>").includes(text) ? "window" : part(s, "<earlier_conversation>", "</earlier_conversation>").includes(text) ? "digest" : "none";
  const rules = week.filter((l) => l.rule && l.user).map((l) => ({ rule: l.rule!, text: l.user!, at: { today: where(today, l.user!), words: where(withWords, l.user!), trim: where(trimmed, l.user!) } }));
  const out: Seeds = {
    seed,
    tokens: { today: estTokens(today), words: estTokens(withWords), trim: estTokens(trimmed) },
    rules,
    digests: spine.digests().length,
    windowStart: { today: v.window[0]?.seq ?? 0, words: v.window[0]?.seq ?? 0, trim: shown[0]?.seq ?? 0 },
  };
  log.close?.();
  return out;
}
