// #304/#309 shots: one message with the leftovers a replaced early open used to leave
// (before), and the one task and one line it leaves now (after); plus the truthful wording a
// partially refused report gets. Demo data only: the core's own filters decide what is drawn.
import type { Bodies, SubjectCard } from "@ducter/protocol";
import type { CoreApi } from "@ducter/protocol/src/internal.ts";

export async function seedTaskOpen(core: CoreApi, zh: boolean, tick: () => Promise<void>, phase: string) {
  const log = core.log;
  const said = (z: string, e: string) => (zh ? z : e);
  const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: said("先修一下下载页，再看看发版说明。", "Fix the download page first, then look at the release notes.") } });
  log.append({ stream: "channel", origin: "partner", kind: "ack", body: { jobId: "job_304", text: said("好，我开一个任务去修下载页。", "On it. I'm opening a task for the download page."), replyTo: u.seq } });
  const at = new Date().toISOString();
  log.append({ stream: "task:t_download", origin: "partner", kind: "task_open", body: { taskId: "t_download", title: said("修下载页", "Fix the download page"), place: { kind: "repo", device: "MacBook", repoPath: "~/dev/site", branch: "ducter/download-fix", baseBranch: "main" }, harness: "claude-code", brief: said("修下载页的按钮。", "Fix the download button.") } });
  core.tasks.setState("t_download", "working", "hot");
  const card = (key: string, taskId: string, title: string, state: SubjectCard["state"], line: string): SubjectCard => ({ key, msgSeq: u.seq, title, state, line, taskId, at });
  if (phase === "before") {
    // The old conversation under one message: three replaced early opens, each its own card and
    // cancelled line, and the report that said two files were attached when none were.
    for (const [i, title] of [said("修下载页", "Fix the download page"), said("下载页的按钮", "Download button"), said("下载页链接", "Download link")].entries()) {
      const id = `early_${i + 1}`;
      log.append({ stream: `task:${id}`, origin: "system", kind: "task_open", body: { taskId: id, title, place: { kind: "none" }, harness: "claude-code", brief: "" } });
      core.tasks.setState(id, "dropped", "archived", "not started");
      log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card(`task:${id}`, id, title, "failed", "not started") } });
      log.append({ stream: "channel", origin: "partner", kind: "job_status", body: { jobId: `job_early_${i + 1}`, text: `${title}: not started`, state: "failed", taskId: id } });
    }
    log.append({ stream: "channel", origin: "partner", kind: "job_status", body: { jobId: "job_304", text: said("修下载页", "Fix the download page"), state: "running", taskId: "t_download" } });
    log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card("task:t_download", "t_download", said("修下载页", "Fix the download page"), "working", said("改了按钮的链接，在跑检查", "Changed the button's link; checks running")) } });
    log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: said("两份报告都在下面。", "Both reports are below."), replyTo: u.seq } });
  } else {
    // After: one task, one line, and a report that says one file did not arrive.
    log.append({ stream: "channel", origin: "partner", kind: "job_status", body: { jobId: "job_304", text: said("修下载页", "Fix the download page"), state: "working", taskId: "t_download" } });
    log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card("task:t_download", "t_download", said("修下载页", "Fix the download page"), "working", said("改了按钮的链接，在跑检查", "Changed the button's link; checks running")) } });
    log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: said("notes.md 没能附上，因为它不在任务能发的位置；我让任务把它放到能发的地方再发一次。", "notes.md could not be attached because it is outside where the task may show files; I've asked the task to put it somewhere it can send."), replyTo: u.seq } });
  }
  await tick();
}
