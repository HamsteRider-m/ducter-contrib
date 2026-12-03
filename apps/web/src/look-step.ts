// D-PENDING: the look tiles' Up and Down (controls.tsx LookTiles; the Mac's lookRowStep in
// views/components.go). Kept apart from controls.tsx, the registry of controls.

/**
 * The tile a row below (dir 1) or above (-1) the one at i, the nearest across; on one row, the
 * next or previous tile, wrapping (a radio group's own Up and Down); past the last row down or the
 * first up, -1 (it stays).
 */
export function lookRowStep(boxes: { x: number; y: number }[], i: number, dir: number): number {
  const here = boxes[i]!;
  let best = -1;
  let bestDy = 0;
  let bestDx = 0;
  boxes.forEach((b, j) => {
    const dy = (b.y - here.y) * dir;
    if (dy < 1) return;
    const dx = Math.abs(b.x - here.x);
    if (best < 0 || dy < bestDy - 1 || (dy <= bestDy + 1 && dx < bestDx)) (best = j), (bestDy = dy), (bestDx = dx);
  });
  if (best >= 0) return best;
  if (boxes[0]!.y !== boxes[boxes.length - 1]!.y) return -1;
  return (i + dir + boxes.length) % boxes.length;
}
