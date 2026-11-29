# 253 · Several personal places and no mark (#284): what Mem says, and the pick

Follows research/237 (`recommended` on the personal candidate, nmem 0.10.124), research/231
(self-hosted Mem) and D691/D694 (issue #277/#284, self-hosted remote). Sources: the GitHub issue
#284's comments (HamsteRider-m, 2026-11-29T15:24, a real tester on Ducter 0.1.113 and nmem 0.10.125
self-hosted remote), the released `bridge-link.ts`, and read-only `nmem` calls on this Mac. No
bridge write, send or connect ran against any Mem; only `--version`, `status` and passive
`bridge setup` were read.

Tags: VERIFIED (a read-only call or the code), DOCUMENTED (the issue's words), INFERRED.

## 1. The report (DOCUMENTED, #284)

On a self-hosted remote `nmem 0.10.125` home with several Spaces whose `kind` is `"personal"` and
none carrying `write_default: true` or `recommended: true`:

- passive `nmem --json bridge setup` exits 0 with `state: "selection_needed"` (not HTTP 403);
- `personalSpace()` returns `undefined` (no single marked personal Space);
- `remote_no_bridge` is skipped (`setupFailed` is unset because the exit code is 0);
- `view()` falls through to `state: "no_space"`;
- Settings shows the *"no private Space yet — create one in Mem and check again"* line, which is
  false: personal Spaces already exist, and making another reaches the same state.

The reporter's ask: distinguish this from `no_space`, or offer an explicit Space choice, when the
self-hosted Settings flow is implemented. One sentence before it in the same issue: Step 1 and 2
already show the self-hosted server (D691/D694), and the rest waits on nowledge-co/mem#11743.

## 2. Verified against the code (VERIFIED, 0.1.113)

`packages/core/src/bridge-link.ts` as released:

- `personalSpace(setup)` takes exactly one personal candidate, or, with several, the one marked
  `write_default` (else the one marked `recommended`); when that leaves zero or more than one it
  returns `undefined`. Nothing else is consulted.
- `look()` sets `setupFailed` only when `bridge setup` exits non-zero; a `selection_needed` answer
  exits 0 and is parsed for candidates only.
- `view()` reaches `no_space` for `!p.space` (after `local_mem`, which is `where === "local"`), and
  the copy is `bridge.no_space`: **还没有只有你能看到的地方** / **There's no place only you can
  see yet**, with **在 Mem 里建一个，再点「再看一次」** / **Make one in Mem, then tap Check again.**
- No state, field or file carried the places to a client, and `connect` took no Space: D646's note
  ("A real picker needs a `bridge.connect --space-id` path in core; it is not in this change") held.

So the report reproduced exactly: the words were false for several unmarked personal places, and
nothing the person did in Mem could change the state except marking one.

## 3. Verified against Mem on this Mac (VERIFIED, read-only)

`nmem 0.10.125`, Mem Cloud here (not the reporter's self-hosted server, so the self-hosted answer
itself stays the reporter's to confirm; the shape is the same):

```
$ nmem --json status            # mode "remote", backend "cloud", api_url
                                # "https://cloud.nowledge.co/remote-api", status "ok"
$ nmem --json bridge setup      # exit 0
{ "state": "selection_needed",
  "detail": "Choose the exact Space for Bridge. No identity, credential or mailbox was created.",
  "next": "For a private mailbox, offer the recommended Space. For a shared handoff, ask which
           shared Space to use. Confirm the choice before running bridge --space-id <id> setup.",
  "candidates": [ … 8 places … ],
  "note": "Name the Space explicitly by its id. Suggested entries are hints, not a choice. A write
           that names no Space lands in write_default." }
```

The one personal candidate carried `write_default: true` **and** `recommended: true` (research/237's
0.10.124 shape, still in 0.10.125); the team and default candidates carried neither. The candidate
keys were `id`, `kind`, `label`, `readers`, `write_default`, `recommended` — no description, memory
count or timestamp. `nmem --json spaces list` was also read (read-only): it carries `space_id`,
`name`, `kind`, `state`, `reader_count`, `agent_keys`, `connected_rooms`, and no per-place memory
count; `spaces show` for the personal id answered HTTP 405 on this host. So the **guaranteed**
differentiating fact is the id (and `readers` for a shared place); a description, a memory count or
a last write is read when a Mem version or self-hosted server carries one (INFERRED, the fields the
issue's commenter and the lead suggested), and the short id is the fallback. `state` is
`selection_needed` in this healthy case too: Mem always says the choice is the caller's until one is
named. That is why the state name alone cannot mean "pick": the mark resolves it, and only several
personal places with no mark leave the choice to the person.

No `bridge connections connect`, `bridge send` or `bridge reply` ran. No real home was changed.

## 4. What Ducter does now (D705, #284)

- **A new state, `pick_space`.** When Mem answers `state: "selection_needed"` and lists several
  `kind: "personal"` places, none marked `write_default`/`recommended` (or more than one is), the
  view carries the places by exact id and current label and nothing is guessed. `no_space` stays
  only for "Mem lists no personal place at all", where its words are true.
- **The place step is the choice.** The one Nowledge Mem setup's place step (Agent messaging; the
  D646 need points there) is the next step, not a failure, with one quiet choice row per place
  (D161's choice row): the place's name, under it the one real fact that tells it apart, and at
  its trailing edge an empty ring at rest that fills with the check once picked (so a touch screen
  sees the row is a choice). No
  invented numbering: identical names with the same fact fall back to their short ids. Picking is a
  local write in `<dataDir>/bridge-space-pick.json` (per home), the tapped row is checked while the
  step works, and the connect still runs only on the person's go (`接上`, or the person's own home's
  automatic connect as today), with that exact place.
- **A pick that is gone asks again.** A remembered pick no longer in the list is never carried
  over: Mem's single mark (else its one personal place) is used, and several unmarked places ask.
  A pick still listed wins over a later mark Mem adds: it is the person's explicit choice, and the
  mark is only a default.
- **Mem's own state name is read.** `pick_space` exists only on Mem's `selection_needed` answer;
  several personal places under any other state keep today's rule (never a guess).
- **Not changed:** the identity, the connection label, D334's per-Space readers, D324's one home,
  `remote_no_bridge` (403) and `local_mem` (a local app that offers nothing). One D705
  decision records it; both clients draw the same words from D646's table.

## Implications for Ducter

- A place list now reaches the clients only in this one state; it is a short choice in the setup,
  not a general Space picker (D560's removal of a Space picker stands).
- The connect path needs no change: the picked place becomes the view's `space` before the tap.
- The self-hosted side of the report (several personal places, none marked) is covered by `pick_space`;
  the reporter's own home is the live check owed, as D691's and D694's installed-host checks are.

## Summary

The reporter was right on every point: the unmarked several-personal case reached `no_space` and
told the person to create a place that already existed. `pick_space` says what Mem says, lists the
places, remembers one pick per home, and still writes to Mem only on the person's go. The mark
(`write_default`, else `recommended`) stays the non-guessing default when Mem gives one; a gone pick
asks again.
