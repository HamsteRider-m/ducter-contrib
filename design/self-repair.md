# Self-repair: what fails, who mends it, what the person sees (D473)

> Evidence: research/205 (one real home, 13 days: 8 failed task starts, all reached the person,
> none mended; 2,866 failed watch reads nobody counted). Built: the start and stall ladder in
> core (`packages/core/src/mend.ts`), the hand-over to the partner (`packages/partner/src/render.ts`
> `renderMend`), the quiet steps line, and `ducter repairs`. The rest of this note is design;
> what isn't built is in `todo.md` with its trigger.

## Who, and what they feel

- **The heavy developer** hands off ten things and walks away. Before: a task 没能开始 because
  a folder was on another computer; they find out an hour later and have to ask why. After:
  they never see it; at most a quiet line in that task's steps says Ducter cloned the code on
  the server first. 放心: silence means it worked, not that nobody looked.
- **The consumer user** never learns the words folder, clone, session, harness. When Ducter
  truly can't go on, the partner asks once, in one line, with the one thing they can do (which
  folder, sign in on that computer), and nothing else.
- **The fresh user** meets this feature only by not meeting it.

## Taxonomy

Five classes, by where the failure happens. Each row says whether a retry is safe (nothing went
out yet), which rungs apply, and who acts at each.

