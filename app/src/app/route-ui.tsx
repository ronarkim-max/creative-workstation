import { useState, useSyncExternalStore } from 'react'
import { CURVE_PRESETS, newRouteId, type Route } from '../loop/routes.ts'
import { MAX_CURVE_POINTS, MAX_SMOOTH, applyCurve } from '../model/links.ts'
import { editLinks, useLinks } from './links-doc.ts'
import { MAX_LINK_ROUTES } from '../model/links.ts'
import { structureStores, type TdOp } from '../loop/td-structure.ts'
import { routeLiveStore } from './route-runner.ts'

const fmt = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3))
const STATUS = { waiting: '값 기다리는 중', sending: '보내는 중', 'not-connected': 'Blender 연결 안 됨', refused: '보내지 못함' } as const

/** Blender에서 받을 수 있는 값: 물체·모디파이어의 일반(constant) 숫자 값. 드라이버 값·벡터·글자는 Blender가 거절하므로 뺀다. */
function blenderTargets() {
  const s = structureStores.blender.get()
  if (!s) return []
  return s.structure.ops.flatMap((o) => o.pars.filter((p) => p.mode === 'constant' && typeof p.value === 'number')
    .map((p) => ({ key: `${o.path}\u0000${p.name}`, path: o.path, par: p.name, label: `${o.name} · ${p.label}`, value: p.value as number })))
}

/**
 * COMBINE-01 ② TD CHOP → Blender 값(앱이 중계). 이 CHOP에서 새 잇기를 만들고, 이 CHOP에서 나가는 잇기를 실시간 값과 함께 보여 준다.
 */
export function RoutePanel({ op }: { op: TdOp }) {
  useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const allRoutes = useLinks().routes
  const routes = allRoutes.filter((r) => r.from.path === op.path)
  useSyncExternalStore(routeLiveStore.subscribe, routeLiveStore.version)
  const targets = blenderTargets()
  const [chan, setChan] = useState(op.chans?.[0] ?? '')
  const [target, setTarget] = useState('')
  const [range, setRange] = useState<{ inMin: string; inMax: string; outMin: string; outMax: string } | null>(null)
  const [note, setNote] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const t = targets.find((x) => x.key === target) ?? targets[0]
  const r = range ?? { inMin: '0', inMax: '1', outMin: String(t?.value ?? 0), outMax: String((t?.value ?? 0) + (Math.abs(t?.value ?? 0) || 1)) }
  const add = () => {
    if (!t) return
    const nums = [r.inMin, r.inMax, r.outMin, r.outMax].map(Number)
    if (!nums.every(Number.isFinite) || nums[0] === nums[1]) { setNote('범위를 숫자로, TD 쪽 두 값은 서로 다르게 적어 주세요.'); return }
    const route: Route = { id: newRouteId(), from: { path: op.path, chan }, to: { path: t.path, par: t.par, label: t.label },
      inMin: nums[0]!, inMax: nums[1]!, outMin: nums[2]!, outMax: nums[3]!, round: Number.isInteger(t.value) && Number.isInteger(nums[2]) && Number.isInteger(nums[3]), on: true }
    if (allRoutes.length >= MAX_LINK_ROUTES) { setNote(`잇기는 ${MAX_LINK_ROUTES}개까지예요.`); return }
    const err = editLinks([{ type: 'link.route.add', args: { route } }], `잇기: TD ${op.name}.${chan} → Blender ${t.label}`)
    setNote(err ?? `잇기 시작: TD ${op.name}.${chan} → Blender ${t.label} · 실행 취소로 되돌리기`)
  }
  return <details className="td-route" open>
    <summary>Blender로 잇기 · TD 값이 Blender를 움직임</summary>
    {!op.chans?.length ? <p className="muted">이 CHOP의 채널 이름을 아직 받지 못했어요.</p>
      : !targets.length ? <p className="muted">Blender 장면 구조를 받으면 이어 줄 값을 고를 수 있어요(Blender 브리지를 켜 주세요).</p>
      : <div className="td-route-form">
        <label>TD 채널 <select aria-label="TD 채널" value={chan} onChange={(e) => setChan(e.target.value)}>{op.chans.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label>Blender 값 <select aria-label="Blender 값" value={t?.key ?? ''} onChange={(e) => { setTarget(e.target.value); setRange(null) }}>{targets.map((x) => <option key={x.key} value={x.key}>{x.label} ({fmt(x.value)})</option>)}</select></label>
        <span className="td-route-range">
          <label>TD <input aria-label="TD 범위 시작" value={r.inMin} onChange={(e) => setRange({ ...r, inMin: e.target.value })} /></label>~<input aria-label="TD 범위 끝" value={r.inMax} onChange={(e) => setRange({ ...r, inMax: e.target.value })} />
          <label>→ Blender <input aria-label="Blender 범위 시작" value={r.outMin} onChange={(e) => setRange({ ...r, outMin: e.target.value })} /></label>~<input aria-label="Blender 범위 끝" value={r.outMax} onChange={(e) => setRange({ ...r, outMax: e.target.value })} />
        </span>
        <button onClick={add}>잇기</button>
      </div>}
    {note && <p className="muted" aria-live="polite">{note}</p>}
    {routes.length > 0 && <ul className="td-routes" aria-label={`${op.name}에서 나가는 잇기`}>
      {routes.map((x) => { const l = routeLiveStore.get(x.id); return <li key={x.id} data-on={x.on}>
        <span className="td-route-flow">{op.name}.{x.from.chan} <b>{fmt(l?.input)}</b> → {x.to.label} <b>{fmt(l?.output)}</b></span>
        <small className="muted">{x.on ? STATUS[l?.status ?? 'waiting'] : '꺼짐'} · {x.inMin}~{x.inMax} → {x.outMin}~{x.outMax}{x.round ? ' · 정수' : ''}</small>
        <button aria-pressed={x.on} onClick={() => { const e = editLinks([{ type: 'link.route.update', args: { routeId: x.id, changes: { on: !x.on } } }], `잇기 ${x.on ? '끄기' : '켜기'}: ${x.to.label}`); if (e) setNote(e) }}>{x.on ? '끄기' : '켜기'}</button>
        <button onClick={() => { const e = editLinks([{ type: 'link.route.remove', args: { routeId: x.id } }], `잇기 지우기: ${x.to.label}`); if (e) setNote(e) }}>지우기</button>
        <button aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}>{open === x.id ? '접기' : '펼치기'}</button>
        {open === x.id && <MappingEditor route={x} onNote={setNote} />}
      </li> })}
    </ul>}
  </details>
}

