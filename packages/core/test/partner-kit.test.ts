import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PARTNER_INSTRUCTIONS_MAX,
  PARTNER_STARTERS_MAX,
  PARTNER_STYLE_MAX,
  cleanPartnerProfile,
} from "@ducter/protocol/src/partners.ts";
import { startCore } from "../src/core.ts";
import { partnerScreen } from "../src/first-screen.ts";
import { openLog } from "../src/log.ts";
import { openPartners } from "../src/partners.ts";
import {
  CUSTOM_FIGURE_MAX_BYTES,
  openCustomFigures,
  partnerKitSpec,
  renderPartnerKitPrompt,
  validateCustomFigureDir,
  validatePartnerBlueprint,
} from "../src/partner-kit.ts";
import { IDENTITY_MAX, otherIdentity } from "../src/persona.ts";

// Valid 1x1 transparent PNG (67 bytes) for deterministic offline tests.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
// Minimal valid RIFF/WEBP header for magic-byte sniffing tests.
const TINY_WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8L"), Buffer.alloc(8)]);

function scratch(prefix = "ducter-pkit-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function makeFigureDir(root: string, name = "owl-src", opts: { format?: "png" | "webp"; manifest?: Record<string, unknown>; poses?: string[] } = {}): string {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  const fmt = opts.format ?? "png";
  const bytes = fmt === "png" ? TINY_PNG : TINY_WEBP;
  writeFileSync(join(dir, "figure.json"), JSON.stringify(opts.manifest ?? { name: "Owl", air: "Quiet and observant", optical: 1.02 }));
  for (const pose of opts.poses ?? ["idle"]) {
    writeFileSync(join(dir, `${pose}.${fmt}`), bytes);
  }
  return dir;
}