| Class | Failures | Idempotent? | Rungs |
|---|---|---|---|
| **Start** (never ran) | no folder; no copy of the repository; a clone that failed; git busy (a lock); the computer away or the wrong one; its agent missing or signed out (D363), or refusing to run as root, or exiting the moment it starts (D549); its limit out (D297) | Yes: nothing ran, nothing went out | retry, repair, rethink, ask; a cause that holds there goes straight to rethink (D549). **Built** (limit: D297's own) |
| **Mid-run** (it ran) | an answer or words its session can't come back to take (#363: its agent gone from that computer; failed with `cant.resume`, the answer held); the agent's process gone (crash, restart); a stuck loop (a long round is never judged stuck from the time alone: D481 hands its facts to the partner, `cls: "round"`, never shown as mending or counted as a failure); context overflow (compaction failed); tool errors; a phone or computer that went away (D293's grace); a network blip; the limit mid-turn (D297) | **No**: it may have sent, posted or paid; never resend a turn blindly | resume from the session or checkpoint (built: recovery, principle 13); hand over (D297, D446); the stall rule's nudge then **rethink** (built, D473); ask |
| **Finish** | claims done but isn't (D450's checks, `done?`'s ref check) | n/a | the task sent back by the partner (built); asked when it needs judgment |
| **Partner** | its turn stuck; its harness session gone; the prompt cache expired; a tool call failing; a Bridge or connector error; update all failing; a bad turn (D462's promise-only line) | Its outgoing messages: yes by D106's outbox; its turns: re-run only before anything went out | the turn watchdog (10 min, interrupt); a gone session rebuilt from the Log (principle 1); D435's hold and re-run; D402's back-off and stop for a watched account; D462's settling line. **Counting** is D473's (below) |
| **Data and state** | a Log inconsistency; a duplicate open (D472); a card out of step with the runner | n/a | repaired at the source (D472); invariants checked by the soak (`packages/soak`) |

Outward actions are never in a retry: D61's floor and D106's write-ahead outbox hold for every
rung. A rung that would repeat a send is not a rung.

## The ladder

Cheapest first; each rung is one `mend` event on the task's stream, logged before it is tried
(the write-ahead record), so a crash mid-rung never repeats it and `ducter repairs` can count it.

1. **Retry** (start class only): the same start again, fresh, after a short wait: 5 s for "went
   wrong as it started", 30 s for a busy repository, 60 s for a computer that went away. The
   place is asked again (D395's 再试一次), so a computer that came back or another that has the
   code is found.
2. **Prepare the place**, the way the card's buttons would: fetch the code where the work was put
   (拉一份到这里, when the task recorded which repository: its clone, its to-do, its
   `place.remote`), clear the lock git left (清掉旧的再试, only while no git runs), then the
   retry. **Never a move by Ducter alone (D477):** a copy on another computer (在 X 上做) is a fact
   in the hand-over and a button on the card, not a rung; the person's recorded word on where
   (`task_open.bound`) holds every rung. Not by Ducter alone either: an agent that can't start
   (its program or sign-in: the partner picks another agent; signing in is the person's, D363), a
   clone that failed, a folder that isn't there with no repository recorded (which repository a
   folder name means is the partner's judgment from [devices], never a name match in code).
3. **Rethink** (the partner): a typed hand-over with the cause, the computer, the path, what was
   tried, what is still possible, and the facts (D477: the agent and where it ran, how long it
   ran, the tool calls that ended, its last words, the person's recorded word on where). The
   partner judges what code doesn't: the repository the person meant, another agent, another
   computer the person allows. It opens the work again with `replaces` (which carries the person's
   word) on a repository (`place.remote`, never a guessed path) or another agent or computer, and
   Ducter sets the task it names in `replaces` aside (superseded, when it had failed; a finished one leaves On hand, D478) so On hand
   keeps no failure that was mended (D479: by the recorded `replaces`, no longer by titles that
   look alike; D747: on the real open, whatever its origin, once per open, the same partner's
   task only, and a routine's safe retry records it too). A task that couldn't start on its place is never sent back to that same place:
   task_send checks the place first, as task_open does, and when it still doesn't hold the partner
   hears the facts and opens the work again with `replaces` (D479). A stall comes here directly with the same facts, never classified by a threshold: the
   partner judges whether it did the work and only didn't report, stopped partway, or never really
   started, and sends one clear next step, switches its agent, or opens it again; it never asks the
   task to redo anything outward.
4. **Ask the person, once** (the partner): the second time a task comes back, or when no other
   way can work: one short line in their language, the one real fix as the choice. No error
   text, no list of what failed.

**A task that ran and can't carry on (#363, D775).** The person's Go (or a reply, or words)
reached a parked task whose session can't come back: its agent isn't on that computer any more,
isn't signed in, or errs as it starts. The card goes failed with the cause (`cant.resume`:
没能接着做 / Couldn't carry on), the answer is held and goes first with the next words that reach
the task, and code never retries it or starts it again from the brief (it ran). The partner hears it
at once, however old the task (no quiet line in the steps: nothing was switched yet; the digest leaves it to the partner's one line): it keeps this same task (`task_switch` to another agent there or a
computer the person allows, then one line to carry on; never `task_open`) and says in one line who
or where it carries on now, since the Go chose what, not who or where; with no other way, one line
with the person's own fix (install or sign in, then Try again). A restart's re-send or a Try again
that meets the same cause tells nobody again. A computer that is away is not this: the answer waits
through D293's grace and goes when it is back.

**A session slow to open (D804).** An agent can answer its opening readbacks late (task
8dnq589f: Claude Code past OAR's fixed 30 s on a resume of a 68 MB transcript, on a Mac at load
60–100; which of the two caused it is inferred). Nothing has reached the agent before those
readbacks, so this rung is safe inside the runner, before anything above: a resume waits 3 min per
readback (a fresh open keeps the runtime's 30 s); one that still runs past it is not waited for
again: a new session of the same agent, model and effort carries on from the brief, every
checkpoint and the last report, with the same 3 min wait, and one line: **接上次的会话太慢，换了个新会话，从保存的进度接着做 / Picking up the
last session took too long; carrying on in a new session from its saved progress**. Never another
agent or model by code. Only when that fails too is the task failed with `cant.why: "slow"`
(**没能接着做：{agent} 在 {computer} 上接上次的会话太慢 / Couldn't carry on: {agent} took too long
to pick up the last session on {computer}**, about 6 min at worst) and handed to the partner as above, told what was
tried and that nothing points at its model or settings. The wait rides `SessionSpec.openWaitMs`
to a patch of OAR's (`openReadbackMs`) until OAR has it.

**Moving it or putting it down (#371, D785).** A code task moves to another computer like
any other (its branch pushed behind the person's Go; the Switch sheet offers the other computers,
and only a folder stays, D142). The computer it leaves may be unable to push (away, its disk gone):
when origin already has the branch at the commit that computer holds, it moves; when origin may be
behind (that computer away, commits or changes not on origin), the move says exactly what would
stay there and waits for a second Go to carry on from origin's commit, and the steps say what
stayed. Nothing moves until the place there is proven (D-PENDING): a move that can't be made there
leaves the task where it was, in its own state, and says so in one line. When the person asks to stop or drop it instead, the partner puts it down through D633's
one end (`task_send` mode `end`): its agent is never woken, a failed task becomes dropped, and the
steps say the person put it down through the partner.

**A cause that holds is never tried again by the same agent there (D549).** Some start failures
are facts of that computer, not luck: its agent refuses to run as root, isn't installed, isn't
signed in, or Ducter there is too old (`SAME_CAUSE_WHYS`). Those skip retry and repair and go
to the partner at once, marked `same`. The hand-over says the same agent there will fail the same
way, so the partner opens the work on another agent there or another computer the person allows.
task_open with `replaces` on that same agent and computer is refused, with the cause. A start
the agent ends at once is one of these failures with the agent's own words: hel's Claude Code as
root (research/225) read as a TypeError before, and was reopened on Claude Code three times.

**Budgets and loop guards** (code, `mend.ts`): two automatic tries per task a day, never the same
one twice; six on the whole home an hour, past which a failure goes straight to the partner
(`budget`); two hand-overs a day for the work, counted across the tasks that replace one another
(`replaces`, D549), then the card and the partner's one question stand;
nothing at all while the person is on that task (they wrote to it or tapped a fix in the last 10
minutes); nothing for a task opened more than a day ago (a restart failing an old task again is left to its card). An errand D372 retries on the smartest is left to D372.

## Silence and telling

| Rung | The person sees | Where |
|---|---|---|
| A retry or repair that works | Nothing. One quiet line in the task's steps, never an error: **第一次没开起来，我又开了一次 / It didn't start the first time, so I started it again** · **{computer} 上还没有这份代码，我先拉一份再开始 / {computer} didn't have the code yet, so I'm cloning it there first** · **改到 {computer} 上开始，那里有这份代码 / Starting on {computer} instead, which has the code** · **清掉 git 留下的锁，再开一次 / Cleared the lock git left behind and started again** | the opened task's steps (full depth, on demand) |
| Handed to the partner | Nothing yet; the steps say **这样开不起来，我换个办法 / That way didn't work, so I'm finding another** (a stall: **它停下了，没说做得怎样，我来看看怎么接着做 / It stopped without saying how it went, so I'm working out how to carry on**) | the steps |
| The partner found another way | Its ack for the new task, if any (and D395's clone line); the old task is gone from On hand | the conversation |
| The partner asks | One line with the fix: an interruption, so it is rare by construction (D453): it spends attention only when no rung could | the conversation; the brief's 待你处理 (D467) |

The card's 没能开始 and its buttons (D395, D415) remain the truth while a task is failed; a
mend that lands within the push batch is never pushed (D372's note). A failure the partner
couldn't fix is a 待你处理 in the brief, with the partner's fix as the button (D467's grammar).

## Waits and what a task owns (D483)

A task that rests is mid-run: the failure that hurts is silence, a wait that can never end or news
that never reaches it (hel, task b7gw6r2e, 6 h 22 min, research/208). Four invariants, in code:

- **A look reads the whole answer.** A check's output is read and evaluated whole (up to 16 MB,
  `CHECK_READ_MAX`); only what is passed on or logged is cut (64 KB, 4 KB, a 200-character summary).
- **A look that can't be evaluated is a fact, not "unmet".** An answer that isn't JSON for its path,
  one too large, or a command that can't run where it looks ends the wait (`cantTell`) and wakes the
  task with what happened, its check and what its last looks saw. Only a computer that is away is
  looked at again (the wait goes on when it is back). A routine's watch backs off as before.
- **Every wait ends, and whoever waits hears why.** A check, event or judged wait with no until of
  its own lasts a day for a task, a week for the partner. When it runs out, the task is told (the
  same facts) and decides: wait again with a look that reads only what it needs, carry on, or report
  needs_input. Code never asks the person; the partner hears the task's report. The keeper of a task
  in rounds (D427) never re-arms a look that ran out or couldn't be read: that is the task's choice;
  the rounds go on as a round at their rhythm, which wakes the task.
- **What a task owns wakes it.** A task declares a pull request it opened or took over
  (`checkpoint.owns`, `owner/repo#123`); Ducter looks at it every 5 minutes where the task works
  (its gh): new comments, reviews, CI ending on the head, a push that isn't one of its checkpointed
  commits, merged or closed (then the watch ends), and another task's report whose evidence names
  the same PR. What is new goes to the task as one message of facts, after its turn when it is in
  one (`owned_news` keeps the cursor across restarts). The partner's `[live]` line says what each
  task owns.
- **Where its PR stands goes with it (D496).** Each look also reads where the PR stands, whenever
  things were written: each reviewer's latest decisive review (a request for changes that still
  stands, with who, when, on which commit and its gist), approvals, reviews asked for, its checks
  by name (passed, failed, pending), and whether it can merge. A standing request for changes is
  told once, the first look included (a review from before the task declared the PR is not
  "old"); a failed check is news before the others end (a merge bot's status may wait on an
  approval and never end). The standing goes with every piece of news, with the task's own wake
  (its wait fired, ran out, can't tell or can't come true) and with its `wait_for` answer, and to
  the partner's `[live]` line as short facts ("changes requested by …, told to the task; checks
  9/10 passed, pending: tide"). Code says GitHub's rule (while a request stands the PR isn't
  approved, so a wait for its merge can't come true); the task judges what to do within its
  brief, and the person hears only what the task reports. The first look comes 30 s after a PR is
  declared; news held for a turn goes a minute after it.

A resume refused because the session store spells the folder differently (agy lists a workspace
URI, percent-encoded) is a start that lost its session; the directory's identity now holds every
spelling (raw, percent-encoded, a file URI, NFC/NFD), in a patch to OAR until OAR has it.

## The partner's own robustness

- **Its reply is never lost or doubled**: D106's outbox (pending, sending, sent) for every
  outgoing operation; D470 shows one line per delivered reply.
- **A stuck turn**: the turn watchdog interrupts after 10 minutes of silence; the message waits
  for the next turn. **Its session gone**: a stream that ends with nothing drops and rebuilds the
  session from the Log (principle 1: sessions are caches). **Its agent failing the turn**: D435
  holds it, runs it again at the reset or on another agent.
- **Cache expiry** is not a failure: principle 4's re-cut.
- **It hears its own tasks' failures**: a task that never started, or stopped without a report,
  reaches it as a typed hand-over (D473) instead of waiting for the person to ask.
- **Owed** (todo): a partner turn that times out is not yet re-run by itself; a watchdog for the
  partner's process as a whole (outside the turn) is the supervisor's (launchd, systemd).

## Observability for the builder

`ducter repairs [--weeks N] [--json]` (D473, `packages/core/src/mend-week.ts`) counts from the
Log, per UTC week: failures by class (couldn't start, stalled); how each ended (Ducter mended it
by itself, the partner found another way, it reached the person: they wrote, tapped a fix, or it
is still failed); hand-overs and the guard's holds; each repair tried and how often it worked;
start failures by cause. On the home of research/205, before D473: 3 failures, 0 mended, 3
reached the person. The line to watch: the share mended without the person, week over week.
