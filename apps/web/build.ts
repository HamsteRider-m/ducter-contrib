// Builds the phone client into apps/web/static (committed, so core serves it with no build step
// and the compiled `ducter` binary embeds it). `bun run apps/web/build.ts`; test/build.test.ts
// fails when the committed bundle is older than src.
import { dirname, join } from "node:path";

const here = import.meta.dir;

export async function buildWeb(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [entry, name] of [
    ["src/main.tsx", "app.js"],
    ["src/sw.ts", "sw.js"],
  ] as const) {
    const r = await Bun.build({
      entrypoints: [join(here, entry)],
      target: "browser",
      format: "esm",
      minify: true,
      sourcemap: "none",
      tsconfig: join(here, "tsconfig.json"),
      define: { "process.env.NODE_ENV": '"production"' },
    });
    if (!r.success) throw new AggregateError(r.logs, `build of ${entry} failed`);
    out[name] = await r.outputs[0]!.text();
  }
  // D242: pdf.js (Mozilla, Apache-2.0) draws a PDF's pages inside the viewer. Its prebuilt
  // modules are copied as they ship (about 1.7 MB together), loaded only when a PDF opens.
  // Resolved as a module: a workspace install may hoist it to the repo's node_modules (CI does).
  const pdfjs = dirname(Bun.resolveSync("pdfjs-dist/build/pdf.min.mjs", here));
  out["pdf.js"] = await Bun.file(join(pdfjs, "pdf.min.mjs")).text();
  out["pdf.worker.js"] = await Bun.file(join(pdfjs, "pdf.worker.min.mjs")).text();
  // #326: mermaid (MIT, pinned to 11.x to avoid EPL-2.0 elkjs) draws ```mermaid blocks locally
  // under strict CSP, loaded on demand only when a view contains a diagram.
  const mermaidJs = Bun.resolveSync("mermaid/dist/mermaid.min.js", here);
  out["mermaid.js"] = await Bun.file(mermaidJs).text();
  return out;
}

if (import.meta.main) {
  const files = await buildWeb();
  for (const [name, text] of Object.entries(files)) {
    await Bun.write(join(here, "static", name), text);
    console.log(`apps/web/static/${name}  ${(text.length / 1024).toFixed(1)} KB`);
  }
}
