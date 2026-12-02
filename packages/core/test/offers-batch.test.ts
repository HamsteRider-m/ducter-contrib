// D-PENDING (offers-batch): to-do offers as one card at a time. hel's Log (2026-11-29..12-02) had 31
// to-do offer cards, 15 in one day, 22 of them landing while an earlier offer was still open and
// eight under 15 minutes apart: every look that found something new made its own card, because an
// open offer never counted as live. Here hel's shape on a fake clock: two sources (GitHub and an
// Obsidian vault), new ones minutes apart, a restart between; one card, the rest joining the next.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { startCore } from "../src/core.ts";
import { OFFER_DAILY, OFFER_SPACING_MS } from "../src/quiet-gap.ts";
import { fakeGh, type FakeIssue } from "./fake-gh-issues.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const MIN = 60_000;

function home() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-11-30T09:00:00Z"));
  const gh = fakeGh([{ repo: "acme/web", number: 1, title: "Already there", state: "open", assigned: true }]);
  const homeDir = join(t.dir, "home");
  mkdirSync(homeDir);
  const vault = join(t.dir, "Vault");
  mkdirSync(vault);
  const lines = ["- [ ] Already in the vault"];
  writeFileSync(join(vault, "Inbox.md"), lines.join("\n") + "\n");
  let core: ReturnType<typeof startCore> | undefined;
  const start = () => {
    core = startCore({ dataDir: join(t.dir, "data"), port: 0, push: false, batchMs: 5, clock, taskSources: { ghRun: gh.run, ghEnv: {}, home: homeDir, pollMs: 3_600_000, boundMs: 0, quietMs: 0, today: () => "2026-11-30" } });
    // Night's quiet hours are quiet-gap.test.ts's; here only the offer's own room counts, in any zone.
    core.push.setSettings({ quiet: null, quietOff: true });
    return core;
  };
  stops.push(t.cleanup, () => core?.stop());
  const issue = (number: number, title: string) => {
    const i: FakeIssue = { repo: "acme/web", number, title, state: "open", assigned: true };
    gh.issues.push(i);
    gh.touch(i);
  };
  const line = (words: string) => {
    lines.push(`- [ ] ${words}`);
    writeFileSync(join(vault, "Inbox.md"), lines.join("\n") + "\n");
  };
  const offers = () => core!.log.read({ stream: "channel", kinds: ["decision"] }).map((e) => e.body as Bodies["decision"]).filter((b) => b.src?.kind === "offer");
  const titles = (b: Bodies["decision"]) => (b.src?.items ?? []).map((x) => x.item.title).sort();
  return { clock, gh, vault, start, issue, line, offers, titles, core: () => core! };
}

test("hel's shape: two sources, new ones minutes apart, a restart between: one card, the rest join the next", async () => {
  const h = home();
  let core = h.start();
  const ts = () => core.taskSources;
  await ts().add("github");
  const ob = await ts().add("obsidian", h.vault);
  expect(ob.ok).toBe(true);
  ts().set(ob.id!, { whenNew: "tell" });
  await ts().look(); // the first look only learns what is there

  // 09:02: two on GitHub. A quiet moment, no offer open: one card.
  h.clock.advance(2 * MIN);
  h.issue(11, "Fix the settings card's focus ring");
  h.issue(12, "Fix the settings card's scroll");
  await ts().look();
  expect(h.offers()).toHaveLength(1);
  const first = h.offers()[0]!;
  expect(first.question).toBe("2 new in your to-dos. Shall I start them?");

  // 09:04 a line in the vault; 09:08 one more on GitHub. Before: a card each (hel: 06:53, 07:05,
  // 07:13, 07:15 on 11-30). Now: they wait, held as one batch across the two sources.
  h.clock.advance(2 * MIN);
  h.line("Book the car service");
  await ts().look();
  h.clock.advance(4 * MIN);
  h.issue(13, "Fix the settings card's label");
  await ts().look();
  expect(h.offers()).toHaveLength(1);

  // An update restarts the home: the held batch and the open card are still there.
  core.stop();
  core = h.start();
  await ts().look();
  expect(h.offers()).toHaveLength(1);

  // The person says Not now at 09:10. Still no new card at once: the next waits its spacing.
  h.clock.advance(2 * MIN);
  core.decisions.decide(first.decisionId, "hold");
  h.clock.advance(2 * MIN);
  await ts().look();
  expect(h.offers()).toHaveLength(1);

  // Three hours after the first: one card with everything that came meanwhile, from both sources.
  h.clock.advance(OFFER_SPACING_MS);
  await ts().look();
  expect(h.offers()).toHaveLength(2);
  const second = h.offers()[1]!;
  expect(h.titles(second)).toEqual(["Book the car service", "Fix the settings card's label"]);
  expect(second.question).toBe("2 new in your to-dos. Shall I start them?");
  expect(second).toMatchObject({ offer: true, defaultOption: "hold", goLabel: "Take them", holdLabel: "Not now" });
});

