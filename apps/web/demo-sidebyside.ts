// D685 (D677 (2), research/249 §root cause 2): the three tasks a builder watches while
// steering them: one refactoring a settings page and about to open its PR (working), one following
// a PR that is out of CI and wants a hand (needs you), one whose PR merged (done). Closes the
// window's side-by-side columns for the shots; the set itself is the device's (localStorage).
//   DUCTER_PORT=7678 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-sidebyside.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { Bodies, OwnedSeen, Place } from "@ducter/protocol";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const persona = { id: "default", name: "Ducter", identity: "" };
let shift = 0;
const clock = { now: () => Date.now() + shift, setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms), clearTimeout: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
const core = startCore({ persona, push: false, ooSource: noOo, clock, hostname: process.env.DUCTER_HOST || "127.0.0.1", work: { exec: async () => ({ exitCode: 1, stdout: "", stderr: "demo" }) } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const MIN = 60_000;
const at = async (ms: number) => {
  await Bun.sleep(20);
  shift = ms;
};
const REPO = "/Users/weyl/dev/nowledge-mem";
const ev = (id: string, b: Omit<Bodies["task_event"], "taskId">) => log.append({ stream: `task:${id}`, origin: "task", kind: "task_event", body: { taskId: id, ...b } });
const say = (id: string, text: string) => ev(id, { role: "assistant", text });
const tool = (id: string, name: string, input: unknown, output = "") => ev(id, { role: "tool", tool: { name, input, output, ok: true } });
const report = (id: string, state: Bodies["report"]["state"], summary: string, pr: string) =>
  log.append({ stream: `task:${id}`, origin: "task", kind: "report", body: { taskId: id, state, summary, questions: [], evidence: [{ kind: "url", label: "PR", ref: `https://github.com/${pr.replace("#", "/pull/")}` }] } });
const open = (id: string, title: string, brief: string, harness: string, branch: string) => {
  const place = { kind: "repo", device: "local", repoPath: REPO, worktree: `/Users/weyl/ducter/worktrees/nowledge-mem/${branch.split("/").at(-1)}`, branch, baseBranch: "main", hasRemote: true } as Place;
  log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "nowledge-mem", place, harness, model: harness === "codex" ? "gpt-5.5" : "opus", language: zh ? "zh" : "en", brief } as Bodies["task_open"] });
};
const pr = (id: string, ref: string, state: string, seen: OwnedSeen) =>
  log.append({ stream: `task:${id}`, origin: "system", kind: "owned_news", body: { taskId: id, pr: ref, news: [], facts: [{ kind: "ci", passed: 12, total: 12 }], seen: { ...seen, state } } });

const A = "tA", B = "tB", C = "tC", D = "tD";
await at(-(42 * MIN));
open(A, w("重构 Access Anywhere 设置页", "Refactor the Access Anywhere settings"), w("把三个设置 issue 合成一页，开一个 PR。", "Put the three settings issues on one page, in one PR."), "claude-code", "ducter/11115-11108-11156");
log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("把 Access Anywhere 的三个设置 issue 一起做了，开一个 PR。", "Do the three Access Anywhere settings issues together, in one PR.") } });
core.tasks.setState(A, "working", "hot");
say(A, w("先读三个 issue 和现在的设置页。", "Reading the three issues and the settings page as it is first."));
tool(A, "Bash", { command: "gh issue view 11115 --repo nowledge-co/mem" }, "Access Anywhere: put remote access switches on one page");
tool(A, "Read", { file_path: `${REPO}/web/src/settings/AccessAnywhere.tsx` });
ev(A, { role: "assistant", text: "", thinking: [w("三个改动都落在 settings 下，合成一页最干净。", "All three land under settings; one page is cleanest.")] });
say(A, w("计划：开关合到一页，隧道状态换成人话，关于页修两处。", "Plan: the switches on one page, the tunnel state in words, two About fixes."));
await at(-(28 * MIN));
tool(A, "Edit", { file_path: `${REPO}/web/src/settings/AccessAnywhere.tsx` }, "ok");
tool(A, "Bash", { command: "pnpm -C web test settings" }, "Test Files 9 passed");
pr(A, "nowledge-co/mem#11230", "open", { state: "open", at: new Date(clock.now()).toISOString(), standing: { at: new Date(clock.now()).toISOString(), checks: { total: 12, passed: 12, failed: [], pending: [] }, approvedBy: ["hawkingrei"], merge: "clean" } });
say(A, w("PR #11230 开了，CI 全过，等复审。", "PR #11230 is up; CI is green, waiting for review."));

await at(-(18 * MIN));
open(B, w("接手 Mem 设置页 PR #11389", "Take over the Mem settings PR #11389"), w("接手 #11389，跟到合并。", "Take over #11389 and follow it to merge."), "codex", "ducter/11389-settings");
core.tasks.setState(B, "needs_you", "hot");
say(B, w("看了一眼 #11389：Windows 那条检查没过，另外两个地方要改。", "Looked at #11389: the Windows check failed, and two places need changing."));
tool(B, "Bash", { command: "gh pr checks 11389 --repo nowledge-co/mem" }, "Windows  fail  2m");
pr(B, "nowledge-co/mem#11389", "open", { state: "open", at: new Date(clock.now()).toISOString(), standing: { at: new Date(clock.now()).toISOString(), checks: { total: 12, passed: 11, failed: ["Windows"], pending: [] }, awaiting: ["hawkingrei"] } });
log.append({ stream: `task:${B}`, origin: "task", kind: "task_event", body: { taskId: B, role: "assistant", text: w("Windows 那条失败是测试里的路径写死了。要我直接修，还是等 #11230 合了再 rebase？", "The Windows failure is a hard-coded path in the test. Shall I fix it now, or wait for #11230 and rebase?") } });
log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d_11389", taskId: B, question: w("Windows 那条失败，要先修吗？", "The Windows failure: fix it first?"), goLabel: w("直接修", "Fix it"), holdLabel: w("等 #11230", "Wait for #11230"), defaultOption: "hold", reversible: true } });

await at(-(9 * MIN));
open(C, w("修 Mem 首次连接的 403", "Fix the 403 on Mem's first connect"), w("修首次连接的 403。", "Fix the 403 on first connect."), "claude-code", "ducter/11302-403");
core.tasks.setState(C, "done", "cold");
say(C, w("403 是设备令牌还没写下就先请求了。补了一个等待。", "The 403 was a request before the device token was written. Added a wait."));
report(C, "done", w("修好了：#11302 已合并，首次连接不再 403。", "Fixed: #11302 merged; first connect no longer 403s."), "nowledge-co/mem#11302");
pr(C, "nowledge-co/mem#11302", "merged", { state: "merged", at: new Date(clock.now()).toISOString() });

await at(-(3 * MIN));
open(D, w("读一下 Tide 的失败日志", "Read Tide's failure log"), w("读日志，找原因。", "Read the log and find the cause."), "codex", "ducter/tide-log");
core.tasks.setState(D, "blocked", "hot");
say(D, w("日志看了一半，先等下一轮跑完。", "Halfway through the log; waiting for the next run."));

void (async () => {
  // Nothing moves after the first frame: the shots are of one calm moment.
})();
console.log(`[demo-sidebyside] ${core.url.replace("ws://", "http://").replace("/ws", "/app")} · ${zh ? "zh" : "en"}`);
