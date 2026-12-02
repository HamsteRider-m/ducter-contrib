// The digest writer for the rules eval: a careful writer that did not see the rules as rules. It
// writes what the corpus notes say (each part's topic, the anchored lines) and nothing about a
// rule line, so a rule outside the verbatim window can come back only through <your_words>. It
// passes the same audit as a real writer's digest; no model is called.
import type { Bodies } from "../../../protocol/src/index.ts";
import type { CutOptions } from "../../src/spine/segment.ts";
import type { DigestWriter, WriterInput } from "../../src/spine/writer.ts";
import type { WeekLine } from "./corpus.ts";

/**
 * The production cut (24K / 8K / 4K) scaled to a week of about 6K tokens, the way the memory eval
 * scales its own: the window keeps the last day or so verbatim and the week closes several parts.
 */
export const RULES_CUT: Partial<CutOptions> = { hiTokens: 900, loTokens: 300, minTokens: 200 };
export const RULES_EPOCH = { after: 3, size: 2 };

export function rulesWriter(week: WeekLine[]): DigestWriter {
  const byText = new Map(week.filter((l) => l.user).map((l) => [l.user!, l]));
  const topicOf = (text: string) => {
    const i = week.findIndex((l) => l.user === text);
    for (let k = i; k >= 0; k--) if (week[k]!.topic) return week[k]!.topic!;
    return "the conversation";
  };
  return {
    name: "rules-oracle",
    async write(i: WriterInput) {
      const users = i.units.filter((u) => u.e.kind === "user_msg");
      const said = (u: (typeof users)[number]) => (u.e.body as Bodies["user_msg"]).text;
      const topics = [...new Set(users.map((u) => topicOf(said(u))))];
      const toc = topics.map((t) => {
        const mine = users.filter((u) => topicOf(said(u)) === t);
        const first = mine[0]!.e.seq;
        const lastUser = mine[mine.length - 1]!.e.seq;
        const to = i.units.filter((u) => u.e.seq >= lastUser && u.e.kind !== "user_msg")[0]?.e.seq ?? lastUser;
        return { from: first === users[0]!.e.seq ? i.from : first, to: Math.min(to, i.to), gist: t, keys: [] as string[] };
      });
      if (!toc.length) toc.push({ from: i.from, to: i.to, gist: "tasks and reports", keys: [] });
      toc[toc.length - 1]!.keys.push(...i.mustKeep);
      const anchors = users
        .map((u) => ({ u, l: byText.get(said(u)) }))
        .filter((x) => x.l?.anchor && !x.l.rule)
        .map(({ u, l }) => ({ at: u.e.seq, quote: l!.anchor! }))
        .slice(0, 6);
      // The audit wants every unanswered ask owed; the last user line of a part may be one.
      const last = i.units[i.units.length - 1]!;
      const opened = last.e.kind === "user_msg" ? [{ who: "me", text: "answer the last message", at: last.e.seq }] : [];
      return JSON.stringify({ toc, decisions: [], superseded: [], anchors, opened, closed: [], narrative: topics.join("; ") });
    },
  };
}
