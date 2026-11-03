import { describe, expect, it } from 'vitest';
import { EDGES, resizePair, resizeRect, type Edge } from './resize-math';

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

describe('resizePair', () => {
  it('grows left, shrinks right, preserves total and others', () => {
    const s = [100, 200, 300];
    const r = resizePair(s, 1, 40, 50);
    expect(r).toEqual([100, 240, 260]);
    expect(sum(r)).toBe(sum(s));
  });

  it('is inverted by the opposite delta', () => {
    const s = [120, 300, 180];
    expect(resizePair(resizePair(s, 0, 30, 50), 0, -30, 50)).toEqual(s);
  });

  it('clamps huge deltas at min', () => {
    expect(resizePair([100, 200, 300], 1, 1e9, 50)).toEqual([100, 450, 50]);
    expect(resizePair([100, 200, 300], 1, -1e9, 50)).toEqual([100, 50, 450]);
  });

  it('caps impossible min at half the combined size', () => {
    expect(resizePair([100, 100], 0, 30, 500)).toEqual([100, 100]);
    expect(resizePair([60, 140], 0, 1e6, 500)).toEqual([100, 100]);
  });

  it('does not force movement or shrink a side already below min', () => {
    expect(resizePair([10, 500], 0, 0, 100)).toEqual([10, 500]);
    expect(resizePair([10, 500], 0, -5, 100)).toEqual([10, 500]);
  });

  it('does not mutate and returns a copy on invalid input', () => {
    const s = Object.freeze([100, 200]);
    for (const [b, d, m] of [[-1, 10, 0], [1, 10, 0], [0.5, 10, 0], [0, NaN, 0], [0, 10, -1], [0, Infinity, 0]] as const) {
      const r = resizePair(s, b, d, m);
      expect(r).toEqual([100, 200]);
      expect(r).not.toBe(s);
    }
    expect(resizePair([-5, 100], 0, 10, 0)).toEqual([-5, 100]);
    expect(resizePair([], 0, 10, 0)).toEqual([]);
  });
});

describe('resizeRect', () => {
  const rect = Object.freeze({ x: 100, y: 100, width: 400, height: 300 });
  const VW = 1000;
  const VH = 800;
  const edges = (r: { x: number; y: number; width: number; height: number }) => ({
    l: r.x, t: r.y, r: r.x + r.width, b: r.y + r.height,
  });

  it.each(EDGES)('moves only the %s edges and keeps opposite edges fixed', (edge: Edge) => {
    const before = edges(rect);
    const after = edges(resizeRect(rect, edge, 50, 50, VW, VH));
    expect(after.l).toBe(edge.includes('w') ? 150 : before.l);
    expect(after.r).toBe(edge.includes('e') ? 550 : before.r);
    expect(after.t).toBe(edge.includes('n') ? 150 : before.t);
    expect(after.b).toBe(edge.includes('s') ? 450 : before.b);
  });

  it('clamps huge deltas to the 8px viewport margin', () => {
    expect(edges(resizeRect(rect, 'nw', -1e6, -1e6, VW, VH))).toEqual({ l: 8, t: 8, r: 500, b: 400 });
    expect(edges(resizeRect(rect, 'se', 1e6, 1e6, VW, VH))).toEqual({ l: 100, t: 100, r: 992, b: 792 });
  });

  it('clamps huge shrinking deltas to min size', () => {
    const r = resizeRect(rect, 'nw', 1e6, 1e6, VW, VH);
    expect(r).toEqual({ x: 240, y: 220, width: 260, height: 180 });
    const small = resizeRect({ x: 8, y: 8, width: 184, height: 84 }, 'se', -1e6, -1e6, 200, 100);
    expect(small).toEqual({ x: 8, y: 8, width: 184, height: 84 });
  });

  it('does not mutate and returns a copy on invalid input', () => {
    for (const args of [[NaN, 0, VW, VH], [0, Infinity, VW, VH], [0, 0, 0, VH], [0, 0, VW, NaN]] as const) {
      const r = resizeRect(rect, 'e', args[0], args[1], args[2], args[3]);
      expect(r).toEqual(rect);
      expect(r).not.toBe(rect);
    }
    expect(resizeRect(rect, 'x' as Edge, 10, 10, VW, VH)).toEqual(rect);
    expect(resizeRect({ ...rect, width: -1 }, 'e', 10, 0, VW, VH)).toEqual({ ...rect, width: -1 });
  });
});
