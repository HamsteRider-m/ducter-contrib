# Ducter Design Principles

> Draft 10 · 2026-11-22 (principle 21: failures fixed in context and harness, D477) · Conclusions only. Mechanics live in `design/`; evidence lives in
> `research/` (index: `research/README.md`), cited as [n]; a report now kept private is cited as (private research, date).

## Physics

An LLM call is a pure function of one linear prefix. A "session" is a side effect of three
limits: the **prompt cache** (exact prefix, short TTL), the **context window**, and
**attention decay**, which sets in long before the window is full. A session is *a cached
prefix with a lifetime*; a personal AI's relationship with its human has none. Ducter keeps
the two apart, and treats the window as a **quality budget** (128K–256K by default), not
the model's maximum.

## The main AI · `design/context.md`, `design/memory.md`, `design/conversation.md`

**1. The Log is the truth; harness sessions are caches.**
Each persona owns an append-only, unbounded Log: one channel plus threads. Threads are
mirrored as normalized events, with large outputs kept as deduplicated blobs, so they stay
readable while their machine sleeps. Any session can be lost or rebuilt without loss. A Keep's
rules may live in a reviewed file in a repository, read one way, as 14 allows a rules file; the
binding, every change and every round stay in the Log.

**2. Every call is a deterministic projection, layered by rate of change.**
L0 harness + tools · L1 identity · L2 spine · L3 rare excerpt · L4 this turn's deltas.
Anything volatile enters only at L4, and frozen content never changes. The same Log yields the
same bytes, rendered as a few large blocks. (private research, 2026-11-08)[3][13]

**3. Remember like a person: a small structured digest, a bold window, and recall.**
The digest knows *what exists* and *what binds*: a TOC with pointers, decisions,
superseded→new, and the user's verbatim anchors. It does not retell. Recent turns stay
verbatim. Anything older is recalled by gated automatic retrieval or by search. Digests freeze
only after a mechanical audit and are never re-summarized. [14][15]

**4. Expire-aware resume: keep a warm session; re-cut by time and size.**
Resume while the harness's cache is warm. Re-cut from a clean channel cut point once it is cold (at
any size), past the warm threshold, or compacted by the harness. Settings change only at a cut. A
re-cut reads as an ongoing conversation, never "you were reset". [2][12] *Built (D733). An
expected-cost rule, replayed over the Log, gained under a point on Codex and lost 1–2 on Claude Code (D766).*

**5. The tail is a working set: shrink on the way in, fold when a sub-topic ends.**
Cap every read before it enters. Do bulky reads in a side context that shares the cache, and
let only the conclusion return. A read that did land is folded within a turn or two by
truncate-and-append, never by editing in place. Folding is for quality, not price. [11][12][13]

**6. One conversation, one shape: ack → job → result, whoever does the work.**
The human sees only the conversation. The ack names the action, never the outcome. Work done
in turn, in a fork, or in a Focus Window looks identical and returns the same report. The main
AI never blocks. [16]

**7. Attention is the scarce resource; unread is mutable.**
People harvest in batches. While unread, the main AI's latest report is one living message
revised in place; a read receipt freezes it. It is rendered from typed reports, with decisions
first, each carrying a default. Only decisions earn a push. An interruption spends attention;
an offer it makes on its own costs a glance, needs nothing and fades, so offers may be generous
(D453). "Done" is a claim backed by evidence. (private research, 2026-11-08)[16] *Built: the core renders it.*

## Focus Windows · `design/focus-window.md`, `design/focus-window-states.md`

**8. A thread is a Focus Window; context moves by pull, and waking is the last resort.**
The main AI climbs a cost ladder: card → report → transcript slices → *ask* → unfold. It
asks only when the answer needs the window's own judgment. A human inside a window talks to
it directly. (private research, 2026-11-08)

**9. Only the main AI is sessionless.**
A window is task-bounded: an ordinary harness session under the same budget. A single deep
task may deliberately run a larger window. Subagents inside a harness stay inside it. [12]

