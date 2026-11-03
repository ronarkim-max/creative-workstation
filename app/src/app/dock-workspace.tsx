import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IDS, defaultDock, readDock, movePanel, resizeSlot, type DockLayout, type PanelId } from './dock-model.ts'
import { FitWorkspace, SharedHandles } from './fit-workspace.tsx'

export const PANEL_TITLES: Record<PanelId, string> = { outline: '작품 목록', structure: '구조 편집', inspector: '속성', ai: 'AI 요청', experiment: '실험 비교', review: '변경 검토', external: '외부 연결' }
const KEY = 'cw.dock.v1'
type Context = { overlays: Map<PanelId, HTMLElement>; registerOverlay: (id: PanelId, el: HTMLElement | null) => void; floatingHost: HTMLElement | null; setFloatingHost: (el: HTMLDivElement | null) => void;  layout: DockLayout; revision: number; slots: Map<PanelId, HTMLElement>; register: (id: PanelId, el: HTMLElement | null) => void; move: (panel: PanelId, target: PanelId) => void; size: (slot: PanelId, width: number, height: number) => void }
const DockContext = createContext<Context | null>(null)
export function DockWorkspace({ children }: { children: ReactNode }) {
  const [layout, setLayout] = useState(() => { try { return readDock(localStorage.getItem(KEY)) } catch { return defaultDock() } })
  const [revision, setRevision] = useState(0)
  const [floatingHost, setFloatingHost] = useState<HTMLDivElement | null>(null)
  const [overlays] = useState(() => new Map<PanelId, HTMLElement>())
  const registerOverlay = useCallback((id: PanelId, el: HTMLElement | null) => { if (overlays.get(id) === el || (!el && !overlays.has(id))) return; if(el) overlays.set(id,el); else overlays.delete(id); setRevision(v=>v+1) },[overlays])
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
  return <DockContext.Provider value={{ overlays, registerOverlay, floatingHost, setFloatingHost, layout, revision, slots, register, move: (panel, target) => setLayout(old => movePanel(old, panel, target)), size: (slot, width, height) => setLayout(old => resizeSlot(old, slot, width, height)) }}><FitWorkspace><div style={{ display: 'contents', ...variables }}>{children}</div></FitWorkspace></DockContext.Provider>
}
export function useDock() { const ctx = useContext(DockContext); if (!ctx) throw Error('DockWorkspace is required'); return ctx }

/** A persistent portal container moves, so React children, input drafts and viewport are preserved. */
export function DockPlacement({ id, children, floating = false }: { id: PanelId; children: ReactNode; floating?: boolean }) {
  const dock = useDock()
  const [host] = useState(() => { const el = document.createElement('div'); el.className = 'panel-mount'; return el })
  const slot = IDS[dock.layout.order.indexOf(id)]!
  useLayoutEffect(() => { const target = floating ? dock.floatingHost : dock.overlays.get(id) ?? dock.slots.get(slot); if (target && host.parentElement !== target) target.appendChild(host) }, [dock.revision, dock.slots, dock.overlays, dock.floatingHost, host, slot, id, floating])
  useLayoutEffect(() => () => { host.remove() }, [host])
  return <><DockSlot id={id} />{createPortal(children, host)}</>
}
function DockSlot({ id }: { id: PanelId }) {
  const dock = useDock(), registerSlot = dock.register
  const register = useCallback((el: HTMLDivElement | null) => registerSlot(id, el), [registerSlot, id])
  return <div className="dock-slot" data-slot={id} data-panel={dock.layout.order[IDS.indexOf(id)]}>
    <div className="dock-slot-body" ref={register} />
    <SharedHandles title={PANEL_TITLES[id]} />
  </div>
}
