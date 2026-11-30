// D704 (#294) and D706 (#294, Phase 2): pins as chips in a composer — the shared RefChip grammar
// (D534) with its own number bead, what the pin points at, the person's note, and × to drop it.
// One component for every place numbered chips land: an app's edit box (D704), the opened task's
// composer for the workbench's Preview (Phase 2), and #307's 引用 / Quote in the conversation's
// composer and its sent bubble (items: a plain label and note, a tap that opens it, no × once sent).
// The words are the one shared set, or the caller's.
import { appPointLabel, type AppPoint } from "@ducter/protocol";
import { A } from "./app.ts";
import { Btn } from "./controls.tsx";

/** #307: one numbered chip that isn't a pin: its label (a quote in its marks), its note, the mono face for code. */
export interface ChipItem {
  id: string;
  label: string;
  note?: string;
  mono?: boolean;
  /** Its whole words, the tooltip. */
  title?: string;
}

/** The words a strip speaks (keys): the list's name, the ×, Clear and what Clear does. Pins' by default. */
export interface ChipWords {
  list: string;
  remove: string;
  clear: string;
  clearAbout: string;
}
const PIN_WORDS: ChipWords = { list: "app.point.chips", remove: "app.point.remove", clear: "app.point.clear", clearAbout: "app.point.clear.about" };

export function PointChips({ points, items, onRemove, onClear, onOpen, open, words = PIN_WORDS, cls }: { points?: AppPoint[]; items?: ChipItem[]; onRemove?: (id: string) => void; onClear?: () => void; /** #307: a tap on a chip's label (its note, or the message it came from). */ onOpen?: (id: string) => void; /** #307: the chip whose note is open (pressed). */ open?: string; words?: ChipWords; cls?: string }) {
  const t = (k: string) => A.L.t(k);
  const list: ChipItem[] = items ?? (points ?? []).map((p) => ({ id: p.id, label: appPointLabel(p), note: p.note, title: p.name || p.text || p.selector }));
  if (!list.length) return null;
  return (
    <div class={`point-chips${cls ? ` ${cls}` : ""}`} role="list" aria-label={t(words.list)}>
      {list.map((p, i) => (
        <span class="ref-chip k-point" data-mono={p.mono || undefined} data-on={open === p.id || undefined} role="listitem" key={p.id}>
          <b class="point-n" aria-hidden="true">
            {i + 1}
          </b>
          {onOpen ? (
            <button type="button" class="point-open" title={p.title ?? p.label} aria-pressed={open === p.id} onClick={() => onOpen(p.id)}>
              <span class="ref-w">{p.label}</span>
              {p.note && <span class="point-note">{p.note}</span>}
            </button>
          ) : (
            <>
              <span class="ref-w" title={p.title ?? p.label}>
                {p.label}
              </span>
              {p.note && <span class="point-note">{p.note}</span>}
            </>
          )}
          {onRemove && (
            <button type="button" class="point-x" aria-label={t(words.remove)} onClick={() => onRemove(p.id)}>
              ×
            </button>
          )}
        </span>
      ))}
      {onClear && (
        // The shared text button, not a chip of its own: Clear is an action on the strip, not a pin.
        <span class="point-clear-item" role="listitem">
          <Btn kind="text" size="sm" class="point-clear" label={t(words.clear)} about={t(words.clearAbout)} onClick={onClear} />
        </span>
      )}
    </div>
  );
}
