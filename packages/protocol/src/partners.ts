// D309: more than one partner on one home (design/personas.md). Each partner is a named persona
// with its own conversation (its own channel stream in the one Log) and its own look; devices,
// projects, accounts and On hand stay the person's, shared by every partner.

/** The default partner: the one every home starts with, whose conversation is the "channel" stream. */
export const DEFAULT_PARTNER = "default";

/** At most this many partners on one home (the default and three more): a family, or work and home. */
export const PARTNERS_MAX = 4;

/**
 * A partner's look: the colour of its own clay (design/personas.md "Look", D497). A token name,
 * never a colour: the character is the same clay figure, recoloured by LOOK_CLAY. "sand" is the
 * default partner's own, the orange Pebble clay it has always had.
 */
export const PARTNER_LOOKS = ["sand", "sage", "sky", "plum", "apricot", "butter"] as const;
export type PartnerLook = (typeof PARTNER_LOOKS)[number];

/**
 * D497: how each look recolours the clay figure: a hue turn (degrees) and a saturation, applied as
 * CSS's `hue-rotate()` then `saturate()` (web app.css --clay) and the same sRGB matrices on the Mac
 * (theme.Tinted). The default's sand is the art as drawn. "apricot" keeps its id; it reads as coral.
 * D565: "butter", the bun's suggested clay, a warm yellow.
 */
export const LOOK_CLAY: Record<PartnerLook, { hue: number; sat: number }> = {
  sand: { hue: 0, sat: 1 },
  sage: { hue: 95, sat: 0.62 },
  sky: { hue: 175, sat: 0.85 },
  plum: { hue: 255, sat: 0.7 },
  apricot: { hue: -28, sat: 1 },
  butter: { hue: 22, sat: 1 },
};

/**
 * D565: a partner's figure, its shape, beside its look (its colour): the same clay family drawn as six
 * characters (design/personas.md "Figures", research/230). A token name, never an asset path. Every
 * figure can do the same things; only the shape and the eyes are its own, the states' faces are one
 * spec. "pebble" is the default partner's, the figure Ducter has always had; a partner without one is
 * a pebble, and a client that doesn't know a figure draws the pebble.
 */
export const PARTNER_FIGURES = ["pebble", "bun", "sprout", "cloud", "cube", "bean"] as const;
export type PartnerFigure = (typeof PARTNER_FIGURES)[number];
/** A built-in figure or a validated custom clay figure slug registered on the home (#374). */
export type PartnerFigureId = PartnerFigure | (string & {});

/** Canonical clay pose states shared by every built-in and custom figure (D565, #374). */
export const PARTNER_POSES = ["idle", "working", "waiting", "needsyou", "done", "napping"] as const;
export type PartnerPose = (typeof PARTNER_POSES)[number];

/** Custom figure slug format: lowercase ASCII letters, digits, hyphens (2-32 chars, starts with a letter). */
export const CUSTOM_FIGURE_RE = /^[a-z][a-z0-9-]{1,31}$/;

/** True when `v` is a valid custom figure slug that does not collide with a built-in figure. */
export const isCustomFigureSlug = (v: unknown): v is string =>
  typeof v === "string" && CUSTOM_FIGURE_RE.test(v) && !(PARTNER_FIGURES as readonly string[]).includes(v);

/**
 * Optional colour tint override for a custom clay figure or partner profile (#374):
 * - `"none"` keeps the figure's native clay colours untouched (ideal for airy pastel custom art).
 * - `{ hue, sat, bright? }` applies custom CSS `hue-rotate() saturate() brightness()` so users can
 *   choose softer, lighter, lower-saturation palettes beyond the six LOOK_CLAY presets.
 */
export type PartnerTint = "none" | { hue: number; sat: number; bright?: number };
export const PARTNER_TINT_HUE_MIN = -180;
export const PARTNER_TINT_HUE_MAX = 180;
export const PARTNER_TINT_SAT_MIN = 0.2;
export const PARTNER_TINT_SAT_MAX = 1.35;
export const PARTNER_TINT_BRIGHT_MIN = 0.85;
export const PARTNER_TINT_BRIGHT_MAX = 1.25;

/** Sanitizes and clamps an optional clay tint override; returns undefined when invalid. */
export function cleanPartnerTint(v: unknown): PartnerTint | undefined {
  if (v === "none") return "none";
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const raw = v as { hue?: unknown; sat?: unknown; bright?: unknown };
  if (typeof raw.hue !== "number" || !Number.isFinite(raw.hue)) return undefined;
  if (typeof raw.sat !== "number" || !Number.isFinite(raw.sat)) return undefined;
  const hue = Math.round(Math.min(PARTNER_TINT_HUE_MAX, Math.max(PARTNER_TINT_HUE_MIN, raw.hue)) * 10) / 10;
  const sat = Math.round(Math.min(PARTNER_TINT_SAT_MAX, Math.max(PARTNER_TINT_SAT_MIN, raw.sat)) * 1000) / 1000;
  let bright: number | undefined;
  if (raw.bright !== undefined) {
    if (typeof raw.bright !== "number" || !Number.isFinite(raw.bright)) return undefined;
    bright = Math.round(Math.min(PARTNER_TINT_BRIGHT_MAX, Math.max(PARTNER_TINT_BRIGHT_MIN, raw.bright)) * 1000) / 1000;
  }
  return bright !== undefined ? { hue, sat, bright } : { hue, sat };
}

