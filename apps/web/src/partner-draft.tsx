// D-PENDING (#374, D800 (6)): a partner drawn by another, on its one card in the conversation
// (design/personas.md "A partner makes a partner"). The question, the figure in its six states
// (a pose the draft has no frame for stands as it will: its idle with that state's mark, or faded
// resting), its name and what it looks after, how it talks in a line, then 加进来 / Add it (the
// person's own Go) and 先不要 / Not now. At PARTNERS_MAX it says so and offers no Add. Added here,
// the new partner walks into its own conversation (app.ts addDrawn, D565).
import { PARTNERS_MAX, PARTNER_POSES, type PartnerPose } from "@ducter/protocol/src/partners.ts";
import { A } from "./app.ts";
import { Btn } from "./controls.tsx";
import type { DecisionState } from "./store.ts";
import { Avatar, Check } from "./views.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** The six states in the order a partner lives them: resting, at work, needs you, waiting, done, asleep. */
const STAGE: PartnerPose[] = ["idle", "working", "needsyou", "waiting", "done", "napping"];

/** Whether the home is full and this draft would be a new partner (the same name is this draft added already). */
export function draftFull(name: string): boolean {
  const ps = A.partners ?? [];
  return ps.length >= PARTNERS_MAX && !ps.some((p) => p.name === name);
}

export function PartnerDraftBody({ d }: { d: DecisionState }) {
  const pd = d.partnerDraft!;
  A.noteDraftFigure(pd.figure);
  const open = !d.resolved && !d.pending;
  const full = draftFull(pd.name);
  const wear = { figure: pd.figure.slug, look: pd.look ?? "sand" };
  const settled = d.resolved
    ? d.resolved.by === "ended"
      ? t("pdraft.replaced")
      : d.resolved.option === "go"
        ? t("partners.added", pd.name)
        : t("pdraft.kept")
    : d.pending === "go"
      ? t("pdraft.adding")
      : d.pending
        ? t("pdraft.kept")
        : "";
  return (
    <>
      <div class="q">{t("pdraft.q", pd.name)}</div>
      <div class={`pd-stage${open ? "" : " settled"}`} role="group" aria-label={t("pdraft.stage", pd.name)}>
        <div class="pd-row">
          {STAGE.filter((p) => (PARTNER_POSES as readonly string[]).includes(p)).map((p) => (
            <span key={p} class="pd-pose">
              <Avatar size={52} state={p} wear={wear} who={pd.name} />
            </span>
          ))}
        </div>
      </div>
      <div class="pd-facts">
        {pd.about && <p class="pd-about">{t("partners.about.shown", pd.about)}</p>}
        {pd.style && <p class="pd-talk">{t("pdraft.talk", pd.style)}</p>}
      </div>
      {open ? (
        <>
          {full && <div class="dl pd-full">{t("pdraft.full", PARTNERS_MAX)}</div>}
          {/* D482: the one action first, declining as quiet text after it. */}
          <div class="dk-acts" role="group">
            {!full && <Btn kind="primary" label={t("pdraft.go")} about={pd.name} onClick={() => A.addDrawn(d.decisionId, pd.name)} />}
            <span class="dk-quiet">
              <Btn kind="text" label={t("pdraft.hold")} about={pd.name} onClick={() => A.decide(d.decisionId, "hold")} />
            </span>
          </div>
        </>
      ) : (
        <div class="resolved" role="status">
          <span class="tick">
            <Check />
          </span>
          {settled}
        </div>
      )}
    </>
  );
}
