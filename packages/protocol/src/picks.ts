// D-PENDING: picks, the places worth the person's own visit that a task found (a thread to answer,
// a paper to read, a mention of their project). A task gives them in report_to_main `picks`; code
// keeps the shape: each pick a link, what is asked or said there in one line, why it fits the person
// in one line, its heat (points or likes, replies) and age, and optionally a short draft the person
// may copy. A draft is never sent: no tool, frame or card takes it anywhere; copying is the only act.
//
// Ranked by fit (the task's judgment, 3 best), then freshness, then heat. A link already picked by an
// earlier run of the same routine is dropped (its memory across days). Five at most unless the person
// asked for another number. Never what was read: only the picks. Pure and language-neutral; the Go
// port (apps/desktop/internal/protocol/picks.go) draws the same shape.

/** Where a pick is: a known place by its host, else the host itself. */
export type PickPlace = "hn" | "x" | "reddit" | "github" | string;

export interface Pick {
  url: string;
  /** Derived by code from the URL's host (never the task's word). */
  place: PickPlace;
  /** What is asked or said there, in one line. */
  asked: string;
  /** Why it fits the person, in one line. */
  why: string;
  /** The task's judgment of the fit: 3 strong, 2 good, 1 worth a look. */
  fit: 1 | 2 | 3;
  /** Points, likes or upvotes, as the place counts them. */
  points?: number;
  replies?: number;
  /** When it was posted (ISO). */
  at?: string;
  /** A short reply the person could write themselves: copied, never sent. */
  draft?: string;
}

/** The picks under a message: the ranked list, and the plain text that stands in for it in `text`. */
export interface PicksView {
  taskId: string;
  items: Pick[];
  /** The plain form appended to the message's text (chat apps, an older client, a copy). */
  plain: string;
}

export const PICK_LIMITS = { default: 5, max: 12, asked: 140, why: 140, draft: 600, url: 500, offered: 20 } as const;

/** Known places by host (a table, never a branch per instance). */
const PLACES: Record<string, PickPlace> = {
  "news.ycombinator.com": "hn",
  "hn.algolia.com": "hn",
  "x.com": "x",
  "twitter.com": "x",
  "mobile.twitter.com": "x",
  "reddit.com": "reddit",
  "old.reddit.com": "reddit",
  "np.reddit.com": "reddit",
  "github.com": "github",
};

/** A known place's proper name (the same in every language); an unknown place is its host. */
export const PLACE_NAMES: Record<string, string> = { hn: "Hacker News", x: "X", reddit: "Reddit", github: "GitHub" };

const hostOf = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, "");

export function placeOf(url: string): PickPlace {
  try {
    const h = hostOf(new URL(url));
    return PLACES[h] ?? (h.endsWith(".reddit.com") ? "reddit" : h);
  } catch {
    return "";
  }
}

export const placeName = (p: PickPlace) => PLACE_NAMES[p] ?? p;

/**
 * One identity per thread, so the same thread reached by two links is one pick: an HN item by its
 * id, an X post by its status id, a Reddit thread by its id; anything else by host and path.
 */
export function pickKey(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url.trim();
  }
  const h = hostOf(u);
  const place = placeOf(url);
  if (place === "hn") {
    const id = u.searchParams.get("id") ?? /\/items\/(\d+)/.exec(u.pathname)?.[1];
    if (id) return `hn:${id}`;
  }
  if (place === "x") {
    const id = /\/status(?:es)?\/(\d+)/.exec(u.pathname)?.[1];
    if (id) return `x:${id}`;
  }
  if (place === "reddit") {
    const id = /\/comments\/([a-z0-9]+)/i.exec(u.pathname)?.[1];
    if (id) return `reddit:${id.toLowerCase()}`;
  }
  return `${h}${u.pathname.replace(/\/+$/, "")}`;
}

const line = (v: unknown, n: number) => {
  const s = (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim();
  return s.length <= n ? s : `${s.slice(0, n - 1)}…`;
};
const count = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
};

/** One pick from a task's word, or undefined when it can't stand (no web link, no words). */
export function pickOf(raw: unknown): Pick | undefined {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const url = typeof o.url === "string" ? o.url.trim() : "";
  if (!url || url.length > PICK_LIMITS.url) return undefined;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return undefined;
  } catch {
    return undefined;
  }
  const asked = line(o.asked, PICK_LIMITS.asked);
  const why = line(o.why, PICK_LIMITS.why);
  if (!asked || !why) return undefined;
  const fit = o.fit === 3 || o.fit === "3" ? 3 : o.fit === 1 || o.fit === "1" ? 1 : 2;
  const at = typeof o.at === "string" && !Number.isNaN(Date.parse(o.at)) ? new Date(Date.parse(o.at)).toISOString() : undefined;
  // A draft keeps its own line breaks (a reply has paragraphs), but no more than two in a row.
  const draftRaw = typeof o.draft === "string" ? o.draft.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim() : "";
  const draft = draftRaw.length <= PICK_LIMITS.draft ? draftRaw : `${draftRaw.slice(0, PICK_LIMITS.draft - 1)}…`;
  const points = count(o.points);
  const replies = count(o.replies);
  return { url, place: placeOf(url), asked, why, fit, ...(points !== undefined ? { points } : {}), ...(replies !== undefined ? { replies } : {}), ...(at ? { at } : {}), ...(draft ? { draft } : {}) };
}