/** Resolves the CSS filter string for a partner's clay look plus optional custom tint override. */
export function clayFilterCss(look: PartnerLook | undefined, tint?: PartnerTint): string {
  if (tint === "none") return "none";
  if (tint && typeof tint === "object") {
    const parts: string[] = [];
    if (tint.hue !== 0) parts.push(`hue-rotate(${tint.hue}deg)`);
    if (tint.sat !== 1) parts.push(`saturate(${tint.sat})`);
    if (tint.bright !== undefined && tint.bright !== 1) parts.push(`brightness(${tint.bright})`);
    return parts.length ? parts.join(" ") : "none";
  }
  const c = look ? LOOK_CLAY[look] : undefined;
  return !c || (c.hue === 0 && c.sat === 1) ? "none" : `hue-rotate(${c.hue}deg) saturate(${c.sat})`;
}

/** Metadata for a validated local custom clay figure pack (<dataDir>/figures/<slug>/, #374). */
export interface CustomFigureInfo {
  slug: string;
  name: string;
  air?: string;
  optical?: number;
  /** Optional default tint for this figure (`"none"` keeps native pastel clay art untouched). */
  tint?: PartnerTint;
  poses: PartnerPose[];
  hasClosed?: boolean;
  format: "webp" | "png";
}

/** Bounds on optional custom persona profile fields (Principle 5: cap every read before L1). */
export const PARTNER_STYLE_MAX = 200;
export const PARTNER_INSTRUCTIONS_MAX = 1_200;
export const PARTNER_STARTERS_MAX = 4;
export const PARTNER_STARTER_TEXT_MAX = 80;

export interface PartnerStarter {
  zh: string;
  en: string;
}

/** Optional bounded custom persona blueprint attached to a partner (#374). Enters L1 as data below L0. */
export interface PartnerProfile {
  /** Short tone / temperament description ("calm, concise, editorial"). */
  style?: string;
  /** Domain-specific working preferences / checklist (bounded L1 data; never overrides L0 rules). */
  instructions?: string;
  /** Optional domain-specific bilingual starters for this partner's empty conversation screen. */
  starters?: PartnerStarter[];
  /** Optional custom clay tint override (e.g. `"none"` or softer/lighter `{ hue, sat, bright }`). */
  tint?: PartnerTint;
}

function cleanLine(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const one = v.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
  return [...one].slice(0, max).join("");
}

function cleanBlock(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const text = v
    .replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}\p{Cf}]/gu, (ch) => (ch === "\n" ? "\n" : " "))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return [...text].slice(0, max).join("");
}

