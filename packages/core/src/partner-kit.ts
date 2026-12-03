// Official Two-Layer Partner Creation Framework (#374):
//
// Layer 1 (author-locked): L0 safety/voice spine, clay material & 6-pose grammar, optical bounds,
// and automatic `pebble` fallback for unknown figures.
// Layer 2 (user & Agent creative): a bounded partner file (`profile`: style, instructions,
// bilingual starters) and local custom clay figure packs under `<dataDir>/figures/<slug>/`.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type { Brain } from "@ducter/protocol";
import {
  CUSTOM_FIGURE_RE,
  DEFAULT_PARTNER,
  PARTNER_ABOUT_MAX,
  PARTNER_FIGURES,
  PARTNER_INSTRUCTIONS_MAX,
  PARTNER_LOOKS,
  PARTNER_NAME_MAX,
  PARTNER_POSES,
  PARTNER_STARTERS_MAX,
  PARTNER_STARTER_TEXT_MAX,
  PARTNER_STYLE_MAX,
  cleanAbout,
  cleanPartnerProfile,
  isCustomFigureSlug,
  isFigure,
  isLook,
  type CustomFigureInfo,
  type FigureFit,
  type PartnerFigureId,
  type PartnerInfo,
  type PartnerLook,
  type PartnerPose,
  type PartnerProfile,
  type PartnerTint,
} from "@ducter/protocol/src/partners.ts";
import { cleanBrain, type PartnerError, type Partners } from "./partners.ts";
import { isApng, measurePngAlpha, webpHasAnimation, type AlphaBox } from "./figure-image.ts";

export const PARTNER_KIT_VERSION = 1;
export const FIGURES_DIR = "figures";
export const FIGURE_FILE = "figure.json";
/** Per-frame byte ceiling for custom figure assets (keeps serving fast and local storage bounded). */
export const CUSTOM_FIGURE_MAX_BYTES = 512 * 1024;
/** Allowed pixel dimensions per axis for custom clay figure frames. */
export const CUSTOM_FIGURE_MIN_PX = 64;
export const CUSTOM_FIGURE_MAX_PX = 2048;
export const OPTICAL_MIN = 0.85;
export const OPTICAL_MAX = 1.12;
/**
 * The pebble's idle, measured: its height over its larger side (apps/web/static/art/idle.webp is
 * 360 × 324 drawn edge to edge). tools/art/figures.py fits every built-in figure to this height,
 * within OPTICAL_MIN..OPTICAL_MAX; a measured custom figure gets the same rule.
 */
export const PEBBLE_IDLE_HEIGHT = 0.9;
/** A figure whose larger side is under this share of its square frame is lost in it (D791 (c)). */
export const FIGURE_MIN_FILL = 0.5;

/**
 * Author-locked clay style & 6-pose contract distilled from design/art/assets/prompts/_style.md,
 * D565, and research/230 so user/Agent-generated figures match Ducter's native clay cast.
 */
export const CLAY_STYLE_SPEC = {
  version: PARTNER_KIT_VERSION,
  material:
    "Puffy matte clay 3D (soft, inflated, rounded volumes, matte velvety surface), one soft key light from top-left, gentle ambient occlusion, soft contact shadow directly under the character. Restrained, warm product-render quality.",
  composition:
    "ONE character only, standing on the bottom of a square frame and filling most of it, exported as a clean transparent-background cutout with a real alpha channel (generate on flat #FFF4E6 if your tool lacks alpha, then cut out cleanly). Every pose on the same square canvas size. No floor plane, no extra props except the canonical pose prop, no text, no logos.",
  forbidden: ["glow", "neon", "bloom", "lens flare", "sparkles", "gradients", "gloss", "embedded text or letters", "photorealistic skin/fur", "animation (animated PNG or WebP)"],
  baseClayColor:
    "Warm orange pebble clay (#FF7A2E): the partner's colour (one of the six looks) then tints it as it tints every built-in figure. Or paint the figure in its own colours and set `\"tint\": \"none\"` in figure.json: it then keeps them, and no look tints it.",
  dimensionsPx: { min: CUSTOM_FIGURE_MIN_PX, max: CUSTOM_FIGURE_MAX_PX },
  squareFrames: true,
  requiresAlpha: true,
  opticalRange: { min: OPTICAL_MIN, max: OPTICAL_MAX, default: 1.0 },
  looks: [...PARTNER_LOOKS],
  builtInFigures: [...PARTNER_FIGURES],
  poses: {
    idle: "Standing calmly facing forward, holding a small sky-blue notebook with a brown strap at its side, friendly tiny smile.",
    working: "Leaning slightly forward glancing aside at its open sky-blue notebook with focus.",
    waiting: "Sitting calmly on a small bench shading its eyes while looking ahead.",
    needsyou: "Raising small level arched brows (never angry/slanted) and holding up a small signal flag.",
    done: "Happy closed ^ ^ eyes hugging its sky-blue notebook.",
    napping: "Resting with closed-arc eyes under a soft knitted wrap.",
  } as Record<PartnerPose, string>,
  optionalFrames: {
    idle_closed: "Idle pose with eyes gently closed for blinking animation (optional; idle is reused if omitted).",
  },
  minimalPackRule:
    "Only figure.json and idle.png (or idle.webp) are required. Where a pose is missing, the idle figure stands in and the state is drawn as a small mark beside it, so the state still shows.",
  measured:
    "PNG frames are measured: the home finds the figure's real outline in the alpha, scales it to stand as tall as the pebble and stands it on its feet, so `optical` is ignored for PNG. WebP frames are checked to their header only and use `optical` from figure.json.",
} as const;

