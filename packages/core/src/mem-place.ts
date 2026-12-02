// D755 (D705 (4), #284): one resolver for the Space Ducter keeps the person's own things in.
// Memory files, the 「Ducter」 folder and the Bridge anchor read the same facts and take Mem's own
// answer first, in one order:
//   1. the person's remembered pick (Bridge only: their explicit choice, never a default);
//   2. Mem's `context` write target, when it is the person's own place (reason personal_zone, or the
//      id is one of the personal candidates);
//   3. `bridge setup`'s one personal candidate marked `write_default`;
//   4. the one marked `recommended`;
//   5. the one personal candidate, when Mem lists exactly one.
// Several personal candidates with none of those answers are the person's pick (Bridge `pick_space`);
// files fall back to the first personal candidate as D575 read it. Everything here is read-only:
// `context --no-ensure --no-working-memory` and passive `bridge setup` (never `--enable`, `connect`
// or any other write). A shared write target is never taken as the person's own place: Bridge has
// no anchor there, and a file save asks first (D575 (2)).
import type { BridgeCandidate } from "@ducter/protocol";

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1) + "…";
};

/** What told the resolver where the place is: Mem's target, a mark, or the person's own pick. */
export type PlaceWhy = "mem_target" | "mem_default" | "recommended" | "picked";

/** The resolved place, by its exact id and Mem's current name for it. */
export interface MemPlace {
  id: string;
  label: string;
  why?: PlaceWhy;
}

const SPACE_ID = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,159}$/;

/**
 * D575: Mem's own write target for a credential that names no Space, from the read-only
 * `nmem --json context --no-ensure --no-working-memory` (0.10.123; Mem's Bridge owner, 2026-11-25:
 * use it rather than borrowing `bridge setup`'s write_default). VERIFIED: this Mac
 * `{ space_id: "personal-…", reason: "personal_zone" }`; hel (another key on the same account)
 * `{ space_id: "all", reason: "key_write_space" }`, Everyone, ten readers. raw: the object as Mem
 * gave it (for the Log). target: undefined when it is missing, names no usable Space, or asks for an
 * explicit choice: never guessed.
 */
export function writeTargetFrom(out: string): { target?: { id: string; reason: string }; raw: string } {
  let j: any;
  try {
    j = JSON.parse(out);
  } catch {
    return { raw: "(not json)" };
  }
  const wt = j?.active_space?.write_target;
  const raw = wt === undefined ? "(none)" : clip(JSON.stringify(wt), 300);
  if (!wt || typeof wt !== "object" || typeof wt.space_id !== "string" || !SPACE_ID.test(wt.space_id)) return { raw };
  const reason = typeof wt.reason === "string" ? wt.reason : "";
  if (/explicit|choose|choice|select|ambiguous/i.test(reason) || wt.requires_choice === true) return { raw };
  return { target: { id: wt.space_id, reason }, raw };
}

/** One Space as Mem's passive `bridge setup` lists it. */
export interface SpaceSeen {
  id: string;
  label: string;
  kind: string;
  readers?: number;
  /** D755: Mem marks it the Space a write naming no Space lands in. */
  writeDefault?: true;
  /** D595: Mem marks it the one to offer for private use (nmem 0.10.124, #11283). */
  recommended?: true;
}

/**
 * D572: the Spaces Mem's passive `bridge setup` lists (VERIFIED, 0.10.123 on this Mac and on hel:
 * `{ state, note, candidates: [{ id, label, kind, readers, write_default }] }`); it creates and
 * selects nothing. "off": no Spaces listed (a Mem with Spaces off). D755: the two marks Mem
 * may put on its own default (`write_default`, `recommended`) are kept, in that order.
 */
export function spacesFrom(out: string): SpaceSeen[] | "off" {
  let j: any;
  try {
    j = JSON.parse(out);
  } catch {
    return "off";
  }
  const cands: any[] = (Array.isArray(j?.candidates) ? j.candidates : []).filter((c: any) => c && typeof c.id === "string" && SPACE_ID.test(c.id));
  if (!cands.length) return "off";
  return cands.map((c) => ({
    id: c.id,
    label: typeof c.label === "string" && c.label.trim() ? clip(c.label, 60) : c.id,
    kind: typeof c.kind === "string" ? c.kind : "",
    ...(Number.isInteger(c.readers) && c.readers > 0 ? { readers: c.readers } : {}),
    ...(c.write_default === true ? { writeDefault: true as const } : {}),
    ...(c.recommended === true ? { recommended: true as const } : {}),
  }));
}

/** D705 (issue 284): one personal place passive setup lists, with whatever else Mem said of it. */
export type PersonalPlace = {
  id: string;
  label: string;
  writeDefault?: true;
  recommended?: true;
  kind?: string;
  /** Who may read it (Mem's own `readers`; 1 for a personal place). */
  readers?: number;
  /** Mem's own words about the place, when a candidate carries them. */
  description?: string;
  /** How many memories it holds, when a candidate carries it. */
  memoryCount?: number;
  /** When it was last written (an ISO time Mem gave), when a candidate carries it. */
  lastWritten?: string;
};

