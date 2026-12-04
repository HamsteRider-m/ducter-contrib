// D-PENDING (research/266): a Keep whose rules live in a file in a repository. hel's older records
// (the PR babysitter helper, the review loop, the weekly routine: packages/core/test/fixtures), the
// babysitter exported as `ducter keep export` prints it, committed to nowledge-co/mem, adopted after
// one Go, then a later commit that narrows its cap a day (applied, with its line among the rounds).
// DEMO_SPEC_WAIT=go adds a widening commit that waits for the keeper's Go; =broken one that doesn't
// read. The file is read through a fake: never this machine's gh, never GitHub.
//   DUCTER_PORT=7266 DUCTER_DATA_DIR=$(mktemp -d) bun apps/web/demo-keep-spec.ts
// then open /app#keep=<id>/full (the id is printed).
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SpecReader } from "@ducter/core/src/keep-specs.ts";
import { seedOld } from "@ducter/core/test/fixtures/keeps-old.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const dataDir = process.env.DUCTER_DATA_DIR || join(mkdtempSync(join(tmpdir(), "ducter-demo-keep-spec-")), "data");
mkdirSync(dataDir, { recursive: true });
seedOld(dataDir);
const REPO = "nowledge-co/mem";
const PATH = ".ducter/keeps/pr-babysitter.md";
// The commits that touched the file, newest last (real-looking 40-hex shas, by the author).
const commits = ["9f3c2a1e7b4d6058a1c2e3f4a5b6c7d8e9f0a1b2", "4be0c1d2e3f405162738495a6b7c8d9e0f1a2b3c", "c71d0e5f2a3b4c5d6e7f8091a2b3c4d5e6f70812"];
let text = "";
let commit = "";
const sha = () => new Bun.CryptoHasher("sha1").update(`blob ${Buffer.byteLength(text)}\0${text}`).digest("hex");
const specRead: SpecReader = {
  blob: async () => ({ state: "ok", sha: sha() }),
  read: async () => ({ state: "ok", sha: sha(), text, commit, author: "wey-gu" }),
};
const core = startCore({ dataDir, push: false, ooSource: noOo, hostname: process.env.DUCTER_HOST || "127.0.0.1", keeps: { endAsk: async () => ({ none: true }), specRead, specEveryMs: 3_600_000 } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
const k = core.keeps!.all().find((x) => x.from.kind === "helper" && x.life === "on")!;
const ex = core.keepSpecs!.exportText(k.keepId);
if (!ex.ok) throw new Error(ex.error);
text = ex.text;
commit = commits[0]!;
const plan = await core.keepSpecs!.plan(REPO, PATH);
if (!plan.ok) throw new Error(plan.error);
const bound = await core.keepSpecs!.adopt(REPO, PATH, undefined, plan.plan.sha);
if (!bound.ok) throw new Error(bound.error);
text = ex.text.replace("a-day: 10", "a-day: 6");
commit = commits[1]!;
console.log(`[demo] reconcile: ${await core.keepSpecs!.reconcile(k.keepId)}`);
const wait = process.env.DEMO_SPEC_WAIT;
if (wait === "go" || wait === "broken") {
  text = wait === "go" ? text.replace("a-day: 6", "a-day: 15") : text.replace("a-day: 6", "a-day: 99");
  commit = commits[2]!;
  console.log(`[demo] reconcile: ${await core.keepSpecs!.reconcile(k.keepId)}`);
}
console.log(`[demo] keep spec at http://127.0.0.1:${core.port}/app (data: ${dataDir})`);
console.log(`[demo] keep ${k.keepId}`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
