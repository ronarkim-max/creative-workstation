import { describe, expect, it } from 'vitest';
import { IDS, defaultDock, movePanel, readDock, resizeSlot, type DockLayout } from './dock-model';

const frozen = (l: DockLayout): DockLayout => {
  Object.freeze(l.order);
  for (const v of Object.values(l.sizes)) Object.freeze(v);
  Object.freeze(l.sizes);
  return Object.freeze(l);
};

const LEGACY = ['outline', 'particles', 'audio', 'structure', 'inspector', 'ai', 'experiment', 'review', 'external'];
/** Legacy default order with the given slot -> occupant overrides (caller keeps it a permutation). */
const legacyOrder = (slots: Record<string, string>) => LEGACY.map((slot) => slots[slot] ?? slot);
const readLegacy = (order: unknown, sizes?: unknown) => readDock(JSON.stringify({ version: 1, order, sizes }));

describe('defaultDock', () => {
  it('places each panel in its own slot with no sizes', () => {
    expect(defaultDock()).toEqual({ version: 1, order: [...IDS], sizes: {} });
    expect(defaultDock().order).not.toBe(defaultDock().order);
    expect(IDS).toEqual(['outline', 'structure', 'inspector', 'ai', 'experiment', 'review', 'external']);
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
    const a = frozen(resizeSlot(defaultDock(), 'experiment', 500, 400));
    const b = movePanel(a, 'ai', 'experiment');
    expect(b.sizes.experiment).toEqual({ width: 500, height: 400 });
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
    const text = '{"version":1,"sizes":{"ai":{"width":10,"height":5000},"experiment":{"width":1e999,"height":300},' +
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

describe('readDock legacy nine-slot migration', () => {
  it('maps the untouched legacy default to the seven-slot default', () => {
    expect(readLegacy(LEGACY)).toEqual(defaultDock());
  });

  it('returns inspector to its own slot when it sat in a removed slot', () => {
    const order = legacyOrder({ particles: 'inspector', inspector: 'particles' });
    expect(readLegacy(order).order).toEqual([...IDS]);
  });

  it('keeps retained swaps in their slots', () => {
    const order = legacyOrder({ structure: 'external', external: 'structure', outline: 'review', review: 'outline' });
    expect(readLegacy(order).order).toEqual(['review', 'external', 'inspector', 'ai', 'experiment', 'outline', 'structure']);
  });

  it('moves AI from a removed slot into the slot vacated by a removed panel', () => {
    // ai sat in audio, audio sat in experiment, experiment sat in ai.
    const order = legacyOrder({ audio: 'ai', experiment: 'audio', ai: 'experiment' });
    expect(readLegacy(order).order).toEqual(['outline', 'structure', 'inspector', 'experiment', 'ai', 'review', 'external']);
  });

  it('fills vacant slots with displaced panels in legacy order alongside retained swaps', () => {
    const order = legacyOrder({
      particles: 'ai', audio: 'inspector', inspector: 'audio', ai: 'particles', outline: 'review', review: 'outline',
    });
    expect(readLegacy(order).order).toEqual(['review', 'structure', 'ai', 'inspector', 'experiment', 'outline', 'external']);
  });

  it('keeps valid sizes for surviving slots and drops removed slots', () => {
    const order = legacyOrder({ particles: 'inspector', inspector: 'particles' });
    const sizes = {
      particles: { width: 300, height: 300 },
      audio: { width: 400, height: 400 },
      inspector: { width: 500, height: 400 },
      ai: { width: 10, height: 9999 },
      review: { width: 'x', height: 300 },
    };
    expect(readLegacy(order, sizes)).toEqual({
      version: 1,
      order: [...IDS],
      sizes: { inspector: { width: 500, height: 400 }, ai: { width: 240, height: 1600 } },
    });
  });

  it('always yields a permutation that keeps surviving occupants of surviving slots', () => {
    let seed = 1;
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let n = 0; n < 500; n++) {
      const order = [...LEGACY];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
      const migrated = readLegacy(order);
      expect([...migrated.order].sort()).toEqual([...IDS].sort());
      IDS.forEach((slot, i) => {
        const before = order[LEGACY.indexOf(slot)]!;
        if ((IDS as readonly string[]).includes(before)) expect(migrated.order[i]).toBe(before);
      });
      expect(readDock(JSON.stringify(migrated))).toEqual(migrated);
    }
  });

  it('rejects corrupted legacy orders', () => {
    const dup = [...LEGACY];
    dup[1] = 'outline';
    const unknown = [...LEGACY];
    unknown[2] = 'bogus';
    const nonString: unknown[] = [...LEGACY];
    nonString[4] = 4;
    for (const order of [
      dup, unknown, nonString, LEGACY.slice(1), [...LEGACY, 'outline'],
      ['particles', ...IDS.slice(1)], [...IDS, 'outline', 'ai'], [...LEGACY].fill('particles'),
    ]) {
      expect(readLegacy(order).order).toEqual([...IDS]);
    }
  });
});
