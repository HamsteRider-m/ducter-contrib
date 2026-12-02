import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "../src/args.ts";
import { cmdPartner } from "../src/partner-kit-cmd.ts";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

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

  test("kit, figures validate/add, blueprint validate, and create work end to end", () => {
    const dir = mkdtempSync(join(tmpdir(), "ducter-partner-cli-"));
    try {
      const run = (rest: string[], json = false) => {
        const lines: string[] = [];
        const code = cmdPartner({ dataDir: dir, json, rest, print: (s) => lines.push(s) });
        return { code, out: lines.join("\n") };
      };

      // 1. Kit outputs Markdown and JSON.
      const mdKit = run(["kit"]);
      expect(mdKit.code).toBe(0);
      expect(mdKit.out).toContain("# Ducter Partner Creation Kit (v1)");
      const jsonKit = run(["kit"], true);
      expect(jsonKit.code).toBe(0);
      expect(JSON.parse(jsonKit.out).version).toBe(1);

      // 2. Prepare and install a custom clay figure pack.
      const figSrc = join(dir, "owl-pack");
      mkdirSync(figSrc);
      writeFileSync(join(figSrc, "figure.json"), JSON.stringify({ name: "Owl", air: "Quiet", optical: 1.0 }));
      writeFileSync(join(figSrc, "idle.png"), TINY_PNG);

      expect(run(["figures", "validate", figSrc]).code).toBe(0);
      const added = run(["figures", "add", figSrc, "owl"], true);
      expect(added.code).toBe(0);
      expect(JSON.parse(added.out)).toMatchObject({ ok: true, figure: { slug: "owl", name: "Owl", format: "png" } });

      const listed = run(["figures"], true);
      expect(listed.code).toBe(0);
      expect(JSON.parse(listed.out).custom.map((f: { slug: string }) => f.slug)).toEqual(["owl"]);

      // 3. Validate and create a custom partner blueprint using the installed figure.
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
            starters: [{ zh: "理一下本周选题", en: "Plan this week's topics" }],
          },
        }),
      );

      expect(run(["validate", bpFile]).code).toBe(0);
      const created = run(["create", bpFile], true);
      expect(created.code).toBe(0);
      expect(JSON.parse(created.out)).toMatchObject({
        ok: true,
        partner: { name: "Studio", figure: "owl", look: "plum", profile: { style: "Direct and editorial" } },
      });

      // Duplicate name is rejected cleanly.
      const dup = run(["create", bpFile], true);
      expect(dup.code).toBe(1);
      expect(JSON.parse(dup.out)).toEqual({ ok: false, error: "taken" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