export const PARTNER_BLUEPRINT_BOUNDS = {
  nameMax: PARTNER_NAME_MAX,
  aboutMax: PARTNER_ABOUT_MAX,
  styleMax: PARTNER_STYLE_MAX,
  instructionsMax: PARTNER_INSTRUCTIONS_MAX,
  startersMax: PARTNER_STARTERS_MAX,
  starterTextMax: PARTNER_STARTER_TEXT_MAX,
  figureSlugPattern: CUSTOM_FIGURE_RE.source,
  figureMaxBytes: CUSTOM_FIGURE_MAX_BYTES,
  figureMinPx: CUSTOM_FIGURE_MIN_PX,
  figureMaxPx: CUSTOM_FIGURE_MAX_PX,
} as const;

export interface PartnerBlueprint {
  name: string;
  about?: string;
  look?: PartnerLook;
  figure?: PartnerFigureId;
  profile?: PartnerProfile;
  brain?: Brain;
}

export type BlueprintValidation =
  | { ok: true; blueprint: PartnerBlueprint; warnings: string[] }
  | { ok: false; issues: string[] };

/** Validates an Agent- or user-authored partner file against Ducter's Layer 1 bounds. */
export function validatePartnerBlueprint(
  raw: unknown,
  opts: { knownCustomFigures?: ReadonlySet<string> } = {},
): BlueprintValidation {
  const issues: string[] = [];
  const warnings: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, issues: ["The partner file must be a JSON object."] };
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  if (!name) issues.push("`name` is required and cannot be empty.");
  else if ([...name].length > PARTNER_NAME_MAX) issues.push(`\`name\` exceeds ${PARTNER_NAME_MAX} characters.`);

  let about: string | undefined;
  if (obj.about !== undefined) {
    if (typeof obj.about !== "string") issues.push("`about` must be a string.");
    else {
      if ([...obj.about.trim()].length > PARTNER_ABOUT_MAX) warnings.push(`\`about\` was clipped to ${PARTNER_ABOUT_MAX} characters.`);
      const cleaned = cleanAbout(obj.about);
      if (cleaned) about = cleaned;
    }
  }

  let look: PartnerLook | undefined;
  if (obj.look !== undefined) {
    if (!isLook(obj.look)) issues.push(`\`look\` must be one of: ${PARTNER_LOOKS.join(", ")}.`);
    else look = obj.look;
  }

  let figure: PartnerFigureId | undefined;
  if (obj.figure !== undefined) {
    if (typeof obj.figure !== "string" || !obj.figure.trim()) {
      issues.push("`figure` must be a non-empty built-in figure or custom figure slug.");
    } else if (isFigure(obj.figure)) {
      figure = obj.figure;
    } else if (isCustomFigureSlug(obj.figure)) {
      if (opts.knownCustomFigures && !opts.knownCustomFigures.has(obj.figure)) {
        issues.push(`Custom figure "${obj.figure}" is not installed in this home's figures folder yet.`);
      } else {
        figure = obj.figure;
      }
    } else {
      issues.push(`\`figure\` "${obj.figure}" must be a built-in (${PARTNER_FIGURES.join(", ")}) or match ${CUSTOM_FIGURE_RE.source}.`);
    }
  }

  let profile: PartnerProfile | undefined;
  if (obj.profile !== undefined) {
    if (!obj.profile || typeof obj.profile !== "object" || Array.isArray(obj.profile)) {
      issues.push("`profile` must be an object with optional `style`, `instructions`, and `starters`.");
    } else {
      const p = obj.profile as Record<string, unknown>;
      if (p.style !== undefined && typeof p.style !== "string") issues.push("`profile.style` must be a string.");
      else if (typeof p.style === "string" && [...p.style.trim()].length > PARTNER_STYLE_MAX) {
        warnings.push(`\`profile.style\` was clipped to ${PARTNER_STYLE_MAX} characters.`);
      }
      if (p.instructions !== undefined && typeof p.instructions !== "string") issues.push("`profile.instructions` must be a string.");
      else if (typeof p.instructions === "string" && [...p.instructions.trim()].length > PARTNER_INSTRUCTIONS_MAX) {
        warnings.push(`\`profile.instructions\` was clipped to ${PARTNER_INSTRUCTIONS_MAX} characters.`);
      }
      if (p.starters !== undefined) {
        if (!Array.isArray(p.starters)) issues.push("`profile.starters` must be an array of { zh, en } items.");
        else {
          if (p.starters.length > PARTNER_STARTERS_MAX) warnings.push(`\`profile.starters\` was capped at ${PARTNER_STARTERS_MAX} items.`);
          for (let i = 0; i < Math.min(p.starters.length, PARTNER_STARTERS_MAX); i++) {
            const item = p.starters[i] as Record<string, unknown> | null;
            if (!item || typeof item !== "object" || typeof item.zh !== "string" || !item.zh.trim() || typeof item.en !== "string" || !item.en.trim()) {
              issues.push(`\`profile.starters[${i}]\` must include non-empty \`zh\` and \`en\` strings.`);
            }
          }
        }
      }
      // D791 (e): a partner's colour is one of the six looks; there is no free hue.
      if (p.tint !== undefined) issues.push(`\`profile.tint\` isn't supported: a partner's colour is one of the six looks (\`look\`: ${PARTNER_LOOKS.join(", ")}).`);
      profile = cleanPartnerProfile(obj.profile);
    }
  }

  let brain: Brain | undefined;
  if (obj.brain !== undefined) {
    const cleaned = cleanBrain(obj.brain);
    if (!cleaned) issues.push("`brain` must specify a supported partner harness (and optional model/effort).");
    else brain = cleaned;
  }

  if (issues.length) return { ok: false, issues };
  return {
    ok: true,
    blueprint: {
      name,
      ...(about ? { about } : {}),
      ...(look ? { look } : {}),
      ...(figure ? { figure } : {}),
      ...(profile ? { profile } : {}),
      ...(brain ? { brain } : {}),
    },
    warnings,
  };
}

