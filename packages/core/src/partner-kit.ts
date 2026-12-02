// Official Two-Layer Partner Creation Framework (#374):
//
// Layer 1 (author-locked): L0 safety/voice spine, clay material & 6-pose grammar, optical bounds,
// and automatic `pebble` fallback for unknown figures.
// Layer 2 (user & Agent creative): bounded persona blueprint (`profile`: style, instructions,
// bilingual starters) and local custom clay figure packs under `<dataDir>/figures/<slug>/`.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type { Brain } from "@ducter/protocol";
import {
  CUSTOM_FIGURE_RE,
  PARTNER_ABOUT_MAX,
  PARTNER_FIGURES,
  PARTNER_INSTRUCTIONS_MAX,
  PARTNER_LOOKS,
  PARTNER_NAME_MAX,
  PARTNER_POSES,
  PARTNER_STARTERS_MAX,
  PARTNER_STARTER_TEXT_MAX,
  PARTNER_STYLE_MAX,
  PARTNER_TINT_BRIGHT_MAX,
  PARTNER_TINT_BRIGHT_MIN,
  PARTNER_TINT_HUE_MAX,
  PARTNER_TINT_HUE_MIN,
  PARTNER_TINT_SAT_MAX,
  PARTNER_TINT_SAT_MIN,
  cleanAbout,
  cleanPartnerProfile,
  cleanPartnerTint,
  isCustomFigureSlug,
  isFigure,
  isLook,
  type CustomFigureInfo,
  type PartnerFigureId,
  type PartnerLook,
  type PartnerPose,
  type PartnerProfile,
  type PartnerTint,
} from "@ducter/protocol/src/partners.ts";
import { cleanBrain } from "./partners.ts";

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
 * Author-locked clay style & 6-pose contract distilled from design/art/assets/prompts/_style.md,
 * D565, and research/230 so user/Agent-generated figures match Ducter's native clay cast.
 */
