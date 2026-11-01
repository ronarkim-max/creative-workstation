import { describe, expect, it } from 'vitest';
import { IDS, defaultDock, movePanel, readDock, resizeSlot, type DockLayout } from './dock-model';

const frozen = (l: DockLayout): DockLayout => {
  Object.freeze(l.order);
  for (const v of Object.values(l.sizes)) Object.freeze(v);
  Object.freeze(l.sizes);
  return Object.freeze(l);
};

describe('defaultDock', () => {
  it('places each panel in its own slot with no sizes', () => {
    expect(defaultDock()).toEqual({ version: 1, order: [...IDS], sizes: {} });
    expect(defaultDock().order).not.toBe(defaultDock().order);
  });
});

describe('movePanel', () => {
  it('swaps occupants and the inverse move restores the layout', () => {
    const a = defaultDock();
    const b = movePanel(a, 'outline', 'review');
    expect(b.order[IDS.indexOf('review')]).toBe('outline');
    expect(b.order[IDS.indexOf('outline')]).toBe('review');
    expect([...b.order].sort()).toEqual([...IDS].sort());
    expect(movePanel(b, 'outline', 'outline')).toEqual(a);
  });

  it('ignores unknown ids and same-slot moves', () => {
    const a = defaultDock();
    expect(movePanel(a, 'nope' as never, 'ai')).toBe(a);
    expect(movePanel(a, 'ai', 'nope' as never)).toBe(a);
    expect(movePanel(a, 'ai', 'ai')).toBe(a);
  });

  it('keeps slot sizes with the slot and does not mutate input', () => {
    const a = frozen(resizeSlot(defaultDock(), 'audio', 500, 400));
    const b = movePanel(a, 'ai', 'audio');
    expect(b.sizes.audio).toEqual({ width: 500, height: 400 });
    expect(a.order).toEqual([...IDS]);
  });
});

describe('resizeSlot', () => {
  it('rounds and clamps', () => {
    const l = resizeSlot(defaultDock(), 'ai', 300.6, 9999);
    expect(l.sizes.ai).toEqual({ width: 301, height: 1600 });
    expect(resizeSlot(defaultDock(), 'ai', 1, -5).sizes.ai).toEqual({ width: 240, height: 180 });
    expect(resizeSlot(defaultDock(), 'ai', 1e6, 0).sizes.ai).toEqual({ width: 2400, height: 180 });
  });

  it('leaves the original for invalid numbers or slots', () => {
    const a = frozen(resizeSlot(defaultDock(), 'ai', 500, 500));
    for (const [w, h] of [[NaN, 300], [300, Infinity], ['300' as unknown as number, 300]] as const) {
      expect(resizeSlot(a, 'ai', w, h)).toBe(a);
    }
    expect(resizeSlot(a, 'zzz' as never, 300, 300)).toBe(a);
  });
});

describe('readDock', () => {
  it('round-trips a valid layout', () => {
    const l = resizeSlot(movePanel(defaultDock(), 'inspector', 'outline'), 'outline', 640, 480);
    expect(readDock(JSON.stringify(l))).toEqual(l);
  });

  it('returns defaults for missing, corrupted, oversized or wrong-shaped input', () => {
    const d = defaultDock();
    for (const t of [null, '', '{', 'null', '[]', '42', '{"version":2}', '{"version":"1"}',
      '{"version":1,"extra":true}', JSON.stringify({ version: 1, order: [...IDS], pad: 'x'.repeat(9000) })]) {
      expect(readDock(t)).toEqual(d);
    }
  });

  it('falls back to default order on duplicate, unknown or wrong-length ids', () => {
    const dup = [...IDS];
    dup[1] = 'outline';
    expect(readDock(JSON.stringify({ version: 1, order: dup })).order).toEqual([...IDS]);
    const unknown = [...IDS];
    unknown[0] = 'bogus' as never;
    expect(readDock(JSON.stringify({ version: 1, order: unknown })).order).toEqual([...IDS]);
    expect(readDock(JSON.stringify({ version: 1, order: IDS.slice(1) })).order).toEqual([...IDS]);
  });

  it('keeps only valid sizes for known slots, clamped', () => {
    const text = '{"version":1,"sizes":{"ai":{"width":10,"height":5000},"audio":{"width":1e999,"height":300},' +
      '"review":{"width":"300","height":300},"bogus":{"width":300,"height":300},"outline":[300,300]}}';
    expect(readDock(text).sizes).toEqual({ ai: { width: 240, height: 1600 } });
  });

  it('does not pollute prototypes', () => {
    readDock('{"version":1,"sizes":{"__proto__":{"width":300,"height":300,"polluted":1}}}');
    expect(readDock('{"version":1,"__proto__":{"polluted":1}}')).toEqual(defaultDock());
    const l = readDock('{"version":1,"sizes":{"__proto__":{"width":300,"height":300}}}');
    expect(Object.keys(l.sizes)).toEqual([]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(l.sizes)).toBe(Object.prototype);
  });
});