export type BlueprintImport =
  | { ok: true; action: "created" | "updated" | "unchanged"; partner: PartnerInfo }
  | { ok: false; error: PartnerError | "default_profile"; partner?: PartnerInfo };

/**
 * #374: a checked partner file into this home: `ducter partner import` (and `create`), and the
 * person's 加进来 / Add it on a drawn partner's card (D-PENDING), through this one function. import
 * updates the partner with its name (safe to re-run: the same file again changes nothing); create
 * only adds. D791 (f): the first partner's character is Settings' and its Mem identity's, never a file's.
 */
export function importBlueprint(partners: Pick<Partners, "byName" | "set" | "add">, bp: PartnerBlueprint, mode: "import" | "create"): BlueprintImport {
  const existing = mode === "import" ? partners.byName(bp.name) : undefined;
  if (existing?.id === DEFAULT_PARTNER && bp.profile) return { ok: false, error: "default_profile", partner: existing };
  if (existing) {
    const patch: Parameters<Partners["set"]>[1] = {
      ...(bp.about !== undefined ? { about: bp.about } : {}),
      ...(bp.look !== undefined ? { look: bp.look } : {}),
      ...(bp.figure !== undefined ? { figure: bp.figure } : {}),
      ...(bp.profile !== undefined ? { profile: bp.profile } : {}),
      ...(existing.id !== DEFAULT_PARTNER && bp.brain !== undefined ? { brain: bp.brain } : {}),
    };
    if (!Object.keys(patch).length) return { ok: true, action: "unchanged", partner: existing };
    const updated = partners.set(existing.id, patch);
    return updated.ok ? { ok: true, action: "updated", partner: updated.partner } : { ok: false, error: updated.error };
  }
  const added = partners.add({
    name: bp.name,
    ...(bp.about ? { about: bp.about } : {}),
    ...(bp.look ? { look: bp.look } : {}),
    ...(bp.figure ? { figure: bp.figure } : {}),
    ...(bp.profile ? { profile: bp.profile } : {}),
    ...(bp.brain ? { brain: bp.brain } : {}),
  });
  return added.ok ? { ok: true, action: "created", partner: added.partner } : { ok: false, error: added.error };
}