/** Sanitizes and bounds a partner's optional custom persona profile; returns undefined when empty. */
export function cleanPartnerProfile(v: unknown): PartnerProfile | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const raw = v as { style?: unknown; instructions?: unknown; starters?: unknown; tint?: unknown };
  const style = cleanLine(raw.style, PARTNER_STYLE_MAX);
  const instructions = cleanBlock(raw.instructions, PARTNER_INSTRUCTIONS_MAX);
  const tint = cleanPartnerTint(raw.tint);
  const starters: PartnerStarter[] = [];
  if (Array.isArray(raw.starters)) {
    const seen = new Set<string>();
    for (const item of raw.starters) {
      if (starters.length >= PARTNER_STARTERS_MAX) break;
      if (!item || typeof item !== "object") continue;
      const s = item as { zh?: unknown; en?: unknown };
      const zh = cleanLine(s.zh, PARTNER_STARTER_TEXT_MAX);
      const en = cleanLine(s.en, PARTNER_STARTER_TEXT_MAX);
      if (!zh || !en) continue;
      const key = `${zh}\0${en}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      starters.push({ zh, en });
    }
  }
  if (!style && !instructions && !starters.length && tint === undefined) return undefined;
  return {
    ...(style ? { style } : {}),
    ...(instructions ? { instructions } : {}),
    ...(starters.length ? { starters } : {}),
    ...(tint !== undefined ? { tint } : {}),
  };
}

/** D565: each figure's suggested clay: the look it arrives in unless someone has it already. */
export const FIGURE_LOOK: Record<PartnerFigure, PartnerLook> = {
  pebble: "sand",
  bun: "butter",
  sprout: "apricot",
  cloud: "sky",
  cube: "plum",
  bean: "sage",
};

export const isFigure = (v: unknown): v is PartnerFigure => typeof v === "string" && (PARTNER_FIGURES as readonly string[]).includes(v);

/** D565: the figure a new partner gets unless the person picks one: the first nobody has (never the pebble). */
export function nextFigure(taken: readonly PartnerFigure[]): PartnerFigure {
  return PARTNER_FIGURES.find((f) => f !== "pebble" && !taken.includes(f)) ?? PARTNER_FIGURES[1];
}

/** D565: the look a figure arrives in: its own suggested clay unless taken, else the first look nobody has. */
export function lookForFigure(figure: PartnerFigure, taken: readonly PartnerLook[]): PartnerLook {
  const own = FIGURE_LOOK[figure];
  return taken.includes(own) ? nextLook(taken) : own;
}

/** One partner as every client sees it. asks: its conversation's own open questions (not its tasks'). */
export interface PartnerInfo {
  id: string;
  name: string;
  look: PartnerLook;
  /** D565: its figure (its shape); absent: the pebble. May be a built-in figure or a registered custom figure slug (#374). */
  figure?: PartnerFigureId;
  /** Open questions in this partner's own conversation; its tasks' are On hand's (shared). */
  asks: number;
  /** D486: what it looks after, in the person's own words ("家里的事、看病、孩子"); absent: not said. */
  about?: string;
  /** Optional bounded custom persona blueprint (#374): style, domain instructions, and starters. */
  profile?: PartnerProfile;
  /**
   * D513: the last thing said in its conversation, for the person's list of partners (the Mac's
   * and the web's): the words, when, and whether the person said them. Sent to the person's own
   * clients only, with more than one partner; never in any partner's own turn.
   */
  last?: PartnerLast;
  /**
   * D536: what this partner thinks with, when the person gave it its own (another partner only;
   * absent: the same as the default partner's, Settings.brain, the 默认用什么想事情 card).
   */
  brain?: import("./index.ts").Brain;
  /**
   * D770 (#361): the AI agent its tasks go to, when the person gave it its own (another partner
   * only; absent: the same as New tasks start, Settings.newTasks). After an agent named for the
   * task and the person's rules for a kind of work; before New tasks start.
   */
  taskAgent?: import("./harnesses.ts").HarnessId;
}

/** D513: one line of a partner's conversation for the list (at most PARTNER_LAST_MAX characters). */
export interface PartnerLast {
  text: string;
  at: string;
  /** The person said it (the list reads it as theirs). */
  you?: boolean;
}

/** D513: how much of the last message the list carries (one line on a phone shows less). */
export const PARTNER_LAST_MAX = 80;

/** D513: a message's words as one list line: one line, trimmed, clipped; "" when there are none. */
export function lastLine(v: unknown): string {
  if (typeof v !== "string") return "";
  const one = v
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#>\[\]]/g, "")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const chars = [...one];
  return chars.length > PARTNER_LAST_MAX ? `${chars.slice(0, PARTNER_LAST_MAX - 1).join("")}…` : one;
}

/** D486: what a partner looks after: one short line in the person's words, trimmed, at most this long. */
export const PARTNER_ABOUT_MAX = 120;

/** D486: a partner's "looks after" line as kept: one line, trimmed, clipped; "" when nothing was said. */
export function cleanAbout(v: unknown): string {
  if (typeof v !== "string") return "";
  const one = v.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
  return [...one].slice(0, PARTNER_ABOUT_MAX).join("");
}

/** The conversation stream of a partner: the default's is "channel", every other's "channel:<id>". */
export function channelOf(id: string | undefined): string {
  return !id || id === DEFAULT_PARTNER ? "channel" : `channel:${id}`;
}

/** Which partner a stream's conversation belongs to; undefined for a stream that is no conversation. */
export function partnerOfStream(stream: string): string | undefined {
  if (stream === "channel") return DEFAULT_PARTNER;
  return stream.startsWith("channel:") ? stream.slice("channel:".length) : undefined;
}

/** A second partner's conversation (never the default's): the default's subscribers leave it alone. */
export function isOtherChannel(stream: string): boolean {
  return stream.startsWith("channel:");
}

export const isLook = (v: unknown): v is PartnerLook => typeof v === "string" && (PARTNER_LOOKS as readonly string[]).includes(v);

/** The look a new partner gets unless the person picks one: the first no partner has yet. */
export function nextLook(taken: readonly PartnerLook[]): PartnerLook {
  return PARTNER_LOOKS.find((l) => l !== "sand" && !taken.includes(l)) ?? PARTNER_LOOKS[1];
}

export const PARTNER_NAME_MAX = 24;

/** Why a name can't be a partner's, or undefined when it can (trimmed; one name per partner). */
export function partnerNameProblem(name: string, others: readonly string[]): "empty" | "long" | "taken" | undefined {
  const n = name.trim();
  if (!n) return "empty";
  if ([...n].length > PARTNER_NAME_MAX) return "long";
  if (others.some((o) => o.trim().toLocaleLowerCase() === n.toLocaleLowerCase())) return "taken";
  return undefined;
}

/**
 * The one "needs you" count across partners (D309: attention is the person's): what this client
 * already counts (On hand's needs-you cards, which are every partner's, and the open questions of
 * the conversation it shows) plus every other partner's own open questions.
 */
export function needsAcross(here: number, partners: readonly PartnerInfo[] | undefined, shown: string): number {
  return here + (partners ?? []).filter((p) => p.id !== shown).reduce((n, p) => n + p.asks, 0);
}