test("one new one alone is named; the day's cap holds the rest until the next day; a fade frees the slot", async () => {
  const h = home();
  const core = h.start();
  const ts = core.taskSources;
  await ts.add("github");
  await ts.look();
  let n = 20;
  const arrive = async () => {
    h.issue(n, `Issue ${n}`);
    n++;
    await ts.look();
  };
  // Offer after offer, each left to fade (D453: ten hours), spaced: OFFER_DAILY cards in a day.
  for (let i = 0; i < OFFER_DAILY; i++) {
    await arrive();
    expect(h.offers()).toHaveLength(i + 1);
    h.clock.advance(OFFER_SPACING_MS + MIN);
    core.decisions.decide(h.offers().at(-1)!.decisionId, "hold");
  }
  expect(h.offers()[0]!.question).toBe("One new in your to-dos: “Issue 20”. Shall I start it?");
  // The day's few are used: the next waits, however quiet it is.
  await arrive();
  expect(h.offers()).toHaveLength(OFFER_DAILY);
  h.clock.advance(OFFER_SPACING_MS);
  await ts.look();
  expect(h.offers()).toHaveLength(OFFER_DAILY);
  // A day after the first, there is room again; it arrives as one card.
  h.clock.advance(24 * 3_600_000);
  await ts.look();
  expect(h.offers()).toHaveLength(OFFER_DAILY + 1);
  expect(h.titles(h.offers().at(-1)!)).toEqual([`Issue ${20 + OFFER_DAILY}`]);
  // An offer left alone fades at its default (ten hours) and frees the slot, spacing aside.
  await arrive();
  expect(h.offers()).toHaveLength(OFFER_DAILY + 1);
  h.clock.advance(10 * 3_600_000 + MIN);
  await ts.look();
  expect(h.offers()).toHaveLength(OFFER_DAILY + 2);
});

test("a held one that became a task meanwhile is not offered", async () => {
  const h = home();
  const core = h.start();
  const ts = core.taskSources;
  await ts.add("github");
  await ts.look();
  h.issue(31, "First");
  await ts.look();
  expect(h.offers()).toHaveLength(1);
  h.issue(32, "Bound by the partner meanwhile");
  await ts.look();
  const item = (await ts.items()).items.find((i) => i.ref === "acme/web#32")!;
  core.log.append({ stream: "task:t9", origin: "partner", kind: "task_open", body: { taskId: "t9", title: item.title, project: "web", place: { kind: "none" }, harness: "codex", brief: "x", language: "en" } });
  ts.bind("t9", item, "partner");
  core.decisions.decide(h.offers()[0]!.decisionId, "hold");
  h.clock.advance(OFFER_SPACING_MS + MIN);
  await ts.look();
  expect(h.offers()).toHaveLength(1);
});
