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

/**
 * PK-19 키보드(2026-11-09): 보기 영역에서 Tab = 결과↔구조 전환(DL-031 사용자 발의 "Ableton의 Tab 전환처럼")은 그대로 두되,
 * Tab으로 보기 영역에 **들어온** 경우에는 그 다음 Tab도 보통처럼 안쪽 도구(고른 물체 패널·말로 고르기·라이브러리…)로 간다.
 * 전에는 Tab으로 들어온 사람도 Tab이 전환으로 잡혀 결과 화면 안의 도구에 앞으로는 영영 못 들어갔다(실측 — 키보드만 쓰는 사람의 길이 막힘).
 * 영역을 눌러(마우스·펜) 초점을 준 뒤의 Tab, 그리고 Tab 전환 뒤 다시 누른 Tab은 전과 같이 전환(왕복). 키보드로는 Alt+1/2/3이 늘 전환.
 * ASSUMPTION(Claude): "어떻게 들어왔나"로 나눔 — 사용자 결정 DL-031의 "실제 단축키" 미결정 범위 안.
 */
export class TabArrival {
  private pending = false;
  private arrived: EventTarget | null = null;
  /** 이 대상이 바로 앞 Tab 이동으로 초점을 받았나(그렇다면 Tab은 전환이 아니라 보통 이동) */
  cameByTab(target: EventTarget | null): boolean { return target !== null && target === this.arrived; }
  /** Tab을 전환으로 썼다 — 그 뒤 옮겨 줄 초점은 "Tab으로 들어온 것"이 아님(다시 Tab = 다시 전환) */
  consumed(): void { this.pending = false; this.arrived = null; }
  attach(win: Window): () => void {
    const key = (e: KeyboardEvent) => { this.pending = e.key === 'Tab'; };
    const focus = (e: FocusEvent) => { this.arrived = this.pending ? e.target : null; this.pending = false; };
    const pointer = () => { this.pending = false; this.arrived = null; };
    win.addEventListener('keydown', key, true); win.addEventListener('focusin', focus, true); win.addEventListener('pointerdown', pointer, true);
    return () => { win.removeEventListener('keydown', key, true); win.removeEventListener('focusin', focus, true); win.removeEventListener('pointerdown', pointer, true); };
  }
}

/**
 * PK-19: 단축키(Tab·Alt+1/2/3)로 보기를 바꾸면 초점이 있던 보기 영역이 숨어 초점이 body로 떨어졌다(다음 Tab은 맨 위부터).
 * 바뀐 뒤 초점이 숨은 곳·body에 있으면 지금 보이는 보기 영역으로 옮긴다 — Tab을 또 누르면 다시 전환(왕복).
 */
export function refocusShownView(doc: Document = document): HTMLElement | null {
  const active = doc.activeElement;
  if (active && active !== doc.body && active.closest('[hidden]') === null) return null;
  const shown = [...doc.querySelectorAll<HTMLElement>('[data-view-canvas="true"]')].find((el) => el.closest('[hidden]') === null) ?? null;
  shown?.focus({ preventScroll: true });
  return shown;
}

/** 보기 영역(결과·구조)에 붙는 키 설명 — 화면 읽기 프로그램이 읽음(보이는 글은 그대로) */
export const VIEW_CANVAS_KEYS = 'Alt+1/2/3: 결과·구조·나란히 보기 · 이 영역을 누른 뒤 Tab: 결과와 구조 전환 · Tab으로 들어왔으면 Tab은 안쪽 도구로';