/** Structured kit object returned by `ducter partner kit --json`; `figuresDir` is this home's real folder. */
export function partnerKitSpec(figuresDir = `<data dir>/${FIGURES_DIR}`) {
  return {
    version: PARTNER_KIT_VERSION,
    figuresDir,
    bounds: PARTNER_BLUEPRINT_BOUNDS,
    clayStyle: CLAY_STYLE_SPEC,
    safetyInvariants: [
      "L0 safety & behavioral rules (Go before send/pay/call, never fabricate results, D24 per-partner isolation) are locked by Ducter Core and cannot be overridden.",
      "Custom profile fields (`style`, `instructions`) are injected strictly as bounded L1 data below L0, each line quoted.",
      "A profile is for a partner you add. The first partner's character comes from Settings and your memory, so a partner file can set its look, figure and `about`, never a profile.",
      "Unknown or unavailable custom figures always fall back cleanly to built-in `pebble`.",
    ],
    blueprintExample: {
      name: "Studio",
      about: "Content positioning, drafting, publishing rhythm, and post-publish review",
      look: "plum",
      figure: "cube",
      profile: {
        style: "Crisp, editorial, direct; leads with a concrete angle before options.",
        instructions: "Keep drafts concise and structured. Separate topic ideation from final publishing checks, and flag assumptions before writing.",
        starters: [
          { zh: "帮我理一下这周的选题排期", en: "Help me plan this week's content topics" },
          { zh: "把这篇草稿改得更精炼", en: "Tighten this draft for readability" },
        ],
      },
    },
    figureManifestExample: {
      name: "Owl",
      air: "Quiet and observant",
      tint: "none",
    },
  };
}

/** Agent-ready Markdown guide & prompt template returned by `ducter partner kit`. */
export function renderPartnerKitPrompt(figuresDir = `<data dir>/${FIGURES_DIR}`): string {
  const spec = partnerKitSpec(figuresDir);
  const poseLines = PARTNER_POSES.map((p) => `- \`${p}\`: ${CLAY_STYLE_SPEC.poses[p]}`).join("\n");
  return [
    "# Ducter Partner Kit (v1)",
    "",
    "Use this guide to make a custom Ducter partner (a partner file, plus an optional custom clay figure)",
    "that matches Ducter's visual craft, state legibility, and safety invariants.",
    "",
    "## 1. Author-Locked Invariants (Do Not Override)",
    ...spec.safetyInvariants.map((line) => `- ${line}`),
    "",
    "## 2. Partner File (`partner.json`)",
    `- \`name\` (required, <= ${PARTNER_NAME_MAX} chars, unique in this home)`,
    `- \`about\` (optional, <= ${PARTNER_ABOUT_MAX} chars): what it looks after, one line, shown in Settings and used to route the person's words`,
    `- \`look\` (optional): its colour, one of \`${PARTNER_LOOKS.join("`, `")}\``,
    `- \`figure\` (optional): built-in (\`${PARTNER_FIGURES.join("`, `")}\`) or installed custom slug (\`${CUSTOM_FIGURE_RE.source}\`)`,
    `- \`profile.style\` (optional, <= ${PARTNER_STYLE_MAX} chars): how it talks`,
    `- \`profile.instructions\` (optional, <= ${PARTNER_INSTRUCTIONS_MAX} chars): how it works, its domain checklist (data below L0)`,
    `- \`profile.starters\` (optional, <= ${PARTNER_STARTERS_MAX} items): bilingual \`{ "zh": "...", "en": "..." }\` lines its empty conversation offers (<= ${PARTNER_STARTER_TEXT_MAX} chars each)`,
    "",
    "Example partner file:",
    "```json",
    JSON.stringify(spec.blueprintExample, null, 2),
    "```",
    "",
    `## 3. Custom Clay Figure Pack (installed into \`${figuresDir}/<slug>/\`)`,
    `- **Material & lighting:** ${CLAY_STYLE_SPEC.material}`,
    `- **Composition:** ${CLAY_STYLE_SPEC.composition}`,
    `- **Colour:** ${CLAY_STYLE_SPEC.baseClayColor}`,
    `- **Forbidden:** ${CLAY_STYLE_SPEC.forbidden.join(", ")}`,
    `- **Frames:** square, ${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px a side, a real alpha channel with the background cut out (RGBA PNG, or transparent WebP), one still image each, <= ${Math.round(CUSTOM_FIGURE_MAX_BYTES / 1024)} KB per frame. The figure's larger side fills at least ${Math.round(FIGURE_MIN_FILL * 100)}% of the frame.`,
    `- **Size beside the others:** ${CLAY_STYLE_SPEC.measured} \`optical\` is clamped to \`${OPTICAL_MIN}..${OPTICAL_MAX}\` (default \`1.0\`).`,
    `- **Files:** \`figure.json\` + \`idle.png\` (or \`idle.webp\`) required. ${CLAY_STYLE_SPEC.minimalPackRule}`,
    "",
    "Example figure.json:",
    "```json",
    JSON.stringify(spec.figureManifestExample, null, 2),
    "```",
    "",
    "Canonical 6 poses:",
    poseLines,
    `- \`idle_closed\` (optional): ${CLAY_STYLE_SPEC.optionalFrames.idle_closed}`,
    "",
    "## 4. Check & Install (safe to re-run)",
    "```sh",
    "ducter partner figures check ./my-figure",
    "ducter partner figures add ./my-figure my-slug",
    "ducter partner check ./partner.json",
    "ducter partner import ./partner.json",
    "```",
    "",
  ].join("\n");
}