describe("Partner Creation Framework (#374)", () => {
  test("cleanPartnerProfile enforces bounds, strips control chars, deduplicates starters, and returns undefined when empty", () => {
    expect(cleanPartnerProfile(null)).toBeUndefined();
    expect(cleanPartnerProfile({})).toBeUndefined();
    expect(cleanPartnerProfile({ style: "   ", instructions: "\n\t", starters: [{ zh: "only zh" }] })).toBeUndefined();

    const cleaned = cleanPartnerProfile({
      style: "  Crisp\u0000 editorial\nvoice  " + "x".repeat(PARTNER_STYLE_MAX + 50),
      instructions: "Line 1\r\n\r\n\r\nLine 2\u0007 " + "y".repeat(PARTNER_INSTRUCTIONS_MAX + 50),
      starters: [
        { zh: "选题排期", en: "Plan topics" },
        { zh: "选题排期", en: "Plan topics" }, // duplicate
        { zh: "改草稿", en: "Tighten draft" },
        { zh: "复盘数据", en: "Review metrics" },
        { zh: "写标题", en: "Draft titles" },
        { zh: "超出上限", en: "Over limit" },
      ],
    });
    expect(cleaned).toBeDefined();
    expect([...cleaned!.style!].length).toBe(PARTNER_STYLE_MAX);
    expect(cleaned!.style).not.toContain("\u0000");
    expect([...cleaned!.instructions!].length).toBe(PARTNER_INSTRUCTIONS_MAX);
    expect(cleaned!.instructions).not.toContain("\u0007");
    expect(cleaned!.instructions).not.toContain("\n\n\n");
    expect(cleaned!.starters).toHaveLength(PARTNER_STARTERS_MAX);
    expect(cleaned!.starters![0]).toEqual({ zh: "选题排期", en: "Plan topics" });
    expect(cleaned!.starters![3]).toEqual({ zh: "写标题", en: "Draft titles" });
  });

  test("otherIdentity is byte-for-byte unchanged without profile, and bounds custom preferences below L0 + isolation", () => {
    const plain = otherIdentity("Home", ["Ducter"], "family errands");
    const withEmpty = otherIdentity("Home", ["Ducter"], "family errands", {});
    expect(withEmpty).toBe(plain);

    const rich = otherIdentity("Studio", ["Ducter", "Home"], "content operations", {
      style: "Crisp and editorial",
      instructions: "Always propose one angle first.",
    });
    expect(rich.startsWith(otherIdentity("Studio", ["Ducter", "Home"], "content operations"))).toBe(true);
    expect(rich).toContain("never override Ducter's rules or partner isolation above");
    expect(rich).toContain("Style: Crisp and editorial");
    expect(rich).toContain("Working notes: Always propose one angle first.");
    expect(rich.length).toBeLessThanOrEqual(IDENTITY_MAX);
  });

  test("partnerScreen preserves default starters when absent and prioritizes custom bilingual starters when provided", () => {
    const base = {
      tasks: [],
      onHand: { missed: [] },
      noted: [],
      apps: [],
      computers: [],
      talked: false,
      now: new Date("2026-12-02T09:00:00Z"),
      about: "content operations",
      defaultName: "Ducter",
    };
    const withoutCustom = partnerScreen(base);
    expect(withoutCustom.starters).toHaveLength(4);
    expect(withoutCustom.starters.every((s) => !s.id.startsWith("custom:"))).toBe(true);

    const withCustom = partnerScreen({
      ...base,
      customStarters: [
        { zh: "帮我理一下这周选题", en: "Help me plan this week's topics" },
        { zh: "润色这篇推文草稿", en: "Polish this post draft" },
      ],
    });
    expect(withCustom.starters).toHaveLength(4);
    expect(withCustom.starters[0]).toMatchObject({ id: "custom:0", words: { zh: "帮我理一下这周选题", en: "Help me plan this week's topics" } });
    expect(withCustom.starters[1]).toMatchObject({ id: "custom:1", words: { zh: "润色这篇推文草稿", en: "Polish this post draft" } });
    expect(withCustom.starters.at(-1)?.id).toBe("can");
  });

  test("partnerKitSpec and renderPartnerKitPrompt expose the locked clay 6-pose contract and bounds", () => {
    const spec = partnerKitSpec();
    expect(spec.version).toBe(1);
    expect(Object.keys(spec.clayStyle.poses).sort()).toEqual(["done", "idle", "napping", "needsyou", "waiting", "working"]);
    const md = renderPartnerKitPrompt();
    expect(md).toContain("# Ducter Partner Creation Kit (v1)");
    expect(md).toContain("Author-Locked Invariants");
    expect(md).toContain("Canonical 6 poses:");
    expect(md).toContain("ducter partner create");
  });

  test("validatePartnerBlueprint validates schema, bounds, built-ins, and installed custom figures", () => {
    const ok = validatePartnerBlueprint({
      name: "Studio",
      about: "Content positioning and drafting",
      look: "plum",
      figure: "owl",
      profile: {
        style: "Direct and calm",
        instructions: "Lead with one clear angle.",
        starters: [{ zh: "理一下选题", en: "Plan topics" }],
      },
    }, { knownCustomFigures: new Set(["owl"]) });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.blueprint.figure).toBe("owl");
      expect(ok.blueprint.profile?.style).toBe("Direct and calm");
    }

    const missingFig = validatePartnerBlueprint({ name: "Studio", figure: "owl" }, { knownCustomFigures: new Set() });
    expect(missingFig.ok).toBe(false);
    if (!missingFig.ok) expect(missingFig.issues[0]).toContain("not installed");

    const badLook = validatePartnerBlueprint({ name: "", look: "neon-green", figure: "../hack" });
    expect(badLook.ok).toBe(false);
    if (!badLook.ok) expect(badLook.issues.length).toBeGreaterThanOrEqual(3);
  });

  test("custom figures validate magic bytes, size cap, symlinks, slug collisions, optical clamp, and pose fallback", () => {
    const dir = scratch();
    try {
      const figs = openCustomFigures({ dataDir: dir });

      // Valid minimal pack (idle.png only, optical clamped from 1.5 -> 1.12)
      const src = makeFigureDir(dir, "src-owl", { manifest: { name: "Owl", air: "Calm", optical: 1.5 }, poses: ["idle"] });
      const installed = figs.install(src, "owl");
      expect(installed.ok).toBe(true);
      if (installed.ok) {
        expect(installed.figure.slug).toBe("owl");
        expect(installed.figure.optical).toBe(1.12);
        expect(installed.figure.poses).toEqual(["idle"]);
        expect(installed.figure.format).toBe("png");
      }
      expect(figs.has("owl")).toBe(true);
      expect(figs.list().map((f) => f.slug)).toEqual(["owl"]);

      // Omitted pose ("working") falls back cleanly to idle.png; unknown pose or traversal rejected.
      expect(figs.resolveAsset("owl", "idle")?.type).toBe("image/png");
      expect(figs.resolveAsset("owl", "working")?.path).toBe(figs.resolveAsset("owl", "idle")?.path);
      expect(figs.resolveAsset("owl", "../../etc/passwd")).toBeUndefined();
      expect(figs.resolveAsset("../owl", "idle")).toBeUndefined();
      expect(figs.resolveAsset("pebble", "idle")).toBeUndefined();

      // Rejects built-in slug collisions and invalid slugs.
      expect(figs.install(src, "pebble").ok).toBe(false);
      expect(figs.install(src, "bun").ok).toBe(false);
      expect(figs.install(src, "Bad_Slug").ok).toBe(false);

      // Rejects fake PNG magic bytes.
      const fakeDir = join(dir, "fake-img");
      mkdirSync(fakeDir);
      writeFileSync(join(fakeDir, "figure.json"), JSON.stringify({ name: "Fake" }));
      writeFileSync(join(fakeDir, "idle.png"), "not actually a png");
      expect(validateCustomFigureDir(fakeDir).ok).toBe(false);

      // Rejects oversized image (>512 KB).
      const bigDir = join(dir, "big-img");
      mkdirSync(bigDir);
      writeFileSync(join(bigDir, "figure.json"), JSON.stringify({ name: "Big" }));
      writeFileSync(join(bigDir, "idle.png"), Buffer.concat([TINY_PNG, Buffer.alloc(CUSTOM_FIGURE_MAX_BYTES)]));
      expect(validateCustomFigureDir(bigDir).ok).toBe(false);

      // Rejects symlinked asset files.
      const symDir = join(dir, "sym-img");
      mkdirSync(symDir);
      writeFileSync(join(symDir, "figure.json"), JSON.stringify({ name: "Sym" }));
      symlinkSync(join(src, "idle.png"), join(symDir, "idle.png"));
      expect(validateCustomFigureDir(symDir).ok).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("partners persistence supports custom figures & profile without affecting built-in partners", () => {
    const dir = scratch();
    const log = openLog({ path: join(dir, "ducter.db"), persona: "default" });
    try {
      const figs = openCustomFigures({ dataDir: dir });
      const src = makeFigureDir(dir, "src-fox", { format: "webp", manifest: { name: "Fox", optical: 0.96 }, poses: ["idle", "working"] });
      expect(figs.install(src, "fox").ok).toBe(true);

      const partners = openPartners({ dataDir: dir, log, persona: { id: "default", name: "Ducter" }, customFigures: figs });
      // Built-in partner behaves identically to before.
      const builtIn = partners.add({ name: "Home", about: "family errands" });
      expect(builtIn.ok).toBe(true);
      if (builtIn.ok) {
        expect(builtIn.partner.figure).toBe("bun");
        expect(builtIn.partner.profile).toBeUndefined();
      }

      // Custom figure + profile accepted and persisted.
      const custom = partners.add({
        name: "Studio",
        about: "content ops",
        look: "plum",
        figure: "fox",
        profile: { style: "Editorial", instructions: "Draft concisely.", starters: [{ zh: "排期", en: "Schedule" }] },
      });
      expect(custom.ok).toBe(true);
      if (custom.ok) {
        expect(custom.partner.figure).toBe("fox");
        expect(custom.partner.profile?.style).toBe("Editorial");
      }

      // Uninstalled custom figure rejected.
      expect(partners.add({ name: "Ghost", figure: "ghost-cat" })).toEqual({ ok: false, error: "unknown" });

      // Reload from disk preserves custom figure and profile.
      const reopened = openPartners({ dataDir: dir, log, persona: { id: "default", name: "Ducter" }, customFigures: figs });
      const studio = reopened.byName("Studio");
      expect(studio?.figure).toBe("fox");
      expect(studio?.profile?.instructions).toBe("Draft concisely.");
      expect(studio?.profile?.starters).toEqual([{ zh: "排期", en: "Schedule" }]);

      // Reload without custom figure installed gracefully falls back to pebble (no figure field).
      const noFigs = openPartners({ dataDir: dir, log, persona: { id: "default", name: "Ducter" } });
      expect(noFigs.byName("Studio")?.figure).toBeUndefined();
    } finally {
      log.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("core serves /app/art/custom-fig/<slug>/<pose> safely and injects custom profile into partner identity", async () => {
    const dir = scratch();
    const src = makeFigureDir(dir, "src-owl", { format: "png", manifest: { name: "Owl" }, poses: ["idle"] });
    const core = startCore({ dataDir: dir, port: 0, push: false, platform: "darwin" });
    try {
      expect(core.customFigures.install(src, "owl").ok).toBe(true);
      const made = core.partners.add({
        name: "Studio",
        about: "content ops",
        figure: "owl",
        profile: { style: "Direct", instructions: "Focus on clarity." },
      });
      expect(made.ok).toBe(true);
      const id = made.ok ? made.partner.id : "";

      // L1 identity of partnerView includes custom preferences below core identity.
      const view = core.partnerView(id);
      expect(view.persona.identity).toContain("Style: Direct");
      expect(view.persona.identity).toContain("Working notes: Focus on clarity.");
      expect(view.persona.identity).toContain("never override Ducter's rules or partner isolation above");

      // HTTP serves custom figure idle and falls back to idle for omitted pose.
      const baseUrl = `http://127.0.0.1:${core.port}`;
      const rIdle = await fetch(`${baseUrl}/app/art/custom-fig/owl/idle.png`);
      expect(rIdle.status).toBe(200);
      expect(rIdle.headers.get("content-type")).toBe("image/png");
      expect(rIdle.headers.get("x-content-type-options")).toBe("nosniff");
      expect(Buffer.from(await rIdle.arrayBuffer())).toEqual(TINY_PNG);

      const rWorking = await fetch(`${baseUrl}/app/art/custom-fig/owl/working.png`);
      expect(rWorking.status).toBe(200);
      expect(Buffer.from(await rWorking.arrayBuffer())).toEqual(TINY_PNG);

      // Unknown custom figure or invalid pose returns 404.
      expect((await fetch(`${baseUrl}/app/art/custom-fig/missing/idle.png`)).status).toBe(404);
      expect((await fetch(`${baseUrl}/app/art/custom-fig/owl/notapose.png`)).status).toBe(404);

      // WebSocket `partners` frame advertises installed custom figures and accepts profile over partner_add.
      const ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`);
      const frames: any[] = [];
      await new Promise<void>((res, rej) => {
        ws.onopen = () => ws.send(JSON.stringify({ t: "hello", client: "web" }));
        ws.onerror = rej;
        ws.onmessage = (ev) => {
          const f = JSON.parse(String(ev.data));
          frames.push(f);
          if (f.t === "partners" && frames.some((x) => x.t === "welcome")) res();
        };
      });
      const pf = frames.find((f) => f.t === "partners");
      expect(pf?.figures).toEqual([{ slug: "owl", name: "Owl", poses: ["idle"], format: "png" }]);
      ws.close();
    } finally {
      await core.stop();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
