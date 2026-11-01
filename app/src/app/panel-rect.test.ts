import { describe, expect, it } from 'vitest';
import { clampRect, readPanelPreference } from './panel-rect';

describe('clampRect', () => {
  it('keeps an in-range rect unchanged', () => {
    expect(clampRect({ x: 20, y: 30, width: 400, height: 300 }, 1024, 768)).toEqual({ x: 20, y: 30, width: 400, height: 300 });
  });
  it('pulls negative positions to the 8px margin', () => {
    expect(clampRect({ x: -500, y: -1, width: 400, height: 300 }, 1024, 768)).toEqual({ x: 8, y: 8, width: 400, height: 300 });
  });
  it('pulls out-of-bounds positions back on screen', () => {
    expect(clampRect({ x: 5000, y: 5000, width: 400, height: 300 }, 1024, 768)).toEqual({ x: 616, y: 460, width: 400, height: 300 });
  });
  it('caps huge sizes at viewport minus margins', () => {
    expect(clampRect({ x: 0, y: 0, width: 1e9, height: 1e9 }, 1024, 768)).toEqual({ x: 8, y: 8, width: 1008, height: 752 });
  });
  it('enforces minimum size', () => {
    expect(clampRect({ x: 10, y: 10, width: 1, height: -50 }, 1024, 768)).toEqual({ x: 10, y: 10, width: 260, height: 180 });
  });
  it('fits a 390px narrow viewport', () => {
    const r = clampRect({ x: 300, y: 10, width: 1000, height: 300 }, 390, 700);
    expect(r).toEqual({ x: 8, y: 10, width: 374, height: 300 });
    expect(r.x + r.width).toBeLessThanOrEqual(390 - 8);
  });
  it('shrinks minimums on a small viewport', () => {
    expect(clampRect({ x: 50, y: 50, width: 400, height: 300 }, 200, 100)).toEqual({ x: 8, y: 8, width: 184, height: 84 });
  });
  it('uses the default rect for NaN/Infinity fields', () => {
    expect(clampRect({ x: Number.NaN, y: 0, width: 400, height: 300 }, 1024, 768)).toEqual({ x: 8, y: 8, width: 400, height: 300 });
    expect(clampRect({ x: 0, y: 0, width: Infinity, height: 300 }, 1024, 768)).toEqual({ x: 8, y: 8, width: 400, height: 300 });
  });
  it('sanitizes invalid or tiny viewports to finite output', () => {
    for (const [w, h] of [[Number.NaN, 768], [0, 0], [-5, Infinity], [10, 10]] as const) {
      const r = clampRect({ x: 1, y: 1, width: 400, height: 300 }, w, h);
      for (const v of Object.values(r)) expect(Number.isFinite(v)).toBe(true);
      expect(r.width).toBeGreaterThanOrEqual(1);
      expect(r.height).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('readPanelPreference', () => {
  const ok = { version: 1, floating: true, rect: { x: 1, y: 2, width: 300, height: 200 } };

  it('parses a valid preference', () => {
    expect(readPanelPreference(JSON.stringify(ok))).toEqual(ok);
  });
  it('drops extra data and ignores __proto__', () => {
    const raw = '{"__proto__":{"polluted":1},"extra":1,"version":1,"floating":false,"rect":{"x":1,"y":2,"width":3,"height":4,"z":9}}';
    const p = readPanelPreference(raw);
    expect(p).toEqual({ version: 1, floating: false, rect: { x: 1, y: 2, width: 3, height: 4 } });
    expect(Object.keys(p ?? {})).toEqual(['version', 'floating', 'rect']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('rejects null, bad JSON and oversized input', () => {
    expect(readPanelPreference(null)).toBeNull();
    expect(readPanelPreference('{')).toBeNull();
    expect(readPanelPreference('')).toBeNull();
    expect(readPanelPreference(JSON.stringify({ ...ok, pad: 'x'.repeat(600) }))).toBeNull();
  });
  it('rejects wrong version', () => {
    expect(readPanelPreference(JSON.stringify({ ...ok, version: 2 }))).toBeNull();
    expect(readPanelPreference(JSON.stringify({ ...ok, version: '1' }))).toBeNull();
  });
  it('rejects missing fields', () => {
    expect(readPanelPreference(JSON.stringify({ version: 1, rect: ok.rect }))).toBeNull();
    expect(readPanelPreference(JSON.stringify({ version: 1, floating: true }))).toBeNull();
    expect(readPanelPreference(JSON.stringify({ ...ok, rect: { x: 1, y: 2, width: 3 } }))).toBeNull();
  });
  it('rejects wrong types', () => {
    expect(readPanelPreference(JSON.stringify({ ...ok, floating: 'true' }))).toBeNull();
    expect(readPanelPreference(JSON.stringify({ ...ok, rect: { ...ok.rect, x: '1' } }))).toBeNull();
    expect(readPanelPreference(JSON.stringify({ ...ok, rect: null }))).toBeNull();
    expect(readPanelPreference(JSON.stringify({ ...ok, rect: [1, 2, 3, 4] }))).toBeNull();
    expect(readPanelPreference('[1]')).toBeNull();
    expect(readPanelPreference('7')).toBeNull();
  });
  it('rejects non-finite numbers', () => {
    expect(readPanelPreference('{"version":1,"floating":true,"rect":{"x":1e999,"y":0,"width":1,"height":1}}')).toBeNull();
  });
});
