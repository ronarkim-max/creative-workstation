export type View = 'result' | 'structure' | 'split';

export interface ViewPreferences {
  version: 1;
  view: View;
  splitRatio: number;
}

export const STORAGE_KEY = 'cw.view-preferences.v1';

const MAX_STORED_LENGTH = 512;
const VIEWS: readonly View[] = ['result', 'structure', 'split'];
// Map, not object literal, so keys like 'constructor' never hit the prototype.
const DIGIT_VIEWS = new Map<string, View>([
  ['1', 'result'],
  ['2', 'structure'],
  ['3', 'split'],
]);

type ShortcutEvent = Pick<
  KeyboardEvent,
  'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'isComposing' | 'repeat'
>;

function defaults(): ViewPreferences {
  return { version: 1, view: 'result', splitRatio: 50 };
}

// Whitelisted copy of the three known fields, or null if any is invalid.
function sanitize(value: unknown): ViewPreferences | null {
  if (typeof value !== 'object' || value === null) return null;
  const { version, view, splitRatio } = value as Record<string, unknown>;
  if (version !== 1) return null;
  if (!VIEWS.includes(view as View)) return null;
  if (
    typeof splitRatio !== 'number' ||
    !Number.isInteger(splitRatio) ||
    splitRatio < 25 ||
    splitRatio > 75
  ) {
    return null;
  }
  return { version: 1, view: view as View, splitRatio };
}

export function readViewPreferences(storage: Pick<Storage, 'getItem'>): ViewPreferences {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null || raw.length > MAX_STORED_LENGTH) return defaults();
    return sanitize(JSON.parse(raw)) ?? defaults();
  } catch {
    return defaults();
  }
}

export function writeViewPreferences(
  storage: Pick<Storage, 'setItem'>,
  value: ViewPreferences,
): boolean {
  try {
    const clean = sanitize(value);
    if (clean === null) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

function isEditable(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  if (target.closest('input, textarea, select') !== null) return true;
  const host = target.closest('[contenteditable]');
  return host !== null && host.getAttribute('contenteditable') !== 'false';
}

export function shortcutView(
  event: ShortcutEvent,
  current: View,
  target: EventTarget | null,
): View | null {
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.shiftKey) {
    return null;
  }
  if (isEditable(target)) return null;

  if (event.altKey) {
    // code covers layouts where Alt+1 yields another key (e.g. macOS '¡').
    const digit = event.code.startsWith('Digit') ? event.code.slice('Digit'.length) : '';
    return DIGIT_VIEWS.get(digit) ?? DIGIT_VIEWS.get(event.key) ?? null;
  }

  if (
    event.key === 'Tab' &&
    typeof HTMLElement !== 'undefined' &&
    target instanceof HTMLElement &&
    target.dataset.viewCanvas === 'true'
  ) {
    return current === 'result' ? 'structure' : 'result';
  }
  return null;
}