const W = 200, H = 120, PAD = 10
const toX = (x: number) => PAD + x * (W - 2 * PAD), toY = (y: number) => H - PAD - y * (H - 2 * PAD)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const LINEAR: [number, number][] = [[0, 0], [1, 1]]

/**
 * MAP-01 펼친 Mapping: 곡선(점 끌기·더블클릭으로 더하기/빼기·키보드), 빠른 모양, 범위 숫자, 부드럽게, 관찰한 범위로 맞추기.
 * 끌기 중에는 그림만 바뀌고 놓을 때 한 번 작품에 기록(실행 취소 1번).
 */
function MappingEditor({ route, onNote }: { route: Route; onNote: (m: string) => void }) {
  useSyncExternalStore(routeLiveStore.subscribe, routeLiveStore.version)
  const live = routeLiveStore.get(route.id)
  const saved = route.curve ?? LINEAR
  const [draft, setDraft] = useState<[number, number][] | null>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const pts = draft ?? saved
  const label = `Mapping ${route.to.label}`
  const save = (changes: Parameters<typeof updateRoute>[1], what: string, coalesce?: string) => { const e = updateRoute(route, changes, what, coalesce); if (e) onNote(e) }
  const commitCurve = (next: [number, number][], what: string) => { setDraft(null); save({ curve: next }, `곡선 ${what}: ${route.to.label}`) }
  const pointFromEvent = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const svg = (e.currentTarget as Element).closest('svg')!, r = svg.getBoundingClientRect()
    return [clamp01(((e.clientX - r.left) / r.width * W - PAD) / (W - 2 * PAD)), clamp01((H - PAD - (e.clientY - r.top) / r.height * H) / (H - 2 * PAD))] as [number, number]
  }
  const moved = (list: [number, number][], i: number, [x, y]: [number, number]): [number, number][] => {
    const ends = i === 0 || i === list.length - 1
    const lo = i > 0 ? list[i - 1]![0] + 0.01 : 0, hi = i < list.length - 1 ? list[i + 1]![0] - 0.01 : 1
    return list.map((p, k) => (k === i ? [ends ? p[0] : Math.min(hi, Math.max(lo, x)), clamp01(y)] : p))
  }
  const t = live?.input === null || live?.input === undefined ? null : (live.input - route.inMin) / (route.inMax - route.inMin)
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${toX(x).toFixed(1)},${toY(y).toFixed(1)}`).join(' ')
  const [nums, setNums] = useState<Record<string, string>>({})
  const num = (k: 'inMin' | 'inMax' | 'outMin' | 'outMax') => <input aria-label={`${label} ${k}`} value={nums[k] ?? String(route[k])} onChange={(e) => setNums({ ...nums, [k]: e.target.value })}
    onBlur={() => { const v = Number(nums[k]); setNums({}); if (nums[k] !== undefined && Number.isFinite(v) && v !== route[k]) save({ [k]: v }, `범위 바꾸기: ${route.to.label}`) }}
    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setNums({}) }} />
  return <div className="mapping-editor" role="group" aria-label={label}>
    <svg viewBox={`0 0 ${W} ${H}`} className="mapping-curve" aria-label={`${label} 곡선`}
      onPointerMove={(e) => { if (drag !== null) setDraft(moved(pts, drag, pointFromEvent(e))) }}
      onPointerUp={() => { if (drag !== null && draft) commitCurve(draft, '고치기'); setDrag(null) }}
      onPointerLeave={() => { if (drag !== null && draft) commitCurve(draft, '고치기'); setDrag(null) }}>
      <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} className="mapping-frame" />
      <path d={path} className="mapping-line" onDoubleClick={(e) => {
        if (pts.length >= MAX_CURVE_POINTS) { onNote(`곡선 점은 ${MAX_CURVE_POINTS}개까지예요.`); return }
        const [x] = pointFromEvent(e); if (x <= 0 || x >= 1 || pts.some((p) => Math.abs(p[0] - x) < 0.02)) return
        const next = [...pts, [x, applyCurve(pts, x)] as [number, number]].sort((a, b) => a[0] - b[0]); commitCurve(next, '점 더하기')
      }} />
      {t !== null && Number.isFinite(t) && t >= 0 && t <= 1 && <circle className="mapping-now" cx={toX(t)} cy={toY(applyCurve(pts, t))} r={3.5} />}
      {pts.map(([x, y], i) => <circle key={i} cx={toX(x)} cy={toY(y)} r={5} tabIndex={0} className="mapping-point" role="slider"
        aria-label={`${label} 점 ${i + 1}`} aria-valuemin={0} aria-valuemax={1} aria-valuenow={Number(y.toFixed(2))} aria-valuetext={`입력 ${x.toFixed(2)} → 출력 ${y.toFixed(2)}`}
        onPointerDown={(e) => { (e.currentTarget as Element).closest('svg')!.setPointerCapture?.(e.pointerId); setDrag(i) }}
        onDoubleClick={() => { if (i > 0 && i < pts.length - 1) commitCurve(pts.filter((_, k) => k !== i), '점 빼기') }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.01, d: Record<string, [number, number]> = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowRight: [step, 0], ArrowLeft: [-step, 0] }
          if (!(e.key in d)) return
          e.preventDefault(); const [dx, dy] = d[e.key]!
          const next = moved(pts, i, [x + dx, y + dy]); save({ curve: next }, `곡선 고치기: ${route.to.label}`, `curve-key-${route.id}-${i}`)
        }} />)}
    </svg>
    <div className="mapping-presets">{Object.entries(CURVE_PRESETS).map(([k, v]) => <button key={k} onClick={() => commitCurve(v.points, v.name)}>{v.name}</button>)}</div>
    <div className="mapping-range">TD {num('inMin')}~{num('inMax')} → Blender {num('outMin')}~{num('outMax')}</div>
    <label className="mapping-smooth">부드럽게 <input type="range" aria-label={`${label} 부드럽게`} min={0} max={MAX_SMOOTH} step={0.05} value={route.smooth ?? 0}
      onChange={(e) => save({ smooth: Number(e.target.value) }, `부드럽게: ${route.to.label}`, `smooth-${route.id}`)} /><output>{(route.smooth ?? 0).toFixed(2)}초</output></label>
    {live?.observed ? <button onClick={() => save({ inMin: live.observed!.min, inMax: live.observed!.max }, `관찰한 범위로: ${route.to.label}`)}>관찰한 범위로 맞추기 ({fmt(live.observed.min)}~{fmt(live.observed.max)})</button>
      : <small className="muted">TD 값이 들어오면 실제 범위로 맞출 수 있어요.</small>}
  </div>
}

function updateRoute(route: Route, changes: Partial<Pick<Route, 'inMin' | 'inMax' | 'outMin' | 'outMax' | 'curve' | 'smooth'>>, label: string, coalesce?: string): string | null {
  return editLinks([{ type: 'link.route.update', args: { routeId: route.id, changes } }], label, coalesce)
}
