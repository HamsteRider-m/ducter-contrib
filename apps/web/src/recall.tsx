// D304: the conversation side of Nowledge Mem, said quietly.
//   - RecallLine: one quiet, tappable line under a reply a recalled memory changed: 想起了你 11 月
//     10 日 说的 / Remembered from what you said on Nov 10, or what Claude Code saved. Never a list
//     of what it read; at most one per reply (the home sends at most one).
//   - RecallSheet: that memory (its title, who it is from, the day) with 改 / Fix (D708: the
//     title becomes the shared multi-line field at the card's content width; the corrected words
//     go back to Mem, which retires the old memory; a refusal says why in the failed ink), 忘掉 /
//     Forget, which asks first, and 在 Nowledge Mem 里打开 / Open in Nowledge Mem.
//   - LearnedLine: the week's first morning note offers, in one line, to show what it noted.
//   - LearnedSheet: 这周记下的 / What it learned this week: each line confirmed, fixed (written back
//     to Mem through nmem by the home) or forgotten.
// Its own component, apart from the conversation renderer (views.tsx calls RecallLine once per
// partner message). The Mac's: apps/desktop/internal/views/recall.go.
import { useEffect, useRef, useState } from "preact/hooks";
import { A } from "./app.ts";
import { Coin } from "./coin.tsx";
import { Btn, Chev, DangerButton, Facts, LinkBtn, TextBox } from "./controls.tsx";
import { ago, calDay } from "./format.ts";
import { MEM_SITE, Notebook, PastPair } from "./memory.tsx";
import { recallLine, threadLines, weekNoted } from "./mem-view.ts";
import { Check } from "./views.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
const COINS: Record<string, string> = { "Claude Code": "claude-code", Codex: "codex", pi: "pi" };

/** Under a partner message: the one quiet source line, when a recall changed it. */
export function RecallLine({ seq }: { seq: number }) {
  const r = A.recalledUnder(seq);
  if (!r) return null;
  const { key, args } = recallLine(r, calDay(A.L, r.date));
  return (
    <button class="recall-line" aria-haspopup="dialog" onClick={() => A.openRecall(r.seq)}>
      <Notebook size={16} />
      <span class="recall-words">{t(key, ...args)}</span>
      <Chev />
    </button>
  );
}

/** D-PENDING: the 想起了 line the offer was just answered with 打开 under (this device only, until reload). */
let memTalkJustOn: number | undefined;

/**
 * D-PENDING: memTalk's one offer, a quiet line under the first 想起了 from another AI tool: what it
 * would do, 打开 / Turn on and 不用了 / No thanks. Never a dialog; after a no it never comes back
 * (the home keeps the answer). After 打开 it says where to turn it off, once, here.
 */
export function MemTalkOffer({ seq }: { seq: number }) {
  const r = A.recalledUnder(seq);
  const s = A.settings;
  if (!r || !s) return null;
  if (s.memTalk && memTalkJustOn === r.seq)
    return (
      <p class="memtalk-offer done" role="status">
        <span class="memtalk-offer-words">{t("memtalk.offer.done")}</span>
      </p>
    );
  if (s.memTalk || s.memTalkOffer !== r.seq) return null;
  return (
    <div class="memtalk-offer" data-seq={r.seq}>
      <span class="memtalk-offer-words">{t("memtalk.offer")}</span>
      <span class="memtalk-offer-acts">
        <Btn
          kind="text"
          size="sm"
          label={t("memtalk.offer.go")}
          about={t("memtalk.row")}
          onClick={() => {
            memTalkJustOn = r.seq;
            A.setSettings({ memTalk: true });
          }}
        />
        <Btn
          kind="text"
          size="sm"
          label={t("memtalk.offer.no")}
          about={t("memtalk.row")}
          onClick={() => {
            A.setSettings({ memTalkDecline: true });
            if (A.settings) delete A.settings.memTalkOffer;
            A.changed();
          }}
        />
      </span>
    </div>
  );
}

/**
 * D689: under an answer to "what do you remember about me?", one quiet line opens Settings ›
 * 记忆 / Memory: the whole list, where each one can be fixed or forgotten.
 */