const heat = (p: Pick) => (p.points ?? 0) + 2 * (p.replies ?? 0);

/** Fit first, then the fresher, then the hotter; the task's order breaks a tie. */
export function rankPicks(ps: readonly Pick[]): Pick[] {
  return ps
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.fit - a.p.fit || (Date.parse(b.p.at ?? "") || 0) - (Date.parse(a.p.at ?? "") || 0) || heat(b.p) - heat(a.p) || a.i - b.i)
    .map((x) => x.p);
}

/**
 * A task's picks as kept: each checked, one per thread, none an earlier run already picked (`seen`,
 * by pickKey), ranked, and cut to what was asked for (five unless the person named a number).
 */
export function normalizePicks(raw: unknown, o: { seen?: ReadonlySet<string>; asked?: unknown } = {}): Pick[] {
  if (!Array.isArray(raw)) return [];
  const keys = new Set<string>();
  const out: Pick[] = [];
  for (const r of raw.slice(0, PICK_LIMITS.offered)) {
    const p = pickOf(r);
    if (!p) continue;
    const k = pickKey(p.url);
    if (keys.has(k) || o.seen?.has(k)) continue;
    keys.add(k);
    out.push(p);
  }
  const n = count(o.asked);
  const cap = n && n > 0 ? Math.min(n, PICK_LIMITS.max) : PICK_LIMITS.default;
  return rankPicks(out).slice(0, cap);
}

// ---------- the plain form (a table per language, never a branch) ----------

interface PickWords {
  points: Record<string, string>;
  point: Record<string, string>;
  replies: string;
  reply: string;
  draft: string;
  ago: { m: string; h: string; d: string };
  sep: string;
  open: string;
  close: string;
  colon: string;
}
const WORDS: { en: PickWords } & Record<string, PickWords> = {
  en: { points: { hn: "points", x: "likes", reddit: "upvotes", other: "points" }, point: { hn: "point", x: "like", reddit: "upvote", other: "point" }, replies: "replies", reply: "reply", draft: "Draft you could post", ago: { m: "%dm ago", h: "%dh ago", d: "%dd ago" }, sep: ", ", open: " (", close: ")", colon: ": " },
  zh: { points: { hn: "分", x: "赞", reddit: "赞", other: "分" }, point: { hn: "分", x: "赞", reddit: "赞", other: "分" }, replies: "条回复", reply: "条回复", draft: "可以这样回（你自己发）", ago: { m: "%d 分钟前", h: "%d 小时前", d: "%d 天前" }, sep: "，", open: "（", close: "）", colon: "：" },
};

const wordsFor = (lang: string): PickWords => WORDS[lang.split("-")[0]!.toLowerCase()] ?? WORDS.en;

/** How long ago, in whole minutes, hours or days. */
export function pickAge(at: string | undefined, now: number): { unit: "m" | "h" | "d"; n: number } | undefined {
  const t = Date.parse(at ?? "");
  if (Number.isNaN(t)) return undefined;
  const mins = Math.max(0, Math.floor((now - t) / 60_000));
  if (mins < 60) return { unit: "m", n: mins };
  if (mins < 48 * 60) return { unit: "h", n: Math.floor(mins / 60) };
  return { unit: "d", n: Math.floor(mins / 1440) };
}

/** The facts of a pick, each its own part, for the plain form (clients draw each as its own element). */
export function pickFacts(p: Pick, lang: string, now: number): string[] {
  const w = wordsFor(lang);
  const out = [placeName(p.place)];
  const per = p.points === 1 ? w.point : w.points;
  if (p.points !== undefined) out.push(`${p.points} ${per[p.place] ?? per.other}`);
  if (p.replies !== undefined) out.push(`${p.replies} ${p.replies === 1 ? w.reply : w.replies}`);
  const age = pickAge(p.at, now);
  if (age) out.push(w.ago[age.unit].replace("%d", String(age.n)));
  return out;
}

/** The plain text a list of picks stands as in `text`: numbered, a pick's link on its own line. */
export function picksPlain(items: readonly Pick[], lang: string, now: number): string {
  const w = wordsFor(lang);
  return items
    .map((p, i) => {
      const lines = [`${i + 1}. ${p.asked}${w.open}${pickFacts(p, lang, now).join(w.sep)}${w.close}`, `   ${p.why}`, `   ${p.url}`];
      if (p.draft) lines.push(`   ${w.draft}${w.colon}${p.draft.replace(/\n+/g, " ")}`);
      return lines.join("\n");
    })
    .join("\n");
}

/** The view a message carries, or undefined when nothing is left to show. */
export function picksView(taskId: string, items: readonly Pick[], lang: string, now: number): PicksView | undefined {
  if (!items.length) return undefined;
  return { taskId, items: [...items], plain: picksPlain(items, lang, now) };
}

/** The message's words without the plain form of its picks (a client that draws them). */
export function withoutPicksPlain(text: string, picks: PicksView | undefined): string {
  if (!picks?.plain) return text;
  const at = text.lastIndexOf(picks.plain);
  if (at < 0) return text;
  return (text.slice(0, at) + text.slice(at + picks.plain.length)).replace(/\s+$/, "");
}
