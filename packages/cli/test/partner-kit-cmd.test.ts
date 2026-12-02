import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "../src/args.ts";
import { cmdPartner } from "../src/partner-kit-cmd.ts";

function makePng(width: number, height: number, colorType: 2 | 6 = 6): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write("IHDR", 4, "ascii");
  ihdr.writeUInt32BE(width, 8);
  ihdr.writeUInt32BE(height, 12);
  ihdr[16] = 8;
  ihdr[17] = colorType;
  const iend = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  return Buffer.concat([sig, ihdr, iend]);
}

const VALID_PNG = makePng(256, 256, 6);

describe("ducter partner CLI (#374)", () => {
  test("parseArgs parses `partner` subcommands and flags", () => {
    const r = parseArgs(["partner", "kit", "--json"]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.args.command).toBe("partner");
      expect(r.args.rest).toEqual(["kit"]);
      expect(r.args.json).toBe(true);
    }
  });

  test("kit, figures validate/add (idempotent + invalid diagnostics), blueprint validate, idempotent import, and create work end to end", () => {
    const dir = mkdtempSync(join(tmpdir(), "ducter-partner-cli-"));
    try {
      const run = (rest: string[], json = false) => {
        const lines: string[] = [];
        const code = cmdPartner({ dataDir: dir, json, rest, print: (s) => lines.push(s) });
        return { code, out: lines.join("\n") };
      };

      // 1. Kit outputs Markdown and JSON (read-only).
      const mdKit = run(["kit"]);
      expect(mdKit.code).toBe(0);
      expect(mdKit.out).toContain("# Ducter Partner Creation Kit (v1)");
      const jsonKit = run(["kit"], true);
      expect(jsonKit.code).toBe(0);
      expect(JSON.parse(jsonKit.out).version).toBe(1);

      // 2. Prepare and install a custom pastel clay figure pack (safe to run repeatedly).
      const figSrc = join(dir, "owl-pack");
      mkdirSync(figSrc);
      writeFileSync(join(figSrc, "figure.json"), JSON.stringify({ name: "Owl", air: "Quiet", optical: 1.0, tint: "none" }));
      writeFileSync(join(figSrc, "idle.png"), VALID_PNG);

      expect(run(["figures", "validate", figSrc]).code).toBe(0);
      const added = run(["figures", "add", figSrc, "owl"], true);
      expect(added.code).toBe(0);
      expect(JSON.parse(added.out)).toMatchObject({ ok: true, figure: { slug: "owl", name: "Owl", format: "png", tint: "none" } });
      expect(run(["figures", "add", figSrc, "owl"], true).code).toBe(0); // idempotent re-add

      // Invalid pack sitting in figures/ is surfaced with one plain pebble-fallback reason.
      const badInstalled = join(dir, "figures", "bad-pack");
      mkdirSync(badInstalled, { recursive: true });
      writeFileSync(join(badInstalled, "figure.json"), JSON.stringify({ name: "Bad" }));
      writeFileSync(join(badInstalled, "idle.png"), makePng(256, 256, 2)); // no alpha

      const listed = run(["figures"], true);
      expect(listed.code).toBe(0);
      const listedObj = JSON.parse(listed.out);
      expect(listedObj.custom.map((f: { slug: string }) => f.slug)).toEqual(["owl"]);
      expect(listedObj.invalid).toHaveLength(1);
      expect(listedObj.invalid[0].slug).toBe("bad-pack");
      expect(listedObj.invalid[0].reason).toContain("alpha");

      const listedText = run(["figures"], false);
      expect(listedText.out).toContain("falling back to pebble");
      expect(listedText.out).toContain("bad-pack");

      // 3. Validate and idempotently import a custom partner blueprint using the installed figure.
      const bpFile = join(dir, "studio.json");
      writeFileSync(
        bpFile,
        JSON.stringify({
          name: "Studio",
          about: "Content drafting and review",
          look: "plum",
          figure: "owl",
          profile: {
            style: "Direct and editorial",
            instructions: "Lead with one clear angle.",
            tint: "none",
            starters: [{ zh: "理一下本周选题", en: "Plan this week's topics" }],
          },
        }),
      );

      expect(run(["validate", bpFile]).code).toBe(0);
      const firstImport = run(["import", bpFile], true);
      expect(firstImport.code).toBe(0);
      expect(JSON.parse(firstImport.out)).toMatchObject({
        ok: true,
        action: "created",
        partner: { name: "Studio", figure: "owl", look: "plum", profile: { style: "Direct and editorial", tint: "none" } },
      });

      // Running `import` again with updated instructions updates cleanly in place (idempotent Agent loop).
      writeFileSync(
        bpFile,
        JSON.stringify({
          name: "Studio",
          about: "Content drafting, publishing rhythm, and review",
          look: "plum",
          figure: "owl",
          profile: {
            style: "Warm and editorial",
            instructions: "Lead with one clear angle and keep drafts crisp.",
            tint: { hue: 140, sat: 0.45, bright: 1.1 },
          },
        }),
      );
      const secondImport = run(["import", bpFile], true);
      expect(secondImport.code).toBe(0);
      expect(JSON.parse(secondImport.out)).toMatchObject({
        ok: true,
        action: "updated",
        partner: { name: "Studio", figure: "owl", profile: { style: "Warm and editorial", tint: { hue: 140, sat: 0.45, bright: 1.1 } } },
      });

      // Strict `create` still rejects duplicate names cleanly.
      const dup = run(["create", bpFile], true);
      expect(dup.code).toBe(1);
      expect(JSON.parse(dup.out)).toEqual({ ok: false, error: "taken" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