export function MemoryListLine({ seq }: { seq: number }) {
  if (!A.memoryListedUnder(seq)) return null;
  return (
    <button class="recall-line mem-list-line" onClick={() => A.openSettings("memory")}>
      <Notebook size={16} />
      <span class="recall-words">{t("memory.list.line")}</span>
      <Chev />
    </button>
  );
}

/** Escape closes the sheet wherever the focus is (a button that asked may be gone by then). */
function useEscape(close: () => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      close();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}
const closeSheet = () => ((A.sheet = null), A.changed());

/** What it remembered: the memory, who it is from, the day; Fix (D708), Forget (asks) and Open in Nowledge Mem. */
export function RecallSheet({ seq }: { seq: number }) {
  const r = [...A.S.recalled.values()].find((x) => x.seq === seq);
  const [asking, setAsking] = useState(false);
  const [fixing, setFixing] = useState(false);
  // D710: the pair behind a corrected memory's quiet fact, on request.
  const [showPast, setShowPast] = useState(false);
  const [words, setWords] = useState(r ? r.title : "");
  const panel = useRef<HTMLDivElement>(null);
  const fixBox = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    setFixing(false);
    setAsking(false);
    setShowPast(false);
    setWords("");
  }, [seq]);
  useEffect(() => {
    // D708: the shared multi-line field, the whole memory in view, the caret at its end.
    if (!fixing) return;
    const el = fixBox.current?.querySelector("textarea");
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.scrollTop = 0;
  }, [fixing]);
  useEscape(closeSheet);
  if (!r) return null;
  // D708: a correction made here changes what the card shows and what 忘掉 / Forget names,
  // on this client and on every other (the home keeps it against this line's seq).
  const fx = A.mem?.recallFixed?.find((x) => x.seq === seq);
  const id = fx?.memoryId ?? r.memoryId;
  const title = fx?.title ?? r.title;
  // D710: the corrected memory's past, when Nowledge Mem answered it (nothing otherwise).
  const past = fx?.past;
  const tool = r.by === "tool" && r.from ? r.from : undefined;
  const thread = !!r.thread && !!tool;
  const from = thread ? t("recall.from.thread", tool) : tool ? t("recall.from.tool", tool) : r.by === "said" ? t("recall.from.said") : t("recall.from.you");
  const coin = tool ? COINS[tool] : undefined;
  // D799: which part of the conversation it was: the lines Mem returned to that turn's search.
  const said = thread ? threadLines(r) : [];
  const busy = A.memBusy?.id === id && A.memBusy.op === "fix" ? A.memBusy : undefined;
  const failed = A.memFailed?.id === id && A.memFailed.op === "fix" ? A.memFailed : undefined;
  const saveFix = () => {
    const w = words.trim();
    if (!w || w === title) {
      setFixing(false);
      return;
    }
    A.memFix(id, w, r.kind, seq);
    setFixing(false);
  };
  return (
    <>
      <div class="scrim" onClick={closeSheet} />
      <div ref={panel} tabIndex={-1} class="recall-sheet" role="dialog" aria-modal="true" aria-label={t("recall.title")}>
        <div class="past-head">
          <h2>{t("recall.title")}</h2>
          <button class="past-x" aria-label={t("nav.back")} onClick={closeSheet}>
            ×
          </button>
        </div>
        <div class="recall-body">
          <div class="recall-card">
            <span class="recall-mark">{coin ? <Coin harness={coin} size={40} /> : tool ? <span class="mem-tool-letter">{[...tool][0]?.toUpperCase()}</span> : <Notebook size={40} />}</span>
            <div class="recall-text">
              {fixing ? (
                <div
                  class="recall-fix"
                  ref={fixBox}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      saveFix();
                    }
                    if (e.key === "Escape") e.preventDefault(), e.stopPropagation(), setWords(title), setFixing(false);
                  }}
                >
                  <TextBox value={words} label={t("learned.fix")} onInput={setWords} />
                </div>
              ) : (
                <p class="recall-t" dir="auto">{title}</p>
              )}
              <Facts
                class="recall-facts"
                items={[
                  from,
                  calDay(A.L, r.date),
                  // D710: a corrected memory says so, quietly, with the day Mem recorded it; tapped,
                  // the pair behind it (what it said before, who wrote the original and when).
                  past && !fixing ? (
                    <Btn kind="text" size="sm" flush chev expanded={showPast} label={t("mem.past.fixed", calDay(A.L, past.fixedAt))} about={title} onClick={() => setShowPast(!showPast)} />
                  ) : fx && !fixing ? (
                    <span class="learned-ok">
                      <Check />
                      {t("learned.fixed")}
                    </span>
                  ) : undefined,
                ]}
              />
              {past && showPast && !fixing && <PastPair past={past} />}
              {said.length > 0 && (
                <dl class="recall-said">
                  {said.map((l, i) => [
                    <dt key={`w${i}`}>{l.who === "you" ? t("recall.thread.you") : l.who}</dt>,
                    <dd key={`t${i}`} dir="auto">
                      {l.text}
                    </dd>,
                  ])}
                </dl>
              )}
            </div>
          </div>
          <p class="recall-why">{thread ? t(said.length ? "recall.thread.said" : "recall.thread.why") : t("recall.why")}</p>
          {thread ? (
            // D433: the conversation is the tool's: nothing to fix or forget here. D799: the line
            // can be hidden (nothing is written to Mem), and Open still leads to where to read it.
            <div class="recall-acts">
              <Btn kind="text" size="sm" label={t("recall.thread.hide")} about={title} onClick={() => (A.forget(r.seq), closeSheet())} />
              <LinkBtn kind="secondary" size="sm" href={MEM_SITE} label={t("recall.open")} />
            </div>
          ) : busy ? (
            <div class="recall-ask" role="status" aria-busy="true">
              <p class="mem-wait">
                <span class="spin sm" aria-hidden="true" /> {t("mem.done.wait")}
              </p>
            </div>
          ) : fixing ? (
            <div class="recall-acts fix">
              {/* D533: the group's primary first, on the left; the quiet way out after it. */}
              <Btn kind="primary" size="sm" label={t("recall.fix.save")} disabled={!words.trim() || words.trim() === title} onClick={saveFix} />
              <Btn kind="text" size="sm" label={t("learned.cancel")} onClick={() => (setWords(title), setFixing(false))} />
            </div>
          ) : asking ? (
            <div class="recall-ask" role="alert">
              <p>{tool ? t("recall.forget.tool", title, tool) : t("mem.forget.ask", title)}</p>
              <div class="recall-acts">
                <Btn kind="text" size="sm" label={t("mem.forget.keep")} onClick={() => setAsking(false)} />
                <DangerButton label={t("partner.memory.forget")} about={title} onClick={() => (A.forget(r.seq), closeSheet())} />
              </div>
            </div>
          ) : (
            <>
              {/* D652/D708: a refusal leaves the card as it was, with why and the one way
                  through; the actions stay so it can be tried again. */}
              {failed && <p class="mem-failed" role="alert">{failed.why === "copy_left" ? t("mem.done.why.copy_left") : t(`mem.done.failed.${failed.op}`, t(`mem.done.why.${failed.why}`))}</p>}
              <div class="recall-acts">
                <Btn kind="text" size="sm" label={t("learned.fix")} about={title} onClick={() => (setFixing(true), setWords(title))} />
                <DangerButton quiet label={t("partner.memory.forget")} about={title} onClick={() => setAsking(true)} />
                <LinkBtn kind="secondary" size="sm" href={MEM_SITE} label={t("recall.open")} />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/** In the week's first morning note: one line offering to show what it noted. */
export function LearnedLine({ count }: { count: number }) {
  // D482: one quiet link at the note's foot, beside Done for you; the sheet asks whether each is right.
  return <Btn kind="text" size="sm" chev class="learned-open" label={count === 1 ? t("learned.link.one") : t("learned.link", String(count))} onClick={() => A.openLearned()} />;
}

type Noted = NonNullable<typeof A.mem>["noted"][number];

function LearnedRow({ n }: { n: Noted }) {
  const [mode, setMode] = useState<"" | "fix" | "forget">("");
  const [showPast, setShowPast] = useState(false);
  const [words, setWords] = useState(n.title);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (mode === "fix") field.current?.focus(), field.current?.select();
  }, [mode]);
  const save = () => {
    if (words.trim() && words.trim() !== n.title) A.correctNoted(n.seq, words);
    setMode("");
  };
  if (mode === "forget")
    return (
      <div class="learned-row asking" role="alert">
        <p class="learned-ask">{n.memoryId ? t("mem.forget.ask", n.title) : t("mem.forget.ask.hide", n.title)}</p>
        <div class="learned-acts">
          <Btn kind="text" size="sm" label={t("mem.forget.keep")} onClick={() => setMode("")} />
          <DangerButton label={t("partner.memory.forget")} about={n.title} onClick={() => A.forget(n.seq)} />
        </div>
      </div>
    );
  if (mode === "fix")
    return (
      <div class="learned-row fixing">
        <span class="mem-dot" />
        <form
          class="learned-fix"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            ref={field}
            value={words}
            maxLength={80}
            aria-label={t("learned.fix")}
            dir="auto"
            onInput={(e) => setWords(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.preventDefault(), e.stopPropagation(), setWords(n.title), setMode("");
            }}
          />
          <div class="learned-acts">
            <Btn kind="text" size="sm" label={t("learned.cancel")} onClick={() => (setWords(n.title), setMode(""))} />
            <Btn kind="secondary" size="sm" label={t("learned.save")} disabled={!words.trim()} onClick={save} />
          </div>
        </form>
      </div>
    );
  return (
    <div class="learned-row">
      <span class="mem-dot" />
      <div class="learned-text">
        <p class="learned-t" dir="auto">{n.title}</p>
        <Facts
          class="learned-facts"
          items={[
            ago(A.L, n.at),
            // D710: a corrected line says so, quietly, with the day Mem recorded the correction;
            // tapped, the pair behind it. Without Mem's answer the older plain mark stands.
            n.past ? (
              <Btn kind="text" size="sm" flush chev expanded={showPast} label={t("mem.past.fixed", calDay(A.L, n.past.fixedAt))} about={n.title} onClick={() => setShowPast(!showPast)} />
            ) : (
              n.corrected && t("learned.fixed")
            ),
            n.confirmed && (
              <span class="learned-ok">
                <Check />
                {t("learned.checked")}
              </span>
            ),
          ]}
        />
        {n.past && showPast && <PastPair past={n.past} />}
      </div>
      <div class="learned-acts">
        {!n.confirmed && <Btn kind="secondary" size="sm" label={t("learned.right")} about={n.title} onClick={() => A.confirmNoted(n.seq)} />}
        <Btn kind="text" size="sm" label={t("learned.fix")} about={n.title} onClick={() => setMode("fix")} />
        <DangerButton quiet label={t("partner.memory.forget")} about={n.title} onClick={() => setMode("forget")} />
      </div>
    </div>
  );
}

/** 这周记下的 / What it learned this week: a centred panel when wide, the whole screen on a phone. */
export function LearnedSheet() {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  useEscape(closeSheet);
  const week = weekNoted(A.mem?.noted ?? []);
  return (
    <>
      <div class="scrim" onClick={closeSheet} />
      <div ref={panel} tabIndex={-1} class="learned-sheet" role="dialog" aria-modal="true" aria-label={t("learned.title")}>
        <div class="past-head">
          <h2>{t("learned.title")}</h2>
          <button class="past-x" aria-label={t("nav.back")} onClick={closeSheet}>
            ×
          </button>
        </div>
        <p class="learned-lede">{t("learned.lede")}</p>
        <div class="learned-list">
          {A.mem && !week.length && <p class="past-none">{t("learned.none")}</p>}
          {week.map((n) => (
            <LearnedRow key={n.seq} n={n} />
          ))}
        </div>
      </div>
    </>
  );
}
