import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { clampRect, DEFAULT_RECT, readPanelPreference, type Rect } from './panel-rect.ts';
import { DockPlacement, PANEL_TITLES, useDock } from './dock-workspace.tsx';
import { IDS, type PanelId } from './dock-model.ts';
import { PanelIcon } from './panel-icon.tsx';
import { EDGES, resizeRect, type Edge } from './resize-math.ts';

const KEY = 'cw.panel.v1.';
const DIRS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
let topZ = 1000; // shared across panels so the last-touched floating panel is on top

type Layout = { floating: boolean; rect: Rect };
type Kind = 'move' | Edge;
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
export function FreePanel({ id, title, children }: { id: PanelId; title: string; children: ReactNode }) {
  const dock = useDock();
  const [menu, setMenu] = useState(false), [collapsed, setCollapsed] = useState(false);
  const [expandedFrom, setExpandedFrom] = useState<Layout | null>(null);
  const [layout, setLayoutState] = useState(() => load(id));
  const layoutRef = useRef(layout);
  const [z, setZ] = useState(() => ++topZ);
  const [active, setActive] = useState(false);
  const [dragVisual, setDragVisual] = useState<Rect | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const dockDrag = useRef<{ pointerId: number; x: number; y: number; target: PanelId | null; el: HTMLElement; rect: Rect } | null>(null);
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
    const drag = dockDrag.current;
    if (drag) {
      dockDrag.current = null; setActive(false); setDragVisual(null);
      document.querySelectorAll('.dock-target').forEach(el => el.classList.remove('dock-target'));
      if (drag.el.hasPointerCapture(drag.pointerId)) drag.el.releasePointerCapture(drag.pointerId);
      if (!cancel && drag.target) dock.move(id, drag.target);
      return;
    }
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
      setCollapsed(false); setMenu(false); setExpandedFrom(null);
      commit({ floating: false, rect: fit(DEFAULT_RECT) });
    };
    const dockPanel = (event: Event) => { if ((event as CustomEvent).detail === id) { end(true); commit({ ...layoutRef.current, floating: false }); } };
    window.addEventListener('cw-dock-panel', dockPanel);
    window.addEventListener('cw-reset-panels', reset);
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('cw-reset-panels', reset); window.removeEventListener('cw-dock-panel', dockPanel); };
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || (!gesture.current && !dockDrag.current)) return;
      e.preventDefault();
      e.stopPropagation(); // capture phase: don't also close an enclosing dialog
      end(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active]);

  const begin = (kind: Kind) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || e.isPrimary === false || gesture.current || dockDrag.current) return;
    if (!layoutRef.current.floating) {
      if (kind !== 'move') return;
      e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
      const box = wrapperRef.current!.getBoundingClientRect();
      dockDrag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, target: null, el: e.currentTarget, rect: { x: box.x, y: box.y, width: box.width, height: box.height } }; setActive(true); return;
    }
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
    const drag = dockDrag.current;
    if (drag && drag.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      setDragVisual({ ...drag.rect, x: drag.rect.x + e.clientX - drag.x, y: drag.rect.y + e.clientY - drag.y });
      document.querySelectorAll('.dock-target').forEach(el => el.classList.remove('dock-target'));
      const slot = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]');
      const target = slot?.dataset.slot;
      drag.target = IDS.includes(target as PanelId) ? target as PanelId : null;
      if (drag.target) slot?.classList.add('dock-target');
      return;
    }
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    const s = g.start;
    const next = g.kind === 'move'
      ? { ...s, x: s.x + dx, y: s.y + dy }
      : resizeRect(s, g.kind, dx, dy, window.innerWidth, window.innerHeight);
    setLayout({ ...layoutRef.current, rect: fit(next) });
  };
  const onUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (gesture.current?.pointerId === e.pointerId || dockDrag.current?.pointerId === e.pointerId) end(false);
  };
  const onCancel = (e: PointerEvent<HTMLButtonElement>) => {
    if (gesture.current?.pointerId === e.pointerId || dockDrag.current?.pointerId === e.pointerId) end(true);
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
      : resizeRect(r, kind, d[0] * n, d[1] * n, window.innerWidth, window.innerHeight);
    commit({ floating: true, rect: fit(next) });
  };

  const toggle = () => {
    end(true);
    setExpandedFrom(null);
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
  const maximize = () => {
    end(true); setCollapsed(false);
    if (expandedFrom) { commit(expandedFrom); setExpandedFrom(null); return; }
    setExpandedFrom(layoutRef.current); setZ(++topZ);
    commit({ floating: true, rect: fit({ x: 8, y: 8, width: window.innerWidth - 16, height: window.innerHeight - 16 }) });
  };
  const [alertBottom, setAlertBottom] = useState(0)
  useEffect(() => {
    if (!expandedFrom) return
    const workspace = wrapperRef.current?.closest('.workstation') ?? document.querySelector('.workstation')
    if (!workspace) return
    const resize = new ResizeObserver(measure)
    function measure() {
      const alert = workspace?.querySelector(':scope > .workspace-error[role="alert"]')
      setAlertBottom(alert ? Math.ceil(alert.getBoundingClientRect().bottom) : 0)
    }
    const observe = () => {
      resize.disconnect()
      const alert = workspace.querySelector(':scope > .workspace-error[role="alert"]')
      if (alert) resize.observe(alert)
      measure()
    }
    const mutation = new MutationObserver(observe)
    mutation.observe(workspace, { childList: true })
    observe()
    return () => { mutation.disconnect(); resize.disconnect() }
  }, [expandedFrom])
  const inset = expandedFrom ? Math.max(0, alertBottom + 8 - rect.y) : 0
  const handlers = (kind: Kind) => ({
    onPointerDown: begin(kind),
    onPointerMove: onMove,
    onPointerUp: onUp,
    onPointerCancel: onCancel,
    onKeyDown: onKey(kind),
    style: { touchAction: 'none' as const },
  });

  return (
    <DockPlacement id={id} floating={floating}>
    <section
      ref={wrapperRef}
      aria-label={title}
      className={`free-panel ${floating ? 'floating' : 'docked'}${collapsed ? ' collapsed' : ''}${dragVisual ? ' dragging' : ''}`}
      data-panel-id={id}
      style={dragVisual ? { position: 'fixed', left: dragVisual.x, top: dragVisual.y, width: dragVisual.width, height: dragVisual.height, zIndex: 100000, pointerEvents: 'none' } : floating ? { position: 'fixed', left: rect.x, top: rect.y + inset, width: rect.width, height: Math.max(1, rect.height - inset), zIndex: z } : undefined}
      onPointerDownCapture={() => {
        if (layoutRef.current.floating && z !== topZ) setZ(++topZ);
      }}
    >
      <div className="free-panel-bar">
        <button
          type="button"
          className="free-panel-move"
          title={floating ? '이동: 드래그 또는 방향키 (Shift: 1px), Esc: 취소' : '다른 칸으로 드래그 · 배치 아이콘으로 위치 선택'}
          {...handlers('move')}
        >
          <span className="panel-index" aria-hidden="true">{String(IDS.indexOf(id) + 1).padStart(2, '0')}</span>{title}
        </button>
        <button type="button" aria-label={`${title} 배치 선택`} title="넣을 위치 선택" aria-expanded={menu} onClick={() => setMenu(!menu)}><PanelIcon kind="layout" /></button>
        <button type="button" aria-label={`${title} ${collapsed ? '펼치기' : '접기'}`} title={collapsed ? '패널 펼치기' : '패널 접기'} onClick={() => setCollapsed(!collapsed)}><PanelIcon kind={collapsed ? 'expand' : 'minimize'} /></button>
        <button type="button" aria-label={`${title} ${expandedFrom ? '크기 복원' : '최대화'}`} title={expandedFrom ? '이전 크기와 위치로 복원' : '앱 창 안에서 최대화'} onClick={maximize}><PanelIcon kind={expandedFrom ? 'unmaximize' : 'maximize'} /></button>
        <button type="button" aria-label={`${title} 패널 ${floating ? '복귀' : '분리'}`} title={floating ? '선택한 칸으로 복귀' : '별도 패널로 분리'} onClick={toggle}>
          <PanelIcon kind={floating ? 'dock' : 'detach'} />
        </button>
      </div>
      {menu && <div className="dock-menu"><label>넣을 위치 <select aria-label={`${title} 넣을 위치`} value={IDS[dock.layout.order.indexOf(id)]} onChange={event => { dock.move(id, event.target.value as PanelId); commit({ ...layoutRef.current, floating: false }); setMenu(false); }}>{IDS.map(slot => <option key={slot} value={slot}>{PANEL_TITLES[slot]} 자리</option>)}</select></label><small>선택한 자리의 패널과 위치를 바꿉니다.</small></div>}
      <div className="free-panel-content" hidden={collapsed}>{children}</div>
      {floating && EDGES.map(edge => <button key={edge} type="button" className={`resize-edge edge-${edge}`} data-edge={edge} aria-label={edge === 'se' ? `${title} 크기 조절` : `${title} ${edge} 크기 조절`} title="경계 조절 · 방향키 · Esc 취소" {...handlers(edge)}>{edge === 'se' && <PanelIcon kind="resize" />}</button>)}
    </section>
    </DockPlacement>
  );
}