export type ImageInspectResult =
  | { ok: true; format: "webp" | "png"; width: number; height: number; /** PNG only: the figure's measured box. */ box?: AlphaBox }
  | { ok: false; reason: string };

const outOfBounds = (w: number, h: number) => w < CUSTOM_FIGURE_MIN_PX || h < CUSTOM_FIGURE_MIN_PX || w > CUSTOM_FIGURE_MAX_PX || h > CUSTOM_FIGURE_MAX_PX;
const boundsReason = (w: number, h: number) => `dimensions ${w}x${h} out of bounds (must be ${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px)`;
const squareReason = (w: number, h: number) => `frame is ${w}x${h}; it must be square (every pose on the same square canvas)`;

/**
 * Inspects a candidate PNG/WebP frame: file cap, magic bytes, square bounds, still (not animated),
 * and real transparency. A PNG is decoded and its alpha measured (figure-image.ts): no transparent
 * pixel, a background that isn't cut out (all four corners solid), an empty frame and a figure lost
 * in its frame are each refused. A WebP is read to its header only.
 */
export function inspectFigureImage(path: string): ImageInspectResult {
  let buf: Buffer;
  try {
    const st = lstatSync(path);
    if (st.isSymbolicLink() || !st.isFile()) return { ok: false, reason: "must be a regular file (no symlinks)" };
    if (st.size === 0) return { ok: false, reason: "image file is empty" };
    if (st.size > CUSTOM_FIGURE_MAX_BYTES) {
      return { ok: false, reason: `exceeds ${Math.round(CUSTOM_FIGURE_MAX_BYTES / 1024)} KB size cap (${Math.ceil(st.size / 1024)} KB)` };
    }
    buf = readFileSync(path);
  } catch {
    return { ok: false, reason: "cannot read image file" };
  }

  if (buf.length >= 29 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a && buf.toString("ascii", 12, 16) === "IHDR") {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (outOfBounds(width, height)) return { ok: false, reason: boundsReason(width, height) };
    if (width !== height) return { ok: false, reason: squareReason(width, height) };
    if (isApng(buf)) return { ok: false, reason: "animated PNG (APNG); each pose is one still frame" };
    const m = measurePngAlpha(buf);
    if (!m.ok) return { ok: false, reason: m.reason };
    if (m.minAlpha === 255) return { ok: false, reason: "PNG has no transparent pixels (must be a transparent cutout)" };
    const { box } = m;
    if (box.x1 <= box.x0 || box.y1 <= box.y0) return { ok: false, reason: "frame is empty (nothing is drawn)" };
    if (m.cornersSolid) return { ok: false, reason: "the background isn't cut out (all four corners are solid)" };
    const fill = Math.max(box.x1 - box.x0, box.y1 - box.y0) / width;
    if (fill < FIGURE_MIN_FILL) {
      return { ok: false, reason: `the figure fills only ${Math.round(fill * 100)}% of its frame; crop closer so it fills at least ${Math.round(FIGURE_MIN_FILL * 100)}%` };
    }
    return { ok: true, format: "png", width, height, box };
  }

  // WebP: RIFF....WEBP followed by VP8X (extended), VP8L (lossless), or VP8 (basic lossy without alpha)
  if (buf.length >= 20 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      if (buf.length < 30) return { ok: false, reason: "truncated WebP VP8X header" };
      const flags = buf[20]!;
      const width = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
      const height = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
      if (outOfBounds(width, height)) return { ok: false, reason: boundsReason(width, height) };
      if (width !== height) return { ok: false, reason: squareReason(width, height) };
      if ((flags & 0x02) !== 0 || webpHasAnimation(buf)) return { ok: false, reason: "animated WebP; each pose is one still frame" };
      if ((flags & 0x10) === 0) return { ok: false, reason: "WebP VP8X has no alpha channel (must be a transparent cutout)" };
      return { ok: true, format: "webp", width, height };
    }
    if (chunk === "VP8L") {
      if (buf.length < 25 || buf[20] !== 0x2f) return { ok: false, reason: "truncated or invalid WebP VP8L header" };
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      const hasAlpha = ((bits >> 28) & 1) === 1;
      if (outOfBounds(width, height)) return { ok: false, reason: boundsReason(width, height) };
      if (width !== height) return { ok: false, reason: squareReason(width, height) };
      if (!hasAlpha) return { ok: false, reason: "WebP VP8L has no alpha channel (must be a transparent cutout)" };
      return { ok: true, format: "webp", width, height };
    }
    if (chunk === "VP8 ") {
      return { ok: false, reason: "lossy WebP (VP8) without VP8X alpha chunk has no transparency" };
    }
    return { ok: false, reason: `unsupported WebP chunk "${chunk}"` };
  }

  return { ok: false, reason: "unsupported image format (must be transparent PNG or WebP)" };
}

