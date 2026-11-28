// The public words gate's README checks (D681, research/251 §3.3): `bun test` runs them against
// the real README; the same check on deliberately broken texts proves it catches what it is for.
// See scripts/readme-check.ts for why each line is held.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkReadme } from "./readme-check.ts";

const README = join(import.meta.dir, "..", "README.md");

describe("README: the public words gate (D681)", () => {
  test("the hero is a <picture> with both light and dark, clay art stays, value before specs", () => {
    const problems = checkReadme(readFileSync(README, "utf8"));
    if (problems.length) console.error(problems.join("\n"));
    expect(problems).toEqual([]);
  });

  test("the check catches what it is for", () => {
    expect(checkReadme("no picture anywhere\n## Get it\n## How it goes\n").length).toBeGreaterThan(0);
    expect(checkReadme('<picture><img src=".github/readme/hero-light.webp"></picture>\n\n## How it goes\n## Get it\n').join("\n")).toContain("hero-dark.webp");
    expect(checkReadme('<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/hero-dark.webp"><img src=".github/readme/hero-light.webp"></picture>\n\n## How it goes\n## Get it\n').join("\n")).toContain("no apps/site/public/art/");
    expect(checkReadme('<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/hero-dark.webp"><img src=".github/readme/hero-light.webp"></picture>\n<img src="apps/site/public/art/ducter_idle-160.webp">\n\n## Get it\n## How it goes\n').join("\n")).toContain("before");
    expect(checkReadme('<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/hero-dark.webp"><img src=".github/readme/hero-light.webp"></picture>\n<img src="apps/site/public/art/ducter_idle-160.webp">\n\n## How it goes\n## Get it\n')).toEqual([]);
  });
});