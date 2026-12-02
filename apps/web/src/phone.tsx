// Phone calls on the phone, iPad and Android client (D189, D193; design/phone.md): the call's Go
// card, a question from the line, the live call row and its result on On hand, and in Settings ›
// Accounts the offer, the device sign-in (code, link, waiting, the end) and the phone card (the
// day's cap, the rails, your voice). Only shared controls (controls.tsx); words from i18n-phone.ts.
import type { CallPlan, CallView, ConnectionView, OwnPhoneView, SignInView } from "@ducter/protocol";
import { callEnded, prettyNumber, TUWA_MCP } from "@ducter/protocol";
import { useState } from "preact/hooks";
import { A } from "./app.ts";
import { BrandTile } from "./brand.tsx";
import { ComposerBox } from "./composer.tsx";
import { Btn, Chev, DangerButton, Facts, Seg, Switch } from "./controls.tsx";
import { shownDeviceName, spoken } from "./format.ts";
import type { DecisionState } from "./store.ts";
import { DIAL, dialHere, dialOn, dialsHere } from "./handset.tsx";
import { dialers } from "./own-phone.tsx";
import { GBlock, GConfirm, GFoot, GHead, GRow, Group, Tile } from "./set-grid.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
export { TUWA_MCP };
const money = (n: number) => `$${n.toFixed(2)}`;

/** The time a call dials, in the owner's own clock (and a word for the day). */
function when(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const hm = A.L.date(d, { hour: "numeric", minute: "2-digit" });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toDateString() === d.toDateString();
  const today = now.toDateString() === d.toDateString();
  return today ? hm : tomorrow ? t("call.tomorrow", hm) : `${A.L.date(d, { month: "short", day: "numeric" })} ${hm}`;
}

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** A drawn ✓ in muted ink (D73: marks are glyphs, never tiles). */
const Check = () => (
  <svg class="call-check" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2.5 7.4l3 3 6-6.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
);

/** The call's art: the clay phone; grey while it isn't connected. */
export const CallArt = ({ off, size = 72 }: { off?: boolean; size?: number }) => <img class="call-art" src={`app/art/${off ? "ab_call_locked" : "ab_call"}.webp`} width={size} height={size} alt="" draggable={false} />;

// ---------- the Go card ----------

/** D208: why it isn't now, in plain words (the callee's clock, or the owner's quiet hours). */
export const waitWords = (p: CallPlan) => (p.wait ? (p.wait.why === "quiet" ? t("call.wait.quiet") : t(`call.wait.${p.wait.why}`, p.wait.their, p.wait.then)) : "");

/** D218: 从 / From: a Tuwa number, or the owner's own number and phone. */
export const fromWords = (p: CallPlan) =>
  p.from !== "own" ? t("call.from.provider", p.provider) : p.fromNumber ? (p.fromPhone ? t("call.from.ownphone", prettyNumber(p.fromNumber), p.fromPhone) : t("call.from.own", prettyNumber(p.fromNumber))) : t("call.from.phone", p.fromPhone ?? "Android");

function PlanRows({ p, now }: { p: CallPlan; now?: () => void }) {
  const rows: [string, string][] = [
    [t("call.row.number"), prettyNumber(p.to)],
    [t("call.row.goal"), p.goal],
    ...(p.say.length ? [[t("call.row.say"), p.say.join(t("acct.sep"))] as [string, string]] : []),
    ...(p.keep ? [[t("call.row.keep"), p.keep] as [string, string]] : []),
    ...(p.mustNot.length ? [[t("call.row.mustnot"), p.mustNot.join(t("acct.sep"))] as [string, string]] : []),
    [t("call.row.voice"), t(p.voice === "owner" ? "call.voice.owner" : "call.voice.ducter")],
    [t("call.row.from"), fromWords(p)],
    [t("call.row.about"), p.from === "own" ? t("call.about.own", p.minutes, money(p.costUsd)) : t("call.about", p.minutes, money(p.costUsd))],
  ];
  return (
    <dl class="call-plan">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
      <div class="when">
        <dt>{t("call.row.when")}</dt>
        <dd>
          <span class="v">{p.at ? t("call.when.at", when(p.at)) : t("call.when.now")}</span>
          {p.wait && <span class="why">{waitWords(p)}</span>}
          {p.canNow && now && <Btn kind="secondary" size="sm" label={t("call.now")} about={p.name} onClick={now} />}
        </dd>
      </div>
    </dl>
  );
}

