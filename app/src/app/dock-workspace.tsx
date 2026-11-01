import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IDS, defaultDock, readDock, movePanel, resizeSlot, type DockLayout, type PanelId } from './dock-model.ts'
import { PanelIcon } from './panel-icon.tsx'

export const PANEL_TITLES: Record<PanelId, string> = { outline: '작품 목록', particles: '파티클', audio: '오디오', structure: '구조 편집', inspector: '속성', ai: 'AI 요청', experiment: '실험 비교', review: '변경 검토', external: '외부 연결' }
const KEY = 'cw.dock.v1'
type Context = { layout: DockLayout; revision: number; slots: Map<PanelId, HTMLElement>; register: (id: PanelId, el: HTMLElement | null) => void; move: (panel: PanelId, target: PanelId) => void; size: (slot: PanelId, width: number, height: number) => void }
const DockContext = createContext<Context | null>(null)
export function DockWorkspace({ children }: { children: ReactNode }) {
  const [layout, setLayout] = useState(() => { try { return readDock(localStorage.getItem(KEY)) } catch { return defaultDock() } })
  const [revision, setRevision] = useState(0)
  const [slots] = useState(() => new Map<PanelId, HTMLElement>())
  const register = useCallback((id: PanelId, el: HTMLElement | null) => {
    if (slots.get(id) === el || (!el && !slots.has(id))) return
    if (el) slots.set(id, el); else slots.delete(id)
    setRevision(value => value + 1)
  }, [slots])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(layout)) } catch { /* optional preference */ } }, [layout])
  useEffect(() => {
    const reset = () => setLayout(defaultDock())
    window.addEventListener('cw-reset-panels', reset)
    return () => window.removeEventListener('cw-reset-panels', reset)
  }, [])
  const variables = Object.fromEntries(IDS.filter(id => layout.sizes[id]).map(id => [`--dock-${id}`, `${layout.sizes[id]!.width}px`])) as CSSProperties
  return <DockContext.Provider value={{ layout, revision, slots, register, move: (panel, target) => setLayout(old => movePanel(old, panel, target)), size: (slot, width, height) => setLayout(old => resizeSlot(old, slot, width, height)) }}><div style={{ display: 'contents', ...variables }}>{children}</div></DockContext.Provider>
}
export function useDock() { const ctx = useContext(DockContext); if (!ctx) throw Error('DockWorkspace is required'); return ctx }

/** A persistent portal container moves, so React children, input drafts and viewport are preserved. */
export function DockPlacement({ id, children }: { id: PanelId; children: ReactNode }) {
  const dock = useDock()
  const [host] = useState(() => { const el = document.createElement('div'); el.className = 'panel-mount'; return el })
  const slot = IDS[dock.layout.order.indexOf(id)]!
  useLayoutEffect(() => { const target = dock.slots.get(slot); if (target && host.parentElement !== target) target.appendChild(host) }, [dock.revision, dock.slots, host, slot])
  useLayoutEffect(() => () => { host.remove() }, [host])
  return <><DockSlot id={id} />{createPortal(children, host)}</>
}
function DockSlot({ id }: { id: PanelId }) {
  const dock = useDock(), root = useRef<HTMLDivElement>(null)
  const registerSlot = dock.register
  const register = useCallback((el: HTMLDivElement | null) => registerSlot(id, el), [registerSlot, id])
  const [over, setOver] = useState(false), [preview, setPreview] = useState<{ width: number; height: number } | null>(null)
  const gesture = useRef<{ pointer: number; x: number; y: number; width: number; height: number } | null>(null)
  const size = preview ?? dock.layout.sizes[id]
  const current = dock.layout.order[IDS.indexOf(id)]!
  useEffect(() => {
    const el = root.current; if (!el) return
    // Portal events follow the React tree; native listeners follow the actual target slot.
    const overSlot = (event: DragEvent) => { if (event.dataTransfer?.types.includes('application/x-cw-panel')) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOver(true) } }
    const leave = (event: DragEvent) => { if (!el.contains(event.relatedTarget as Node | null)) setOver(false) }
    const drop = (event: DragEvent) => { setOver(false); const panel = event.dataTransfer?.getData('application/x-cw-panel'); if (IDS.includes(panel as PanelId)) { event.preventDefault(); event.stopPropagation(); dock.move(panel as PanelId, id); window.dispatchEvent(new CustomEvent('cw-dock-panel', { detail: panel })) } }
    el.addEventListener('dragover', overSlot); el.addEventListener('dragleave', leave); el.addEventListener('drop', drop)
    return () => { el.removeEventListener('dragover', overSlot); el.removeEventListener('dragleave', leave); el.removeEventListener('drop', drop) }
  }, [dock, id])
  const end = (cancel: boolean) => {
    if (!gesture.current) return
    gesture.current = null
    if (!cancel && preview) dock.size(id, preview.width, preview.height)
    setPreview(null)
  }
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape' && gesture.current) { event.preventDefault(); event.stopPropagation(); gesture.current = null; setPreview(null) } }
    const reset = () => { gesture.current = null; setPreview(null) }
    window.addEventListener('keydown', cancel, true); window.addEventListener('cw-reset-panels', reset)
    return () => { window.removeEventListener('keydown', cancel, true); window.removeEventListener('cw-reset-panels', reset) }
  }, [])
  return <div ref={root} className={`dock-slot${over ? ' drop-over' : ''}`} data-slot={id} data-panel={current} style={size ? { width: size.width, height: size.height, flexShrink: 0 } : undefined}>
    <div className="dock-slot-body" ref={register} />
    <button className="dock-size" aria-label={`${PANEL_TITLES[id]} 칸 크기 조절`} title="칸 크기 조절 · 드래그 또는 방향키 · Esc 취소"
      onPointerDown={event => { if (event.button !== 0 || event.isPrimary === false) return; const box = root.current!.getBoundingClientRect(); gesture.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, width: box.width, height: box.height }; event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault() }}
      onPointerMove={event => { const g = gesture.current; if (!g || g.pointer !== event.pointerId) return; setPreview({ width: Math.max(240, Math.min(2400, g.width + event.clientX - g.x)), height: Math.max(180, Math.min(1600, g.height + event.clientY - g.y)) }) }}
      onPointerUp={() => end(false)} onPointerCancel={() => end(true)}
      onKeyDown={event => { if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return; const dirs: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }; const d = dirs[event.key]; if (!d) return; event.preventDefault(); const box = root.current!.getBoundingClientRect(), step = event.shiftKey ? 1 : 20; dock.size(id, box.width + d[0] * step, box.height + d[1] * step) }}><PanelIcon kind="resize" /></button>
  </div>
}
