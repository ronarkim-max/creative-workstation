import { useEffect, useState, useSyncExternalStore } from 'react'
import { CURVE_PRESETS, bundles, newRouteId, type Route } from '../loop/routes.ts'
import { MAX_CURVE_POINTS, MAX_SMOOTH, applyCurve } from '../model/links.ts'
import { editLinks, useLinks } from './links-doc.ts'
import { MAX_LINK_ROUTES } from '../model/links.ts'
import { structureStores, type TdOp } from '../loop/td-structure.ts'
import { observedRangeOf, routeLiveStore, setPreviewChannels } from './route-runner.ts'
import { NumberField } from './number-field.tsx'
import { pdLabel, pdOut } from '../loop/pd-out.ts'

const fmt = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3))
const STATUS = { 'no-source': '원천 없음', waiting: '값 기다리는 중', sending: '보내는 중(적용 확인 전)', seen: 'Blender 구조에 보임', 'not-connected': 'Blender 연결 안 됨', refused: '보내지 못함' } as const

/** Q-22: 보낸 것과 Blender에서 실제로 보인 것을 나눠 말함(구조는 1초에 한 번이라 3초 안이면 "보임"). */
function liveText(l: ReturnType<typeof routeLiveStore.get>, to?: { path: string; par: string }): string {
  // ROUTE-TARGET-MISSING(real-app 2.6): 최신 Blender 구조에 받는 값이 없으면 "보내는 중"이라 하지 않는다(거짓 표시). 잇기는 지우지 않음.
  const snap = structureStores.blender.get()
  if (to && snap && !snap.structure.ops.some((o) => o.path === to.path && o.pars.some((p) => p.name === to.par))) return 'Blender 장면에 이 값이 없어요(물체·모디파이어가 지워졌거나 이름이 바뀌었나요?) · 잇기는 그대로 둠'
  if (!l) return STATUS.waiting
  if (l.status === 'no-source') return l.why ?? STATUS['no-source'] // PD-OUT-01
  const recent = l.seenAt !== undefined && Date.now() - l.seenAt < 3000
  if (l.status === 'sending' && recent) return '보내는 중 · Blender 구조에 보임'
  return STATUS[l.status]
}
/** Blender에서 받을 수 있는 값: 물체·모디파이어의 일반(constant) 숫자 값. 드라이버 값·벡터·글자는 Blender가 거절하므로 뺀다. */
function blenderTargets() {
  const s = structureStores.blender.get()
  if (!s) return []
  return s.structure.ops.flatMap((o) => o.pars.filter((p) => p.mode === 'constant' && typeof p.value === 'number')
    .map((p) => ({ key: `${o.path}\u0000${p.name}`, path: o.path, par: p.name, label: `${o.name} · ${p.label}`, value: p.value as number, ...(p.range ? { range: p.range } : {}) })))
}

type Target = ReturnType<typeof blenderTargets>[number]
/**
 * MAP-02 기본(#40:70 사용자 "ㄱㄱ" · 2026-11-08 "관찰한 범위에서 대상 범위로"): 받는 쪽은 그 값이 선언한 범위(Blender가 알려 준 조절 범위).
 * 선언이 없는 값(위치·회전 같은 끝없는 값)만 지금 값부터 지금 값 + |값|로 — 그때는 화면에 그렇게 밝힌다.
 */
const defaultOut = (t: Target) => t.range ? { outMin: String(t.range[0]), outMax: String(t.range[1]) } : { outMin: String(t.value), outMax: String(t.value + (Math.abs(t.value) || 1)) }
const outNote = (t: Target | undefined) => !t ? '' : t.range ? `받는 범위 = ${t.label}의 조절 범위` : `${t.label}은 정해진 범위가 없어 지금 값부터 잡았어요`

/**
 * COMBINE-01 ② TD CHOP → Blender 값(앱이 중계). 이 CHOP에서 새 잇기(하나 또는 여러 값을 묶어서)를 만들고,
 * 이 CHOP에서 나가는 잇기를 묶음 단위로 실시간 값과 함께 보여 준다(MAP 묶기: 한 채널이 여러 값을 함께 움직임).
 */