const SUMMARY_KEYS: [RegExp, string][] = [
  [/^to$/i, "call.row.number"],
  [/^goal$/i, "call.row.goal"],
  [/^may (tell( them)?|share|say)$/i, "call.row.say"],
  [/^private$/i, "call.row.keep"],
  [/^scope$/i, "call.row.scope"],
  [/^must ?not$/i, "call.row.mustnot"],
  [/^when\b/i, "call.row.when"],
  [/^(calling )?from$/i, "call.row.from"],
  [/^voice$/i, "call.row.voice"],
];

/** The provider's own approval text as label / value lines (labels in the owner's words, values as written), or undefined when it isn't such lines. */
export function summaryRows(s: string): [string, string][] | undefined {
  const lines = s.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const rows = lines.map((l) => /^([A-Za-z][A-Za-z ()]{1,30}):\s*(.+)$/.exec(l));
  if (lines.length < 2 || rows.some((m) => !m)) return undefined;
  return rows.map((m) => {
    const key = m![1]!.trim();
    const hit = SUMMARY_KEYS.find(([re]) => re.test(key));
    const utc = /utc/i.test(key) && hit?.[1] === "call.row.when" ? " (UTC)" : "";
    return [hit ? `${t(hit[1])}${utc}` : key, m![2]!.trim()];
  });
}

