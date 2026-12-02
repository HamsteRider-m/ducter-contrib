// `ducter partner`: Agent-ready entry point for the Two-Layer Partner Creation Framework (#374).
//
// Subcommands:
//   ducter partner kit [--json]                    print the official prompt spec, schema & clay 6-pose contract
//   ducter partner validate <blueprint.json>       validate a partner blueprint against Layer 1 bounds & installed figures
//   ducter partner create <blueprint.json>         validate & register a custom partner in <dataDir>/partners.json
//   ducter partner figures                         list built-in and installed custom clay figures
//   ducter partner figures validate <dir>          validate a custom clay figure folder before installing
//   ducter partner figures add <dir> [slug]        validate & install a custom clay figure into <dataDir>/figures/<slug>/
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { openLog } from "@ducter/core/src/log.ts";
import { openPartners } from "@ducter/core/src/partners.ts";
import {
  openCustomFigures,
  partnerKitSpec,
  renderPartnerKitPrompt,
  validateCustomFigureDir,
  validatePartnerBlueprint,
} from "@ducter/core/src/partner-kit.ts";
import { PARTNER_FIGURES } from "@ducter/protocol/src/partners.ts";
import { readPersonaFile } from "./firstrun.ts";

export interface PartnerCmdCtx {
  dataDir: string;
  json: boolean;
  rest: string[];
  print?: (s: string) => void;
}

function readJsonFile(path: string): { ok: true; data: unknown } | { ok: false; error: string } {
  if (!existsSync(path)) return { ok: false, error: `File not found: ${path}` };
  try {
    return { ok: true, data: JSON.parse(readFileSync(path, "utf8")) };
  } catch (err) {
    return { ok: false, error: `Invalid JSON in ${path}: ${(err as Error).message}` };
  }
}

export function cmdPartner(c: PartnerCmdCtx): number {
  const out = c.print ?? ((s: string) => console.log(s));
  const [sub, ...args] = c.rest;
  const figures = openCustomFigures({ dataDir: c.dataDir });
  const emit = (payload: unknown, text: string) => out(c.json ? JSON.stringify(payload, null, 2) : text);

  if (!sub || sub === "help") {
    emit(
      { ok: true, commands: ["kit", "validate <file>", "create <file>", "figures", "figures validate <dir>", "figures add <dir> [slug]"] },
      [
        "Usage: ducter partner <subcommand>",
        "  kit [--json]               Print the official Partner Creation Kit (prompt spec, schema, clay 6-pose contract)",
        "  validate <blueprint.json>  Validate a partner blueprint JSON",
        "  create <blueprint.json>    Validate and create a partner in this home's data directory",
        "  figures                    List built-in and installed custom clay figures",
        "  figures validate <dir>     Validate a custom clay figure folder",
        "  figures add <dir> [slug]   Validate and install a custom clay figure pack",
      ].join("\n"),
    );
    return 0;
  }

  if (sub === "kit") {
    emit(partnerKitSpec(), renderPartnerKitPrompt());
    return 0;
  }

  if (sub === "figures") {
    const [action, dirArg, slugArg] = args;
    if (!action || action === "list") {
      const custom = figures.list();
      const lines = [
        `Built-in figures (${PARTNER_FIGURES.length}): ${PARTNER_FIGURES.join(", ")}`,
        custom.length
          ? `Custom figures (${custom.length}):\n` + custom.map((f) => `  - ${f.slug} (${f.name}; ${f.format}; poses: ${f.poses.join(", ")})`).join("\n")
          : `Custom figures (0) in ${figures.dir()}`,
      ];
      emit({ builtIn: [...PARTNER_FIGURES], custom }, lines.join("\n"));
      return 0;
    }
    if (action === "validate") {
      if (!dirArg) {
        emit({ ok: false, issues: ["Missing figure directory path."] }, "Missing figure directory path.");
        return 1;
      }
      const res = validateCustomFigureDir(dirArg);
      if (!res.ok) {
        emit(res, `Invalid figure directory:\n${res.issues.map((x) => `  - ${x}`).join("\n")}`);
        return 1;
      }
      emit(
        { ok: true, figure: res.info },
        `Valid custom figure: ${res.info.name} (${res.info.format}; poses: ${res.info.poses.join(", ")}${res.info.hasClosed ? ", idle_closed" : ""})`,
      );
      return 0;
    }
    if (action === "add") {
      if (!dirArg) {
        emit({ ok: false, issues: ["Missing figure directory path."] }, "Missing figure directory path.");
        return 1;
      }
      const slug = (slugArg ?? basename(dirArg)).trim().toLowerCase();
      const res = figures.install(dirArg, slug);
      if (!res.ok) {
        emit(res, `Could not install figure "${slug}":\n${res.issues.map((x) => `  - ${x}`).join("\n")}`);
        return 1;
      }
      emit(
        res,
        `Installed custom figure "${res.figure.slug}" (${res.figure.name}; poses: ${res.figure.poses.join(", ")}) into ${figures.dir()}.`,
      );
      return 0;
    }
    emit({ ok: false, error: `Unknown figures subcommand: ${action}` }, `Unknown figures subcommand: ${action}`);
    return 1;
  }

  if (sub === "validate" || sub === "create") {
    const filePath = args[0];
    if (!filePath) {
      emit({ ok: false, issues: ["Missing blueprint JSON file path."] }, "Missing blueprint JSON file path.");
      return 1;
    }
    const parsed = readJsonFile(filePath);
    if (!parsed.ok) {
      emit({ ok: false, issues: [parsed.error] }, parsed.error);
      return 1;
    }
    const knownCustom = new Set(figures.list().map((f) => f.slug));
    const checked = validatePartnerBlueprint(parsed.data, { knownCustomFigures: knownCustom });
    if (!checked.ok) {
      emit(checked, `Invalid partner blueprint:\n${checked.issues.map((x) => `  - ${x}`).join("\n")}`);
      return 1;
    }
    if (sub === "validate") {
      const warnText = checked.warnings.length ? `\nWarnings:\n${checked.warnings.map((w) => `  - ${w}`).join("\n")}` : "";
      emit(checked, `Valid partner blueprint: ${checked.blueprint.name}${warnText}`);
      return 0;
    }
    const defaultName = readPersonaFile(c.dataDir)?.name || "Ducter";
    const log = openLog({ path: join(c.dataDir, "ducter.db"), persona: "default" });
    try {
      const partners = openPartners({ dataDir: c.dataDir, log, persona: { id: "default", name: defaultName }, customFigures: figures });
      const bp = checked.blueprint;
      const added = partners.add({
        name: bp.name,
        ...(bp.about ? { about: bp.about } : {}),
        ...(bp.look ? { look: bp.look } : {}),
        ...(bp.figure ? { figure: bp.figure } : {}),
        ...(bp.profile ? { profile: bp.profile } : {}),
        ...(bp.brain ? { brain: bp.brain } : {}),
      });
      if (!added.ok) {
        emit({ ok: false, error: added.error }, `Could not create partner "${bp.name}": ${added.error}.`);
        return 1;
      }
      emit(
        { ok: true, partner: added.partner, warnings: checked.warnings },
        `Created partner "${added.partner.name}" (id=${added.partner.id}, figure=${added.partner.figure ?? "pebble"}, look=${added.partner.look}).`,
      );
      return 0;
    } finally {
      log.close();
    }
  }

  emit({ ok: false, error: `Unknown partner subcommand: ${sub}` }, `Unknown partner subcommand: ${sub}. Run \`ducter partner help\`.`);
  return 1;
}
