export const EDGES = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
export type Edge = (typeof EDGES)[number];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MARGIN = 8;
const ok = (n: number): boolean => Number.isFinite(n);

/** Moves the boundary between sizes[boundary] and sizes[boundary + 1] by delta px, preserving their sum. */
export function resizePair(sizes: readonly number[], boundary: number, delta: number, min: number): number[] {
  const out = sizes.slice();
  const a = sizes[boundary];
  const b = sizes[boundary + 1];
  if (a === undefined || b === undefined || !Number.isInteger(boundary) || boundary < 0) return out;
  if (!ok(delta) || !ok(min) || min < 0 || sizes.some((s) => !ok(s) || s < 0)) return out;
  const combined = a + b;
  const m = Math.min(min, combined / 2);
  // Never force movement: a side already below min may only grow.
  const lo = Math.min(0, m - a);
  const hi = Math.max(0, b - m);
  const d = Math.min(Math.max(delta, lo), hi);
  const nextA = a + d;
  out[boundary] = nextA;
  out[boundary + 1] = combined - nextA;
  return out;
}

/** Drags one edge or corner of rect by (dx, dy) inside a vw x vh viewport; opposite edges stay fixed. */
export function resizeRect(rect: Rect, edge: Edge, dx: number, dy: number, vw: number, vh: number): Rect {
  const copy = { ...rect };
  const nums = [rect.x, rect.y, rect.width, rect.height, dx, dy, vw, vh];
  if (!nums.every(ok) || rect.width < 0 || rect.height < 0 || vw <= 0 || vh <= 0) return copy;
  if (!(EDGES as readonly string[]).includes(edge)) return copy;
  const minW = Math.max(0, Math.min(260, vw - 2 * MARGIN));
  const minH = Math.max(0, Math.min(180, vh - 2 * MARGIN));
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;
  // Viewport margin wins over min size when both cannot hold.
  if (edge.includes('w')) left = Math.max(MARGIN, Math.min(left + dx, right - minW));
  if (edge.includes('e')) right = Math.min(vw - MARGIN, Math.max(right + dx, left + minW));
  if (edge.includes('n')) top = Math.max(MARGIN, Math.min(top + dy, bottom - minH));
  if (edge.includes('s')) bottom = Math.min(vh - MARGIN, Math.max(bottom + dy, top + minH));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
