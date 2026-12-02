// `ducter partner`: the entry point for people and their agents to make a partner (#374).
//
//   ducter partner kit [--json]                 the partner kit: what a partner file and a figure folder hold
//   ducter partner check <partner.json>         check a partner file (validate is the same)
//   ducter partner import <partner.json>        add that partner, or update the one with its name (safe to re-run)
//   ducter partner create <partner.json>        only add (fails if the name is taken)
//   ducter partner figures                      Ducter's figures, yours, and any that can't be used (the pebble stands in)
//   ducter partner figures check <folder>       check a figure folder (validate is the same)
//   ducter partner figures add <folder> [slug]  add it into <data dir>/figures/<slug>/, replacing one with the same slug
//
// Lines a person reads go through the i18n tables (zh and en); what is wrong with a file is said in
// the validator's own words, which name the field, for the person or the agent fixing it.
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { openLog } from "@ducter/core/src/log.ts";
import { openPartners, type PartnerError } from "@ducter/core/src/partners.ts";
import {
  openCustomFigures,
  partnerKitSpec,
  renderPartnerKitPrompt,
  validateCustomFigureDir,
  validatePartnerBlueprint,
} from "@ducter/core/src/partner-kit.ts";
import { DEFAULT_PARTNER, PARTNER_FIGURES, type PartnerInfo } from "@ducter/protocol/src/partners.ts";
import { readPersonaFile } from "./firstrun.ts";
import { translator, type T } from "./i18n.ts";

export interface PartnerCmdCtx {
  t?: T;
  dataDir: string;
  json: boolean;
  rest: string[];
  print?: (s: string) => void;
}

function readJsonFile(path: string): { ok: true; data: unknown } | { ok: false; why: string } {
  if (!existsSync(path)) return { ok: false, why: "no such file" };
  try {
    return { ok: true, data: JSON.parse(readFileSync(path, "utf8")) };
  } catch (err) {
    return { ok: false, why: (err as Error).message };
  }
}

const isCheck = (s: string | undefined) => s === "check" || s === "validate";

