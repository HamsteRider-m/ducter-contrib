// D829 (research/266): a Keep declared in a file in the person's or the team's repository,
// `.ducter/keeps/<name>.md`. The front matter holds its rules, the prose below it the person's
// words (`said`, which every round reads first). The file is the spec, the Log keeps the state:
// what happened, rounds, asks, hand-offs, and which blob of the file this home applied
// (`KeepBody.spec`). Nothing is written back to the repository and there is no state file.
//
// This module is pure (the web and the home both read it): it parses and checks a file, prints
// one from a Keep's spec, and says what a new file would change and whether that widens what
// the Keep may do (D61's floor: merge rights never skip the keeper's Go). Code checks shape and
// ranges only; what the words mean is the model's (principle 21), so any change to words the
// rounds read counts as widening and waits for the keeper's Go.
//
// The front matter is a small, strict subset of YAML, read line by line: `key: value`, a quoted
// string ("…" as JSON, '…' as YAML), a flow list `[a, b]` or a block list of `- a` lines, one
// nested map (`at:`) of `sub: value` lines indented two spaces, and `#` comments. Anything else
// is refused with its line, as an unknown field is: the last good version keeps running.

import { HELPER_DAILY, HELPER_NAME_MAX } from "./helpers.ts";
import { redactWith } from "./redact.ts";
import type { KeepChange, KeepRun } from "./keeps.ts";
import { KEEP_CAP_MAX, KEEP_CAP_MIN, KEEP_RULE_MAX, KEEP_SAID_MAX, KEEP_TITLE_MAX } from "./keeps.ts";

/** The schema's name and version, the file's first field. */
export const KEEP_SPEC_V1 = "keep/1";
/** Where a repository keeps its Keeps (a convention; any path the person adopts works). */
export const KEEP_SPEC_DIR = ".ducter/keeps/";
/** How often a bound Keep's file is looked at besides each wake. */
export const KEEP_SPEC_EVERY_MS = 10 * 60_000;
/** A rhythm a file may set, in minutes: the range `keeps.change` checks. */
export const KEEP_EVERY_MIN = 5;
export const KEEP_EVERY_MAX = 7 * 24 * 60;
/** A spec file larger than this is refused unread (a Keep's file is a page, not a dataset). */
export const KEEP_SPEC_BYTES_MAX = 32 * 1024;
/** At most this many names under `needs`. */
export const KEEP_NEEDS_MAX = 12;

/** A Keep on the clock, as the file says it (RoutineTrigger "time" without a one-time date). */
export interface KeepSpecAt {
  every: "day" | "weekday" | "week" | "month" | "hours";
  /** week: 0 = Sunday … 6. */
  days?: number[];
  dayOfMonth?: number;
  hours?: number;
  /** "09:00". */
  time: string;
  /** personal (default): follows the person's zone; world: pinned to `tz`. */
  zone: "personal" | "world";
  tz?: string;
}

/** One Keep's rules and words, as a file declares them (keep/1). */
export interface KeepSpec {
  title: string;
  /** same: one task in rounds; fresh: a fresh task each round (a routine); perItem: a task per piece of work (a helper). */
  run: KeepRun;
  /** The person's words, the prose under the front matter. */
  said: string;
  /** The home that runs it, by its name. Shown, not enforced, until another home can read it too. */
  keeper?: string;
  /** A task in rounds: its rhythm in minutes. */
  every?: number;
  /** A routine: its times on the clock. */
  at?: KeepSpecAt;
  /** A watch: the fact it looks at, in words (its look itself is code the partner built; it can't change by file). */
  watches?: string;
  /** A helper: its name in Bridge, the address other agents hand work to. */
  address?: string;
  /** A helper: pieces of work it starts a day before it asks. */
  aDay?: number;
  until?: string;
  speaks?: string;
  /** Its limits in words (a task in rounds, a routine). */
  limits?: string;
  /** Who does its rounds: an agent's id, or auto (a routine). */
  agent?: string;
  /** Where its rounds run: a computer's id ("local": the keeper home), or auto (a routine). */
  where?: string;
  /** The sign-ins and keys it uses, by name only (a value is never in the file). */
  needs?: string[];
}

