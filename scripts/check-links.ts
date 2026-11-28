// Every relative link in the repo's Markdown resolves to a file or folder that exists.
//   bun scripts/check-links.ts [root]   # exit 1 and list the broken links
// Checks [text](target) and <img src="target">, outside code fences and inline code.
// URLs and mail links are skipped, except the public words gate's (D681): a
// `https://ducter.ai/docs/<slug>` link must name a docs page that exists, its `#anchor` must
// match one of the page's headings (slugs as GitHub and the site make them), and README.md may
// never link a user doc as `docs/<page>.md` — user docs go to the site, builder material stays
// in the repo. A "#fragment" pointing into a Markdown file (or the same page) must match one of
// its headings, slugged the way GitHub does it.
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// An optional root, so the check can run against a copy in a temp dir (the failure demo).
const root = process.argv[2] ? resolve(process.argv[2]) : resolve(import.meta.dir, "..");
const listed = Bun.spawnSync(
  ["git", "ls-files", "--cached", "--others", "--exclude-standard", "*.md"],
  { cwd: root },
);
const files = listed.stdout.toString().split("\n").filter((f) => f && existsSync(join(root, f)));

const slugs = new Map<string, Set<string>>();
async function anchors(abs: string): Promise<Set<string>> {
  let set = slugs.get(abs);
  if (set) return set;
  set = new Set();
  const seen = new Map<string, number>();
  let fence = false;
  for (const line of (await Bun.file(abs).text()).split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = !fence && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!h) continue;
    const text = h[1]!.replace(/`/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
    const base = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    set.add(n ? `${base}-${n}` : base);
  }
  slugs.set(abs, set);
  return set;
}

const LINK = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|<img[^>]*\ssrc="([^"]+)"/g;
// The public words gate (AGENTS.md, D681): a user doc on the README or the site is
// `https://ducter.ai/docs/<page>`, never `docs/<page>.md`; each site link resolves to the docs
// page, and its #anchor to one of the page's headings.
const DOCS_URL = /^https:\/\/ducter\.ai\/docs\b(?:\/([a-z0-9][a-z0-9-]*))?(?:#([^)\s]*))?$/i;
const README_DOCS_FILE = /^(?:\.\/)?docs\/[a-z0-9-]+\.md(?:#[^)\s]*)?$/i;
const broken: string[] = [];

for (const file of files) {
  const text = await Bun.file(join(root, file)).text();
  let fenced = false;
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const bare = line.replace(/`[^`]*`/g, (code) => " ".repeat(code.length));
    for (const m of bare.matchAll(LINK)) {
      const target = m[1] ?? m[2];
      const docs = DOCS_URL.exec(target ?? "");
      if (docs) {
        const page = docs[1] ?? "README"; // the docs index is docs/README.md (Linux is case-sensitive)
        const abs = join(root, "docs", `${page}.md`);
        if (!existsSync(abs)) broken.push(`${file}:${i + 1}: ${target} (no such docs page)`);
        else if (docs[2] && !(await anchors(abs)).has(decodeURIComponent(docs[2]!).toLowerCase()))
          broken.push(`${file}:${i + 1}: ${target} (no such heading)`);
        continue;
      }
      if (file === "README.md" && target && README_DOCS_FILE.test(target))
        broken.push(`${file}:${i + 1}: ${target} (a user doc links to the site, not to docs/)`);
      if (!target || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) continue;
      const [rawPath, frag] = target.split("#") as [string, string | undefined];
      const path = decodeURIComponent(rawPath.split("?")[0]!);
      const abs = !path ? join(root, file) : path.startsWith("/") ? join(root, path) : join(root, dirname(file), path);
      if (!existsSync(abs)) broken.push(`${file}:${i + 1}: ${target}`);
      else if (frag && abs.endsWith(".md") && !(await anchors(abs)).has(decodeURIComponent(frag).toLowerCase()))
        broken.push(`${file}:${i + 1}: ${target} (no such heading)`);
    }
  }
}

if (broken.length) {
  console.error(`${broken.length} broken relative link(s):\n${broken.join("\n")}`);
  process.exit(1);
}
console.log(`links ok: ${files.length} Markdown files`);
