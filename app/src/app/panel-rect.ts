export type Rect = { x: number; y: number; width: number; height: number };
export type PanelPreference = { version: 1; floating: boolean; rect: Rect };

export const DEFAULT_RECT: Rect = { x: 8, y: 8, width: 400, height: 300 };
const MARGIN = 8;
const MAX_RAW = 512;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keeps the panel fully inside the viewport with an 8px margin. */
export function clampRect(rect: Rect, width: number, height: number): Rect {
  const vw = num(width) && width > 0 ? width : 1024;
  const vh = num(height) && height > 0 ? height : 768;
  const r = num(rect.x) && num(rect.y) && num(rect.width) && num(rect.height) ? rect : DEFAULT_RECT;
  const maxW = Math.max(1, vw - 2 * MARGIN);
  const maxH = Math.max(1, vh - 2 * MARGIN);
  const w = clamp(r.width, Math.min(260, maxW), maxW);
  const h = clamp(r.height, Math.min(180, maxH), maxH);
  return {
    x: clamp(r.x, MARGIN, Math.max(MARGIN, vw - MARGIN - w)),
    y: clamp(r.y, MARGIN, Math.max(MARGIN, vh - MARGIN - h)),
    width: w,
    height: h,
  };
}

/** Strict parse of a stored preference; anything unexpected yields null. Extra fields are dropped. */
export function readPanelPreference(raw: string | null): PanelPreference | null {
  if (typeof raw !== 'string' || raw.length > MAX_RAW) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(v) || v.version !== 1 || typeof v.floating !== 'boolean' || !isRecord(v.rect)) return null;
  const { x, y, width, height } = v.rect;
  if (!num(x) || !num(y) || !num(width) || !num(height)) return null;
  return { version: 1, floating: v.floating, rect: { x, y, width, height } };
}