/** What a home keeps of the file a Keep is bound to (`KeepBody.spec`). */
export interface KeepSpecBinding {
  /** owner/repo on GitHub. */
  repo: string;
  /** The file's path in it (".ducter/keeps/pr-babysitter.md"). */
  path: string;
  /** The blob this home applied last (the file as it stood). */
  sha: string;
  /** The commit that blob came from, when known (named in every line). */
  commit?: string;
  /** When it was bound, and last read. */
  at: string;
  readAt?: string;
  /** The file's own keeper and needs as applied (not rules a Keep has elsewhere). */
  keeper?: string;
  needs?: string[];
  /** A newer file that widens it, waiting for the keeper's Go (one ask). */
  wait?: { sha: string; commit?: string; author?: string; decisionId: string; spec: KeepSpec };
  /** A newer file the keeper said no to: not asked again until the file changes again. */
  declined?: string;
  /** A newer file that doesn't read: the last good one keeps running (one ask per blob). */
  broken?: { sha: string; commit?: string; line?: number; error: string; decisionId?: string };
}

/** The fields a file holds, by their names in the file. */
export type KeepSpecField = "ducter" | "title" | "run" | "keeper" | "every" | "at" | "watches" | "address" | "a-day" | "until" | "speaks" | "limits" | "agent" | "where" | "needs" | "said";

const RUN_IN: Record<string, KeepRun> = { same: "same", fresh: "fresh", "per-item": "perItem" };
const RUN_OUT: Record<KeepRun, string> = { same: "same", fresh: "fresh", perItem: "per-item" };
/** The fields each kind of Keep may have, besides ducter, title, run, keeper, until, speaks, needs. */
const OWN: Record<KeepRun, KeepSpecField[]> = {
  same: ["every", "watches", "limits", "agent", "where"],
  fresh: ["at", "watches", "limits", "agent", "where"],
  perItem: ["address", "a-day"],
};
const COMMON: KeepSpecField[] = ["ducter", "title", "run", "keeper", "until", "speaks", "needs"];
/** In the order a file prints them. */
const ORDER: KeepSpecField[] = ["ducter", "title", "run", "keeper", "every", "at", "watches", "address", "a-day", "until", "speaks", "limits", "agent", "where", "needs"];
const AT_KEYS = ["every", "days", "day-of-month", "hours", "time", "zone", "tz"] as const;
const AGENT = /^[a-z][a-z0-9-]{1,39}$/;
const NEED = /^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export type KeepSpecRead = { ok: true; spec: KeepSpec } | { ok: false; error: string; line?: number };

class Bad extends Error {
  constructor(
    message: string,
    readonly line?: number,
  ) {
    super(message);
  }
}

type Scalar = { s: string; quoted: boolean };
type Value = { line: number; scalar?: Scalar; list?: Scalar[]; map?: Map<string, { line: number; scalar?: Scalar; list?: Scalar[] }> };

/** A value's comment cut off: ` #…` outside quotes. */
function uncomment(v: string): string {
  let q: string | undefined;
  for (let i = 0; i < v.length; i++) {
    const c = v[i]!;
    if (q) {
      if (c === "\\" && q === '"') i++;
      else if (c === q) q = undefined;
    } else if (c === '"' || c === "'") q = c;
    else if (c === "#" && (i === 0 || /\s/.test(v[i - 1]!))) return v.slice(0, i).trimEnd();
  }
  return v.trimEnd();
}