/**
 * D791 (c): a measured frame's fit. `form` is the figure's optical size from its idle (the
 * pebble's height rule, clamped as the built-ins are); the frame is then scaled as if cropped to the
 * figure (its larger side filling the square, as a built-in's tight crop does) and stood on its feet.
 */
export function fitOf(box: AlphaBox, side: number, form: number): FigureFit {
  const larger = Math.max(box.x1 - box.x0, box.y1 - box.y0);
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { s: r((side / larger) * form), x: r((box.x0 + box.x1) / 2 / side), y: r(box.y1 / side) };
}

/** The figure's optical size from its idle's box: as tall as the pebble, within OPTICAL_MIN..OPTICAL_MAX. */
export function formOf(box: AlphaBox): number {
  const h = (box.y1 - box.y0) / Math.max(box.x1 - box.x0, box.y1 - box.y0);
  return Math.round(Math.min(OPTICAL_MAX, Math.max(OPTICAL_MIN, PEBBLE_IDLE_HEIGHT / h)) * 1000) / 1000;
}

function isSafeChild(root: string, target: string): boolean {
  const r = resolve(root);
  const t = resolve(target);
  return t === r || t.startsWith(r + sep);
}

export type FigureDirValidation =
  | { ok: true; info: Omit<CustomFigureInfo, "slug">; files: Record<string, string> }
  | { ok: false; issues: string[] };