function Summary({ p }: { p: CallPlan }) {
  const rows = summaryRows(p.summary ?? "");
  return rows ? (
    <dl class="call-summary small" lang="en">
      {rows.map(([k, v], i) => (
        <div key={i}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <div class="call-summary small" lang="en">
      {p.summary}
    </div>
  );
}

function GoCard({ d }: { d: DecisionState }) {
  const p = d.call!.plan;
  const [fold, setFold] = useState(false);
  const open = !d.resolved && !d.pending;
  const draft = A.replyDraft.get(d.decisionId) ?? "";
  return (
    <div class="call-card">
      <div class="call-head">
        <CallArt size={56} />
        <div class="q">{d.question}</div>
      </div>
      {p && <PlanRows p={p} now={open ? () => A.callNow(d.decisionId, d.call!.callId) : undefined} />}
      <div class="small sub call-open">{t("call.opens", A.S.personaName)}</div>
      {p?.note && <div class="small warn">{p.note}</div>}
      {p?.summary && (
        <>
          <Btn kind="text" size="sm" expanded={fold} chev label={t("call.summary", p.provider)} onClick={() => setFold(!fold)} />
          {fold && <Summary p={p} />}
        </>
      )}
      {open ? (
        <>
          <div class="btns decide">
            <span class="pair">
              <Btn kind="primary" label={d.goLabel} about={d.question} onClick={() => A.decide(d.decisionId, "go")} />
              <Btn kind="secondary" label={t("call.hold")} about={d.question} onClick={() => A.decide(d.decisionId, "hold")} />
            </span>
            <Btn kind="text" label={t("decision.reply")} about={d.question} onClick={() => (A.replyOpen.has(d.decisionId) ? A.replyOpen.delete(d.decisionId) : A.replyOpen.add(d.decisionId), A.changed())} />
          </div>
          {A.replyOpen.has(d.decisionId) && (
            <div class="call-reply">
              <ComposerBox value={draft} onInput={(v) => (A.replyDraft.set(d.decisionId, v), A.changed())} onSend={() => (A.decide(d.decisionId, "reply", draft.trim()), A.replyDraft.delete(d.decisionId))} label={t("call.reply.change")} placeholder={t("call.reply.change")} />
            </div>
          )}
        </>
      ) : (
        <div class="resolved small" role="status">
          {d.resolved?.option === "go" ? t(d.resolved.now ? "call.went.now" : p?.at ? "call.went.then" : "call.went") : d.resolved?.option === "hold" ? t("call.held") : t("call.replied")}
        </div>
      )}
    </div>
  );
}

// ---------- a question from the line ----------

function QuestionCard({ d }: { d: DecisionState }) {
  const open = !d.resolved && !d.pending;
  const draft = A.replyDraft.get(d.decisionId) ?? "";
  const send = (text: string) => (A.decide(d.decisionId, "reply", text), A.replyDraft.delete(d.decisionId));
  const c = A.S.onHand?.calls?.find((x) => x.callId === d.call!.callId);
  return (
    <div class={`call-card question${open ? " ringing" : ""}`}>
      <div class="call-q-head">
        {c ? t("call.asking.who", c.plan.name) : t("call.asking")}
      </div>
      <div class="q">{d.question}</div>
      {open ? (
        <>
          <div class="call-choices">
            {d.call!.yesNo ? (
              <>
                <Btn kind="primary" label={t("call.yes")} about={d.question} onClick={() => send("yes")} />
                <Btn kind="secondary" label={t("call.no")} about={d.question} onClick={() => send("no")} />
              </>
            ) : (
              (d.call!.choices ?? []).map((ch) => <Btn key={ch} kind="secondary" label={ch} about={d.question} onClick={() => send(ch)} />)
            )}
          </div>
          <div class="call-reply">
            <ComposerBox value={draft} onInput={(v) => (A.replyDraft.set(d.decisionId, v), A.changed())} onSend={() => send(draft.trim())} label={t("call.reply.say")} placeholder={t("call.reply.say")} />
          </div>
          <div class="small sub">{t("call.waiting.line")}</div>
        </>
      ) : (
        <div class="resolved small" role="status">
          {d.resolved?.by === "default" ? t("call.q.fallback") : t("call.q.passed", d.resolved?.text === "yes" ? t("call.yes") : d.resolved?.text === "no" ? t("call.no") : (d.resolved?.text ?? ""))}
        </div>
      )}
    </div>
  );
}

// ---------- D215: a call sheet, for a number no line calls ----------

/** One row of the sheet: a line, or a short list (one item a line). */
const SheetRow = ({ k, v }: { k: string; v: string | string[] }) =>
  (Array.isArray(v) ? v.length > 0 : !!v) ? (
    <div>
      <dt>{k}</dt>
      <dd>{Array.isArray(v) ? v.length === 1 ? v[0] : <ul class="call-list">{v.map((x) => <li key={x}>{x}</li>)}</ul> : v}</dd>
    </div>
  ) : null;

/**
 * The call sheet (通话单): who, what for, the first thing to say (set apart, the line they'll
 * speak), the questions, what they may give, what not to share, what to note down. 自己打 / Call
 * it yourself is a tel: link (the apps hand it to the phone's dialer); 打完了 / Done calling tells
 * the partner, who asks how it went; 先不打 / Not now sets it aside.
 */
function SheetCard({ d }: { d: DecisionState }) {
  const p = d.call!.plan!;
  const s = p.sheet!;
  const open = !d.resolved && !d.pending;
  const [dialed, setDialed] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard?.writeText(p.to).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1800))).catch(() => undefined);
  // D278: on the person's Android phone the Ducter app dials (and keeps the sheet in a notification);
  // elsewhere a tel: link, and 在 Pixel Fold 上拨打 when the app on their phone is connected.
  const here = dialsHere();
  const away = here ? undefined : dialers()[0];
  const awayName = away && shownDeviceName(away.name);
  const now = DIAL.get(d.call!.callId);
  const said = dialWords(now);
  return (
    <div class="call-card callsheet">
      <div class="call-head">
        <CallArt size={56} />
        <div class="q">{d.question}</div>
      </div>
      {open && <div class="small sub call-open">{t(s.why === "own" ? "call.sheet.why.own" : "call.sheet.why")}</div>}
      <dl class="call-plan">
        <div>
          <dt>{t("call.row.number")}</dt>
          <dd class="call-num">
            <span class="v">{prettyNumber(p.to)}</span>
            <Btn kind="text" size="sm" label={t(copied ? "call.sheet.copied" : "call.sheet.copy")} about={p.name} onClick={copy} />
          </dd>
        </div>
        <SheetRow k={t("call.row.goal")} v={p.goal} />
      </dl>
      <figure class="call-say" lang={/[一-鿿]/.test(s.open) ? "zh" : undefined}>
        <figcaption>{t("call.sheet.open")}</figcaption>
        <blockquote>{s.open}</blockquote>
      </figure>
      <dl class="call-plan">
        <SheetRow k={t("call.sheet.ask")} v={s.ask} />
        <SheetRow k={t("call.row.say")} v={p.say} />
        <SheetRow k={t("call.sheet.dont")} v={s.dont} />
        <SheetRow k={t("call.sheet.note")} v={s.note} />
      </dl>
      {open ? (
        <div class="btns decide">
          <span class="pair">
            <Btn kind={dialed ? "primary" : "secondary"} label={t("call.sheet.done")} about={d.question} onClick={() => A.decide(d.decisionId, "go")} />
            {away && awayName ? (
              <Btn kind={dialed ? "secondary" : "primary"} label={t("call.sheet.dial.on", awayName)} about={p.name} disabled={now?.phase === "asking"} onClick={() => (setDialed(true), dialOn(d.call!.callId, away.id, awayName))} />
            ) : (
              <a
                class={`btn ${dialed ? "secondary" : "primary"}`}
                href={`tel:${p.to}`}
                aria-label={spoken(A.L, t("call.sheet.dial"), p.name)}
                onClick={(e) => {
                  setDialed(true);
                  if (here) e.preventDefault(), void dialHere(d.call!.callId, p);
                }}
              >
                <span class="lbl">{t("call.sheet.dial")}</span>
              </a>
            )}
          </span>
          <Btn kind="text" label={t("call.hold")} about={d.question} onClick={() => A.decide(d.decisionId, "hold")} />
        </div>
      ) : null}
      {open && said && (
        <div class={`small ${said.warn ? "warn" : "sub"} call-dialed`} role="status">
          {said.text}
        </div>
      )}
      {open ? null : (
        <div class="resolved small" role="status">
          {d.resolved?.option === "go" ? t("call.sheet.went") : d.resolved?.option === "hold" ? t("call.held") : t("call.replied")}
        </div>
      )}
    </div>
  );
}

