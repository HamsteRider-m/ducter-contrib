// Time triggers for routines (D114): the next firings of "every Monday at 9:00" in a time zone,
// and the trigger said in words. Pure; tested with fixed instants.
import type { LangTag, RoutineTrigger } from "@ducter/protocol";
import { fill, words } from "@ducter/protocol";

type TimeTrigger = Extract<RoutineTrigger, { kind: "time" }>;
const DAY = 86_400_000;

/** The wall clock of an instant in a zone. */
function wall(ms: number, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { y: Number(get("year")), m: Number(get("month")), d: Number(get("day")), hh: Number(get("hour")), mm: Number(get("minute")), wd };
}

/** The instant a wall-clock time in a zone happens (a time in a DST gap moves past it). */
export function zoned(y: number, m: number, d: number, hh: number, mm: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess;
  for (let i = 0; i < 3; i++) {
    const w = wall(t, tz);
    const asUtc = Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm);
    const diff = asUtc - guess;
    if (diff === 0) return t;
    t -= diff;
  }
  return t;
}

export function validZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const parseTime = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error(`time must be HH:MM, got ${s}`);
  return { hh: Number(m[1]), mm: Number(m[2]) };
};

export function validateTimeTrigger(t: TimeTrigger): string | undefined {
  try {
    parseTime(t.time);
  } catch (e) {
    return (e as Error).message;
  }
  if (!validZone(t.tz)) return `unknown time zone ${t.tz}`;
  if (t.every === "once" && !parseDate(t.date)) return `a one-time routine needs date (YYYY-MM-DD), got ${t.date ?? "nothing"}`;
  if (t.every === "week" && !(t.days?.length && t.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6))) return "a weekly routine needs days (0 = Sunday … 6)";
  if (t.every === "month" && !(t.dayOfMonth && t.dayOfMonth >= 1 && t.dayOfMonth <= 31)) return "a monthly routine needs dayOfMonth (1–31)";
  if (t.every === "hours" && !(t.hours && t.hours >= 1 && t.hours <= 24)) return "an hourly routine needs hours (1–24)";
  return undefined;
}

/** "2026-11-12" as year, month, day; undefined when it isn't a real day. */
function parseDate(s: string | undefined): { y: number; m: number; d: number } | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s?.trim() ?? "");
  if (!m) return undefined;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? { y, m: mo, d } : undefined;
}

/**
 * The firings strictly after `fromMs`, at most n, within a year. `tz` overrides the trigger's.
 *
 * D-PENDING (a stalled hourly review routine, hel 2026-12-03): "every N hours from HH:MM" runs
 * around the clock, every N hours on the person's wall clock, HH:MM its first firing and its
 * phase. It used to start again at HH:MM each day and stop at midnight, so 「从 18:51 起每 1 小时」
 * ran six times a day (18:51–23:51) and was silent for the other eighteen hours. The chain is
 * counted from `anchorMs` (the routine's own start: nothing before HH:MM on that day); without
 * one, from 1970-01-01, which is the same chain whenever N divides 24.
 */
export function nextFirings(t: TimeTrigger, fromMs: number, n: number, tz = t.tz, anchorMs?: number): number[] {
  const { hh, mm } = parseTime(t.time);
  if (t.every === "once") {
    const day = parseDate(t.date);
    const at = day ? zoned(day.y, day.m, day.d, hh, mm, tz) : undefined;
    return at !== undefined && at > fromMs && n > 0 ? [at] : [];
  }
  const out: number[] = [];
  const start = wall(fromMs, tz);
  let day = Date.UTC(start.y, start.m - 1, start.d);
  const a = anchorMs !== undefined ? wall(anchorMs, tz) : undefined;
  const anchorDay = a ? Date.UTC(a.y, a.m - 1, a.d) : 0;
  for (let i = 0; i < 400 && out.length < n; i++, day += DAY) {
    const dt = new Date(day);
    const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate(), wd = dt.getUTCDay();
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const ok =
      t.every === "day" || t.every === "hours" ? true
      : t.every === "weekday" ? wd >= 1 && wd <= 5
      : t.every === "week" ? Boolean(t.days?.includes(wd))
      : d === Math.min(t.dayOfMonth ?? 1, last);
    if (!ok) continue;
    const times = t.every === "hours" ? hourly(hh * 60 + mm, (t.hours ?? 1) * 60, Math.round((day - anchorDay) / DAY), a !== undefined) : [hh * 60 + mm];
    for (const min of times) {
      const at = zoned(y, m, d, Math.floor(min / 60), min % 60, tz);
      if (at > fromMs) out.push(at);
      if (out.length >= n) break;
    }
  }
  return out;
}