/** Validates a candidate custom clay figure folder (`figure.json` + `idle.(png|webp)` + optional poses). */
export function validateCustomFigureDir(dir: string): FigureDirValidation {
  const issues: string[] = [];
  const root = resolve(dir);
  if (!existsSync(root)) return { ok: false, issues: ["Figure directory does not exist."] };
  try {
    if (!statSync(root).isDirectory()) return { ok: false, issues: ["Figure path must be a directory."] };
  } catch {
    return { ok: false, issues: ["Cannot read figure directory."] };
  }

  const manifestPath = join(root, FIGURE_FILE);
  if (!existsSync(manifestPath)) {
    issues.push(`Missing ${FIGURE_FILE}.`);
  }
  let name = "";
  let air: string | undefined;
  let optical: number | undefined;
  let tint: PartnerTint | undefined;
  if (existsSync(manifestPath)) {
    try {
      const st = lstatSync(manifestPath);
      if (st.isSymbolicLink() || !st.isFile()) issues.push(`${FIGURE_FILE} must be a regular file.`);
      else {
        const raw = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
        name = typeof raw.name === "string" ? raw.name.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim().slice(0, 24) : "";
        if (!name) issues.push(`${FIGURE_FILE} must include a non-empty \`name\`.`);
        if (typeof raw.air === "string" && raw.air.trim()) {
          air = raw.air.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim().slice(0, 60);
        }
        if (raw.optical !== undefined) {
          if (typeof raw.optical !== "number" || !Number.isFinite(raw.optical)) {
            issues.push(`${FIGURE_FILE} \`optical\` must be a finite number between ${OPTICAL_MIN} and ${OPTICAL_MAX}.`);
          } else if (raw.optical < OPTICAL_MIN || raw.optical > OPTICAL_MAX) {
            issues.push(`${FIGURE_FILE} \`optical\` (${raw.optical}) must be between ${OPTICAL_MIN} and ${OPTICAL_MAX}.`);
          } else {
            optical = Math.round(raw.optical * 1000) / 1000;
          }
        }
        if (raw.tint !== undefined) {
          if (raw.tint === "none") tint = "none";
          else issues.push(`${FIGURE_FILE} \`tint\` must be "none" (keep the figure's own colours), or left out so the partner's look tints it.`);
        }
      }
    } catch (err) {
      issues.push(`Invalid JSON in ${FIGURE_FILE}: ${(err as Error).message}`);
    }
  }

  const webpIdle = join(root, "idle.webp");
  const pngIdle = join(root, "idle.png");
  const hasWebp = existsSync(webpIdle);
  const hasPng = existsSync(pngIdle);
  let format: "webp" | "png" | undefined;
  let idle: ImageInspectResult | undefined;
  if (hasPng) {
    const r = inspectFigureImage(pngIdle);
    if (r.ok && r.format === "png") (format = "png"), (idle = r);
    else if (!hasWebp) issues.push(`Invalid idle.png: ${r.ok ? "not PNG" : r.reason}.`);
  }
  if (!format && hasWebp) {
    const r = inspectFigureImage(webpIdle);
    if (r.ok && r.format === "webp") (format = "webp"), (idle = r);
    else issues.push(`Invalid idle.webp: ${r.ok ? "not WebP" : r.reason}.`);
  }
  if (!format && !hasWebp && !hasPng) {
    issues.push(
      `Missing idle.png or idle.webp (square, ${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px, transparent alpha channel, <= ${Math.round(CUSTOM_FIGURE_MAX_BYTES / 1024)} KB).`,
    );
  }

  const files: Record<string, string> = {};
  const poses: PartnerPose[] = [];
  const boxes: Partial<Record<PartnerPose, AlphaBox>> = {};
  let hasClosed = false;
  if (format && idle?.ok) {
    const ext = format;
    for (const pose of PARTNER_POSES) {
      const p = join(root, `${pose}.${ext}`);
      if (!existsSync(p)) continue;
      const r = pose === "idle" ? idle : inspectFigureImage(p);
      if (!r.ok || r.format !== format) {
        issues.push(`Invalid ${pose}.${ext}: ${r.ok ? `expected ${format.toUpperCase()}` : r.reason}.`);
        continue;
      }
      if (r.width !== idle.width) {
        issues.push(`Invalid ${pose}.${ext}: it is ${r.width} px but idle is ${idle.width} px; every pose shares one canvas size.`);
        continue;
      }
      files[pose] = p;
      poses.push(pose);
      if (r.box) boxes[pose] = r.box;
    }
    const closedPath = join(root, `idle_closed.${ext}`);
    if (existsSync(closedPath)) {
      const r = inspectFigureImage(closedPath);
      if (!r.ok || r.format !== format) {
        issues.push(`Invalid idle_closed.${ext}: ${r.ok ? `expected ${format.toUpperCase()}` : r.reason}.`);
      } else if (r.width !== idle.width) {
        issues.push(`Invalid idle_closed.${ext}: it is ${r.width} px but idle is ${idle.width} px; every pose shares one canvas size.`);
      } else {
        files.idle_closed = closedPath;
        hasClosed = true;
      }
    }
  }

  if (issues.length || !format || !idle?.ok) return { ok: false, issues };
  // D791 (c): a PNG pack's size beside the pebble is measured, never taken from figure.json.
  let fit: Partial<Record<PartnerPose, FigureFit>> | undefined;
  if (format === "png" && boxes.idle) {
    const form = formOf(boxes.idle);
    fit = {};
    for (const pose of poses) if (boxes[pose]) fit[pose] = fitOf(boxes[pose]!, idle.width, form);
  }
  return {
    ok: true,
    info: {
      name,
      ...(air ? { air } : {}),
      ...(format === "webp" && optical !== undefined ? { optical } : {}),
      ...(tint !== undefined ? { tint } : {}),
      poses,
      ...(hasClosed ? { hasClosed: true } : {}),
      format,
      ...(fit ? { fit } : {}),
    },
    files,
  };
}

export interface CustomFigures {
  dir(): string;
  list(): CustomFigureInfo[];
  /** Lists valid packs plus any invalid packs with one plain fallback reason (pebble fallback). */
  diagnose(): { valid: CustomFigureInfo[]; invalid: { slug: string; reason: string }[] };
  get(slug: string): CustomFigureInfo | undefined;
  has(slug: string): boolean;
  /** Installs a validated figure folder into <dataDir>/figures/<slug>/. Safe to re-run (idempotent). */
  install(srcDir: string, slug: string): { ok: true; figure: CustomFigureInfo } | { ok: false; issues: string[] };
  /** Resolves an HTTP request for `/app/art/custom-fig/<slug>/<pose>.<ext>` safely (falls back to idle). */
  resolveAsset(slug: string, pose: string): { path: string; type: string } | undefined;
}

const VALID_ASSET_POSES = new Set<string>([...PARTNER_POSES, "idle_closed"]);

type Loaded = { ok: true; info: CustomFigureInfo; files: Record<string, string> } | { ok: false; reason: string };