const asText = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const asCount = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
const asWhen = (v: unknown): string | undefined => (typeof v === "string" && v.trim() && !Number.isNaN(Date.parse(v)) ? v.trim() : undefined);
const firstText = (c: any, keys: string[]) => keys.map((k) => asText(c?.[k])).find(Boolean);
const firstCount = (c: any, keys: string[]) => keys.map((k) => asCount(c?.[k])).find((n) => n !== undefined);
const firstWhen = (c: any, keys: string[]) => keys.map((k) => asWhen(c?.[k])).find(Boolean);

/**
 * #277: every personal place passive setup lists (kind "personal", "Only me"), in Mem's order, with
 * the two marks Mem may put on one: `write_default` (a write that names no Space lands there) and
 * `recommended` (nmem 0.10.124+, research/237). D705: also whatever else a candidate carries that
 * can tell one place from another — its description, memory count or last write when a Mem version
 * gives them, and always its readers.
 */
export function personalSpaces(setup: any): PersonalPlace[] {
  return (Array.isArray(setup?.candidates) ? setup.candidates : [])
    .filter((c: any) => c && typeof c.id === "string" && c.id && c.kind === "personal")
    .map((c: any) => {
      const description = firstText(c, ["description", "about", "summary"]);
      const memoryCount = firstCount(c, ["memory_count", "memories", "memoryCount", "memory_total"]);
      const lastWritten = firstWhen(c, ["updated_at", "last_written_at", "last_updated_at", "created_at"]);
      const readers = asCount(c.readers);
      return {
        id: c.id,
        label: typeof c.label === "string" && c.label.trim() ? c.label.trim() : "Only me",
        ...(c.write_default === true ? { writeDefault: true as const } : {}),
        ...(c.recommended === true ? { recommended: true as const } : {}),
        ...(typeof c.kind === "string" ? { kind: c.kind } : {}),
        ...(readers !== undefined ? { readers } : {}),
        ...(description ? { description } : {}),
        ...(memoryCount !== undefined ? { memoryCount } : {}),
        ...(lastWritten ? { lastWritten } : {}),
      };
    });
}

/** D705: the short form of a place's id, for identical names with no other fact. */
export function shortSpaceId(id: string): string {
  const s = id.startsWith("personal-") ? id.slice("personal-".length) : id;
  const seg = s.split("-")[0] || s;
  return seg.length > 10 ? seg.slice(0, 10) : seg;
}

/** The one real fact under a place's name: its description, count, last write, readers, else its short id. */
function factOf(c: PersonalPlace): NonNullable<BridgeCandidate["fact"]> {
  if (c.description) return { kind: "description", text: c.description };
  if (c.memoryCount !== undefined) return { kind: "memories", n: c.memoryCount };
  if (c.lastWritten) return { kind: "lastWritten", at: c.lastWritten };
  if (c.readers !== undefined && (c.readers !== 1 || c.kind !== "personal")) return { kind: "readers", n: c.readers };
  return { kind: "readers", n: 1 };
}

const factKey = (f: BridgeCandidate["fact"]): string =>
  !f ? "" : f.kind === "description" ? `d:${f.text}` : f.kind === "memories" ? `m:${f.n}` : f.kind === "lastWritten" ? `w:${f.at}` : f.kind === "readers" ? `r:${f.n}` : `i:${f.text}`;

/**
 * D705: the places as the pick lists them — each with the one real fact that tells it apart. Two
 * places with the same name and the same fact fall back to their short ids, which are unique; a fact
 * is never an invented number or a made-up suffix. The name is always Mem's own label: an id is
 * only ever the second line, never the name.
 */
export function pickCandidates(list: readonly PersonalPlace[]): BridgeCandidate[] {
  const out: BridgeCandidate[] = list.map((c) => ({ id: c.id, label: c.label, fact: factOf(c) }));
  const groups = new Map<string, number[]>();
  out.forEach((c, i) => groups.set(c.label, [...(groups.get(c.label) ?? []), i]));
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    // Only the lines that would repeat fall back to their ids; a description or a count that
    // already tells two same-named places apart stays.
    const seen = new Map<string, number>();
    for (const i of idx) seen.set(factKey(out[i]!.fact), (seen.get(factKey(out[i]!.fact)) ?? 0) + 1);
    const collide = idx.filter((i) => (seen.get(factKey(out[i]!.fact)) ?? 0) > 1);
    if (!collide.length) continue;
    for (const i of collide) out[i] = { ...out[i]!, fact: { kind: "id", text: shortSpaceId(out[i]!.id) } };
    // A short id that still collides (an id cut to the same prefix) lengthens to the whole id.
    const texts = collide.map((i) => (out[i]!.fact as { text: string }).text);
    if (new Set(texts).size < texts.length) for (const i of collide) out[i] = { ...out[i]!, fact: { kind: "id", text: out[i]!.id } };
  }
  return out;
}

/** The personal candidates out of a Spaces read, in Mem's order. */
const personalOf = (spaces: SpaceSeen[]): SpaceSeen[] => spaces.filter((c) => c.kind === "personal");