**10. Attention and residency are separate axes, with every transition owned.**
What the human sees and what the machine does change independently. Every transition has one
actor and one trigger. Waiting, parking, and sleeping cost no attention. Park aggressively,
archive lazily: follow-ups arrive days later. (private research, 2026-11-08)

**11. Handoff = a curated push plus progressive pull.**
A brief carries the user's verbatim words, the decisions, the done-criteria, the scope, the
write set, and quoted messages. Read tools let the window fetch anything else. A long job
never forks the whole channel. Each write set has one writer. (private research, 2026-11-08)

**12. A typed report is the only way a window wakes the main AI.**
It carries state, a short summary, questions with defaults, evidence, and a transcript
pointer. The main AI answers from the Log first and escalates only what it can't. (private research, 2026-11-08)

**13. Every window is always ready to hand off.**
Rolling checkpoints let a new window continue on the same environment when quota, a failure,
or a choice demands it, without needing the old model. (private research, 2026-11-08)[7]

**14. Choosing a body: candidates by rule, choice by judgment, visible to the user.**
A deterministic ranking over constraints, quota, cache continuity, and history. The main AI
picks and explains overrides. By default it needs no config. Users steer in conversation:
pin a window, or state a rule in plain language that Ducter confirms. A rules file is
optional. A pin beats a rule, and a rule beats the default. Nothing falls back silently.
[7]

## System · `design/system.md`

**15. One thin adapter contract over the latest OAR, with declared capabilities.**
Adapters declare what they can do, above all their cache scope: prefix or thread. A missing
capability costs efficiency, never correctness. One small, fixed Ducter tool server goes into
every harness. [3] (private research, 2026-11-08)[8]

**16. Waits are code, not tokens.**
Predicates run in the control plane. Semantic checks use the cheapest capable model, and only
when their input changes. (private research, 2026-11-08)

**17. Identity is user data; the harness and model are a replaceable body.**
A persona is one Nowledge Mem identity; its windows share it. Ducter writes only its own persona,
with provenance (the identity, `source_app = ducter`, the window and Log pointer); a window's own
Mem plugin writes as the persona with its agent's `source_app`. Subscriptions run only through
the user's own binaries. Skills and harness config stay the user's and windows inherit them, Mem's
plugin included (off only with memory off). Several personas are isolated unless linked;
attention aggregates per person, never per persona. [3][8][10]

**18. No per-call approvals: scope the credentials, gate the effects.**
`needs-you` is for decisions, not permissions. Windows hold only scoped credentials, never in
model context. High-stakes external effects are logged as intents under the user's policy.
Ducter is honest about how strong each environment's isolation is. (private research, 2026-11-08)

**19. Compute sleeps; state doesn't.**
A small control plane that is always reachable holds the Log, waiters, registry, and intents.
Machines wake on demand and dial out only. Storage sits behind an append-log port: SQLite now,
HawDB later. [4][9]

**20. Simple surface, full depth on demand.**
One partner reports to you. Any window opens into a full workspace and closes again, without
new concepts. Each fact on screen is its own element; no line is words joined by a dot (D291).

**21. A failure is fixed in what the model sees, can do and is held to; never by a heuristic.**
Analyse it as the true state the model saw, the verbs it had, the guards that held. The model judges
meaning and records it as structured data (the person's constraints, the repository it means); code
enforces only those and the invariants. No regex, threshold, name match or rule ladder decides
meaning; outcome-graded evals prove the fix. [206] *Proposed (D477).*

---

**What is new:** Ducter rebuilds its main AI from cut points in an unbounded channel, treats every
harness session as a cache, and spends attention only where needed. Digests are audited by code,
then frozen, never re-summarized. The person's own words cross every rebuild verbatim, carried by
code (rules said once that the digest missed: kept 33/36 against 14/36, D762, D768). One partner
context runs across Claude Code, Codex and pi.
