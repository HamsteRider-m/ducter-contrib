// D692 (issue #278): 装 cua-driver / Install cua-driver from the 用电脑 card — the Go says
// what will run, progress rides the devices frame, and the same words exist on the Mac.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { computeruse as words } from "../src/i18n-computeruse.ts";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("the web card sends the one op and shows the Go, progress, failure and done states", () => {
  const cu = src("computer-use.tsx");
  // The Go: the exact command Cua's official installer runs, then 安装.
  expect(cu).toContain('export const CUA_INSTALL_CMD = `/bin/bash -c "$(curl -fsSL https://cua.ai/driver/install.sh)" -- --no-connect --no-test --no-modify-path`;');
  expect(cu).toContain('send({ t: "cua_setup", op: "install" }');
  expect(cu).toContain('send({ t: "cua_setup", op: "cancel" }');
  expect(cu).toContain("const cua = A.cua;");
  // The same command core runs (one truth, both sides).
  const core = readFileSync(new URL("../../../packages/core/src/cua-setup.ts", import.meta.url), "utf8");
  expect(core).toContain(cu.match(/export const CUA_INSTALL_CMD = `([^`]*)`;/)?.[1] ?? "");
  // The small View on GitHub link stays.
  expect(cu).toContain('href={CUA_GITHUB}');
  expect(cu).toContain('export const CUA_GITHUB = "https://github.com/trycua/cua";');
});

test("the Go's question is the card's heading, and only a Mac is offered the installer", () => {
  const cu = src("computer-use.tsx");
  // D692 (the lead's review): the ask at the shared Go card's heading weight, not a small line.
  expect(cu).toContain('<div class="cua-ask">{t("computeruse.cua.ask", dv.name)}</div>');
  const css = readFileSync(new URL("../static/app.css", import.meta.url), "utf8");
  const rule = /\.cua-ask \{([^}]*)\}/.exec(css)?.[1] ?? "";
  for (const tok of ["font-family: var(--ask-face)", "font-size: var(--ask-size)", "font-weight: var(--ask-weight)"]) expect(rule, tok).toContain(tok);
  // A Linux computer never offers it: CuaDriver is a Mac app.
  expect(cu).toContain('if (dv.kind !== "laptop" && dv.kind !== "mini") return null;');
});

test("the app keeps the cua state from the devices frame", () => {
  const app = src("app.ts");
  expect(app).toContain("cua?: Extract<ServerFrame, { t: \"devices\" }>[\"cua\"];");
  expect(app).toContain("this.cua = f.cua;");
});

test("the worker says where to install it instead of offering the Go", () => {
  const cu = src("computer-use.tsx");
  expect(cu).toContain("dv.home ? <CuaInstall dv={dv} /> : <div class=\"small sub\">{t(\"computeruse.cua.worker\")}</div>");
});

test("every new word exists in zh and en, and on the Mac's table", () => {
  const go = readFileSync(new URL("../../desktop/internal/i18n/computeruse.go", import.meta.url), "utf8");
  for (const lang of ["zh", "en"] as const)
    for (const [k, v] of Object.entries(words[lang]))
      // The web's `spoken(label, about)` needs an about; the Mac's Role().Label is the visible words.
      if (k.startsWith("computeruse.cua.") && !k.endsWith("About")) {
        expect(go.includes(`"${k}"`), `${lang} key ${k}`).toBe(true);
        expect(go.includes(JSON.stringify(v).slice(1, -1)), `${lang} ${k}`).toBe(true);
      }
});