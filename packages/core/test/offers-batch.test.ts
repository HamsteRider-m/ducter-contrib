// D781 (offers-batch): to-do offers as one card at a time. hel's Log (2026-11-29..12-02) had 31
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

test("time-sensitive: a review request arriving while an offer is open gets its own card at the next quiet gap; an ordinary one waits; Tasks shows both at once", async () => {
  const h = home();
  const core = h.start();
  const ts = core.taskSources;
  await ts.add("github");
  await ts.look();
  h.issue(41, "Tidy the footer");
  await ts.look();
  expect(h.offers()).toHaveLength(1);
  const first = h.offers()[0]!;

  // Ten minutes on (GitHub's counts are read again then): a review request and an ordinary one.
  h.clock.advance(10 * 60_000 + 1_000);
  const pr: FakeIssue = { repo: "acme/web", number: 42, title: "Keep the page on login", state: "open", pr: true, review: true };
  h.gh.issues.push(pr);
  h.gh.touch(pr);
  h.issue(43, "Rename the settings pane");
  // The person just wrote: not a quiet moment, so nothing comes to the conversation yet...
  core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "Look at this one first" } });
  await ts.look();
  expect(h.offers()).toHaveLength(1);
  // ...but Tasks shows both on the very look that found them.
  const glance = (ts.view().glance ?? []).map((g) => g.ref);
  expect(glance).toContain("acme/web#42");
  expect(glance).toContain("acme/web#43");

  // The next quiet moment: the review request comes on its own card, the first offer still open;
  // the ordinary one keeps waiting for its slot.
  h.clock.advance(4 * 60_000);
  await ts.look();
  expect(h.offers()).toHaveLength(2);
  const urgent = h.offers()[1]!;
  expect(urgent.src).toMatchObject({ kind: "offer", urgent: true });
  expect(h.titles(urgent)).toEqual(["Keep the page on login"]);
  // D-PENDING: a review request is said as one, never as a to-do to start.
  expect(urgent.question).toBe("Pull request #42 “Keep the page on login” is waiting for your review.");
  expect(urgent.goLabel).toBe("Review it");
  expect(core.decisions.openIds()).toContain(first.decisionId);

  // The time-sensitive card doesn't use up the ordinary slot: once the first is answered and three
  // hours have passed, the ordinary one comes (the review's card still open is an open offer, so
  // it waits for that too).
  core.decisions.decide(first.decisionId, "hold");
  core.decisions.decide(urgent.decisionId, "hold");
  h.clock.advance(OFFER_SPACING_MS);
  await ts.look();
  expect(h.offers()).toHaveLength(3);
  expect(h.titles(h.offers()[2]!)).toEqual(["Rename the settings pane"]);
  expect(h.offers()[2]!.src?.urgent).toBeUndefined();
});

test("time-sensitive: an assigned one that mentions the person, and a vault line due tomorrow, skip the slot; review requests already there are only learned", async () => {
  const h = home();
  const old: FakeIssue = { repo: "acme/web", number: 50, title: "Old review", state: "open", pr: true, review: true };
  h.gh.issues.push(old);
  const core = h.start();
  const ts = core.taskSources;
  await ts.add("github");
  const ob = await ts.add("obsidian", h.vault);
  ts.set(ob.id!, { whenNew: "tell" });
  await ts.look();
  h.issue(51, "Ordinary");
  await ts.look();
  expect(h.offers()).toHaveLength(1);
  expect(h.titles(h.offers()[0]!)).toEqual(["Ordinary"]); // the old review request was only learned

  h.clock.advance(10 * 60_000 + 1_000);
  const m: FakeIssue = { repo: "acme/web", number: 52, title: "You were mentioned", state: "open", assigned: true, mentions: true };
  h.gh.issues.push(m);
  h.gh.touch(m);
  h.line("Pay the rent 📅 2026-12-01"); // the fake day is 2026-11-30: due tomorrow
  h.line("Someday: learn the cello");
  await ts.look();
  const after = h.offers().slice(1);
  expect(after.every((o) => o.src?.urgent)).toBe(true);
  expect(after.flatMap(h.titles).sort()).toEqual(["Pay the rent", "You were mentioned"]);
  expect(after.flatMap(h.titles)).not.toContain("Someday: learn the cello");
});