export function openCustomFigures(opts: { dataDir: string }): CustomFigures {
  const root = join(opts.dataDir, FIGURES_DIR);
  // D791 (d): a pack is validated (its PNGs decoded) once per change of its files: the key is the
  // folder and every entry's inode, size and mtime, so a request costs one readdir and a few lstats.
  const cache = new Map<string, { key: string; loaded: Loaded }>();

  const keyOf = (dir: string): string | undefined => {
    try {
      const d = lstatSync(dir);
      const parts = [`${d.ino}:${d.mtimeMs}`];
      for (const name of readdirSync(dir).sort()) {
        const st = lstatSync(join(dir, name));
        parts.push(`${name}:${st.ino}:${st.size}:${st.mtimeMs}:${st.isSymbolicLink() ? "l" : ""}`);
      }
      return parts.join("|");
    } catch {
      return undefined;
    }
  };

  const loadOne = (slug: string): Loaded => {
    if (!isCustomFigureSlug(slug)) {
      return { ok: false, reason: `slug must match ${CUSTOM_FIGURE_RE.source} and not collide with built-in figures` };
    }
    const dir = join(root, slug);
    if (!isSafeChild(root, dir) || !existsSync(dir)) return { ok: false, reason: "figure folder missing" };
    try {
      if (lstatSync(dir).isSymbolicLink()) return { ok: false, reason: "figure folder cannot be a symlink" };
    } catch {
      return { ok: false, reason: "cannot read figure folder" };
    }
    const key = keyOf(dir);
    const hit = key !== undefined ? cache.get(slug) : undefined;
    if (hit && hit.key === key) return hit.loaded;
    const v = validateCustomFigureDir(dir);
    const loaded: Loaded = v.ok ? { ok: true, info: { slug, ...v.info }, files: v.files } : { ok: false, reason: v.issues[0] ?? "invalid figure pack" };
    if (key !== undefined) cache.set(slug, { key, loaded });
    return loaded;
  };

  const diagnose = (): { valid: CustomFigureInfo[]; invalid: { slug: string; reason: string }[] } => {
    if (!existsSync(root)) return { valid: [], invalid: [] };
    const valid: CustomFigureInfo[] = [];
    const invalid: { slug: string; reason: string }[] = [];
    for (const ent of readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (ent.name.startsWith(".")) continue;
      if (!ent.isDirectory() && !ent.isSymbolicLink()) continue;
      if (ent.isSymbolicLink()) {
        invalid.push({ slug: ent.name, reason: "figure folder cannot be a symlink" });
        continue;
      }
      const loaded = loadOne(ent.name);
      if (loaded.ok) valid.push(loaded.info);
      else invalid.push({ slug: ent.name, reason: loaded.reason });
    }
    return { valid, invalid };
  };

  const list = (): CustomFigureInfo[] => diagnose().valid;

  return {
    dir: () => root,
    list,
    diagnose,
    get: (slug) => {
      const r = loadOne(slug);
      return r.ok ? r.info : undefined;
    },
    has: (slug) => loadOne(slug).ok,
    install(srcDir, slug) {
      if (!isCustomFigureSlug(slug)) {
        return { ok: false, issues: [`Slug "${slug}" must match ${CUSTOM_FIGURE_RE.source} and not collide with built-in figures (${PARTNER_FIGURES.join(", ")}).`] };
      }
      const checked = validateCustomFigureDir(srcDir);
      if (!checked.ok) return checked;
      const dest = join(root, slug);
      if (!isSafeChild(root, dest)) return { ok: false, issues: ["Invalid figure destination."] };
      mkdirSync(root, { recursive: true, mode: 0o700 });
      // Stage into a hidden sibling folder under figures/ and swap into place so re-adding a pack
      // with fewer poses replaces the old pack atomically instead of leaving stale pose frames behind.
      const nonce = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const stage = join(root, `.tmp-${slug}-${nonce}`);
      const backup = join(root, `.bak-${slug}-${nonce}`);
      let movedOld = false;
      try {
        mkdirSync(stage, { recursive: true, mode: 0o700 });
        copyFileSync(join(resolve(srcDir), FIGURE_FILE), join(stage, FIGURE_FILE));
        for (const [pose, srcPath] of Object.entries(checked.files)) {
          copyFileSync(srcPath, join(stage, `${pose}.${checked.info.format}`));
        }
        if (existsSync(dest)) {
          renameSync(dest, backup);
          movedOld = true;
        }
        renameSync(stage, dest);
        if (movedOld) rmSync(backup, { recursive: true, force: true });
      } catch (err) {
        if (movedOld && !existsSync(dest) && existsSync(backup)) {
          try {
            renameSync(backup, dest);
          } catch {}
        }
        rmSync(stage, { recursive: true, force: true });
        return { ok: false, issues: [`Could not replace figure "${slug}": ${(err as Error).message}`] };
      }
      return { ok: true, figure: { slug, ...checked.info } };
    },
    resolveAsset(slug, pose) {
      if (!isCustomFigureSlug(slug) || !VALID_ASSET_POSES.has(pose)) return undefined;
      const loaded = loadOne(slug);
      if (!loaded.ok) return undefined;
      const chosen = loaded.files[pose] ?? loaded.files.idle;
      if (!chosen || !isSafeChild(root, chosen)) return undefined;
      return { path: chosen, type: loaded.info.format === "webp" ? "image/webp" : "image/png" };
    },
  };
}