export const CLAY_STYLE_SPEC = {
  version: PARTNER_KIT_VERSION,
  material:
    "Puffy matte clay 3D (soft, inflated, rounded volumes, matte velvety surface), one soft key light from top-left, gentle ambient occlusion, soft contact shadow directly under the character. Restrained, warm product-render quality.",
  composition:
    "ONE character only, centered, filling about 70% of the frame, exported as a clean transparent-background cutout with a real alpha channel (generate on flat #FFF4E6 if your tool lacks alpha, then cut out cleanly). No floor plane, no extra props except the canonical pose prop, no text, no logos.",
  forbidden: ["glow", "neon", "bloom", "lens flare", "sparkles", "gradients", "gloss", "embedded text or letters", "photorealistic skin/fur"],
  baseClayColor:
    "Warm orange pebble clay (#FF7A2E) when you want Ducter's six built-in LOOK_CLAY filters to recolour it; or paint your own airy low-saturation pastel clay directly and set `\"tint\": \"none\"` in figure.json (or tune `{ hue, sat, bright }` in figure.json / profile.tint).",
  dimensionsPx: { min: CUSTOM_FIGURE_MIN_PX, max: CUSTOM_FIGURE_MAX_PX },
  requiresAlpha: true,
  opticalRange: { min: OPTICAL_MIN, max: OPTICAL_MAX, default: 1.0 },
  tintRange: {
    hue: { min: PARTNER_TINT_HUE_MIN, max: PARTNER_TINT_HUE_MAX },
    sat: { min: PARTNER_TINT_SAT_MIN, max: PARTNER_TINT_SAT_MAX },
    bright: { min: PARTNER_TINT_BRIGHT_MIN, max: PARTNER_TINT_BRIGHT_MAX },
  },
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
    "Only figure.json and idle.webp (or idle.png) are required; omitted poses fall back to idle while existing state indicators (such as the needs-you count pebble and status markers) stay visible.",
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

/** Validates an Agent- or user-authored partner blueprint JSON against Ducter's Layer 1 bounds. */
export function validatePartnerBlueprint(
  raw: unknown,
  opts: { knownCustomFigures?: ReadonlySet<string> } = {},
): BlueprintValidation {
  const issues: string[] = [];
  const warnings: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, issues: ["Blueprint must be a JSON object."] };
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
        issues.push(`Custom figure "${obj.figure}" is not installed in this home's figures/ folder yet.`);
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
      if (p.tint !== undefined && cleanPartnerTint(p.tint) === undefined) {
        issues.push(
          `\`profile.tint\` must be "none" or { hue (${PARTNER_TINT_HUE_MIN}..${PARTNER_TINT_HUE_MAX}), sat (${PARTNER_TINT_SAT_MIN}..${PARTNER_TINT_SAT_MAX}), bright? (${PARTNER_TINT_BRIGHT_MIN}..${PARTNER_TINT_BRIGHT_MAX}) }.`,
        );
      }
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

/** Structured kit object returned by `ducter partner kit --json`. */
export function partnerKitSpec() {
  return {
    version: PARTNER_KIT_VERSION,
    bounds: PARTNER_BLUEPRINT_BOUNDS,
    clayStyle: CLAY_STYLE_SPEC,
    safetyInvariants: [
      "L0 safety & behavioral rules (Go before send/pay/call, never fabricate results, D24 per-partner isolation) are locked by Ducter Core and cannot be overridden.",
      "Custom profile fields (`style`, `instructions`) are injected strictly as bounded L1 data below L0.",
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
      optical: 1.0,
      tint: "none",
    },
  };
}

/** Agent-ready Markdown guide & prompt template returned by `ducter partner kit`. */
export function renderPartnerKitPrompt(): string {
  const spec = partnerKitSpec();
  const poseLines = PARTNER_POSES.map((p) => `- \`${p}\`: ${CLAY_STYLE_SPEC.poses[p]}`).join("\n");
  return [
    "# Ducter Partner Creation Kit (v1)",
    "",
    "Use this guide to craft a custom Ducter partner (persona blueprint + optional custom clay figure)",
    "that matches Ducter's visual craft, state legibility, and safety invariants.",
    "",
    "## 1. Author-Locked Invariants (Do Not Override)",
    ...spec.safetyInvariants.map((line) => `- ${line}`),
    "",
    "## 2. Partner Blueprint Schema (`partner.json`)",
    `- \`name\` (required, <= ${PARTNER_NAME_MAX} chars, unique in this home)`,
    `- \`about\` (optional, <= ${PARTNER_ABOUT_MAX} chars): one-line domain summary shown in Settings and cross-partner routing`,
    `- \`look\` (optional): one of \`${PARTNER_LOOKS.join("`, `")}\``,
    `- \`figure\` (optional): built-in (\`${PARTNER_FIGURES.join("`, `")}\`) or installed custom slug (\`${CUSTOM_FIGURE_RE.source}\`)`,
    `- \`profile.style\` (optional, <= ${PARTNER_STYLE_MAX} chars): tone and temperament`,
    `- \`profile.instructions\` (optional, <= ${PARTNER_INSTRUCTIONS_MAX} chars): domain checklist and working preferences (data below L0)`,
    `- \`profile.starters\` (optional, <= ${PARTNER_STARTERS_MAX} items): bilingual \`{ "zh": "...", "en": "..." }\` empty-screen prompts (<= ${PARTNER_STARTER_TEXT_MAX} chars each)`,
    `- \`profile.tint\` (optional): \`"none"\` (native art colours) or \`{ "hue": -180..180, "sat": ${PARTNER_TINT_SAT_MIN}..${PARTNER_TINT_SAT_MAX}, "bright": ${PARTNER_TINT_BRIGHT_MIN}..${PARTNER_TINT_BRIGHT_MAX} }\` to soften or customize clay colours`,
    "",
    "Example blueprint:",
    "```json",
    JSON.stringify(spec.blueprintExample, null, 2),
    "```",
    "",
    "## 3. Custom Clay Figure Pack (`~/.ducter/figures/<slug>/`)",
    `- **Material & lighting:** ${CLAY_STYLE_SPEC.material}`,
    `- **Composition:** ${CLAY_STYLE_SPEC.composition}`,
    `- **Base clay color & tint:** ${CLAY_STYLE_SPEC.baseClayColor}`,
    `- **Forbidden:** ${CLAY_STYLE_SPEC.forbidden.join(", ")}`,
    `- **Dimensions & alpha:** ${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px per side, real alpha channel required (RGBA PNG or transparent WebP), <= ${Math.round(CUSTOM_FIGURE_MAX_BYTES / 1024)} KB per frame.`,
    `- **Optical scale:** \`optical\` in \`figure.json\` clamped to \`${OPTICAL_MIN}..${OPTICAL_MAX}\` (default \`1.0\`)`,
    `- **Files:** \`figure.json\` + \`idle.webp\` (or \`idle.png\`) required. Omitted poses fall back to \`idle\` while keeping state marks visible.`,
    "",
    "Canonical 6 poses:",
    poseLines,
    `- \`idle_closed\` (optional): ${CLAY_STYLE_SPEC.optionalFrames.idle_closed}`,
    "",
    "## 4. Validate & Install (Idempotent Agent Loop)",
    "```sh",
    "ducter partner figures validate ./my-figure",
    "ducter partner figures add ./my-figure my-slug",
    "ducter partner validate ./partner.json",
    "ducter partner import ./partner.json",
    "```",
    "",
  ].join("\n");
}

type ImageInspectResult =
  | { ok: true; format: "webp" | "png"; width: number; height: number }
  | { ok: false; reason: string };

/** Inspects a candidate PNG/WebP frame: file cap, magic bytes, real alpha channel, and pixel bounds. */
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

  // PNG: 8-byte signature + IHDR chunk (width, height, colorType) + optional tRNS chunk
  if (
    buf.length >= 29 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a &&
    buf.subarray(12, 16).toString("ascii") === "IHDR"
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf[25]!;
    if (width < CUSTOM_FIGURE_MIN_PX || height < CUSTOM_FIGURE_MIN_PX || width > CUSTOM_FIGURE_MAX_PX || height > CUSTOM_FIGURE_MAX_PX) {
      return { ok: false, reason: `dimensions ${width}x${height} out of bounds (must be ${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px)` };
    }
    let hasAlpha = colorType === 4 || colorType === 6;
    if (!hasAlpha) {
      let off = 8;
      while (off + 12 <= buf.length) {
        const len = buf.readUInt32BE(off);
        const type = buf.subarray(off + 4, off + 8).toString("ascii");
        if (type === "tRNS") {
          hasAlpha = true;
          break;
        }
        if (type === "IDAT" || type === "IEND") break;
        const next = off + 12 + len;
        if (next <= off) break;
        off = next;
      }
    }
    if (!hasAlpha) {
      return { ok: false, reason: "PNG has no alpha channel (must be a transparent RGBA cutout)" };
    }
    return { ok: true, format: "png", width, height };
  }

  // WebP: RIFF....WEBP followed by VP8X (extended), VP8L (lossless), or VP8 (basic lossy without alpha)
  if (buf.length >= 20 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    const chunk = buf.subarray(12, 16).toString("ascii");
    if (chunk === "VP8X") {
      if (buf.length < 30) return { ok: false, reason: "truncated WebP VP8X header" };
      const flags = buf[20]!;
      const hasAlpha = (flags & 0x10) !== 0;
      const width = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
      const height = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
      if (width < CUSTOM_FIGURE_MIN_PX || height < CUSTOM_FIGURE_MIN_PX || width > CUSTOM_FIGURE_MAX_PX || height > CUSTOM_FIGURE_MAX_PX) {
        return { ok: false, reason: `dimensions ${width}x${height} out of bounds (must be ${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px)` };
      }
      if (!hasAlpha) return { ok: false, reason: "WebP VP8X has no alpha channel (must be a transparent cutout)" };
      return { ok: true, format: "webp", width, height };
    }
    if (chunk === "VP8L") {
      if (buf.length < 25 || buf[20] !== 0x2f) return { ok: false, reason: "truncated or invalid WebP VP8L header" };
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      const hasAlpha = ((bits >> 28) & 1) === 1;
      if (width < CUSTOM_FIGURE_MIN_PX || height < CUSTOM_FIGURE_MIN_PX || width > CUSTOM_FIGURE_MAX_PX || height > CUSTOM_FIGURE_MAX_PX) {
        return { ok: false, reason: `dimensions ${width}x${height} out of bounds (must be ${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px)` };
      }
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

function isSafeChild(root: string, target: string): boolean {
  const r = resolve(root);
  const t = resolve(target);
  return t === r || t.startsWith(r + sep);
}

export type FigureDirValidation =
  | { ok: true; info: Omit<CustomFigureInfo, "slug">; files: Record<string, string> }
  | { ok: false; issues: string[] };

/** Validates a candidate custom clay figure folder (`figure.json` + `idle.(webp|png)` + optional poses). */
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
          const cleanedTint = cleanPartnerTint(raw.tint);
          if (cleanedTint === undefined) {
            issues.push(
              `${FIGURE_FILE} \`tint\` must be "none" or { hue (${PARTNER_TINT_HUE_MIN}..${PARTNER_TINT_HUE_MAX}), sat (${PARTNER_TINT_SAT_MIN}..${PARTNER_TINT_SAT_MAX}), bright? (${PARTNER_TINT_BRIGHT_MIN}..${PARTNER_TINT_BRIGHT_MAX}) }.`,
            );
          } else {
            tint = cleanedTint;
          }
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
  if (hasWebp) {
    const r = inspectFigureImage(webpIdle);
    if (r.ok && r.format === "webp") format = "webp";
    else if (!hasPng) issues.push(`Invalid idle.webp: ${r.ok ? "not WebP" : r.reason}.`);
  }
  if (!format && hasPng) {
    const r = inspectFigureImage(pngIdle);
    if (r.ok && r.format === "png") format = "png";
    else issues.push(`Invalid idle.png: ${r.ok ? "not PNG" : r.reason}.`);
  }
  if (!format && !hasWebp && !hasPng) {
    issues.push(
      `Missing idle.webp or idle.png (${CUSTOM_FIGURE_MIN_PX}..${CUSTOM_FIGURE_MAX_PX} px, transparent alpha channel, <= ${Math.round(CUSTOM_FIGURE_MAX_BYTES / 1024)} KB).`,
    );
  }

  const files: Record<string, string> = {};
  const poses: PartnerPose[] = [];
  let hasClosed = false;
  if (format) {
    const ext = format;
    for (const pose of PARTNER_POSES) {
      const p = join(root, `${pose}.${ext}`);
      if (!existsSync(p)) continue;
      const r = inspectFigureImage(p);
      if (!r.ok || r.format !== format) {
        issues.push(`Invalid ${pose}.${ext}: ${r.ok ? `expected ${format.toUpperCase()}` : r.reason}.`);
        continue;
      }
      files[pose] = p;
      poses.push(pose);
    }
    const closedPath = join(root, `idle_closed.${ext}`);
    if (existsSync(closedPath)) {
      const r = inspectFigureImage(closedPath);
      if (!r.ok || r.format !== format) {
        issues.push(`Invalid idle_closed.${ext}: ${r.ok ? `expected ${format.toUpperCase()}` : r.reason}.`);
      } else {
        files.idle_closed = closedPath;
        hasClosed = true;
      }
    }
  }

  if (issues.length || !format) return { ok: false, issues };
  return {
    ok: true,
    info: {
      name,
      ...(air ? { air } : {}),
      ...(optical !== undefined ? { optical } : {}),
      ...(tint !== undefined ? { tint } : {}),
      poses,
      ...(hasClosed ? { hasClosed: true } : {}),
      format,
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

export function openCustomFigures(opts: { dataDir: string }): CustomFigures {
  const root = join(opts.dataDir, FIGURES_DIR);

  const loadOne = (
    slug: string,
  ): { ok: true; info: CustomFigureInfo; files: Record<string, string> } | { ok: false; reason: string } => {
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
    const v = validateCustomFigureDir(dir);
    if (!v.ok) return { ok: false, reason: v.issues[0] ?? "invalid figure pack" };
    return { ok: true, info: { slug, ...v.info }, files: v.files };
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