/** D278: how the phone took a dial, in a line under the sheet's buttons. */
export function dialWords(now: (typeof DIAL extends Map<string, infer V> ? V : never) | undefined): { text: string; warn?: boolean } | undefined {
  if (!now) return undefined;
  const name = now.phone || "Android";
  if (now.phase === "asking") return { text: t("call.sheet.dialing", name) };
  if (now.phase === "done") return { text: t(now.how === "dialer" ? "call.sheet.dialer" : now.how === "note" ? "call.sheet.noted" : "call.sheet.rang", name) };
  return { text: t(now.reason === "timeout" ? "call.sheet.dialtimeout" : now.reason === "no_phone" ? "call.sheet.nophone" : "call.sheet.dialfail", name), warn: true };
}

/** A decision about a call: its Go card, a question from the line, or a call sheet (D215). */
export function CallDecision({ d }: { d: DecisionState }) {
  if (d.call?.kind === "sheet" && d.call.plan?.sheet) return <SheetCard d={d} />;
  return d.call?.kind === "question" ? <QuestionCard d={d} /> : <GoCard d={d} />;
}

// ---------- On hand: the live row and the result ----------

/** The provider's own words for a failure, when it gave any (Ducter's stand-ins for "none" aren't words). */
const providerWords = (c: CallView) => (c.error && !/^the provider (gave|answered)|^no reason/i.test(c.error) ? c.error : "");

/** D208: why it failed, in the owner's words; the provider's own words after a colon when it gave them. */
export function failWords(c: CallView): string {
  const r = c.reason ?? "provider";
  const said = providerWords(c);
  if (r === "provider" || r === "call_failed") return said ? t(`call.fail.${r}.said`, said) : t(`call.fail.${r}`);
  return t(`call.fail.${r}`, c.plan.provider);
}

/** The row's second line: why it waits, what answered, why it failed, or the outcome as reported. */
export function callSub(c: CallView): { text: string; warn?: boolean } | undefined {
  const hint = c.hint === "screening" ? t("call.hint.screening") : "";
  // D215: a call the owner made from a call sheet: how it went, in their words, or that it was theirs.
  if (c.plan.from === "self" && callEnded(c.state)) return { text: c.outcome || t("call.self") };
  switch (c.state) {
    case "waiting":
      return c.plan.wait ? { text: c.plan.wait.why === "quiet" ? t("call.waits.quiet") : t("call.waits.callee", c.plan.wait.then) } : undefined;
    case "automated":
      return { text: hint || t("call.automated") };
    case "no_answer":
      return hint ? { text: hint } : undefined;
    case "failed":
      return { text: [failWords(c), hint].filter(Boolean).join(" "), warn: true };
    case "done":
    case "uncertain":
      return c.outcome ? { text: c.outcome } : undefined;
    case "cancelled":
      return c.reason === "too_long" ? { text: t("call.fail.too_long") } : undefined;
    case "calling":
    case "talking":
    case "question":
      return { text: c.plan.from === "own" ? t("call.sub.own", prettyNumber(c.plan.to)) : prettyNumber(c.plan.to) };
    default:
      return undefined;
  }
}

