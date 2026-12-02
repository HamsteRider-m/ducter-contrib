// #374: where each custom clay figure frame stands. No app state here: app.ts uses it, and partners.tsx imports app.ts.
import type { CustomFigureInfo } from "@ducter/protocol/src/partners.ts";

/**
 * #374, D-PENDING (c): each custom figure frame stands where a built-in one does. A PNG frame's fit
 * was measured by the home (its feet and its size beside the pebble): scaled about its feet, then
 * moved so they stand at the square's bottom centre. A WebP frame (not measured) is scaled by its
 * figure.json optical about the bottom, as before.
 */
export function customFigureRules(figs: readonly CustomFigureInfo[]): string {
  const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
  const rules: string[] = [];
  for (const fig of figs) {
    if (fig.fit) {
      for (const [pose, f] of Object.entries(fig.fit)) {
        if (!f) continue;
        const sel = pose === "idle" ? `img[src*="art/custom-fig/${fig.slug}/idle."], img[src*="art/custom-fig/${fig.slug}/idle_closed."]` : `img[src*="art/custom-fig/${fig.slug}/${pose}."]`;
        rules.push(`${sel} { transform-origin: ${pct(f.x)} ${pct(f.y)}; scale: ${f.s}; translate: ${pct(0.5 - f.x)} ${pct(1 - f.y)}; }`);
      }
    } else if (fig.optical !== undefined && fig.optical !== 1) {
      rules.push(`img[src*="art/custom-fig/${fig.slug}/"] { scale: ${fig.optical}; transform-origin: 50% 100%; }`);
    }
  }
  return rules.join("\n");
}