/**
 * One day's wall-clock minutes on an every-`step` chain through `base`, `dayIndex` days after the
 * anchor's day. With an anchor, nothing before it: no firing on earlier days, none before `base` on its day.
 */
function hourly(base: number, step: number, dayIndex: number, anchored: boolean): number[] {
  if (anchored && dayIndex < 0) return [];
  const out: number[] = [];
  for (let min = (((base - dayIndex * 24 * 60) % step) + step) % step; min < 24 * 60; min += step) if (!anchored || dayIndex > 0 || min >= base) out.push(min);
  return out;
}

/** The time between two firings, roughly (for how late a missed one may still run). */
export function periodMs(t: TimeTrigger): number {
  if (t.every === "hours") return (t.hours ?? 1) * 3_600_000;
  if (t.every === "day" || t.every === "weekday" || t.every === "once") return DAY;
  if (t.every === "week") return (7 / Math.max(1, t.days?.length ?? 1)) * DAY;
  return 30 * DAY;
}

const W = {
  zh: {
    days: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"],
    daysJoin: "、",
    months: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
    once: "{month}{day}日 {time}",
    day: "每天 {time}",
    weekday: "工作日 {time}",
    hours: "从 {time} 起每 {hours} 小时",
    month: "每月 {day} 号 {time}",
    week: "每{days} {time}",
    ordinal: (n: number) => String(n),
    personal: "跟着你的时区",
    world: "按 {tz} 时间",
    zoned: "{when}（{zone}）",
  },
  en: {
    days: ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"],
    daysJoin: ", ",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    once: "{month} {day}, {time}",
    day: "Every day {time}",
    weekday: "Weekdays {time}",
    hours: "Every {hours} h from {time}",
    month: "Monthly on the {day} {time}",
    week: "{days} {time}",
    ordinal: (n: number) => `${n}${["th", "st", "nd", "rd"][n % 10 > 3 || [11, 12, 13].includes(n) ? 0 : n % 10]}`,
    personal: "follows your time zone",
    world: "{tz} time",
    zoned: "{when} ({zone})",
  },
};

/** The trigger in words (D292: in the routine's language, through the fallback chain):
 *  "每周一 9:00（跟着你的时区）" / "Mondays 9:00 (follows your time zone)". */
export function describeTrigger(t: RoutineTrigger, lang: LangTag): string {
  if (t.kind === "condition") return t.condition;
  const w = words(W, lang);
  const time = t.time.replace(/^0(\d)/, "$1");
  if (t.every === "once") {
    // One firing: the day and the time, no time zone line (it is the user's own clock now).
    const d = parseDate(t.date);
    if (!d) return time;
    return fill(w.once, { month: w.months[d.m - 1]!, day: d.d, time });
  }
  const when =
    t.every === "day" ? fill(w.day, { time })
    : t.every === "weekday" ? fill(w.weekday, { time })
    : t.every === "hours" ? fill(w.hours, { time, hours: String(t.hours) })
    : t.every === "month" ? fill(w.month, { day: w.ordinal(t.dayOfMonth!), time })
    : fill(w.week, { days: (t.days ?? []).map((d) => w.days[d]).join(w.daysJoin), time });
  const zone = t.zone === "personal" ? w.personal : fill(w.world, { tz: t.tz });
  // D291: the zone qualifies the time, in parentheses, never joined by a dot.
  return fill(w.zoned, { when, zone });
}
