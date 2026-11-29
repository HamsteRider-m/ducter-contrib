// D706 (#294, HamsteRider-m, Phase 2): a demo core for shooting 点选 / Point in
// the opened task's workbench › Preview. One opened task serves a real dev
// server (a tiny fixture site, demo-point2-site.html) through the real preview
// proxy: the client's Point toggle asks the home, the proxy injects the overlay
// into the fixture's HTML while Point is on, and the pins become chips in the
// task's composer. The runner stands in for the task's computer (its workbench
// ops name the fixture's port; its page route is "here").
//   DUCTER_PORT=7996 DUCTER_DATA_DIR=/tmp/x DUCTER_SHOT=<out dir> DEMO_LANG=zh bun apps/web/demo-point2.ts
// Prints FIXTURE_PORT=... and READY; the driver visits #task=t_shop/full.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Runner, WbAnswer, WbRequest } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const title = zh ? "把结账页的合计改大一点" : "Make the checkout total bigger";

// The task's own dev server: the fixture site, the same page at every path (a
// tiny SPA), so the preview keeps working wherever the page navigates.
const fixture = readFileSync(join(import.meta.dir, "demo-point2-site.html"), "utf8");
const page = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response(fixture, { headers: { "content-type": "text/html; charset=utf-8" } }) });
console.log(`FIXTURE_PORT=${page.port}`);

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan" }], kind: async () => "laptop" },
});
const runner = stubRunner(core) as Runner;
runner.send = async (taskId: string) => ({ delivered: "prompted" as const });
runner.workbench = async (_taskId: string, req: WbRequest): Promise<WbAnswer> => {
  if (req.op === "ports") return { op: "ports", ports: [{ port: page.port!, via: "said", title: "Fika Corner · 今日特调" }] };
  throw Object.assign(new Error("outside"), { code: "outside" as const });
};
runner.pageRoute = () => ({ here: true });
core.setRunner(runner);
core.setPartner({ onTrigger() {} });

core.log.append({
  stream: "task:t_shop",
  origin: "partner",
  kind: "task_open",
  body: { taskId: "t_shop", title, project: "fika-site", place: { kind: "repo", device: "local", repoPath: "/Users/demo/fika-site", branch: "ducter/t_shop", baseBranch: "main" }, harness: "claude-code", model: "haiku", brief: title, origin: "partner" },
});

console.log(`demo-point2 ready on :${process.env.DUCTER_PORT ?? "?"} (${zh ? "zh" : "en"})`);
console.log("READY");