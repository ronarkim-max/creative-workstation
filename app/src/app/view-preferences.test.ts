// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEY,
  readViewPreferences,
  shortcutView,
  TabArrival,
  refocusShownView,
  writeViewPreferences,
  type ViewPreferences,
} from './view-preferences.ts';

const DEFAULTS: ViewPreferences = { version: 1, view: 'result', splitRatio: 50 };

function memoryStorage(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(STORAGE_KEY, initial);
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value);
    }),
  };
}

function key(overrides: Partial<Parameters<typeof shortcutView>[0]> = {}) {
  return Object.freeze({
    key: '',
    code: '',
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    isComposing: false,
    repeat: false,
    ...overrides,
  });
}

const alt1 = key({ key: '1', code: 'Digit1', altKey: true });
const tab = key({ key: 'Tab', code: 'Tab' });

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('view preferences storage', () => {
  it('round-trips a valid value', () => {
    const storage = memoryStorage();
    const value: ViewPreferences = { version: 1, view: 'split', splitRatio: 25 };
    expect(writeViewPreferences(storage, value)).toBe(true);
    expect(readViewPreferences(storage)).toEqual(value);
  });

  it.each([
    ['missing', undefined],
    ['malformed JSON', '{not json'],
    ['null', 'null'],
    ['array', '[1]'],
    ['wrong version', '{"version":2,"view":"split","splitRatio":40}'],
    ['string version', '{"version":"1","view":"split","splitRatio":40}'],
    ['unknown view', '{"version":1,"view":"editor","splitRatio":40}'],
    ['ratio too low', '{"version":1,"view":"split","splitRatio":24}'],
    ['ratio too high', '{"version":1,"view":"split","splitRatio":76}'],
    ['fractional ratio', '{"version":1,"view":"split","splitRatio":40.5}'],
    ['string ratio', '{"version":1,"view":"split","splitRatio":"40"}'],
    ['oversized', JSON.stringify({ version: 1, view: 'split', splitRatio: 40, pad: 'x'.repeat(600) })],
  ])('returns fresh defaults for %s', (_label, raw) => {
    const first = readViewPreferences(memoryStorage(raw));
    expect(first).toEqual(DEFAULTS);
    first.view = 'split';
    expect(readViewPreferences(memoryStorage(raw))).toEqual(DEFAULTS);
  });

  it('returns defaults when getItem throws', () => {
    const storage = { getItem: () => { throw new Error('denied'); } };
    expect(readViewPreferences(storage)).toEqual(DEFAULTS);
  });

  it('drops unknown fields on read', () => {
    const raw = '{"version":1,"view":"structure","splitRatio":75,"doc":"secret"}';
    expect(readViewPreferences(memoryStorage(raw))).toEqual({ version: 1, view: 'structure', splitRatio: 75 });
  });

  it.each([
    { version: 2, view: 'split', splitRatio: 50 },
    { version: 1, view: 'editor', splitRatio: 50 },
    { version: 1, view: 'split', splitRatio: 80 },
    { version: 1, view: 'split', splitRatio: Number.NaN },
  ])('rejects invalid writes without touching storage: %o', (bad) => {
    const storage = memoryStorage();
    expect(writeViewPreferences(storage, bad as unknown as ViewPreferences)).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('serializes only the three whitelisted fields', () => {
    const storage = memoryStorage();
    const withExtras = { version: 1 as const, view: 'split' as const, splitRatio: 60, document: 'text' };
    expect(writeViewPreferences(storage, withExtras)).toBe(true);
    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? '')).toEqual({ version: 1, view: 'split', splitRatio: 60 });
  });

  it('returns false when setItem throws', () => {
    const storage = { setItem: () => { throw new Error('quota'); } };
    expect(writeViewPreferences(storage, DEFAULTS)).toBe(false);
  });
});

