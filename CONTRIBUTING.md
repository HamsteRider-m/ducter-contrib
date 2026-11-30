# Contributing to Ducter

Thanks for looking. Ducter is an early preview with a small team, so focused contributions
that start from an issue work best.

**A thank-you from the team.** Ducter is made by the people behind
[Nowledge Mem](https://mem.nowledge.co). Once a pull request of yours is merged, mention it in
the pull request or an issue and we'll send you a free lifetime Nowledge Mem license. You don't
need Mem to use or work on Ducter; it simply makes your partner remember more.

## How Ducter is made

Ducter writes its design down before its code, and every change goes through the same loop:
find the relevant decision and principle, gather evidence if facts are missing, propose,
record the decision, then update the docs from the top down. [`AGENTS.md`](AGENTS.md)
describes the loop and where everything lives; it is written for AI agents and humans alike.

A few rules that matter for almost any change:

- **Start from the person.** Who is in this moment (a heavy multi-agent developer, a
  personal-AI user, or someone who has never heard of a subagent), what they feel before and
  after, and how they first meet the feature.
- **Words come from the glossary** in
  [`design/product-model.md`](design/product-model.md). A new user-facing word or
  object needs a decision first.
- **Copy is bilingual.** User-facing text is written in English and Chinese together, behind
  i18n keys (`packages/cli/src/i18n.ts`, `apps/desktop/internal/i18n`).
- **Themes are tokens.** Components never hard-code colors, fonts, radii, shadows or motion.

## Before you start

- For anything larger than a small fix, open an issue (or comment on one) describing the
  change before writing the patch.
- Wanted now: a **Tailscale remote-access adapter**, so you can reach your Ducter through
  `tailscale serve` or `tailscale funnel`. The spec, including what "done" means, is in
  [`design/roadmap.md`](design/roadmap.md#help-wanted).

## Working on the code

You need [Bun](https://bun.sh) and, for the desktop app, [Go](https://go.dev).

```sh
bun install
bun run test                    # all packages (bun test --timeout 20000)
bun run typecheck               # both TypeScript configs
bun packages/cli/src/main.ts up --port 7783 --data-dir /tmp/ducter-dev
sh packages/cli/build.sh        # the single `ducter` binary

cd apps/desktop
go build ./... && go vet ./... && go test ./...
DUCTER_SHOTS=1 go test ./internal/views -run Welcome   # re-render screenshots into apps/desktop/docs
```

Layout: `packages/core` (the main process, the Log, the server), `packages/partner` (the
partner's loop, prompts and its eval), `packages/runner` (tasks over OAR), `packages/cli`
(`ducter`), `packages/protocol` (the client protocol), `apps/desktop` (the MyGo desktop
app) and `apps/web` (the phone client).

Docs live in two places: [`design/`](design/README.md) is for people who build Ducter
(principles, decisions, design notes, release runbooks), and [`docs/`](docs/README.md) is the
user guide the website renders at `/docs`. If a change alters what a user sees or does, update
the page in `docs/` too, in plain words and without decision numbers. `bun scripts/check-links.ts`
checks that every relative link resolves.

Tests never make real model calls: use fake runtimes, a fake clock and fake machines (see
`packages/cli/test/doctor.test.ts`). The partner eval (`bun run eval:partner`) does call a
real model and is run by hand.

The test preload ([`scripts/test/tmp.ts`](scripts/test/tmp.ts)) makes every run take one temp
root under the OS tmp and refuses any non-loopback `fetch`, `WebSocket` or `Bun.connect`: use a
local server, a fake seam or a fixture instead. A killed run's root is swept by the next run. On a
machine whose `/tmp` is a small tmpfs, point the root at real disk with
`DUCTER_TEST_TMPDIR=/path/to/scratch`. A check that genuinely needs an outside service is a live
check, not part of the suite: run it by hand with `DUCTER_TEST_ALLOW_NETWORK=1`.

## Pull requests

- Keep each PR to one change, with tests.
- Fill in the template: what it's for, any design change, and how you checked it.
- Screenshots and eval results use demo content (`~/dev/foo`, example.com). Please don't
  commit your own paths, hostnames or repo names.

By contributing you agree that your contributions are licensed under the
[Apache License 2.0](LICENSE), and you agree to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).