export function callLine(c: CallView): string {
  const n = c.plan.name;
  switch (c.state) {
    case "needs_go":
      return t(c.plan.from === "self" ? "call.st.sheet" : "call.st.needs_go", n);
    case "waiting":
      return t("call.st.waiting", c.plan.at ? when(c.plan.at) : t("call.when.soon"), n);
    case "calling":
      return t("call.st.calling", n);
    case "talking":
      return t("call.st.talking", n);
    case "question":
      return t("call.st.question", n);
    case "failed":
      return t(c.reason === "call_failed" ? "call.st.failed_line" : "call.st.failed", n);
    default:
      return t(`call.st.${c.state}`, n);
  }
}

/** How long a live call has run (D291: its own muted element beside the row's line, not glued to it). */
export const callClock = (c: CallView): string => (c.state === "talking" && c.talkingSince ? mmss(Math.max(0, Date.now() - Date.parse(c.talkingSince)) / 1000) : "");

function Result({ c }: { c: CallView }) {
  const [lines, setLines] = useState(false);
  return (
    <div class="call-result">
      {c.state === "automated" && c.outcome && <p class="small">{c.outcome}</p>}
      {c.summary && <p class="small">{c.summary}</p>}
      {!!c.agreed?.length && (
        <ul class="small">
          {c.agreed.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      {!!c.transcript?.length && (
        <>
          <Btn kind="text" size="sm" expanded={lines} chev label={t("call.transcript")} onClick={() => setLines(!lines)} />
          {lines && (
            <div class="call-lines small">
              {c.transcript.map((l, i) => (
                <div key={i}>
                  <b>{l.who === "them" ? t("call.them") : A.S.personaName}</b> {l.text}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {(c.durationSec !== undefined || c.costUsd !== undefined) && (
        <div class="small sub call-len">
          <Facts items={[c.durationSec !== undefined && (c.durationSec < 60 ? t("call.length.s", Math.round(c.durationSec)) : t("call.length", Math.floor(c.durationSec / 60), Math.round(c.durationSec % 60))), c.costUsd !== undefined && money(c.costUsd)]} />
        </div>
      )}
    </div>
  );
}

export function CallRow({ c }: { c: CallView }) {
  const [open, setOpen] = useState(false);
  const ended = callEnded(c.state);
  const live = ["calling", "talking", "question"].includes(c.state);
  const sub = callSub(c);
  const clock = callClock(c);
  const more = ended && !!(c.summary || c.agreed?.length || c.transcript?.length || c.durationSec !== undefined || c.costUsd !== undefined || (c.state === "automated" && c.outcome));
  return (
    <div class={`bcard call-row ${c.state}`}>
      <button class="call-row-top" disabled={!more} aria-expanded={more ? open : undefined} onClick={() => setOpen(!open)}>
        <CallArt size={36} off={ended} />
        <span class="grow">
          <span class="t">{callLine(c)}</span>
          {sub && <span class={`s${sub.warn ? " warn" : ""}`}>{sub.text}</span>}
        </span>
        {clock && <span class="call-clock small">{clock}</span>}
        {more && <span class="chev" aria-hidden="true"><Chev open={open} /></span>}
      </button>
      {c.state === "failed" && c.payUrl && <Btn kind="text" size="sm" label={t("call.pay", c.plan.provider)} onClick={() => window.open(c.payUrl, "_blank", "noopener")} />}
      {(live || c.state === "waiting") && <Btn kind="text" size="sm" label={t(live ? "call.hangup" : "call.cancel")} about={c.plan.name} onClick={() => A.callCancel(c.callId)} />}
      {more && open && <Result c={c} />}
    </div>
  );
}

// ---------- Settings › Accounts ----------

/** 用 Tuwa 打 / Call through Tuwa (under 打电话 / Phone calls): the offer, when no calling connection is there yet. */
export function PhoneOffer() {
  const s = A.signIn;
  if (s && (s.state === "waiting" || s.url === TUWA_MCP)) return <SignInPanel s={s} />;
  // D289: one group like the others: the handset not yet lit, what it does, Connect at the right.
  return (
    <Group id="acct-phone" label={t("call.offer.title")}>
      <GHead tile={<Tile><CallArt off size={40} /></Tile>} name={t("call.offer.title")} line={t("call.offer.lede")}>
        <Btn kind="primary" size="sm" label={A.connecting ? t("acct.checking") : t("call.offer.go")} disabled={A.connecting} onClick={() => A.addConnection(TUWA_MCP, "")} />
      </GHead>
      <GFoot note={t("call.offer.how")} />
    </Group>
  );
}

export function Qr({ rows, label }: { rows: string[]; label?: string }) {
  const n = rows.length;
  return (
    <svg class="call-qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} width="168" height="168" role="img" aria-label={label ?? t("call.signin.qr")}>
      <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" />
      {rows.flatMap((r, y) => [...r].map((v, x) => (v === "1" ? <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill="#1d1a16" /> : null)))}
    </svg>
  );
}

/** The device sign-in (RFC 8628): the code and the link, waiting, then how it ended. */
export function SignInPanel({ s }: { s: SignInView }) {
  const waiting = s.state === "waiting";
  const mins = s.expiresAt ? Math.max(1, Math.round((Date.parse(s.expiresAt) - Date.now()) / 60_000)) : undefined;
  return (
    <section id="acct-phone" class="src-card signin-card" aria-label={t("call.signin.title", s.name)} aria-live="polite">
      <div class="src-who">
        <CallArt off={!waiting && s.state !== "done"} size={72} />
        <h3>{t(s.reconnect ? "call.signin.again" : "call.signin.title", s.name)}</h3>
      </div>
      {waiting ? (
        <>
          <div class="small">{t("call.signin.how")}</div>
          <div class="signin-code" aria-label={t("call.signin.code")}>
            {s.userCode}
          </div>
          {s.qr && <Qr rows={s.qr} />}
          <div class="phone-acts">
            <Btn kind="primary" label={t("call.signin.open", s.name)} onClick={() => window.open(s.verifyUrlComplete ?? s.verifyUrl, "_blank", "noopener")} />
          </div>
          <div class="signin-wait small sub">
            <Facts items={[t("call.signin.waiting"), mins && t("call.signin.valid", mins)]} />
          </div>
          <Btn kind="text" size="sm" label={t("call.signin.cancel")} onClick={() => A.cancelSignIn()} />
        </>
      ) : (
        <>
          <div class={`small ${s.state === "done" ? "" : "warn"}`}>{t(`call.signin.${s.state}`, s.name)}</div>
          {s.state !== "done" && (
            <div class="phone-acts">
              <Btn kind="secondary" label={t("call.signin.retry")} onClick={() => (s.reconnect && s.id ? A.reauth(s.id) : A.addConnection(s.url, ""))} />
              <Btn kind="text" label={t("call.signin.cancel")} onClick={() => ((A.signIn = undefined), A.changed())} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** The phone card as one raised group (D289; D193, D208): its first row the handset, whether it can
 *  call and today's calls; the daily limit as a row with its choice; what Ducter turned off on the
 *  provider as quiet check lines; your voice as a row with its switch; and the last line: the rails,
 *  说明 (the consent and deleting the voice) and Disconnect, quiet until confirmed. */
/** One readiness table for calls: only a connection the home says is ok can call. An unauthorized
 *  one needs its sign-in again; unreachable (and any state a newer home adds) is not a ready card. */
export type PhoneReady = "ready" | "signed_out" | "down" | "checking";
export function phoneReady(state: ConnectionView["state"]): PhoneReady {
  switch (state) {
    case "ok":
      return "ready";
    case "unauthorized":
      return "signed_out";
    // Not looked at yet (a home just started): never "can't reach", which would be a guess.
    case "unknown":
      return "checking";
    default:
      return "down";
  }
}

export function PhoneCard({ c }: { c: ConnectionView }) {
  const p = c.phone!;
  const [stopping, setStopping] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [about, setAbout] = useState(false);
  // Batch D: 录好了 is the one-time confirm after the person records on Tuwa and comes back,
  // set by tapping 去 Tuwa 录; it never rests beside the record button.
  const [justBack, setJustBack] = useState(false);
  const ready = phoneReady(c.state);
  const out = ready !== "ready";
  const v = p.voice;
  const today = p.calls === 0 ? t("call.card.today.none") : p.calls === 1 ? t("call.card.today.one", money(p.spentTodayUsd)) : t("call.card.today", p.calls, money(p.spentTodayUsd));
  if (A.signIn?.reconnect && A.signIn.id === c.id && A.signIn.state === "waiting") return <SignInPanel s={A.signIn} />;
  const off = [p.rails?.sampling && t("call.card.sampling", p.provider), p.rails?.shared && t("call.card.shared", p.provider), p.doNotCall > 0 && t("call.card.dnc", p.doNotCall)].filter(Boolean) as string[];
  return (
    <Group id="acct-phone" label={spoken(A.L, t("call.card.title"), p.provider)}>
      <GHead
        tile={/^tuwa$/i.test(p.provider) ? <BrandTile name="tuwa" faded={out} /> : <Tile><CallArt off={out} size={40} /></Tile>}
        name={p.provider}
        line={ready === "ready" ? t("call.card.ok") : ready === "signed_out" ? t("call.card.out", p.provider) : ready === "checking" ? t("call.card.checking", p.provider) : t("call.card.down", p.provider)}
        tone={ready === "checking" ? undefined : out ? "bad" : "done"}
      >
        {ready === "ready" && <span class="g-state">{today}</span>}
        {ready === "signed_out" && <Btn kind="secondary" size="sm" label={t("call.card.signin")} onClick={() => A.reauth(c.id)} />}
        {ready === "down" && <Btn kind="secondary" size="sm" label={t("acct.retry")} about={p.provider} onClick={() => A.send({ t: "connections" })} />}
      </GHead>
      <GRow title={t("call.card.cap")} line={t("call.card.cap.help")}>
        <Seg<number> label={t("call.card.cap")} value={[5, 10, 20, 50].includes(p.capUsd) ? p.capUsd : undefined} options={[5, 10, 20, 50].map((n) => ({ v: n, label: `$${n}` }))} onPick={(n) => A.phoneCap(n)} />
      </GRow>
      {off.length > 0 && (
        <div class="g-checks">
          <b>{t("call.card.off", p.provider)}</b>
          {off.map((s) => (
            <div class="g-check small" key={s}>
              <Check />
              <span>{s}</span>
            </div>
          ))}
        </div>
      )}
      {v?.enrolled ? (
        // D296: a row on the text column like every other, its switch at the right edge.
        <GRow title={t("call.voice.use")} line={t("call.voice.use.help")}>
          <Switch label={t("call.voice.use")} on={v.on} onChange={(on) => A.phoneVoice(on ? "on" : "off")} />
        </GRow>
      ) : (
        <GRow title={t("call.voice.title")} line={t("call.voice.none")}>
          {/* Batch D: one state — not recorded shows 去 {provider} 录 › alone; 录好了 is the
              confirm after coming back, shown once, never resting beside the record button. */}
          <span class="g-acts">
            <Btn kind="secondary" size="sm" chev label={t("call.voice.record", p.provider)} onClick={() => (setJustBack(true), A.phoneVoice("record"))} />
            {justBack && <Btn kind="text" size="sm" label={t("call.voice.done")} onClick={() => (setJustBack(false), A.phoneVoice("refresh"))} />}
          </span>
        </GRow>
      )}
      {A.voiceAnswer && (
        <GBlock>
          <div class="small warn">{A.voiceAnswer}</div>
        </GBlock>
      )}
      {about && (
        <GBlock>
          <div class="small sub">{t("call.voice.consent", p.provider)}</div>
          {v?.enrolled && !deleting && (
            <span>
              <DangerButton quiet label={t("call.voice.delete")} onClick={() => setDeleting(true)} />
            </span>
          )}
        </GBlock>
      )}
      {about && deleting && <GConfirm ask={t("call.voice.delete.ask", p.provider)} keep={t("card.stop.keep")} go={t("call.voice.delete.go")} onKeep={() => setDeleting(false)} onGo={() => (setDeleting(false), A.phoneVoice("delete"))} />}
      {!stopping ? (
        <GFoot note={t("call.card.rails")}>
          <Btn kind="text" size="sm" chev label={t("call.voice.about")} about={t("call.voice.title")} expanded={about} onClick={() => setAbout(!about)} />
          <DangerButton quiet label={t("call.card.stop", p.provider)} onClick={() => setStopping(true)} />
        </GFoot>
      ) : (
        <GConfirm ask={t("call.card.stop.ask")} keep={t("card.stop.keep")} go={t("card.stop.go")} about={p.provider} onKeep={() => setStopping(false)} onGo={() => (setStopping(false), A.removeConnection(c.id))} />
      )}
    </Group>
  );
}
