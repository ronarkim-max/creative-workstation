/**
 * MAT-NODES-02(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" · 11-22 13:48 "병렬로 빨리"): 재질 노드 상자 **안의** 색 램프·곡선·숫자/참거짓 설정 칸.
 * 새 패널 없음 — 노드 상자(GnNodeBox) 안에 값 칸과 같은 숫자 칸(NumberField)·색 칸(ColorField)을 다시 씀.
 * 고칠 때마다 새 상태 통째를 부모에 넘김 → 부모가 구조 편집(ramp-set·curve-set·node-prop)으로 보냄 = 사이드카가 되돌리기(그 전 상태 통째)를 먼저 만듦 → 실행 취소 한 칸.
 * 끌기(점 옮기기)는 손을 뗄 때 한 번만 보냄(끄는 동안은 화면에서만 미리 보임). 키보드·숫자 칸 길도 같이 있음.
 * 곡선 그림의 선은 점을 곧게 이은 **어림**(Blender는 손잡이 종류로 부드럽게 계산) — 정확한 값은 점 숫자 칸.
 */
import { useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { GnNode, GnNodeProp } from '../loop/blend-sidecar.ts'
import { CURVE_HANDLES, RAMP_HUE, RAMP_INTERP, RAMP_MODE, type CurvePoint, type RampState } from '../model/blend-struct.ts'
import { ColorField, NumberField } from './blend-mat-fields.tsx'
import { curveAdd, curveBox, curveHandle, curveMove, curveNames, curveRemove, rampAdd, rampCss, rampMove, rampRemove, rampSetColor, type Clip, type Made } from './blend-mat-ramp.ts'

const stop = (e: { stopPropagation(): void }) => e.stopPropagation()
const sorted = <T,>(xs: T[], k: (x: T) => number) => [...xs].sort((a, b) => k(a) - k(b))

/** 숫자·참거짓 설정(Mix의 Clamp 등) — 사이드카가 읽어 준 것만 */
export function PropFields({ n, disabled, onCommit }: { n: GnNode; disabled: boolean; onCommit: (prop: string, value: number | boolean) => void }) {
  const ps = Object.entries(n.props ?? {}).filter((e): e is [string, GnNodeProp] => !!e[1])
  if (!ps.length) return null
  return <>{ps.map(([k, p]) => p.kind === 'BOOLEAN'
    ? <label key={k} title={`Blender 설정 ${k}`}><input type="checkbox" aria-label={`${n.name} ${k}`} checked={p.value === true} disabled={disabled} onChange={(e) => onCommit(k, e.target.checked)} />{k}</label>
    : <label key={k} title={`Blender 설정 ${k}`}>{k}<NumberField label={`${n.name} ${k}`} value={Number(p.value)} int={p.kind === 'INT'} min={p.min} max={p.max} disabled={disabled} onCommit={(v) => onCommit(k, p.kind === 'INT' ? Math.round(v) : v)} /></label>)}</>
}

/** 색 램프: 띠(누르면 그 자리에 점) · 점 표시(끌어 옮김) · 고른 점의 자리·색 · 보간·색 공간 */
export function RampField({ n, ramp, disabled, onCommit }: { n: GnNode; ramp: RampState; disabled: boolean; onCommit: (r: RampState) => void }) {
  const [sel, setSel] = useState(0), [why, setWhy] = useState(''), [rev, setRev] = useState(0), [drag, setDrag] = useState<{ i: number; pos: number } | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const pts = sorted(ramp.points, (p) => p.pos), i = Math.min(sel, pts.length - 1), pt = pts[i]!
  const view: RampState = drag ? { ...ramp, points: pts.map((p, k) => (k === drag.i ? { ...p, pos: drag.pos } : p)) } : ramp
  const send = (m: Made<RampState>) => { if (!m.ok) { setWhy(m.why); setRev((x) => x + 1); return } setWhy(''); setSel(m.index); onCommit(m.value) }
  const posOf = (e: RPointerEvent) => { const b = bar.current!.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - b.left) / Math.max(1, b.width))) }
  const lab = `${n.name} 램프`
  return <div className="gn-ramp nodrag nopan" data-gn-ramp={pts.map((p) => `${Number(p.pos.toFixed(4))}:${p.color.map((c) => Number(c.toFixed(4))).join('/')}`).join(' ')} data-gn-ramp-interp={ramp.interp} onKeyDown={stop}>
    <div ref={bar} className="gn-ramp-bar" style={{ background: rampCss(view) }} title="누르면 그 자리에 점을 더해요 · 점을 끌어 옮겨요"
      onPointerDown={(e) => { if (disabled || e.target !== bar.current) return; send(rampAdd(ramp, posOf(e))) }}>
      {(drag ? view.points : pts).map((p, k) => <button key={k} className="gn-ramp-stop" style={{ left: `${p.pos * 100}%` }} aria-label={`${lab} 점 ${k + 1}`} aria-pressed={k === i} disabled={disabled} title={`자리 ${p.pos.toFixed(3)}`}
        onClick={() => setSel(k)}
        onPointerDown={(e) => { if (disabled) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); setSel(k); setDrag({ i: k, pos: p.pos }) }}
        onPointerMove={(e) => { if (drag && drag.i === k) setDrag({ i: k, pos: posOf(e) }) }}
        onPointerUp={() => { if (drag && drag.i === k) { const d = drag; setDrag(null); if (Math.abs(d.pos - pts[k]!.pos) > 1e-4) send(rampMove(ramp, k, d.pos)) } }}
        onPointerCancel={() => setDrag(null)} />)}
    </div>
    <div className="gn-ramp-row">
      <select aria-label={`${lab} 보간`} value={ramp.interp} disabled={disabled} onChange={(e) => onCommit({ ...ramp, interp: e.target.value })}>{RAMP_INTERP.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      <select aria-label={`${lab} 색 공간`} value={ramp.mode} disabled={disabled} onChange={(e) => onCommit({ ...ramp, mode: e.target.value })}>{RAMP_MODE.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      {ramp.mode !== 'RGB' && <select aria-label={`${lab} 색조 보간`} value={ramp.hue} disabled={disabled} onChange={(e) => onCommit({ ...ramp, hue: e.target.value })}>{RAMP_HUE.map((c) => <option key={c} value={c}>{c}</option>)}</select>}
    </div>
    <div className="gn-ramp-row">
      <span>점 {i + 1}/{pts.length} 자리</span><NumberField key={rev} label={`${lab} 점 자리`} value={pt.pos} min={0} max={1} disabled={disabled} onCommit={(v) => send(rampMove(ramp, i, v))} />
      <button aria-label={`${lab} 점 더하기`} title="가장 넓은 빈 곳 가운데에 점(색은 그 자리 색)" disabled={disabled} onClick={() => send(rampAdd(ramp))}>+</button>
      <button aria-label={`${lab} 점 빼기`} title="고른 점 빼기" disabled={disabled || pts.length <= 1} onClick={() => send(rampRemove(ramp, i))}>−</button>
    </div>
    <ColorField label={`${lab} 점 색`} value={pt.color} disabled={disabled} onCommit={(c) => { setWhy(''); onCommit(rampSetColor(ramp, i, c)) }} />
    {why && <small className="gn-why" role="alert">{why}</small>}
  </div>
}

const W = 180, H = 120
/** 곡선: 곡선 고르기(R·G·B·C 등) · 그림(누르면 점 · 점 끌기) · 고른 점의 x·y·손잡이 · 더하기/빼기 */
export function CurveField({ n, data, disabled, onCommit }: { n: GnNode; data: { curves: CurvePoint[][]; clip: Clip }; disabled: boolean; onCommit: (curves: CurvePoint[][]) => void }) {
  const names = curveNames(n.type, data.curves.length)
  const [ci, setCi] = useState(data.curves.length - 1), [sel, setSel] = useState(0), [why, setWhy] = useState(''), [rev, setRev] = useState(0), [drag, setDrag] = useState<{ i: number; x: number; y: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const c = Math.min(ci, data.curves.length - 1), pts = sorted(data.curves[c]!, (p) => p.x), i = Math.min(sel, pts.length - 1), pt = pts[i]!
  const box = curveBox(data.curves, data.clip), [x0, y0, x1, y1] = box
  const sx = (x: number) => ((x - x0) / Math.max(1e-9, x1 - x0)) * W, sy = (y: number) => H - ((y - y0) / Math.max(1e-9, y1 - y0)) * H
  const at = (e: RPointerEvent): [number, number] => { const b = svg.current!.getBoundingClientRect(); return [x0 + ((e.clientX - b.left) / Math.max(1, b.width)) * (x1 - x0), y0 + (1 - (e.clientY - b.top) / Math.max(1, b.height)) * (y1 - y0)] }
  const put = (one: CurvePoint[]) => data.curves.map((q, k) => (k === c ? one : q))
  const send = (m: Made<CurvePoint[]>) => { if (!m.ok) { setWhy(m.why); setRev((x) => x + 1); return } setWhy(''); setSel(m.index); onCommit(put(m.value)) }
  const shown = (k: number) => (k === c && drag ? pts.map((p, j) => (j === drag.i ? { ...p, x: drag.x, y: drag.y } : p)) : sorted(data.curves[k]!, (p) => p.x))
  const line = (ps: CurvePoint[]) => ps.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')
  const lab = `${n.name} 곡선`
  return <div className="gn-curve nodrag nopan" data-gn-curve={data.curves.map((q) => sorted(q, (p) => p.x).map((p) => `${Number(p.x.toFixed(4))},${Number(p.y.toFixed(4))}${p.h === 'AUTO' ? '' : `:${p.h}`}`).join(' ')).join(' | ')} onKeyDown={stop}>
    {names.length > 1 && <div className="gn-ramp-row" role="group" aria-label={`${lab} 고르기`}>{names.map((nm, k) => <button key={k} aria-pressed={k === c} onClick={() => { setCi(k); setSel(0); setWhy('') }}>{nm}</button>)}</div>}
    <svg ref={svg} className="gn-curve-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${lab} ${names[c]} — 누르면 점 더하기 · 점 끌기 (선은 점을 곧게 이은 어림)`}
      onPointerDown={(e) => { if (disabled || drag || (e.target as Element).tagName === 'circle') return; send(curveAdd(pts, data.clip, at(e))) }}
      onPointerMove={(e) => { if (drag) { const [x, y] = at(e); const cl = data.clip; setDrag({ i: drag.i, x: cl ? Math.min(cl[2], Math.max(cl[0], x)) : x, y: cl ? Math.min(cl[3], Math.max(cl[1], y)) : y }) } }}
      onPointerUp={() => { if (drag) { const d = drag; setDrag(null); const p0 = pts[d.i]!; if (Math.abs(d.x - p0.x) > 1e-4 || Math.abs(d.y - p0.y) > 1e-4) send(curveMove(pts, data.clip, d.i, d.x, d.y)) } }}>
      <line x1={sx(x0)} y1={sy(y0)} x2={sx(x1)} y2={sy(y1)} className="gn-curve-guide" />
      {data.curves.map((_, k) => k !== c && <polyline key={k} points={line(shown(k))} className="gn-curve-other" />)}
      <polyline points={line(shown(c))} className="gn-curve-line" />
      {shown(c).map((p, j) => <circle key={j} cx={sx(p.x)} cy={sy(p.y)} r={j === i ? 5 : 4} className={j === i ? 'gn-curve-pt sel' : 'gn-curve-pt'}
        onPointerDown={(e) => { if (disabled) return; e.stopPropagation(); (e.currentTarget.ownerSVGElement ?? e.currentTarget).setPointerCapture?.(e.pointerId); setSel(j); setDrag({ i: j, x: p.x, y: p.y }) }} />)}
    </svg>
    <div className="gn-ramp-row">
      <button aria-label={`${lab} 앞 점 고르기`} disabled={i <= 0} onClick={() => setSel(i - 1)}>‹</button><span>점 {i + 1}/{pts.length}</span><button aria-label={`${lab} 다음 점 고르기`} disabled={i >= pts.length - 1} onClick={() => setSel(i + 1)}>›</button>
      <NumberField key={`x${rev}`} label={`${lab} 점 x`} value={pt.x} disabled={disabled} min={data.clip?.[0]} max={data.clip?.[2]} onCommit={(v) => send(curveMove(pts, data.clip, i, v, pt.y))} />
      <NumberField key={`y${rev}`} label={`${lab} 점 y`} value={pt.y} disabled={disabled} min={data.clip?.[1]} max={data.clip?.[3]} onCommit={(v) => send(curveMove(pts, data.clip, i, pt.x, v))} />
    </div>
    <div className="gn-ramp-row">
      <select aria-label={`${lab} 점 손잡이`} value={pt.h} disabled={disabled} onChange={(e) => { setWhy(''); onCommit(put(curveHandle(pts, i, e.target.value))) }}>{CURVE_HANDLES.map((h) => <option key={h} value={h}>{h}</option>)}</select>
      <button aria-label={`${lab} 점 더하기`} title="가장 넓은 빈 곳 가운데(모양은 그대로인 자리)에 점" disabled={disabled} onClick={() => send(curveAdd(pts, data.clip))}>+</button>
      <button aria-label={`${lab} 점 빼기`} disabled={disabled || pts.length <= 2} onClick={() => send(curveRemove(pts, i))}>−</button>
    </div>
    {why && <small className="gn-why" role="alert">{why}</small>}
  </div>
}
