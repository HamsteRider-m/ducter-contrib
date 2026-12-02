import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "../src/args.ts";
import { cmdPartner } from "../src/partner-kit-cmd.ts";
import { translator } from "../src/i18n.ts";
import { makePng } from "../../core/test/png-fixture.ts";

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
      const run = (rest: string[], json = false, lang: "en" | "zh" = "en") => {
        const lines: string[] = [];
        const code = cmdPartner({ t: translator(lang), dataDir: dir, json, rest, print: (s) => lines.push(s) });
        return { code, out: lines.join("\n") };
      };

      // 1. Kit outputs Markdown and JSON (read-only).
      const mdKit = run(["kit"]);
      expect(mdKit.code).toBe(0);
      expect(mdKit.out).toContain("# Ducter Partner Kit (v1)");
      // The kit names this home's real figures folder (the data dir it was given), not ~/.ducter.
      expect(mdKit.out).toContain(join(dir, "figures"));
      expect(mdKit.out).not.toContain("~/.ducter");
      const jsonKit = run(["kit"], true);
      expect(jsonKit.code).toBe(0);
      expect(JSON.parse(jsonKit.out).version).toBe(1);
      expect(JSON.parse(jsonKit.out).figuresDir).toBe(join(dir, "figures"));

      // 2. Prepare and install a custom pastel clay figure pack (safe to run repeatedly).
      const figSrc = join(dir, "owl-pack");
      mkdirSync(figSrc);
      writeFileSync(join(figSrc, "figure.json"), JSON.stringify({ name: "Owl", air: "Quiet", optical: 1.0, tint: "none" }));
      writeFileSync(join(figSrc, "idle.png"), VALID_PNG);

      expect(run(["figures", "validate", figSrc]).code).toBe(0);
      expect(run(["figures", "check", figSrc]).out).toContain("The figure Owl checks out");
      expect(run(["figures", "check", figSrc], false, "zh").out).toContain("样子 Owl 没问题");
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
      expect(listedObj.invalid[0].reason).toContain("transparent");

      const listedText = run(["figures"], false);
      expect(listedText.out).toContain("the pebble stands in");
      expect(listedText.out).toContain("bad-pack");
      expect(listedText.out).toContain("keeps its own colours");
      const listedZh = run(["figures"], false, "zh");
      expect(listedZh.out).toContain("先由小石子代替");
      expect(listedZh.out).toContain("你加的样子");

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
            starters: [{ zh: "理一下本周选题", en: "Plan this week's topics" }],
          },
        }),
      );

      expect(run(["validate", bpFile]).code).toBe(0);
      expect(run(["check", bpFile]).out).toBe("The partner file for Studio checks out.");
      const firstImport = run(["import", bpFile], true);
      expect(firstImport.code).toBe(0);
      expect(JSON.parse(firstImport.out)).toMatchObject({
        ok: true,
        action: "created",
        partner: { name: "Studio", figure: "owl", look: "plum", profile: { style: "Direct and editorial" } },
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
          },
        }),
      );
      const secondImport = run(["import", bpFile], true);
      expect(secondImport.code).toBe(0);
      expect(JSON.parse(secondImport.out)).toMatchObject({
        ok: true,
        action: "updated",
        partner: { name: "Studio", figure: "owl", profile: { style: "Warm and editorial" } },
      });
      expect(run(["import", bpFile], false, "zh").out).toContain("已更新 Studio。");

      // Strict `create` still rejects duplicate names cleanly.
      const dup = run(["create", bpFile], true);
      expect(dup.code).toBe(1);
      expect(JSON.parse(dup.out)).toEqual({ ok: false, error: "taken" });
      expect(run(["create", bpFile]).out).toBe("Couldn't add Studio: another partner already has that name.");

      // D-PENDING (f): a file with the first partner's name may set its look, never a profile.
      const firstFile = join(dir, "first.json");
      writeFileSync(firstFile, JSON.stringify({ name: "Ducter", look: "sky", profile: { style: "Pirate" } }));
      const refused = run(["import", firstFile]);
      expect(refused.code).toBe(1);
      expect(refused.out).toContain("Ducter is your first partner");
      expect(run(["import", firstFile], false, "zh").out).toContain("Ducter 是你的第一个伙伴");
      writeFileSync(firstFile, JSON.stringify({ name: "Ducter", look: "sky" }));
      expect(run(["import", firstFile]).code).toBe(0);

      // D-PENDING (e): a profile.tint is refused with the six looks named.
      writeFileSync(firstFile, JSON.stringify({ name: "Tinted", profile: { tint: { hue: 140, sat: 0.4 } } }));
      const tinted = run(["check", firstFile]);
      expect(tinted.code).toBe(1);
      expect(tinted.out).toContain("six looks");

      // Every line said through the i18n tables: no English left in zh's own lines.
      expect(run(["help"], false, "zh").out).toContain("伙伴套件");
      expect(run(["nope"], false, "zh").out).toContain("没有「nope」");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