function scalar(raw: string, line: number): Scalar {
  const v = raw.trim();
  if (v.startsWith('"')) {
    try {
      const s = JSON.parse(v);
      if (typeof s !== "string") throw new Error();
      return { s, quoted: true };
    } catch {
      throw new Bad("a quoted value isn't closed, or has a bad escape", line);
    }
  }
  if (v.startsWith("'")) {
    if (v.length < 2 || !v.endsWith("'") || v.slice(1, -1).replace(/''/g, "").includes("'")) throw new Bad("a quoted value isn't closed", line);
    return { s: v.slice(1, -1).replace(/''/g, "'"), quoted: true };
  }
  if (/^[&*!|>%@`{]/.test(v)) throw new Bad("this file takes plain values, quoted values and lists only", line);
  return { s: v, quoted: false };
}

function flowList(v: string, line: number): Scalar[] {
  const inner = v.slice(1, -1);
  const out: Scalar[] = [];
  let cur = "";
  let q: string | undefined;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i]!;
    if (q) {
      cur += c;
      if (c === "\\" && q === '"') cur += inner[++i] ?? "";
      else if (c === q) q = undefined;
    } else if (c === '"' || c === "'") (q = c), (cur += c);
    else if (c === ",") out.push(scalar(cur, line)), (cur = "");
    else if (c === "[" || c === "]") throw new Bad("a list inside a list isn't something this file has", line);
    else cur += c;
  }
  if (q) throw new Bad("a quoted value isn't closed", line);
  if (cur.trim()) out.push(scalar(cur, line));
  else if (out.length) throw new Bad("a list ends with a comma", line);
  return out;
}

function valueOf(raw: string, line: number): { scalar?: Scalar; list?: Scalar[] } {
  const v = raw.trim();
  if (v.startsWith("[")) {
    if (!v.endsWith("]")) throw new Bad("a list isn't closed with ]", line);
    return { list: flowList(v, line) };
  }
  return { scalar: scalar(v, line) };
}

/** The front matter's lines into fields: strict, every line accounted for. */
function readFront(lines: string[], first: number): Map<string, Value> {
  const out = new Map<string, Value>();
  let open: { key: string; v: Value; sub?: { key: string } } | undefined;
  for (let i = 0; i < lines.length; i++) {
    const n = first + i;
    const raw = lines[i]!;
    if (/\t/.test(raw.replace(/("([^"\\]|\\.)*"|'[^']*')/g, ""))) throw new Bad("a tab: indent with spaces", n);
    const text = uncomment(raw);
    if (!text.trim()) continue;
    const indent = text.length - text.trimStart().length;
    const body = text.trim();
    if (indent === 0) {
      const m = /^([A-Za-z][A-Za-z0-9-]*):(?:\s+(.*))?$/.exec(body);
      if (!m) throw new Bad("each line is `name: value`", n);
      const key = m[1]!;
      if (out.has(key)) throw new Bad(`${key} is said twice`, n);
      const rest = (m[2] ?? "").trim();
      const v: Value = { line: n, ...(rest ? valueOf(rest, n) : {}) };
      out.set(key, v);
      open = rest ? undefined : { key, v };
      continue;
    }
    if (!open) throw new Bad("this line is indented under nothing", n);
    if (body.startsWith("- ") || body === "-") {
      if (open.v.map) throw new Bad("a list item inside a map", n);
      const item = body.slice(1).trim();
      if (!item) throw new Bad("an empty list item", n);
      if (/^[A-Za-z][A-Za-z0-9-]*:(\s|$)/.test(item)) throw new Bad("a list item is one value, not a map", n);
      (open.v.list ??= []).push(scalar(item, n));
      continue;
    }
    if (indent !== 2) throw new Bad("a nested line is indented two spaces", n);
    if (open.v.list) throw new Bad("a map line inside a list", n);
    const m = /^([A-Za-z][A-Za-z0-9-]*):\s+(.+)$/.exec(body);
    if (!m) throw new Bad("each nested line is `name: value`", n);
    const map = (open.v.map ??= new Map());
    if (map.has(m[1]!)) throw new Bad(`${m[1]} is said twice`, n);
    map.set(m[1]!, { line: n, ...valueOf(m[2]!, n) });
  }
  return out;
}

const chars = (s: string) => [...s].length;
const oneLine = (s: string) => !/[\p{Cc}\p{Cf}]/u.test(s.replace(/‍/g, ""));

/**
 * D829: a keep/1 file read and checked whole. Unknown fields, a field this kind of Keep doesn't
 * have, a value out of the ranges `keeps.change` checks, and anything shaped like a secret are refused
 * with their line; nothing in a refused file applies.
 */
export function parseKeepSpec(text: string): KeepSpecRead {
  try {
    return { ok: true, spec: readSpec(text) };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.message, ...(e.line ? { line: e.line } : {}) };
    throw e;
  }
}

function readSpec(text0: string): KeepSpec {
  if (new TextEncoder().encode(text0).length > KEEP_SPEC_BYTES_MAX) throw new Bad(`the file is over ${KEEP_SPEC_BYTES_MAX / 1024} KB`);
  const text = text0.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  if (lines[0]?.trim() !== "---") throw new Bad("the file starts with a --- line, then its rules", 1);
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
  if (end < 0) throw new Bad("the rules end with a --- line, then the words");
  // Never a key in the file, anywhere: a secret is named under needs, its value stays on the home.
  for (let i = 0; i < lines.length; i++) if (redactWith(lines[i]!, () => "", { strict: true }) !== lines[i]) throw new Bad("this line looks like a secret: name it under needs and keep its value on the home", i + 1);
  const f = readFront(lines.slice(1, end), 2);
  const said = lines
    .slice(end + 1)
    .join("\n")
    .trim();
  const lineOf = (k: string) => f.get(k)?.line;
  const str = (k: string, max: number, o: { one?: boolean } = {}): string | undefined => {
    const v = f.get(k);
    if (!v) return undefined;
    if (!v.scalar) throw new Bad(`${k} is one value`, v.line);
    const s = v.scalar.s.trim();
    if (!s) throw new Bad(`${k} is empty: leave it out to have none`, v.line);
    if (chars(s) > max) throw new Bad(`${k} is at most ${max} characters`, v.line);
    if (o.one !== false && !oneLine(s)) throw new Bad(`${k} is one line`, v.line);
    return s;
  };
  const int = (k: string, min: number, max: number): number | undefined => {
    const v = f.get(k);
    if (!v) return undefined;
    const s = v.scalar && !v.scalar.quoted ? v.scalar.s : "";
    if (!/^\d+$/.test(s) || Number(s) < min || Number(s) > max) throw new Bad(`${k} is a whole number from ${min} to ${max}`, v.line);
    return Number(s);
  };
  // Which fields this file may have: the common ones and its kind's own.
  const version = str("ducter", 20);
  if (version !== KEEP_SPEC_V1) throw new Bad(`ducter: ${KEEP_SPEC_V1} is the first field`, lineOf("ducter") ?? 2);
  const runWord = str("run", 20);
  if (!runWord) throw new Bad("run is one of same, fresh, per-item", 2);
  const run = RUN_IN[runWord];
  if (!run) throw new Bad("run is one of same, fresh, per-item", lineOf("run"));
  const allowed = new Set<string>([...COMMON, ...OWN[run]]);
  for (const [k, v] of f) {
    if (!(ORDER as string[]).includes(k)) throw new Bad(`${k} isn't a field of a Keep`, v.line);
    if (!allowed.has(k)) throw new Bad(`${k} isn't a field of a ${runWord} Keep`, v.line);
  }
  const title = str("title", KEEP_TITLE_MAX);
  if (!title) throw new Bad("title is its short name", 2);
  if (!said) throw new Bad("the words under the rules are what every round hears first: they can't be empty");
  if (chars(said) > KEEP_SAID_MAX) throw new Bad(`the words are at most ${KEEP_SAID_MAX} characters`, end + 2);
  const spec: KeepSpec = { title, run, said };
  const keeper = str("keeper", 64);
  if (keeper) spec.keeper = keeper;
  for (const k of ["until", "speaks", "limits"] as const) {
    const v = str(k, KEEP_RULE_MAX);
    if (v) spec[k] = v;
  }
  const watches = str("watches", KEEP_RULE_MAX);
  if (watches) spec.watches = watches;
  // Its wake: what its kind wakes on, exactly one where there is a choice.
  if (run === "same") {
    const ev = f.get("every");
    if (ev) {
      const s = ev.scalar && !ev.scalar.quoted ? ev.scalar.s : "";
      const m = /^(\d+)(m|h|d)$/.exec(s);
      const min = m ? Number(m[1]) * (m[2] === "d" ? 1440 : m[2] === "h" ? 60 : 1) : NaN;
      if (!(min >= KEEP_EVERY_MIN && min <= KEEP_EVERY_MAX)) throw new Bad(`every is a rhythm from ${KEEP_EVERY_MIN}m to 7d (45m, 2h, 1d)`, ev.line);
      spec.every = min;
    }
    if (!!spec.every === !!spec.watches) throw new Bad("a Keep in rounds wakes on every or watches, one of them", lineOf("every") ?? lineOf("watches") ?? 2);
  }
  if (run === "fresh") {
    const a = f.get("at");
    if (a) spec.at = readAt(a);
    if (!!spec.at === !!spec.watches) throw new Bad("a routine wakes on at or watches, one of them", lineOf("at") ?? lineOf("watches") ?? 2);
  }
  if (run === "perItem") {
    const address = str("address", HELPER_NAME_MAX);
    if (!address) throw new Bad("address is its name in Bridge, the one other agents hand it work by", 2);
    spec.address = address;
    const cap = int("a-day", KEEP_CAP_MIN, KEEP_CAP_MAX);
    if (cap !== undefined) spec.aDay = cap;
  }
  const agent = str("agent", 40);
  if (agent) {
    if (agent === "auto" ? run === "same" : !AGENT.test(agent)) throw new Bad(run === "same" && agent === "auto" ? "a Keep in rounds has one agent: name it" : "agent is an agent's id (codex, claude-code) or auto", lineOf("agent"));
    spec.agent = agent;
  }
  const where = str("where", 64);
  if (where) {
    if (where === "auto" && run === "same") throw new Bad("a Keep in rounds runs on one computer: name it", lineOf("where"));
    if (/\s/.test(where)) throw new Bad("where is a computer's id (local for the keeper home) or auto", lineOf("where"));
    spec.where = where;
  }
  const nd = f.get("needs");
  if (nd) {
    const list = nd.list ?? (nd.scalar ? [nd.scalar] : []);
    if (!list.length) throw new Bad("needs is a list of names", nd.line);
    if (list.length > KEEP_NEEDS_MAX) throw new Bad(`needs names at most ${KEEP_NEEDS_MAX}`, nd.line);
    const names = list.map((x) => x.s.trim());
    for (const x of names) if (!NEED.test(x)) throw new Bad("needs names a sign-in or a key (github, key:OPENAI_API_KEY), never its value", nd.line);
    if (new Set(names).size !== names.length) throw new Bad("needs names one twice", nd.line);
    spec.needs = names;
  }
  return spec;
}

function readAt(a: Value): KeepSpecAt {
  if (!a.map) throw new Bad("at is a few lines under it: every, time and the rest", a.line);
  for (const [k, v] of a.map) if (!(AT_KEYS as readonly string[]).includes(k)) throw new Bad(`${k} isn't part of at`, v.line);
  const one = (k: string) => {
    const v = a.map!.get(k);
    if (!v) return undefined;
    if (!v.scalar) throw new Bad(`at's ${k} is one value`, v.line);
    return { s: v.scalar.s.trim(), line: v.line, quoted: v.scalar.quoted };
  };
  const ev = one("every");
  if (!ev || !["day", "weekday", "week", "month", "hours"].includes(ev.s)) throw new Bad("at's every is day, weekday, week, month or hours", ev?.line ?? a.line);
  const tm = one("time");
  if (!tm || !TIME.test(tm.s)) throw new Bad('at\'s time is like "09:00"', tm?.line ?? a.line);
  const zone = one("zone");
  if (zone && zone.s !== "personal" && zone.s !== "world") throw new Bad("at's zone is personal or world", zone.line);
  const out: KeepSpecAt = { every: ev.s as KeepSpecAt["every"], time: tm.s, zone: (zone?.s as KeepSpecAt["zone"]) ?? "personal" };
  const tz = one("tz");
  if (tz) {
    if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(tz.s)) throw new Bad("at's tz is a time zone (Asia/Shanghai)", tz.line);
    out.tz = tz.s;
  }
  if (out.zone === "world" && !out.tz) throw new Bad("a world time names its tz", zone!.line);
  const days = a.map.get("days");
  const dom = one("day-of-month");
  const hrs = one("hours");
  const num = (v: { s: string; line: number; quoted: boolean }, min: number, max: number, what: string) => {
    if (v.quoted || !/^\d+$/.test(v.s) || Number(v.s) < min || Number(v.s) > max) throw new Bad(what, v.line);
    return Number(v.s);
  };
  if (out.every === "week") {
    const list = days?.list ?? (days?.scalar ? [days.scalar] : undefined);
    if (!list?.length) throw new Bad("a weekly time names its days (0 = Sunday … 6)", days?.line ?? a.line);
    out.days = list.map((x) => num({ s: x.s.trim(), line: days!.line, quoted: x.quoted }, 0, 6, "days are 0 (Sunday) to 6"));
    if (new Set(out.days).size !== out.days.length) throw new Bad("days names a day twice", days!.line);
  } else if (days) throw new Bad("days is for a weekly time", days.line);
  if (out.every === "month") {
    if (!dom) throw new Bad("a monthly time names its day-of-month (1–31)", a.line);
    out.dayOfMonth = num(dom, 1, 31, "day-of-month is 1 to 31");
  } else if (dom) throw new Bad("day-of-month is for a monthly time", dom.line);
  if (out.every === "hours") {
    if (!hrs) throw new Bad("an hourly time names its hours (1–24)", a.line);
    out.hours = num(hrs, 1, 24, "hours is 1 to 24");
  } else if (hrs) throw new Bad("hours is for an hourly time", hrs.line);
  return out;
}

