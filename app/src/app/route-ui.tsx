import { useState, useSyncExternalStore } from 'react'
import { newRouteId, type Route } from '../loop/routes.ts'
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
      </li> })}
    </ul>}
  </details>
}
