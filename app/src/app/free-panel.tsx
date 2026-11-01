import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { clampRect, DEFAULT_RECT, readPanelPreference, type Rect } from './panel-rect.ts';

const KEY = 'cw.panel.v1.';
const DIRS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
let topZ = 1000; // shared across panels so the last-touched floating panel is on top

type Layout = { floating: boolean; rect: Rect };
type Kind = 'move' | 'resize';
type Gesture = { kind: Kind; pointerId: number; x: number; y: number; start: Rect; el: HTMLElement };

const fit = (r: Rect) => clampRect(r, window.innerWidth, window.innerHeight);

function save(id: string, { floating, rect }: Layout) {
  const { x, y, width, height } = rect;
  const r = { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
  try {
    window.localStorage.setItem(KEY + id, JSON.stringify({ version: 1, floating, rect: r }));
  } catch {
    /* storage unavailable or full: layout is optional */
  }
}

function load(id: string): Layout {
  let p: ReturnType<typeof readPanelPreference> = null;
  try {
    p = readPanelPreference(window.localStorage.getItem(KEY + id));
  } catch {
    /* storage unavailable: default docked */
  }
  return { floating: p?.floating ?? false, rect: fit(p?.rect ?? DEFAULT_RECT) };
}

/** Workspace-only layout; never touches the document or Undo history. */
export function FreePanel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [layout, setLayoutState] = useState(() => load(id));
  const layoutRef = useRef(layout);
  const [z, setZ] = useState(() => ++topZ);
  const [active, setActive] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  const wrapperRef = useRef<HTMLElement>(null);

  const setLayout = (next: Layout) => {
    layoutRef.current = next;
    setLayoutState(next);
  };
  const commit = (next: Layout) => {
    setLayout(next);
    save(id, next);
  };

  const end = (cancel: boolean) => {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    setActive(false);
    try {
      if (g.el.hasPointerCapture?.(g.pointerId)) g.el.releasePointerCapture(g.pointerId);
    } catch {
      /* jsdom / detached element */
    }
    if (cancel) setLayout({ ...layoutRef.current, rect: fit(g.start) });
    else save(id, layoutRef.current);
  };

  useEffect(() => {
    const onResize = () => {
      const l = layoutRef.current;
      layoutRef.current = { ...l, rect: fit(l.rect) };
      setLayoutState(layoutRef.current);
    };
    window.addEventListener('resize', onResize);
    const reset = () => {
      end(true);
      commit({ floating: false, rect: fit(DEFAULT_RECT) });
    };
    window.addEventListener('cw-reset-panels', reset);
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('cw-reset-panels', reset); };
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !gesture.current) return;
      e.preventDefault();
      e.stopPropagation(); // capture phase: don't also close an enclosing dialog
      end(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active]);

  const begin = (kind: Kind) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!layoutRef.current.floating || e.button !== 0 || e.isPrimary === false || gesture.current) return;
    e.preventDefault();
    const el = e.currentTarget;
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      /* jsdom lacks pointer capture */
    }
    gesture.current = { kind, pointerId: e.pointerId, x: e.clientX, y: e.clientY, start: layoutRef.current.rect, el };
    setActive(true);
  };

  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    const s = g.start;
    const next = g.kind === 'move'
      ? { ...s, x: s.x + dx, y: s.y + dy }
      : { ...s, width: s.width + dx, height: s.height + dy };
    setLayout({ ...layoutRef.current, rect: fit(next) });
  };
  const onUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (gesture.current?.pointerId === e.pointerId) end(false);
  };
  const onCancel = (e: PointerEvent<HTMLButtonElement>) => {
    if (gesture.current?.pointerId === e.pointerId) end(true);
  };

  const onKey = (kind: Kind) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const d = DIRS[e.key];
    if (!d || !layoutRef.current.floating || gesture.current) return;
    e.preventDefault();
    const n = e.shiftKey ? 1 : 10;
    const r = layoutRef.current.rect;
    const next = kind === 'move'
      ? { ...r, x: r.x + d[0] * n, y: r.y + d[1] * n }
      : { ...r, width: r.width + d[0] * n, height: r.height + d[1] * n };
    commit({ floating: true, rect: fit(next) });
  };

  const toggle = () => {
    end(true);
    if (layoutRef.current.floating) {
      commit({ ...layoutRef.current, floating: false });
      return;
    }
    const b = wrapperRef.current?.getBoundingClientRect();
    const rect = b ? fit({ x: b.left, y: b.top, width: b.width, height: b.height }) : layoutRef.current.rect;
    setZ(++topZ);
    commit({ floating: true, rect });
  };

  const { floating, rect } = layout;
  const handlers = (kind: Kind) => ({
    onPointerDown: begin(kind),
    onPointerMove: onMove,
    onPointerUp: onUp,
    onPointerCancel: onCancel,
    onKeyDown: onKey(kind),
    style: { touchAction: 'none' as const },
  });

  return (
    <section
      ref={wrapperRef}
      aria-label={title}
      className={`free-panel ${floating ? 'floating' : 'docked'}`}
      style={floating ? { position: 'fixed', left: rect.x, top: rect.y, width: rect.width, height: rect.height, zIndex: z } : undefined}
      onPointerDownCapture={() => {
        if (layoutRef.current.floating && z !== topZ) setZ(++topZ);
      }}
    >
      <div className="free-panel-bar">
        <button
          type="button"
          className="free-panel-move"
          disabled={!floating}
          title="이동: 드래그 또는 방향키 (Shift: 1px), Esc: 취소"
          {...handlers('move')}
        >
          {title}
        </button>
        <button type="button" aria-label={`${title} 패널 ${floating ? '복귀' : '분리'}`} onClick={toggle}>
          {floating ? '복귀' : '분리'}
        </button>
      </div>
      <div className="free-panel-content">{children}</div>
      <button
        type="button"
        className="free-panel-resize"
        hidden={!floating}
        aria-label={`${title} 크기 조절`}
        title="크기 조절: 드래그 또는 방향키 (Shift: 1px), Esc: 취소"
        {...handlers('resize')}
      >
        ◢
      </button>
    </section>
  );
}
