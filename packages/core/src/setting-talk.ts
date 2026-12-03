// D815: 说一声就改 / Change a setting by saying it. The partner's one verb over the settings in
// Find a setting's index (protocol setting-talk.ts names how each id goes). This file holds what the
// home can set by talk: what each setting is, what it is now and what it takes, as plain facts for
// the model (it picks by meaning, never a phrase list), and the one write: the settings store's
// own set, the same call the Settings UI's settings_set makes. Code guards only the invariants:
// a value outside the setting's own choices changes nothing; a change on D61's floor (letting
// something in) is a card the person taps, never applied from words; a setting that needs a
// sign-in, a key or a pairing is never changed here and the line under the reply opens it instead.
import type { Bodies, LogEvent, PeersSettings, Settings, SettingsPatch } from "@ducter/protocol";
import { DEFAULT_AFTER_CHOICES, DEFAULT_PROACTIVE_BUDGET } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import { channelOf, DEFAULT_PARTNER } from "@ducter/protocol/src/partners.ts";
import { DEVICE_VALUES, SETTING_TALK } from "@ducter/protocol/src/setting-talk.ts";
import type { SettingsStore } from "./settings.ts";

/** One setting the home can change by talk: what it is (for the model), now, its choices, the patch. */
interface Settable {
  what: string;
  now(s: Settings): string;
  values: string;
  patch(v: string, s: Settings): SettingsPatch | undefined;
  /** D61's floor: this change lets something in, so it is a card the person taps. */
  floor?(p: SettingsPatch, s: Settings): boolean;
  /** The floor card's words: the question and what Go does, zh and en. */
  card?: { zh: [string, string]; en: [string, string] };
  /** The patch that puts today's value back (Undo). */
  undo(s: Settings): SettingsPatch;
  /** It can't change right now, and why (memory held off for this run). */
  held?(s: Settings): string | undefined;
}

const ON = ["on", "true", "yes", "1"];
const OFF = ["off", "false", "no", "0", "none"];
const bool = (v: string): boolean | undefined => (ON.includes(v) ? true : OFF.includes(v) ? false : undefined);
const onOff = (b: boolean | undefined) => (b ? "on" : "off");

/** "23:00-08:00", "23:00 to 8:00", "23-8": two clock times; undefined when it isn't. */
/** A floor card's words when the setting names none, and its hold label (D292: a table, not a branch). */
const CARD_WORDS = { zh: ["改这个设置？", "改"], en: ["Change this setting?", "Change it"] } as const;
const HOLD_LABEL = { zh: "先不要", en: "Not now" } as const;

export function parseRange(v: string): { start: string; end: string } | undefined {
  const m = v.match(/^\s*(\d{1,2})(?::(\d{2}))?\s*(?:-|–|—|~|to)\s*(\d{1,2})(?::(\d{2}))?\s*$/i);
  if (!m) return undefined;
  const hh = (h: string, mm?: string) => {
    const H = Number(h);
    const M = Number(mm ?? "0");
    return H <= 23 && M <= 59 ? `${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}` : undefined;
  };
  const start = hh(m[1]!, m[2]);
  const end = hh(m[3]!, m[4]);
  return start && end && start !== end ? { start, end } : undefined;
}

const BUDGETS: Record<string, number> = { sparing: 2_000_000, usual: 4_000_000, generous: 8_000_000, unlimited: 0 };
const budgetWord = (n: number) => (n === 0 ? "unlimited" : n <= 2_000_000 ? "sparing" : n <= 4_000_000 ? "usual" : "generous");
const PROACTIVE = ["urgent", "three", "useful", "off"] as const;