// ---------- printing a file ----------

const PLAIN_BAD = /^[\s\-?:,[\]{}#&*!|>'"%@`]|: | #|\s$|^$/;
const LOOKS_TYPED = /^(true|false|yes|no|on|off|null|~|[-+]?\d[\d_.]*(e[-+]?\d+)?)$/i;
/** A value as the file prints it: plain when YAML reads it back as the same string, else quoted. */
function show(s: string): string {
  return PLAIN_BAD.test(s) || LOOKS_TYPED.test(s) || !oneLine(s) ? JSON.stringify(s) : s;
}
const rhythm = (min: number) => (min % 1440 === 0 ? `${min / 1440}d` : min % 60 === 0 ? `${min / 60}h` : `${min}m`);

/**
 * D829: a Keep's spec as its file: the rules first, then the person's words. The first line
 * after `---` says what the file is, for whoever opens it on GitHub. `parseKeepSpec` reads it back
 * equal (the round trip `ducter keep export` promises).
 */
export function renderKeepSpec(s: KeepSpec): string {
  const out = ["---", "# A Keep for Ducter: these rules, then the words every round hears first. Merged to the default branch, it applies.", `ducter: ${KEEP_SPEC_V1}`, `title: ${show(s.title)}`, `run: ${RUN_OUT[s.run]}`];
  if (s.keeper) out.push(`keeper: ${show(s.keeper)}`);
  if (s.every !== undefined) out.push(`every: ${rhythm(s.every)}`);
  if (s.at) {
    out.push("at:", `  every: ${s.at.every}`);
    if (s.at.days) out.push(`  days: [${s.at.days.join(", ")}]`);
    if (s.at.dayOfMonth !== undefined) out.push(`  day-of-month: ${s.at.dayOfMonth}`);
    if (s.at.hours !== undefined) out.push(`  hours: ${s.at.hours}`);
    out.push(`  time: "${s.at.time}"`, `  zone: ${s.at.zone}`);
    if (s.at.tz) out.push(`  tz: ${s.at.tz}`);
  }
  if (s.watches) out.push(`watches: ${show(s.watches)}`);
  if (s.address) out.push(`address: ${show(s.address)}`);
  if (s.aDay !== undefined) out.push(`a-day: ${s.aDay}`);
  for (const k of ["until", "speaks", "limits", "agent", "where"] as const) if (s[k]) out.push(`${k}: ${show(s[k]!)}`);
  if (s.needs?.length) out.push(`needs: [${s.needs.map(show).join(", ")}]`);
  out.push("---", "", s.said.trim(), "");
  return out.join("\n");
}

// ---------- what a new file changes ----------

/** What one field of a new file does: applies at once (it narrows, or changes nothing it may do),
 *  waits for the keeper's Go (it widens, or changes words the rounds read), or can't change by file. */
export type KeepSpecMove = "narrows" | "widens" | "cant";

export interface KeepSpecDiff {
  /** The change through `keeps.change(by: "file")`, for the fields a Keep has. */
  change: KeepChange;
  /** Each field that differs and what it does. */
  fields: { field: KeepSpecField; move: KeepSpecMove }[];
  /** The file's own keeper and needs (the binding keeps them). */
  keeper?: string;
  needs?: string[];
}

const sameList = (a: unknown[] | undefined, b: unknown[] | undefined) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
const sameAt = (a?: KeepSpecAt, b?: KeepSpecAt) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * D829: what a new file changes on a Keep whose spec is `now`, and whether each change widens what
 * it may do. Widening (the keeper's Go first, D61): a higher cap or a faster rhythm (it does more), a new
 * address or another agent or computer (it acts as or runs on something new), a new need, and any change
 * to words its rounds read (said, until, speaks, limits): code can't tell whether new words grant more,
 * so the person decides. Narrowing or neutral (at once): a lower cap, a slower rhythm, other times on the
 * clock, a title, a need dropped, the keeper's name. Its kind and what it watches can't change by file.
 */
export function diffKeepSpec(now: KeepSpec, want: KeepSpec): KeepSpecDiff {
  const fields: KeepSpecDiff["fields"] = [];
  const change: KeepChange = {};
  const mark = (field: KeepSpecField, move: KeepSpecMove) => fields.push({ field, move });
  if (now.run !== want.run) mark("run", "cant");
  if ((now.watches ?? "") !== (want.watches ?? "")) mark("watches", "cant");
  if (now.title !== want.title) mark("title", "narrows"), (change.title = want.title);
  if (now.said.trim() !== want.said.trim()) mark("said", "widens"), (change.said = want.said.trim());
  if ((now.every ?? 0) !== (want.every ?? 0)) {
    if (!want.every || !now.every) mark("every", "cant");
    else mark("every", want.every < now.every ? "widens" : "narrows"), (change.everyMinutes = want.every);
  }
  if (!sameAt(now.at, want.at)) {
    if (!want.at || !now.at) mark("at", "cant");
    else mark("at", "narrows"), (change.at = { kind: "time", ...want.at, tz: want.at.tz ?? now.at.tz ?? "" } as KeepChange["at"]);
  }
  if ((now.address ?? "") !== (want.address ?? "")) {
    if (!want.address) mark("address", "cant");
    else mark("address", "widens"), (change.address = want.address);
  }
  // A helper's cap: absent in the file is the default a home gives (HELPER_DAILY).
  if (want.run === "perItem" && (now.aDay ?? HELPER_DAILY) !== (want.aDay ?? HELPER_DAILY)) {
    const to = want.aDay ?? HELPER_DAILY;
    mark("a-day", to > (now.aDay ?? HELPER_DAILY) ? "widens" : "narrows");
    change.cap = to;
  }
  for (const k of ["until", "speaks", "limits"] as const) if ((now[k] ?? "") !== (want[k] ?? "")) mark(k, "widens"), (change[k] = want[k] ?? "");
  // Who and where: a file that names none leaves them as the keeper home has them.
  for (const k of ["agent", "where"] as const)
    if (want[k] !== undefined && (now[k] ?? "auto") !== want[k]) {
      mark(k, "widens");
      change[k] = want[k]!;
    }
  if (!sameList(now.needs, want.needs)) mark("needs", (want.needs ?? []).some((x) => !(now.needs ?? []).includes(x)) ? "widens" : "narrows");
  if ((now.keeper ?? "") !== (want.keeper ?? "")) mark("keeper", "narrows");
  return { change, fields, ...(want.keeper ? { keeper: want.keeper } : {}), ...(want.needs ? { needs: want.needs } : {}) };
}

/** Each field of a file as a person says it, where a change to it is named (an ask, the CLI's plan). */
export const KEEP_SPEC_FIELD_WORDS: { zh: Record<KeepSpecField, string>; en: Record<KeepSpecField, string> } = {
  zh: { said: "说的话", until: "做到什么时候", speaks: "什么时候出声", limits: "上限", "a-day": "每天接几个", every: "多久一轮", address: "在 Bridge 的名字", agent: "谁来做", where: "在哪儿做", needs: "要用的登录", title: "名字", at: "什么时候醒", keeper: "由谁看守", watches: "看什么", run: "怎么做", ducter: "版本" },
  en: { said: "its words", until: "when it ends", speaks: "when it speaks", limits: "its limits", "a-day": "how many a day", every: "how often", address: "its name in Bridge", agent: "who does it", where: "where it runs", needs: "the sign-ins it uses", title: "its name", at: "when it wakes", keeper: "who keeps it", watches: "what it watches", run: "how it runs", ducter: "the version" },
};

/** A repository as `owner/repo` (or its GitHub URL), or undefined. */
export function specRepo(raw: string): string | undefined {
  const s = raw.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "");
  return REPO.test(s) ? s : undefined;
}

/** A path in a repository: relative, no `..`, a Markdown file. */
export function specPath(raw: string): string | undefined {
  const s = raw.trim().replace(/^\.\/+/, "");
  if (!s || s.startsWith("/") || s.split("/").some((x) => x === ".." || x === "") || !/\.md$/i.test(s) || /[\s\p{Cc}]/u.test(s)) return undefined;
  return s;
}

/** The file on GitHub at a commit (or the default branch). */
export function specUrl(b: Pick<KeepSpecBinding, "repo" | "path" | "commit">): string {
  return `https://github.com/${b.repo}/blob/${b.commit ?? "HEAD"}/${b.path.split("/").map(encodeURIComponent).join("/")}`;
}

/** A commit as a line says it: its first seven characters. */
export const shortSha = (sha: string | undefined) => (sha ?? "").slice(0, 7);

/** D829: what `ducter keep adopt` shows before the Go: the Keep it binds, the file's rules and
 *  what binding changes on it now. Fields that narrow apply on the Go; widening fields wait for
 *  the same ask the reconcile files. */
export interface KeepAdoptPlan {
  keepId: string;
  title: string;
  repo: string;
  path: string;
  sha: string;
  commit?: string;
  /** The file as read. */
  text: string;
  fields: KeepSpecDiff["fields"];
  /** Already bound to this file (adopting again changes nothing). */
  already?: true;
}