describe('shortcutView', () => {
  it('maps Alt+1/2/3 by code or key', () => {
    expect(shortcutView(alt1, 'split', document.body)).toBe('result');
    expect(shortcutView(key({ key: '2', code: 'Digit2', altKey: true }), 'result', null)).toBe('structure');
    expect(shortcutView(key({ key: '¡', code: 'Digit3', altKey: true }), 'result', null)).toBe('split');
    expect(shortcutView(key({ key: '1', code: 'Numpad1', altKey: true }), 'split', null)).toBe('result');
  });

  it('ignores other Alt keys and bare digits', () => {
    expect(shortcutView(key({ key: '4', code: 'Digit4', altKey: true }), 'result', null)).toBeNull();
    expect(shortcutView(key({ key: 'constructor', altKey: true }), 'result', null)).toBeNull();
    expect(shortcutView(key({ key: 'Tab', code: 'Tab', altKey: true }), 'result', null)).toBeNull();
    expect(shortcutView(key({ key: '1', code: 'Digit1' }), 'split', null)).toBeNull();
  });

  it.each([
    { repeat: true },
    { isComposing: true },
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
  ])('ignores %o', (flag) => {
    document.body.innerHTML = '<div data-view-canvas="true" tabindex="0"></div>';
    const canvas = document.querySelector('div');
    expect(shortcutView(key({ key: '1', code: 'Digit1', altKey: true, ...flag }), 'split', null)).toBeNull();
    expect(shortcutView(key({ key: 'Tab', code: 'Tab', ...flag }), 'result', canvas)).toBeNull();
  });

  it('ignores editable targets including nested descendants', () => {
    document.body.innerHTML = [
      '<input id="i">',
      '<textarea id="t"></textarea>',
      '<select id="s"><option>a</option></select>',
      '<div contenteditable="true"><p><span id="ce">x</span></p></div>',
      '<div contenteditable=""><b id="ce2">x</b></div>',
      '<div contenteditable="false"><b id="ro">x</b></div>',
    ].join('');
    for (const id of ['i', 't', 's', 'ce', 'ce2']) {
      expect(shortcutView(alt1, 'split', document.getElementById(id))).toBeNull();
    }
    expect(shortcutView(alt1, 'split', document.getElementById('ro'))).toBe('result');
  });

  it('toggles on bare Tab only when the canvas itself is the target', () => {
    document.body.innerHTML =
      '<div id="c" data-view-canvas="true" tabindex="0"><button id="b">x</button><input id="in"></div>' +
      '<a id="a" href="#">link</a><div id="other" data-view-canvas="false" tabindex="0"></div>';
    const canvas = document.getElementById('c');
    expect(shortcutView(tab, 'result', canvas)).toBe('structure');
    expect(shortcutView(tab, 'structure', canvas)).toBe('result');
    expect(shortcutView(tab, 'split', canvas)).toBe('result');
    for (const id of ['b', 'in', 'a', 'other']) {
      expect(shortcutView(tab, 'result', document.getElementById(id))).toBeNull();
    }
    expect(shortcutView(tab, 'result', null)).toBeNull();
    expect(shortcutView(tab, 'result', window)).toBeNull();
  });

  it('does not mutate the event', () => {
    const event = key({ key: '1', code: 'Digit1', altKey: true });
    const before = { ...event };
    shortcutView(event, 'split', null);
    expect(event).toEqual(before);
  });

  it('works without DOM globals (SSR)', () => {
    vi.stubGlobal('HTMLElement', undefined);
    vi.stubGlobal('Element', undefined);
    expect(shortcutView(alt1, 'split', null)).toBe('result');
    expect(shortcutView(tab, 'result', {} as EventTarget)).toBeNull();
  });
});

describe('PK-19 TabArrival — Tab으로 들어온 보기 영역에서는 Tab이 안쪽으로', () => {
  function setup() {
    document.body.innerHTML = '<button id="before">앞</button><section id="stage" data-view-canvas="true" tabindex="0"><button id="inside">안</button></section>';
    const t = new TabArrival(), detach = t.attach(window);
    const stage = document.getElementById('stage')!, before = document.getElementById('before')!;
    return { t, detach, stage, before };
  }
  const press = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));

  it('Tab 키로 초점이 옮겨 오면 그 대상은 "Tab으로 들어옴"', () => {
    const { t, detach, stage, before } = setup();
    before.focus(); press('Tab'); stage.focus();
    expect(t.cameByTab(stage)).toBe(true);
    detach();
  });
  it('눌러서(포인터)·다른 키 뒤·스크립트로 초점을 받으면 아님 → Tab은 전처럼 전환', () => {
    const { t, detach, stage, before } = setup();
    before.focus(); window.dispatchEvent(new Event('pointerdown')); stage.focus();
    expect(t.cameByTab(stage)).toBe(false);
    before.focus(); press('a'); stage.focus();
    expect(t.cameByTab(stage)).toBe(false);
    before.focus(); stage.focus();
    expect(t.cameByTab(stage)).toBe(false);
    detach();
  });
  it('Tab을 전환으로 쓴 뒤(consumed) 옮겨 준 초점은 "Tab으로 들어옴"이 아님 — 다시 Tab = 다시 전환(왕복)', () => {
    const { t, detach, stage, before } = setup();
    before.focus(); press('Tab'); stage.focus();
    press('Tab'); t.consumed(); before.blur(); stage.blur(); stage.focus();
    expect(t.cameByTab(stage)).toBe(false);
    detach();
  });
  it('detach 뒤에는 듣지 않음', () => {
    const { t, detach, stage, before } = setup();
    detach(); before.focus(); press('Tab'); stage.focus();
    expect(t.cameByTab(stage)).toBe(false);
  });
});

describe('PK-19 refocusShownView — 보기를 바꾸면 초점을 보이는 보기 영역으로', () => {
  it('초점이 body거나 숨은 곳에 있으면 보이는 보기 영역으로 옮긴다', () => {
    document.body.innerHTML = '<div hidden><section id="r" data-view-canvas="true" tabindex="0"></section></div><div><div id="s" data-view-canvas="true" tabindex="0"></div></div>';
    expect(refocusShownView()?.id).toBe('s');
    expect(document.activeElement?.id).toBe('s');
  });
  it('초점이 보이는 곳에 그대로 있으면 건드리지 않는다', () => {
    document.body.innerHTML = '<button id="b">b</button><div data-view-canvas="true" tabindex="0"></div>';
    document.getElementById('b')!.focus();
    expect(refocusShownView()).toBeNull();
    expect(document.activeElement?.id).toBe('b');
  });
});