/**
 * D755: one resolver for the person's own place. The order is the person's own pick (the
 * caller applies it), then Mem's personal write target, then its `write_default` mark, then
 * `recommended`, then the one personal candidate. `singleOnly`: several unmarked candidates have no
 * answer (Bridge asks); without it, files take the first, as D575 read the setup.
 */
export function personalPlaceFrom(
  target: { id: string; reason: string } | undefined,
  spaces: SpaceSeen[] | "off" | undefined,
  opts: { singleOnly?: boolean } = {},
): { personal: string; why?: PlaceWhy } | "none" | "off" {
  const list = spaces === "off" || !spaces ? [] : spaces;
  const personal = personalOf(list);
  if (target?.reason === "personal_zone") return { personal: target.id, why: "mem_target" };
  const seen = target ? personal.find((c) => c.id === target.id) : undefined;
  if (seen) return { personal: seen.id, why: "mem_target" };
  const wd = personal.filter((c) => c.writeDefault);
  if (wd.length === 1) return { personal: wd[0]!.id, why: "mem_default" };
  const rec = personal.filter((c) => c.recommended);
  if (rec.length === 1) return { personal: rec[0]!.id, why: "recommended" };
  if (personal.length === 1) return { personal: personal[0]!.id };
  if (personal.length > 1 && !opts.singleOnly) return { personal: personal[0]!.id };
  return spaces === "off" ? "off" : "none";
}

/**
 * D575: where a save goes, from Mem's facts (the persona's bound Space is taken before this).
 *   personal  the person's own place from `personalPlaceFrom` (write target, write_default,
 *             recommended, then the personal candidate);
 *   shared    the write target is a Space others read: nothing goes there until the person chooses
 *             once (their personal place is the default);
 *   none      Mem names nothing usable (or asks for an explicit choice): no Space named, Mem's own
 *             refusal is said (no_space); off: no Spaces at all, no Space named.
 */
export function placeFrom(
  target: { id: string; reason: string } | undefined,
  spaces: SpaceSeen[] | "off" | undefined,
): { personal: string } | { shared: SpaceSeen; personal?: string } | "none" | "off" {
  const answer = personalPlaceFrom(target, spaces);
  if (target) {
    if (answer !== "none" && answer !== "off" && answer.personal === target.id) return { personal: target.id };
    const list = spaces === "off" || !spaces ? [] : spaces;
    const seen = list.find((c) => c.id === target.id);
    const shared = seen ? { id: seen.id, label: seen.label, kind: seen.kind, ...(seen.readers !== undefined ? { readers: seen.readers } : {}) } : { id: target.id, label: target.id, kind: "" };
    return { shared, ...(answer !== "none" && answer !== "off" ? { personal: answer.personal } : {}) };
  }
  if (answer === "none" || answer === "off") return answer;
  return { personal: answer.personal };
}

/**
 * D755 (D705 (4)): the Bridge anchor from Mem's own answer. The person's remembered pick wins
 * (Bridge only; it is their explicit choice). Then `personalPlaceFrom`'s order. Several places with
 * no answer are the person's pick (`choices`, when Mem says the choice is theirs); with an answer,
 * `choices` rides along so the setup can offer 换个地方. Every label is Mem's own name.
 */
export function bridgePlaceFrom(
  setup: any,
  target: { id: string; reason: string } | undefined,
  picked?: string,
  opts: { local?: boolean } = {},
): { place?: { id: string; label: string }; why?: PlaceWhy; choices?: BridgeCandidate[] } {
  const personal = personalSpaces(setup);
  const at = (id: string) => personal.find((p) => p.id === id);
  // D269: Mem on this computer (the app, a Vault) holds one place of a kind of its own; that one
  // is the persona's place there, as personalSpace's local branch read it.
  if (opts.local) {
    const lone = (Array.isArray(setup?.candidates) ? setup.candidates : []).filter((c: any) => c && typeof c.id === "string" && c.id);
    if (lone.length === 1) {
      const c = lone[0]!;
      return { place: { id: c.id, label: typeof c.label === "string" && c.label.trim() ? c.label.trim() : "Only me" } };
    }
  }
  const keep = picked ? at(picked) : undefined;
  if (keep) return { place: { id: keep.id, label: keep.label }, why: "picked", ...(personal.length > 1 ? { choices: pickCandidates(personal) } : {}) };
  const seen: SpaceSeen[] = personal.map((p) => ({
    id: p.id,
    label: p.label,
    kind: "personal",
    ...(p.writeDefault ? { writeDefault: true as const } : {}),
    ...(p.recommended ? { recommended: true as const } : {}),
  }));
  const answer = personalPlaceFrom(target, seen, { singleOnly: true });
  const place = answer !== "none" && answer !== "off" ? at(answer.personal) : undefined;
  if (place) return { place: { id: place.id, label: place.label }, why: answer !== "none" && answer !== "off" ? answer.why : undefined, ...(personal.length > 1 ? { choices: pickCandidates(personal) } : {}) };
  if (personal.length > 1 && setup?.state === "selection_needed") return { choices: pickCandidates(personal) };
  return {};
}