export function RoutePanel({ op, program }: { op: Pick<TdOp, 'path' | 'name' | 'chans'>; /** PD-OUT-01: 'pd'면 원천 = 앱 안 Pd 트랙(op.path '/pd/<트랙 id>' · chans = [s cw_out_…]) — 같은 잇기 고르기 */ program?: 'pd' }) {
  useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  useSyncExternalStore(pdOut.subscribe, pdOut.version)
  const pd = program === 'pd', SRC = pd ? 'Pd' : 'TD', cname = (c: string) => (pd ? pdLabel(c) : c)
  const allRoutes = useLinks().routes
  const routes = allRoutes.filter((r) => r.from.path === op.path && (r.from.program === 'pd') === pd)
  useSyncExternalStore(routeLiveStore.subscribe, routeLiveStore.version)
  const targets = blenderTargets()
  const [chan, setChan] = useState(op.chans?.[0] ?? '')
  const [target, setTarget] = useState('')
  const [multi, setMulti] = useState(false)
  const [chosen, setChosen] = useState<Record<string, { outMin: string; outMax: string }>>({})
  const [range, setRange] = useState<{ inMin: string; inMax: string; outMin: string; outMax: string } | null>(null)
  const [note, setNote] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const t = targets.find((x) => x.key === target) ?? targets[0]
  // 보내는 쪽 기본 = 이 채널을 지켜본 동안의 실제 범위(패널을 열면 바로 지켜보기 시작). 아직 못 봤으면 0~1 — 화면에 밝힘.
  useEffect(() => { if (pd) return; setPreviewChannels(op.chans?.length ? [{ path: op.path, chan: chan || op.chans[0]! }] : []); return () => setPreviewChannels([]) }, [op.path, chan, op.chans, pd])
  const seenIn = chan ? (pd ? pdOut.observed(op.path, chan) : observedRangeOf(op.path, chan)) : null
  const r = range ?? { inMin: seenIn ? String(round4(seenIn.min)) : '0', inMax: seenIn ? String(round4(seenIn.max)) : '1', ...(t ? defaultOut(t) : { outMin: '0', outMax: '1' }) }
  const add = () => {
    const picks = multi ? targets.filter((x) => chosen[x.key]).map((x) => ({ t: x, out: chosen[x.key]! })) : t ? [{ t, out: { outMin: r.outMin, outMax: r.outMax } }] : []
    if (!picks.length) { setNote('이어 줄 Blender 값을 골라 주세요.'); return }
    const inMin = Number(r.inMin), inMax = Number(r.inMax)
    if (!Number.isFinite(inMin) || !Number.isFinite(inMax) || inMin === inMax) { setNote(`${SRC} 범위를 숫자로, 두 값은 서로 다르게 적어 주세요.`); return }
    if (picks.some((p) => !Number.isFinite(Number(p.out.outMin)) || !Number.isFinite(Number(p.out.outMax)))) { setNote('Blender 범위를 숫자로 적어 주세요.'); return }
    if (allRoutes.length + picks.length > MAX_LINK_ROUTES) { setNote(`잇기는 ${MAX_LINK_ROUTES}개까지예요(지금 ${allRoutes.length}개).`); return }
    const group = picks.length > 1 ? newRouteId().replace('route-', 'group-') : undefined
    const made: Route[] = picks.map(({ t: x, out }) => {
      const outMin = Number(out.outMin), outMax = Number(out.outMax)
      return { id: newRouteId(), from: { path: op.path, chan, ...(pd ? { program: 'pd' as const } : {}) }, to: { path: x.path, par: x.par, label: x.label }, inMin, inMax, outMin, outMax,
        round: Number.isInteger(x.value) && Number.isInteger(outMin) && Number.isInteger(outMax), on: true, ...(group ? { group } : {}) }
    })
    const what = made.length > 1 ? `묶음 잇기: ${SRC} ${op.name}.${cname(chan)} → Blender ${made.length}개` : `잇기: ${SRC} ${op.name}.${cname(chan)} → Blender ${made[0]!.to.label}`
    const err = editLinks(made.map((route) => ({ type: 'link.route.add', args: { route } })), what)
    setNote(err ?? `${what} · 실행 취소로 되돌리기`)
    if (!err) setChosen({})
  }
  const forAll = (list: Route[], changes: { on: boolean } | null, label: string) => {
    const e = editLinks(list.map((x) => (changes ? { type: 'link.route.update', args: { routeId: x.id, changes } } : { type: 'link.route.remove', args: { routeId: x.id } })), label)
    if (e) setNote(e)
  }
  return <details className="td-route" open>
    <summary>Blender로 잇기 · {SRC} 값이 Blender를 움직임</summary>
    {!op.chans?.length ? <p className="muted">{pd ? '이 Pd 패치에 [s cw_out_이름] 상자가 없어요 — 패치 글에 넣으면 그 값을 고를 수 있어요.' : '이 CHOP의 채널 이름을 아직 받지 못했어요.'}</p>
      : !targets.length ? <p className="muted">Blender 장면 구조를 받으면 이어 줄 값을 고를 수 있어요(Blender 브리지를 켜 주세요).</p>
      : <div className="td-route-form">
        <label>{pd ? 'Pd 값' : 'TD 채널'} <select aria-label={pd ? 'Pd 값' : 'TD 채널'} value={chan} onChange={(e) => setChan(e.target.value)}>{op.chans.map((c) => <option key={c} value={c}>{pd ? `[s ${c}]` : c}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> 여러 개 묶기 · 한 채널로 여러 값을 함께</label>
        {!multi ? <label>Blender 값 <select aria-label="Blender 값" value={t?.key ?? ''} onChange={(e) => { setTarget(e.target.value); setRange(null) }}>{targets.map((x) => <option key={x.key} value={x.key}>{x.label} ({fmt(x.value)})</option>)}</select></label>
          : <fieldset className="td-route-multi" aria-label="묶을 Blender 값"><legend>묶을 Blender 값 · 받는 범위는 값마다</legend>{targets.map((x) => {
            const c = chosen[x.key]
            return <div key={x.key} className="td-route-pick">
              <label className="check"><input type="checkbox" checked={!!c} onChange={(e) => setChosen((m) => { const n = { ...m }; if (e.target.checked) n[x.key] = defaultOut(x); else delete n[x.key]; return n })} />{x.label} <small>({fmt(x.value)})</small></label>
              {c && <span className="td-route-range">→ <input aria-label={`${x.label} 범위 시작`} value={c.outMin} onChange={(e) => setChosen((m) => ({ ...m, [x.key]: { ...c, outMin: e.target.value } }))} />~<input aria-label={`${x.label} 범위 끝`} value={c.outMax} onChange={(e) => setChosen((m) => ({ ...m, [x.key]: { ...c, outMax: e.target.value } }))} /></span>}
            </div>
          })}</fieldset>}
        <span className="td-route-range">
          <label>{SRC} <input aria-label={`${SRC} 범위 시작`} value={r.inMin} onChange={(e) => setRange({ ...r, inMin: e.target.value })} /></label>~<input aria-label={`${SRC} 범위 끝`} value={r.inMax} onChange={(e) => setRange({ ...r, inMax: e.target.value })} />
          {!multi && <><label>→ Blender <input aria-label="Blender 범위 시작" value={r.outMin} onChange={(e) => setRange({ ...r, outMin: e.target.value })} /></label>~<input aria-label="Blender 범위 끝" value={r.outMax} onChange={(e) => setRange({ ...r, outMax: e.target.value })} /></>}
        </span>
        <small className="muted" aria-live="polite">{range ? '직접 적은 범위' : `${seenIn ? `보내는 범위 = ${SRC} ${cname(chan)}에서 관찰한 범위` : `${SRC} ${cname(chan)} 값을 아직 못 봐서 0~1 — ${pd ? '재생해서 ' : ''}값이 들어오면 관찰 범위로 바뀜`}${!multi && t ? ` · ${outNote(t)}` : ''}`}</small>
        <button onClick={add}>{multi ? `묶어서 잇기 (${Object.keys(chosen).length}개)` : '잇기'}</button>
      </div>}
    {note && <p className="muted" aria-live="polite">{note}</p>}
    {routes.length > 0 && <ul className="td-routes" aria-label={`${op.name}에서 나가는 잇기`}>
      {bundles(routes).map((list) => {
        const head = list[0]!, key = head.group ?? head.id, on = list.some((x) => x.on), isGroup = list.length > 1 || head.group !== undefined
        const title = isGroup ? `묶음 ${list.length}개` : head.to.label
        return <li key={key} data-on={on} data-group={isGroup || undefined} aria-label={isGroup ? `${op.name}.${cname(head.from.chan)} 묶음` : undefined}>
          {list.map((x) => { const l = routeLiveStore.get(x.id); return <span key={x.id} className="td-route-flow">{op.name}.{cname(x.from.chan)} <b>{fmt(l?.input)}</b> → {x.to.label} <b>{fmt(l?.output)}</b></span> })}
          <small className="muted">{on ? liveText(routeLiveStore.get(head.id), isGroup ? undefined : head.to) : '꺼짐'} · {head.inMin}~{head.inMax}{isGroup ? ` → ${list.length}개 값` : ` → ${head.outMin}~${head.outMax}`}{!isGroup && head.round ? ' · 정수' : ''}</small>
          <button aria-pressed={on} title={on ? '끄기: 보내기를 멈추고 Blender 값은 지금 값 그대로 둬요' : '켜기: 다시 보내요'} onClick={() => forAll(list, { on: !on }, `잇기 ${on ? '끄기' : '켜기'}: ${title}`)}>{on ? '끄기' : '켜기'}</button>
          <button title="지우기: 받는 Blender 값을 잇기를 켜기 전 값으로 한 번 되돌려요 — 잇기가 마지막에 넣은 값 그대로일 때만(그 뒤 사람이 바꾼 값은 덮지 않음) · 실행 취소하면 다시 이어요" onClick={() => forAll(list, null, `잇기 지우기: ${title}`)}>지우기</button>
          <button aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>{open === key ? '접기' : '펼치기'}</button>
          {open === key && <MappingEditor routes={list} onNote={setNote} />}
        </li>
      })}
    </ul>}
  </details>
}

const round4 = (v: number) => Math.round(v * 1e4) / 1e4
const W = 200, H = 120, PAD = 10
const toX = (x: number) => PAD + x * (W - 2 * PAD), toY = (y: number) => H - PAD - y * (H - 2 * PAD)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const LINEAR: [number, number][] = [[0, 0], [1, 1]]

/**
 * MAP-01 펼친 Mapping: 곡선(점 끌기·더블클릭으로 더하기/빼기·키보드), 빠른 모양, 범위 숫자, 부드럽게, 관찰한 범위로 맞추기.
 * 끌기 중에는 그림만 바뀌고 놓을 때 한 번 작품에 기록(실행 취소 1번).
 */
export function MappingEditor({ routes, onNote }: { routes: Route[]; onNote: (m: string) => void }) {
  useSyncExternalStore(routeLiveStore.subscribe, routeLiveStore.version)
  const route = routes[0]!, many = routes.length > 1
  const live = routeLiveStore.get(route.id)
  const saved = route.curve ?? LINEAR
  const [draft, setDraft] = useState<[number, number][] | null>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const pts = draft ?? saved
  const label = many ? `Mapping 묶음 ${routes.length}개` : `Mapping ${route.to.label}`
  const name = many ? `묶음 ${routes.length}개` : route.to.label
  // 곡선·입력 범위·부드럽게는 묶음 전체에 한 번에(실행 취소 1번), 받는 범위는 값마다
  const save = (changes: Parameters<typeof updateRoutes>[1], what: string, coalesce?: string) => { const e = updateRoutes(routes, changes, what, coalesce); if (e) onNote(e) }
  const commitCurve = (next: [number, number][], what: string) => { setDraft(null); save({ curve: next }, `곡선 ${what}: ${name}`) }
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
  // CW-903(11-22): 범위 칸도 공통 숫자 칸(NumberField)과 같은 뜻 — 치는 동안 초안 · Enter·떠나기 = 반영 · Esc = 취소 · 숫자 아님 = 반영 안 하고 이유 · 화살표 한 칸(Shift 열 칸).
  // 한계는 두지 않음(받는·보내는 범위는 거꾸로·음수도 창작 선택) — 잇기 쪽이 거절하면(updateRoutes) 그 이유를 알림.
  const num = (k: 'inMin' | 'inMax' | 'outMin' | 'outMax', who: Route = route) => {
    const shared = k === 'inMin' || k === 'inMax'
    return <NumberField label={`${shared ? label : `Mapping ${who.to.label}`} ${k}`} value={who[k]} step={0.1} snap={false}
      onCommit={(v) => { const e = shared ? updateRoutes(routes, { [k]: v }, `범위 바꾸기: ${name}`) : updateRoutes([who], { [k]: v }, `범위 바꾸기: ${who.to.label}`); if (e) onNote(e) }} />
  }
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
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Delete + Insert"
        onKeyDown={(e) => {
          // CW-906(11-14): 점 더하기·빼기는 더블클릭으로만 됐음 → 같은 일을 키보드로(초점 있는 점 기준 · 끝점 둘은 빼지 않음 · 개수 상한 같음)
          if ((e.key === 'Delete' || e.key === 'Backspace') && !e.repeat) { e.preventDefault(); if (i > 0 && i < pts.length - 1) commitCurve(pts.filter((_, k) => k !== i), '점 빼기'); else onNote('양 끝 점은 뺄 수 없어요.'); return }
          if ((e.key === '+' || e.key === 'Insert') && !e.repeat) {
            e.preventDefault()
            if (pts.length >= MAX_CURVE_POINTS) { onNote(`곡선 점은 ${MAX_CURVE_POINTS}개까지예요.`); return }
            const j = i < pts.length - 1 ? i + 1 : i - 1, mx = (x + pts[j]![0]) / 2
            if (pts.some((p) => Math.abs(p[0] - mx) < 0.02)) { onNote('점 사이가 너무 좁아 더할 수 없어요.'); return }
            commitCurve([...pts, [mx, applyCurve(pts, mx)] as [number, number]].sort((a, b) => a[0] - b[0]), '점 더하기'); return
          }
          const step = e.shiftKey ? 0.1 : 0.01, d: Record<string, [number, number]> = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowRight: [step, 0], ArrowLeft: [-step, 0] }
          if (!(e.key in d)) return
          e.preventDefault(); const [dx, dy] = d[e.key]!
          const next = moved(pts, i, [x + dx, y + dy]); save({ curve: next }, `곡선 고치기: ${name}`, `curve-key-${route.id}-${i}`)
        }} />)}
    </svg>
    <div className="mapping-presets">{Object.entries(CURVE_PRESETS).map(([k, v]) => <button key={k} onClick={() => commitCurve(v.points, v.name)}>{v.name}</button>)}</div>
    <div className="mapping-range">TD {num('inMin')}~{num('inMax')}{!many && <> → Blender {num('outMin')}~{num('outMax')}</>}</div>
    {many && <ul className="mapping-members" aria-label="묶음 값마다 받는 범위">{routes.map((x) => <li key={x.id}>{x.to.label} {num('outMin', x)}~{num('outMax', x)}{x.round ? ' · 정수' : ''}</li>)}</ul>}
    <label className="mapping-smooth">부드럽게 <input type="range" aria-label={`${label} 부드럽게`} min={0} max={MAX_SMOOTH} step={0.05} value={route.smooth ?? 0}
      onChange={(e) => save({ smooth: Number(e.target.value) }, `부드럽게: ${name}`, `smooth-${route.id}`)} /><output>{(route.smooth ?? 0).toFixed(2)}초</output></label>
    <label className="mapping-smooth" title="0이면 TD 값을 그대로 따라가요. 올릴수록 이 잇기가 최근 몇 초 동안 실제로 낸 값들을 새 순서로 다시 엮어 섞어요(같은 성격, 새 움직임).">똑같이 <input type="range" aria-label={`${label} 똑같이 ↔ 새롭게`} min={0} max={1} step={0.05} value={route.novelty ?? 0}
      onChange={(e) => save({ novelty: Number(e.target.value) }, `똑같이 ↔ 새롭게: ${name}`, `novelty-${route.id}`)} /> 새롭게<output>{Math.round((route.novelty ?? 0) * 100)}%</output></label>
    {live?.observed ? <button onClick={() => save({ inMin: live.observed!.min, inMax: live.observed!.max }, `관찰한 범위로: ${name}`)}>관찰한 범위로 맞추기 ({fmt(live.observed.min)}~{fmt(live.observed.max)})</button>
      : <small className="muted">TD 값이 들어오면 실제 범위로 맞출 수 있어요.</small>}
  </div>
}

function updateRoutes(routes: readonly Route[], changes: Partial<Pick<Route, 'inMin' | 'inMax' | 'outMin' | 'outMax' | 'curve' | 'smooth' | 'novelty'>>, label: string, coalesce?: string): string | null {
  return editLinks(routes.map((route) => ({ type: 'link.route.update', args: { routeId: route.id, changes } })), label, coalesce)
}
