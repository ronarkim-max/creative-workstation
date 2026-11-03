export const IDS = ['outline', 'structure', 'inspector', 'ai', 'experiment', 'review', 'external'] as const;
export type PanelId = typeof IDS[number];
export interface DockLayout {
  version: 1;
  /** order[i] is the panel occupying slot IDS[i]. */
  order: PanelId[];
  /** Sizes are keyed by slot, not by panel. */
  sizes: Partial<Record<PanelId, { width: number; height: number }>>;
}

/** Nine-slot v1 layout saved before particles/audio were removed; migrated on read. */
const LEGACY_IDS = ['outline', 'particles', 'audio', 'structure', 'inspector', 'ai', 'experiment', 'review', 'external'] as const;
type LegacyId = typeof LEGACY_IDS[number];

const MAX_TEXT = 8192;
const ROOT_KEYS = ['version', 'order', 'sizes'];

const isId = (v: unknown): v is PanelId => typeof v === 'string' && (IDS as readonly string[]).includes(v);
const isLegacyId = (v: unknown): v is LegacyId => typeof v === 'string' && (LEGACY_IDS as readonly string[]).includes(v);
const isPermutation = <T>(v: unknown, ids: readonly T[], is: (x: unknown) => x is T): v is T[] =>
  Array.isArray(v) && v.length === ids.length && v.every(is) && new Set(v).size === ids.length;
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isRecord = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/**
 * Each surviving slot keeps its surviving occupant. Slots left vacant (their occupant was
 * particles/audio) are filled, in slot order, by surviving panels that sat in removed slots,
 * taken in the order they appeared in the legacy layout.
 */
function migrateLegacy(legacy: readonly LegacyId[]): PanelId[] {
  const kept = IDS.map((slot) => {
    const p = legacy[LEGACY_IDS.indexOf(slot)];
    return isId(p) ? p : undefined;
  });
  const spare = legacy.filter((p): p is PanelId => isId(p) && !kept.includes(p));
  // Valid permutation guarantees spare.length equals the number of vacant slots.
  return kept.map((p) => p ?? spare.shift()!);
}

export function defaultDock(): DockLayout {
  return { version: 1, order: [...IDS], sizes: {} };
}

export function movePanel(layout: DockLayout, panel: PanelId, targetSlot: PanelId): DockLayout {
  const from = isId(panel) ? layout.order.indexOf(panel) : -1;
  const to = isId(targetSlot) ? IDS.indexOf(targetSlot) : -1;
  if (from < 0 || to < 0 || from === to) return layout;
  const order = [...layout.order];
  // Swap so the displaced panel takes the vacated slot; nothing is lost.
  [order[from], order[to]] = [order[to]!, order[from]!];
  return { version: 1, order, sizes: { ...layout.sizes } };
}

export function resizeSlot(layout: DockLayout, slot: PanelId, width: number, height: number): DockLayout {
  if (!isId(slot) || !isNum(width) || !isNum(height)) return layout;
  return {
    version: 1,
    order: [...layout.order],
    sizes: { ...layout.sizes, [slot]: { width: clamp(width, 240, 2400), height: clamp(height, 180, 1600) } },
  };
}

export function readDock(text: string | null): DockLayout {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return defaultDock();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return defaultDock();
  }
  if (!isRecord(data) || data.version !== 1 || Object.keys(data).some((k) => !ROOT_KEYS.includes(k))) {
    return defaultDock();
  }
  const o = data.order;
  const order = isPermutation(o, IDS, isId)
    ? [...o]
    : isPermutation(o, LEGACY_IDS, isLegacyId)
      ? migrateLegacy(o)
      : [...IDS];
  let layout: DockLayout = { version: 1, order, sizes: {} };
  const s = data.sizes;
  if (isRecord(s)) {
    // Iterate known IDs only so foreign keys (e.g. __proto__) and removed legacy slots are never copied.
    for (const id of IDS) {
      if (!own(s, id)) continue;
      const e = s[id];
      if (isRecord(e) && own(e, 'width') && own(e, 'height')) {
        layout = resizeSlot(layout, id, e.width as number, e.height as number);
      }
    }
  }
  return layout;
}