export function cmdPartner(c: PartnerCmdCtx): number {
  const t = c.t ?? translator("en");
  const out = c.print ?? ((s: string) => console.log(s));
  const [sub, ...args] = c.rest;
  const figures = openCustomFigures({ dataDir: c.dataDir });
  const emit = (payload: unknown, text: string) => out(c.json ? JSON.stringify(payload, null, 2) : text);
  const issues = (head: string, list: readonly string[]) => [head, ...list.map((issue) => t("partner.issue", { issue }))].join("\n");
  const why = (e: PartnerError) => t(`partner.why.${e}`);
  const facts = (p: PartnerInfo) => t("partner.facts", { figure: p.figure ?? "pebble", look: p.look });

  if (!sub || sub === "help") {
    emit({ ok: true, commands: ["kit", "check <partner.json>", "import <partner.json>", "create <partner.json>", "figures", "figures check <folder>", "figures add <folder> [slug]"] }, t("partner.usage"));
    return 0;
  }

  if (sub === "kit") {
    // The kit names this home's real figures folder (--data-dir, DUCTER_DATA_DIR), never a guess.
    emit(partnerKitSpec(figures.dir()), renderPartnerKitPrompt(figures.dir()));
    return 0;
  }

  if (sub === "figures") {
    const [action, dirArg, slugArg] = args;
    if (!action || action === "list") {
      const { valid: custom, invalid } = figures.diagnose();
      const lines = [t("partner.figures.builtIn", { names: PARTNER_FIGURES.join(", ") })];
      if (custom.length) {
        lines.push(t("partner.figures.yours", { dir: figures.dir() }));
        for (const f of custom) lines.push(t("partner.figures.row", { slug: f.slug, name: f.name, format: f.format, poses: f.poses.join(", ") }) + (f.tint === "none" ? t("partner.figures.ownColours") : ""));
      } else lines.push(t("partner.figures.none", { dir: figures.dir() }));
      if (invalid.length) {
        lines.push(t("partner.figures.broken"));
        for (const bad of invalid) lines.push(t("partner.figures.brokenRow", { slug: bad.slug, why: bad.reason }));
      }
      emit({ builtIn: [...PARTNER_FIGURES], custom, invalid, dir: figures.dir() }, lines.join("\n"));
      return 0;
    }
    if (isCheck(action) || action === "add") {
      if (!dirArg) {
        emit({ ok: false, issues: ["Missing figure folder."] }, t("partner.missingDir", { action: isCheck(action) ? "check" : "add" }));
        return 1;
      }
      if (isCheck(action)) {
        const res = validateCustomFigureDir(dirArg);
        if (!res.ok) {
          emit(res, issues(t("partner.figure.bad"), res.issues));
          return 1;
        }
        const poses = [...res.info.poses, ...(res.info.hasClosed ? ["idle_closed"] : [])].join(", ");
        emit({ ok: true, figure: res.info }, t("partner.figure.ok", { name: res.info.name, format: res.info.format, poses }));
        return 0;
      }
      const slug = (slugArg ?? basename(dirArg)).trim().toLowerCase();
      const res = figures.install(dirArg, slug);
      if (!res.ok) {
        emit(res, issues(t("partner.figure.notAdded", { slug }), res.issues));
        return 1;
      }
      emit(res, t("partner.figure.added", { slug: res.figure.slug, name: res.figure.name, poses: res.figure.poses.join(", "), dir: figures.dir() }));
      return 0;
    }
    emit({ ok: false, error: `Unknown figures subcommand: ${action}` }, t("partner.unknown", { sub: `figures ${action}` }));
    return 1;
  }

  if (isCheck(sub) || sub === "create" || sub === "import") {
    const filePath = args[0];
    if (!filePath) {
      emit({ ok: false, issues: ["Missing partner file."] }, t("partner.missingFile", { action: isCheck(sub) ? "check" : sub }));
      return 1;
    }
    const parsed = readJsonFile(filePath);
    if (!parsed.ok) {
      emit({ ok: false, issues: [`${filePath}: ${parsed.why}`] }, t("partner.unreadable", { path: filePath, why: parsed.why }));
      return 1;
    }
    const knownCustom = new Set(figures.list().map((f) => f.slug));
    const checked = validatePartnerBlueprint(parsed.data, { knownCustomFigures: knownCustom });
    if (!checked.ok) {
      emit(checked, issues(t("partner.file.bad"), checked.issues));
      return 1;
    }
    const changed = checked.warnings.length ? "\n" + issues(t("partner.file.changed"), checked.warnings) : "";
    if (isCheck(sub)) {
      emit(checked, t("partner.file.ok", { name: checked.blueprint.name }) + changed);
      return 0;
    }
    const defaultName = readPersonaFile(c.dataDir)?.name || "Ducter";
    const log = openLog({ path: join(c.dataDir, "ducter.db"), persona: "default" });
    try {
      const partners = openPartners({ dataDir: c.dataDir, log, persona: { id: DEFAULT_PARTNER, name: defaultName }, customFigures: figures });
      const bp = checked.blueprint;
      const existing = sub === "import" ? partners.byName(bp.name) : undefined;
      // D-PENDING (f): the first partner's character is Settings' and its Mem identity's; a file never sets it.
      if (existing?.id === DEFAULT_PARTNER && bp.profile) {
        emit({ ok: false, error: "default_profile", partner: existing }, t("partner.default.profile", { name: existing.name }));
        return 1;
      }
      if (existing) {
        const patch: Parameters<typeof partners.set>[1] = {
          ...(bp.about !== undefined ? { about: bp.about } : {}),
          ...(bp.look !== undefined ? { look: bp.look } : {}),
          ...(bp.figure !== undefined ? { figure: bp.figure } : {}),
          ...(bp.profile !== undefined ? { profile: bp.profile } : {}),
          ...(existing.id !== DEFAULT_PARTNER && bp.brain !== undefined ? { brain: bp.brain } : {}),
        };
        if (!Object.keys(patch).length) {
          emit({ ok: true, action: "unchanged", partner: existing, warnings: checked.warnings }, t("partner.unchanged", { name: existing.name }) + "\n" + facts(existing) + changed);
          return 0;
        }
        const updated = partners.set(existing.id, patch);
        if (!updated.ok) {
          emit({ ok: false, error: updated.error }, t("partner.notUpdated", { name: bp.name, why: why(updated.error) }));
          return 1;
        }
        emit({ ok: true, action: "updated", partner: updated.partner, warnings: checked.warnings }, t("partner.updated", { name: updated.partner.name }) + "\n" + facts(updated.partner) + changed);
        return 0;
      }
      const added = partners.add({
        name: bp.name,
        ...(bp.about ? { about: bp.about } : {}),
        ...(bp.look ? { look: bp.look } : {}),
        ...(bp.figure ? { figure: bp.figure } : {}),
        ...(bp.profile ? { profile: bp.profile } : {}),
        ...(bp.brain ? { brain: bp.brain } : {}),
      });
      if (!added.ok) {
        emit({ ok: false, error: added.error }, t("partner.notCreated", { name: bp.name, why: why(added.error) }));
        return 1;
      }
      emit({ ok: true, ...(sub === "import" ? { action: "created" } : {}), partner: added.partner, warnings: checked.warnings }, t("partner.created", { name: added.partner.name }) + "\n" + facts(added.partner) + changed);
      return 0;
    } finally {
      log.close();
    }
  }

  emit({ ok: false, error: `Unknown partner subcommand: ${sub}` }, t("partner.unknown", { sub }));
  return 1;
}
