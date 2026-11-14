import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { EDGES, resizePair, type Edge } from './resize-math.ts'
import { PanelIcon } from './panel-icon.tsx'
import { readViewPreferences } from './view-preferences.ts'
type Groups = { root: number[]; result: number[]; bottom: number[]; center: number[]; rows: number[]; detail: number[]; graph: number[] }
type Group = keyof Groups
const defaults = (): Groups => ({ root: [16, 64, 20], result: [50, 50], bottom: [28, 24, 24, 24], center: [50, 50], rows: [86, 14], detail:[40,60], graph:[60,40] })
const KEY = 'cw.fit.v1'
function read(): Groups {
  try { const raw = localStorage.getItem(KEY); if (!raw || raw.length > 2048) { const value = defaults(), ratio = readViewPreferences(localStorage).splitRatio; value.center = [ratio, 100-ratio]; return value } const data = JSON.parse(raw) as Groups
    const result = defaults(); for (const key of Object.keys(result) as Group[]) { const list = data?.[key]; if (Array.isArray(list) && list.length === result[key].length && list.every(n => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 100000)) result[key] = list }
    // E4-LAYOUT-Q 2안(사용자 선택 2026-11-04): 옛 기본 높이(66:34) 그대로였다면 새 기본(구조 넓게)으로. 사람이 직접 바꾼 높이는 그대로 둔다.
    if (result.rows[0] === 66 && result.rows[1] === 34) result.rows = defaults().rows
    return result
  } catch { return defaults() }
}
const Context = createContext<{ value: Groups; preview: (value: Groups) => void; finish: (value?: Groups) => void } | null>(null)
export function useFit() { return useContext(Context)! }
export function FitWorkspace({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState(read), [preview, setPreview] = useState<Groups | null>(null)
  const value = preview ?? saved
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { /* optional */ } }, [saved])
  useEffect(() => { const reset = () => { setPreview(null); setSaved(defaults()) }; window.addEventListener('cw-reset-panels', reset); return () => window.removeEventListener('cw-reset-panels', reset) }, [])
  const style: CSSProperties = { display: 'contents' }
  const vars = style as Record<string, string | number>
  for (const group of ['root', 'result', 'bottom', 'center', 'detail', 'graph'] as const) vars[`--fit-${group}`] = value[group].map(n => `minmax(0,${n}fr)`).join(' ')
  vars['--fit-top'] = value.rows[0]!; vars['--fit-bottom-height'] = value.rows[1]!
  vars['--fit-bottom-outer'] = `minmax(0,${value.bottom.slice(0,3).reduce((a,b) => a+b,0)}fr) minmax(0,${value.bottom[3]}fr)`
  vars['--fit-bottom-inner'] = value.bottom.slice(0,3).map(n => `minmax(0,${n}fr)`).join(' ')
  return <Context.Provider value={{ value, preview: setPreview, finish: next => { if (next) setSaved(next); setPreview(null) } }}><div style={style}>{children}</div></Context.Provider>
}
type Plan = { group: Group; boundary: number; sizes: number[]; axis: 'x' | 'y'; min: number }
function planFor(slot: HTMLElement, edge: Edge): Plan[] {
  const plans: Plan[] = [], id = slot.dataset.slot
  const measure = (group: Group, elements: Element[], index: number, axis: 'x' | 'y', positive: boolean) => {
    const boundary = positive ? index : index - 1
    if (boundary < 0 || boundary >= elements.length - 1) return false
    const sizes = elements.map(el => { const r = el.getBoundingClientRect(); return axis === 'x' ? r.width : r.height })
    if (sizes.some(n => n <= 0)) return false
    plans.push({ group, boundary, sizes, axis, min: Math.min(axis === 'x' ? 110 : 90, sizes.reduce((a,b) => a+b,0) / sizes.length / 2) }); return true
  }
  const app = slot.closest<HTMLElement>('.workstation')!
  if (app.dataset.view === 'split' && slot.closest('.workspace-body')) {
    if(edge.includes('s') || edge.includes('n')) measure('rows',[app.querySelector('.workspace-body')!,app.querySelector('.workspace-bottom')!],0,'y',edge.includes('s'))
    return plans
  }
  const result = slot.closest('.result-root'), split = !!slot.closest('.workspace-canvas.split')
  const bottom = !!slot.closest('.workspace-bottom')
  if (edge.includes('e') || edge.includes('w')) {
    const positive = edge.includes('e')
    let done = false
    if (bottom) {
      const elements = ['ai', 'experiment', 'review', 'external'].map(key => app.querySelector(`[data-slot="${key}"]`)!)
      done = measure('bottom', elements, elements.indexOf(slot), 'x', positive)
    } else if (result && !split) {
      const elements = [...result.querySelectorAll(':scope > .dock-slot')]
      done = measure('result', elements, elements.indexOf(slot), 'x', positive)
    }
    if (!done && !bottom) {
      const canvas = app.querySelector('.workspace-canvas')!
      if (split && ((result && positive) || (id === 'structure' && !positive))) done = measure('center', [...canvas.children], result ? 0 : 1, 'x', positive)
      if (!done) measure('root', [...app.querySelector('.workspace-body')!.children], id === 'outline' ? 0 : id === 'inspector' ? 2 : 1, 'x', positive)
    }
  }
  if (edge.includes('s') || edge.includes('n')) {
    const positive = edge.includes('s')
    let done = false
    if (result && split) { const elements = [...result.querySelectorAll(':scope > .dock-slot')]; done = measure('result', elements, elements.indexOf(slot), 'y', positive) }
    if (!done) measure('rows', [app.querySelector('.workspace-body')!, app.querySelector('.workspace-bottom')!], bottom ? 1 : 0, 'y', positive)
  }
  return plans
}
const NAMES: Record<Edge, string> = { n: '위', ne: '오른쪽 위', e: '오른쪽', se: '오른쪽 아래', s: '아래', sw: '왼쪽 아래', w: '왼쪽', nw: '왼쪽 위' }
export function SharedHandles({ title }: { title: string }) {
  const fit = useContext(Context)!
  const gesture = useRef<{ pointer: number; x: number; y: number; base: Groups; last: Groups; plans: Plan[]; el: HTMLElement } | null>(null)
  const finish = (cancel: boolean) => {
    const g = gesture.current; if (!g) return; gesture.current = null
    if (g.el.hasPointerCapture(g.pointer)) g.el.releasePointerCapture(g.pointer)
    fit.finish(cancel ? undefined : g.last)
  }
  useEffect(() => {
    const cancel = (e: KeyboardEvent) => { if (e.key === 'Escape' && gesture.current) { e.preventDefault(); e.stopPropagation(); finish(true) } }
    const reset = () => { gesture.current = null }
    window.addEventListener('keydown', cancel, true); window.addEventListener('cw-reset-panels', reset)
    return () => { window.removeEventListener('keydown', cancel, true); window.removeEventListener('cw-reset-panels', reset) }
  })
  const next = (base: Groups, plans: Plan[], dx: number, dy: number) => { const result = { ...base }; for (const p of plans) result[p.group] = resizePair(p.sizes, p.boundary, p.axis === 'x' ? dx : dy, p.min); return result }
  return <>{EDGES.map(edge => <button key={edge} className={`resize-edge edge-${edge}`} data-edge={edge} aria-label={edge === 'se' ? `${title} 칸 크기 조절` : `${title} 칸 ${NAMES[edge]} 크기 조절`} title={`${NAMES[edge]} 경계 조절 · 방향키 · Esc 취소`}
    onPointerDown={e => { if (e.button !== 0 || e.isPrimary === false || gesture.current) return; e.preventDefault(); e.stopPropagation(); const slot = e.currentTarget.closest<HTMLElement>('[data-slot]')!; gesture.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, base: fit.value, last: fit.value, plans: planFor(slot, edge), el: e.currentTarget }; e.currentTarget.setPointerCapture(e.pointerId) }}
    onPointerMove={e => { const g = gesture.current; if (!g || g.pointer !== e.pointerId) return; g.last = next(g.base, g.plans, e.clientX - g.x, e.clientY - g.y); fit.preview(g.last) }}
    onPointerUp={() => finish(false)} onPointerCancel={() => finish(true)}
    onKeyDown={e => { if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return; const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; const d = dirs[e.key]; if (!d) return; e.preventDefault(); const step = e.shiftKey ? 1 : 20; fit.finish(next(fit.value, planFor(e.currentTarget.closest<HTMLElement>('[data-slot]')!, edge), d[0] * step, d[1] * step)) }}>{edge === 'se' && <PanelIcon kind="resize" />}</button>)}</>
}