/** The home's settings that change by talk, by Find a setting's id. */
export const SETTABLE: Record<string, Settable> = {
  notify: {
    what: "notifications on their phone and Mac",
    now: (s) => onOff(s.notify),
    values: "on | off",
    patch: (v) => (bool(v) === undefined ? undefined : { notify: bool(v)! }),
    undo: (s) => ({ notify: s.notify }),
  },
  quiet: {
    what: "quiet hours: no notifications between two times; what came is told after",
    now: (s) => (s.quiet ? `${s.quiet.start}-${s.quiet.end}` : "off"),
    values: "HH:MM-HH:MM | off",
    patch: (v, s) => {
      if (OFF.includes(v)) return { quiet: null };
      const r = parseRange(v);
      return r ? { quiet: { ...r, tz: s.quiet?.tz ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC") } } : undefined;
    },
    undo: (s) => ({ quiet: s.quiet ? { ...s.quiet } : null }),
  },
  proactive: {
    what: "telling them what it notices on its own: urgent = only urgent things, three = up to 3 a day, useful = whenever useful, off = only when they ask",
    now: (s) => s.proactive ?? "three",
    values: PROACTIVE.join(" | "),
    patch: (v) => ((PROACTIVE as readonly string[]).includes(v) ? { proactive: v as (typeof PROACTIVE)[number] } : undefined),
    undo: (s) => ({ proactive: s.proactive ?? "three" }),
  },
  budget: {
    what: "how much noticing things may spend a month (sparing 2M, usual 4M, generous 8M tokens, or unlimited)",
    now: (s) => budgetWord(s.proactiveBudget ?? DEFAULT_PROACTIVE_BUDGET),
    values: Object.keys(BUDGETS).join(" | "),
    patch: (v) => (v in BUDGETS ? { proactiveBudget: BUDGETS[v]! } : undefined),
    undo: (s) => ({ proactiveBudget: s.proactiveBudget ?? DEFAULT_PROACTIVE_BUDGET }),
  },
  wait: {
    what: "how long a question with a default waits for them before the default goes ahead (minutes)",
    now: (s) => String(s.defaultAfterMin),
    values: DEFAULT_AFTER_CHOICES.join(" | "),
    patch: (v) => {
      const n = Number(v.replace(/\s*(m|min|minutes?)$/i, ""));
      return (DEFAULT_AFTER_CHOICES as readonly number[]).includes(n) ? { defaultAfterMin: n } : undefined;
    },
    undo: (s) => ({ defaultAfterMin: s.defaultAfterMin }),
  },
  memory: {
    what: "remembering things in their Nowledge Mem (off: no recall and no saving)",
    now: (s) => onOff(s.memory),
    values: "on | off",
    patch: (v) => (bool(v) === undefined ? undefined : { memory: bool(v)! }),
    undo: (s) => ({ memory: s.memory }),
    held: (s) => (s.memoryPinned ? "memory is held off for this run by how Ducter was started; it can't be turned on here" : undefined),
  },
  handoff: {
    what: "when an AI agent's usage limit runs out, hand the task to another signed-in agent at once instead of waiting",
    now: (s) => onOff(s.limitHandoff),
    values: "on | off",
    patch: (v) => (bool(v) === undefined ? undefined : { limitHandoff: bool(v)! }),
    undo: (s) => ({ limitHandoff: !!s.limitHandoff }),
  },
  autoupdate: {
    what: "update Ducter and its computers by themselves at night",
    now: (s) => onOff(s.autoUpdate),
    values: "on | off",
    patch: (v) => (bool(v) === undefined ? undefined : { autoUpdate: bool(v)! }),
    undo: (s) => ({ autoUpdate: !!s.autoUpdate }),
  },
  peers: {
    what: "Agent messaging: their other AI agents (Claude Code, Codex in their terminal) reach you through Nowledge Bridge",
    now: (s) => (s.peers?.reach === "off" ? "off" : "on"),
    values: "on | off",
    // Only the switch: who is trusted or muted stays as it is (the store keeps a list a patch leaves out).
    patch: (v) => (bool(v) === undefined ? undefined : { peers: { reach: bool(v) ? "own" : "off" } as PeersSettings }),
    // Turning it on lets other agents reach the partner: access granted, so the person's tap.
    floor: (p, s) => p.peers?.reach === "own" && s.peers?.reach === "off",
    card: { zh: ["让你的其他 agent 通过 Nowledge Bridge 找到我？", "打开 Agent 通信"], en: ["Let your other agents reach me through Nowledge Bridge?", "Turn on Agent messaging"] },
    undo: (s) => ({ peers: { reach: s.peers?.reach === "off" ? "off" : "own" } as PeersSettings }),
  },
};

const WHY_WORDS: Record<string, string> = {
  sign_in: "it needs them to sign in",
  key: "it holds a key, password or card",
  pairing: "it pairs a device or an app with them",
  connect: "it connects one of their accounts",
  install: "it installs something",
  device: "each device keeps its own",
  view: "it is a page to look at, not a choice",
};

/** The table every client's Find a setting index must match (protocol setting-talk.ts). */
export const talkIds = () => Object.keys(SETTING_TALK);

export interface SettingTalk {
  /** What can be set: true world state for the model. */
  list(): unknown;
  /** One change said by the person this turn. persona: whose conversation the line goes under. */
  change(a: { id: string; value?: string; persona?: string; replyTo?: number }): Record<string, unknown>;
  /** 撤销 / Undo on a fresh line: true when it went back. */
  undo(seq: number): boolean;
  stop(): void;
}

export function createSettingTalk(o: {
  settings: SettingsStore;
  log: LogStore;
  decisions: () => { get(id: string): Bodies["decision"] | undefined } | undefined;
  /** The card's words, in the person's language. */
  lang: () => string;
}): SettingTalk {
  const streamOf = (persona?: string) => channelOf(persona && persona !== DEFAULT_PARTNER ? persona : undefined);
  const said = (persona: string | undefined, body: Bodies["setting_said"]) =>
    o.log.append({ stream: streamOf(persona), origin: "partner", kind: "setting_said", ...(persona && persona !== DEFAULT_PARTNER ? { persona } : {}), body });

  // The floor card's Go: the person's own tap applies the patch through the same write.
  const off = o.log.subscribe((e: LogEvent) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    if (r.option !== "go" || r.by !== "user") return;
    const card = o.decisions()?.get(r.decisionId);
    if (!card?.setting) return;
    queueMicrotask(() => o.settings.set(card.setting!.patch));
  });

  const list = () => {
    const s = o.settings.get();
    return {
      canSet: Object.entries(SETTABLE).map(([id, x]) => ({ id, what: x.what, now: x.now(s), values: x.values, ...(x.held?.(s) ? { held: x.held(s) } : {}) })),
      eachDevice: Object.entries(DEVICE_VALUES).map(([id, v]) => ({ id, what: id === "theme" ? "light or dark look" : id, values: v.join(" | ") })),
      otherVerb: Object.fromEntries(Object.entries(SETTING_TALK).filter(([, t]) => t.how === "verb").map(([id, t]) => [id, t.verb])),
      onlyInSettings: {
        ids: Object.entries(SETTING_TALK)
          .filter(([, t]) => t.how === "settings")
          .map(([id]) => id)
          .join(", "),
        how: "Not changed by talk (a sign-in, key, pairing or a list to look at). Still call setting_change with its id: a line under your reply opens it on its row. Then one short line, no steps.",
      },
    };
  };

  return {
    list,
    change(a) {
      const id = a.id.trim().toLowerCase();
      const how = SETTING_TALK[id];
      if (!how) return { ok: false, error: `No setting "${a.id}". Pick by meaning from this list; nothing changed.`, ...list() };
      if (how.how === "verb") return { ok: false, error: `${id} is kept by ${how.verb}: use that instead. Nothing changed here.` };
      if (how.how === "settings") {
        said(a.persona, { id, did: "where", ...(a.replyTo !== undefined ? { replyTo: a.replyTo } : {}) });
        return { ok: false, where: true, note: `Not changed by talk: ${WHY_WORDS[how.why ?? "view"]}. A line under your reply opens it in Settings, on its row. Say so in one short line, plainly; no steps.` };
      }
      const value = (a.value ?? "").trim().toLowerCase();
      if (how.how === "device") {
        const vs = DEVICE_VALUES[id] ?? [];
        if (!vs.includes(value)) return { ok: false, error: `${id} takes ${vs.join(" | ")}. Nothing changed.` };
        said(a.persona, { id, did: "device", to: value, ...(a.replyTo !== undefined ? { replyTo: a.replyTo } : {}) });
        return { ok: true, changed: false, device: true, note: `Nothing changed: no screen is ${value} yet. Each device keeps its own look; the line under your reply makes the one they tap it on ${value}. Say that in one short sentence, as something they can tap; never "is set", "is ${value}" or "switched".` };
      }
      const x = SETTABLE[id]!;
      const s = o.settings.get();
      const held = x.held?.(s);
      if (held) return { ok: false, error: `Not changed: ${held}. Say so in one line.` };
      if (!value) return { ok: false, error: `Say the value: ${x.values}. It is ${x.now(s)} now.` };
      const p = x.patch(value, s);
      if (!p) return { ok: false, error: `${id} takes ${x.values}; "${a.value}" isn't one. It is ${x.now(s)} now. Nothing changed.` };
      const before = x.now(s);
      // Already so: nothing to change, nothing to undo.
      const would = x.now({ ...s, ...(p as Partial<Settings>) } as Settings);
      if (would === before) return { ok: true, already: true, now: before, note: "Already so. Say it in one short line." };
      if (x.floor?.(p, s)) {
        const lang = o.lang().startsWith("zh") ? "zh" : "en";
        const words = x.card?.[lang] ?? CARD_WORDS[lang];
        const decisionId = "d_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
        o.log.append({
          stream: streamOf(a.persona),
          origin: "partner", // asked by the partner's own verb, in its conversation
          kind: "decision",
          ...(a.persona && a.persona !== DEFAULT_PARTNER ? { persona: a.persona } : {}),
          body: {
            decisionId,
            question: words[0],
            goLabel: words[1],
            holdLabel: HOLD_LABEL[lang],
            defaultOption: "hold",
            reversible: false,
            setting: { id, patch: p },
          },
        });
        return { ok: true, changed: false, card: true, note: "Nothing changed: it stays as it is. It lets others in, so a card is on screen and only their own tap changes it. Say that in one short sentence, as unchanged until they tap; never \"is on\", \"set to on\" or \"turned on\"." };
      }
      const undo = x.undo(s);
      o.settings.set(p);
      const now = x.now(o.settings.get());
      said(a.persona, { id, did: "set", undo, ...(a.replyTo !== undefined ? { replyTo: a.replyTo } : {}) });
      return { ok: true, was: before, now, note: "Changed through Settings; a line under your reply says so with Undo. Say it back in one short line in their words, nothing more." };
    },
    undo(seq) {
      const e = o.log.read({ kinds: ["setting_said"], limit: 2000 }).find((x) => x.seq === seq);
      const b = e?.body as Bodies["setting_said"] | undefined;
      if (!e || !b || b.did !== "set" || !b.undo) return false;
      if (o.log.read({ stream: e.stream, kinds: ["setting_said"], fromSeq: seq + 1, limit: 2000 }).some((x) => (x.body as Bodies["setting_said"]).of === seq)) return false;
      o.settings.set(b.undo);
      o.log.append({ stream: e.stream, origin: "user", kind: "setting_said", ...(e.persona ? { persona: e.persona } : {}), body: { id: b.id, did: "undone", of: seq, ...(b.replyTo !== undefined ? { replyTo: b.replyTo } : {}) } });
      return true;
    },
    stop: off,
  };
}
