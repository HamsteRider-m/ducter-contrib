// D704 (#294) and D706 (#294, Phase 2): pins as chips in a composer — the shared RefChip grammar
// (D534) with its own number bead, what the pin points at, the person's note, and × to drop it.
// One component for both places a pin can land: an app's edit box (D704) and the opened task's
// composer for the workbench's Preview (Phase 2). The words are the one shared set.
import { appPointLabel, type AppPoint } from "@ducter/protocol";
import { A } from "./app.ts";

export function PointChips({ points, onRemove, onClear }: { points: AppPoint[]; onRemove: (id: string) => void; onClear?: () => void }) {
  const t = (k: string) => A.L.t(k);
  if (!points.length) return null;
  return (
    <div class="point-chips" role="list" aria-label={t("app.point.chips")}>
      {points.map((p, i) => (
        <span class="ref-chip k-point" role="listitem" key={p.id}>
          <b class="point-n" aria-hidden="true">
            {i + 1}
          </b>
          <span class="ref-w" title={p.name || p.text || p.selector}>
            {appPointLabel(p)}
          </span>
          {p.note && <span class="point-note">{p.note}</span>}
          <button type="button" class="point-x" aria-label={t("app.point.remove")} onClick={() => onRemove(p.id)}>
            ×
          </button>
        </span>
      ))}
      {onClear && (
        <button type="button" class="point-clear" aria-label={t("app.point.clear.about")} onClick={onClear}>
          {t("app.point.clear")}
        </button>
      )}
    </div>
  );
}