// D-PENDING: the places worth the person's own visit a task picked, under the partner's words about
// it. Each pick: what is asked there (the link, opened in their browser), why it fits them, and its
// facts each their own element (where, heat, replies, age; never joined by a dot, D291). A draft
// waits behind 草稿 / Draft and has one act, Copy: nothing here can send it, and the block says so once.
// The Mac's `picksRows` (apps/desktop/internal/views/picks.go).
import { useState } from "preact/hooks";
import { placeName, type Pick, type PicksView } from "@ducter/protocol";
import { A } from "./app.ts";
import { Btn, Facts, TextLink } from "./controls.tsx";
import { ago } from "./format.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** The heat words for this place (points, likes, upvotes), a table by place. */
const pointsKey = (place: string) => (["hn", "x", "reddit"].includes(place) ? `picks.points.${place}` : "picks.points.other");

function PickRow({ p, i }: { p: Pick; i: number }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const where = placeName(p.place);
  const copy = () =>
    void navigator.clipboard?.writeText(p.draft ?? "").then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    });
  return (
    <li class="pick">
      <span class="pick-n" aria-hidden="true">
        {i + 1}
      </span>
      <div class="pick-body">
        <TextLink class="pick-asked" href={p.url} label={p.asked} about={where} />
        <div class="pick-why" dir="auto">
          {p.why}
        </div>
        <Facts
          class="pick-facts"
          items={[where, p.points !== undefined && (p.points === 1 ? t(`${pointsKey(p.place)}.one`) : t(pointsKey(p.place), p.points)), p.replies !== undefined && (p.replies === 1 ? t("picks.replies.one") : t("picks.replies", p.replies)), p.at && ago(A.L, p.at)]}
        />
        {p.draft && (
          <div class={`pick-draft${open ? " open" : ""}`}>
            <TextLink class="pick-draft-toggle" label={t(open ? "picks.draft.hide" : "picks.draft")} about={p.asked} expanded={open} onClick={() => setOpen(!open)} />
            {open && (
              <>
                <blockquote class="pick-draft-text" dir="auto">
                  {p.draft}
                </blockquote>
                <span class="g-acts">
                  <Btn kind="secondary" size="sm" label={t(copied ? "picks.copied" : "picks.copy")} about={p.asked} onClick={copy} />
                  {copied && (
                    <small class="pick-paste" aria-live="polite">
                      {t("picks.paste", where)}
                    </small>
                  )}
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function PicksBlock({ v }: { v: PicksView }) {
  const drafts = v.items.some((p) => p.draft);
  return (
    <div class="picks" role="group" aria-label={t("picks.label", v.items.length)}>
      <ol class="pick-list">
        {v.items.map((p, i) => (
          <PickRow key={p.url} p={p} i={i} />
        ))}
      </ol>
      {drafts && <p class="pick-note small sub">{t("picks.draft.note")}</p>}
    </div>
  );
}
