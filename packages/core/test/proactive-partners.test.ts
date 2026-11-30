// D713 (persoffer): several partners, each offers in its own conversation. A partner's own
// tasks, talk and Keep rounds are its leads; its offers are spoken by it, in its conversation, under
// its name. Attention stays the person's: one budget (OFFERS_A_DAY / DAILY_CAP) and one morning
// notification across partners, titled by the one with the most to offer, or naming them.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, FindView } from "@ducter/protocol";
import type { Lead } from "../src/proactive/wider.ts";
import { quietDay } from "./fixtures/inbox.ts";
import { rig, type Rig } from "./proactive-rig.ts";

const rigs: Rig[] = [];
afterEach(() => rigs.splice(0).forEach((r) => r.stop()));
const make = (...a: Parameters<typeof rig>) => {
  const r = rig(...a);
  rigs.push(r);
  return r;
};
const XIN = { id: "p2", name: "小新" };
const AT = "2026-11-21T09:00:00.000Z";

/** One lead from a partner's own conversation, with what it rests on. */
function lead(text: string, key = text): Lead {
  return {
    id: key,
    key,
    src: "talk",
    hint: "said_later",
    what: text,
    detail: text,
    at: AT,
    origin: { zh: "从你 11 月 19 日说的话想到的", en: "From what you said on Nov 19" },
    how: [{ src: "you", what: text, at: AT }],
    cost: 50,
  };
}

/** A widener by whose material it is; the default partner's key is "". */
const byOwner = (leads: Record<string, Lead[]>) => async (_ctx: unknown, who?: { id: string }) => leads[who?.id ?? ""] ?? [];

/** A spotter that offers everything it is shown, in its own words. */
const spotAll =
  (text: (l: Lead) => string) =>
  async (leads: Lead[]) => ({ spots: leads.map((l) => ({ id: l.id, offer: true, text: text(l), go: "看一下", task: "Look into it." })), tokens: 0 });

const findsIn = (r: Rig, stream: string) => r.log.read({ stream, kinds: ["finds"] }).map((e) => ({ e, b: e.body as Bodies["finds"] }));

test("each partner's own offer is said in its own conversation, under its own name", async () => {
  const r = make({
    mode: "three",
    fx: quietDay(),
    partners: [XIN],
    wider: byOwner({ "": [lead("默认伙伴看到的那件事")], p2: [lead("小新看到的那件事")] }),
    spotter: spotAll((l) => (l.what.includes("小新") ? "小新看到的那件事，要我看看吗？" : "默认伙伴看到的那件事，要我看看吗？")),
  });
  await r.p.morning();

  // The default partner's own conversation gets its own note.
  const mine = findsIn(r, "channel");
  expect(mine).toHaveLength(1);
  expect(mine[0]!.b.finds.map((f) => f.text)).toEqual(["默认伙伴看到的那件事，要我看看吗？"]);
  expect(mine[0]!.e.persona).toBe("default");

  // 小新's offer is in 小新's conversation, the note and the find stamped with 小新.
  const theirs = findsIn(r, "channel:p2");
  expect(theirs).toHaveLength(1);
  expect(theirs[0]!.e.persona).toBe("p2");
  expect(theirs[0]!.b.finds.map((f) => f.text)).toEqual(["小新看到的那件事，要我看看吗？"]);
  const find = theirs[0]!.b.finds[0]!;
  expect(find.decisionId).toBeString();
  const decision = r.log.read({ stream: "channel:p2", kinds: ["decision"] })[0]!;
  expect(decision.persona).toBe("p2");
  expect((decision.body as Bodies["decision"]).findId).toBe(find.findId);
  // Its one next step is never the default's conversation's.
  expect(r.log.read({ stream: "channel", kinds: ["decision"] })).toHaveLength(1);

  // One notification for the morning, naming both (a tie for the most).
  expect(r.sent).toHaveLength(1);
  expect(r.sent[0]!.title).toBe("Ducter、小新");
  expect(r.sent[0]!.body).toContain("小新：");
});

test("attention is the person's: one budget across partners, one notification", async () => {
  const r = make({
    mode: "three", // DAILY_CAP 3, not 3 per partner
    partners: [XIN],
    wider: byOwner({ "": [lead("d1", "d1"), lead("d2", "d2"), lead("d3", "d3")], p2: [lead("x1", "x1"), lead("x2", "x2")] }),
    spotter: spotAll((l) => `${l.what}，要我看看吗？`),
  });
  await r.p.morning();
  const all = [...findsIn(r, "channel"), ...findsIn(r, "channel:p2")];
  expect(all.flatMap((n) => n.b.finds)).toHaveLength(3);
  // Fair: each partner with something has at least one in its own conversation.
  expect(findsIn(r, "channel")).toHaveLength(1);
  expect(findsIn(r, "channel:p2")).toHaveLength(1);
  expect(r.sent).toHaveLength(1);
});

test("the push is titled by the partner with the most to offer", async () => {
  const r = make({
    mode: "useful",
    fx: quietDay(),
    partners: [XIN],
    wider: byOwner({ "": [lead("d1", "d1")], p2: [lead("x1", "x1"), lead("x2", "x2"), lead("x3", "x3")] }),
    spotter: spotAll((l) => `${l.what}，要我看看吗？`),
  });
  await r.p.morning();
  expect(r.sent).toHaveLength(1);
  expect(r.sent[0]!.title).toBe("小新");
  // The body names whose each offer is when more than one partner speaks.
  expect(r.sent[0]!.body).toContain("小新：");
  expect(r.sent[0]!.body).toContain("Ducter：");
  // The tap opens 小新's conversation at its first offer (D497 (4)), never the default's.
  const xin = findsIn(r, "channel:p2")[0]!.b.finds[0]!;
  expect(r.sent[0]!.url).toBe(`app#p=p2/d=${xin.decisionId}`);
});

test("a partner with nothing to offer posts no note; the default's morning is unchanged", async () => {
  const r = make({
    mode: "three",
    fx: quietDay(),
    partners: [XIN],
    wider: byOwner({ "": [lead("默认伙伴看到的那件事")] }),
    spotter: spotAll((l) => `${l.what}，要我看看吗？`),
  });
  await r.p.morning();
  expect(findsIn(r, "channel")).toHaveLength(1);
  expect(findsIn(r, "channel:p2")).toHaveLength(0);
  expect(r.sent).toHaveLength(1);
  expect(r.sent[0]!.title).toBe("Ducter");
});

test("reacting to another partner's offer is recorded in its conversation, with its name", async () => {
  const r = make({
    mode: "three",
    fx: quietDay(),
    partners: [XIN],
    wider: byOwner({ p2: [lead("小新看到的那件事")] }),
    spotter: spotAll(() => "小新看到的那件事，要我看看吗？"),
  });
  await r.p.morning();
  const find = findsIn(r, "channel:p2")[0]!.b.finds[0]!;
  expect(r.p.react(find.findId, "useful")).toBe(true);
  const states = r.log.read({ stream: "channel:p2", kinds: ["find_state"] }).map((e) => e.body as Bodies["find_state"]);
  expect(states.some((s) => s.findId === find.findId && s.state === "useful")).toBe(true);
  expect(r.log.read({ stream: "channel:p2", kinds: ["find_state"] }).every((e) => e.persona === "p2")).toBe(true);
  // The default partner's own conversation only holds its own quiet note, never 小新's find.
  expect(findsIn(r, "channel").filter((n) => n.b.finds.length)).toHaveLength(0);
});
