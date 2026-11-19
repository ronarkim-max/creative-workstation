/**
 * UI-REDESIGN-01(사용자 11-19 22:15 "너무 많은 노브랑 슬라이드들이 일자로 쫙 깔려 있으니까 너무 혼란스럽고"): 긴 막대 대신 작은 노브 + 숫자 칸.
 * 정밀 편집은 그대로 — 끌기(Shift = 10배 곱게) · 휠 · 화살표(Shift = 곱게) · PageUp/Down · Home/End · 두 번 누르면 기본값 · 숫자 칸에 직접 입력.
 * 노브는 0..1(unit) 값을 다루고, 실제 값 ↔ unit 변환은 부르는 쪽(기존 toUnit/fromUnit)이 한다.
 */
import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react'

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const A0 = -135, A1 = 135 // 각도 범위(위가 0°)
function arc(r: number, from: number, to: number) {
  const p = (a: number) => { const t = ((a - 90) * Math.PI) / 180; return `${(16 + r * Math.cos(t)).toFixed(2)} ${(16 + r * Math.sin(t)).toFixed(2)}` }
  const large = to - from > 180 ? 1 : 0
  return `M ${p(from)} A ${r} ${r} 0 ${large} 1 ${p(to)}`
}

export function Knob({ unit, onUnit, label, valueText, def, bipolar }: {
  unit: number; onUnit: (u: number) => void; label: string; valueText: string; def?: number; bipolar?: boolean
}) {
  const drag = useRef<{ y: number; u: number } | null>(null)
  const u = clamp01(Number.isFinite(unit) ? unit : 0)
  const set = (v: number) => { const c = clamp01(v); if (c !== u) onUnit(c) }
  const onDown = (e: PointerEvent<HTMLDivElement>) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, u }; e.preventDefault() }
  const onMove = (e: PointerEvent<HTMLDivElement>) => { const d = drag.current; if (!d) return; set(d.u + ((d.y - e.clientY) / 160) * (e.shiftKey ? 0.1 : 1)) }
  const onUp = (e: PointerEvent<HTMLDivElement>) => { drag.current = null; try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* 이미 풀림 */ } }
  const onWheel = (e: WheelEvent<HTMLDivElement>) => { if (document.activeElement !== e.currentTarget) return; set(u + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.002 : 0.02)) }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const fine = e.shiftKey ? 0.001 : 0.01
    const k: Record<string, number> = { ArrowUp: fine, ArrowRight: fine, ArrowDown: -fine, ArrowLeft: -fine, PageUp: 0.1, PageDown: -0.1 }
    if (e.key in k) { set(u + k[e.key]!); e.preventDefault() } else if (e.key === 'Home') { set(0); e.preventDefault() } else if (e.key === 'End') { set(1); e.preventDefault() }
  }
  const ang = A0 + (A1 - A0) * u, mid = bipolar ? 0 : A0
  return <div className="knob" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={1} aria-valuenow={Math.round(u * 1000) / 1000} aria-valuetext={valueText} title={`${valueText} — 끌기 · 휠 · 화살표(Shift = 곱게) · 두 번 누르면 기본값`}
    onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} onKeyDown={onKey}
    onDoubleClick={() => { if (def !== undefined) set(def) }}>
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path className="knob-track" d={arc(12, A0, A1)} />
      {Math.abs(ang - mid) > 0.5 && <path className="knob-fill" d={ang >= mid ? arc(12, mid, ang) : arc(12, ang, mid)} />}
      <line className="knob-tick" x1="16" y1="16" x2={(16 + 9 * Math.cos(((ang - 90) * Math.PI) / 180)).toFixed(2)} y2={(16 + 9 * Math.sin(((ang - 90) * Math.PI) / 180)).toFixed(2)} />
    </svg>
  </div>
}

/** 노브 + 짧은 이름 + 숫자 칸 한 칸(격자에 놓임). 숫자 칸의 접근 이름 = label(시험·키보드가 쓰는 이름 그대로) */
export function KnobField({ name, label, value, toU, fromU, min, max, step, suffix, def, bipolar, live, onChange, hint }: {
  name: string; label: string; value: number; toU: (v: number) => number; fromU: (u: number) => number
  min?: number; max?: number; step?: number | 'any'; suffix?: string; def?: number; bipolar?: boolean; live?: boolean; onChange: (v: number) => void; hint?: string
}) {
  const ok = (v: number) => Number.isFinite(v) && (min === undefined || v >= min) && (max === undefined || v <= max)
  const shown = Math.round(value * 1000) / 1000
  const box = useRef<HTMLInputElement>(null)
  // 값이 밖에서 바뀌면(노브·실행 취소) 칸도 맞춤 — 쓰는 중(초점)인 칸은 건드리지 않음(쓰다 만 글이 지워지지 않게)
  useEffect(() => { const el = box.current; if (el && document.activeElement !== el) el.value = String(shown) }, [shown])
  return <div className="knob-field" title={hint}>
    <span className="knob-name">{name}</span>
    <Knob unit={toU(value)} onUnit={(u) => onChange(fromU(u))} label={`${name} 노브`} valueText={`${shown}${suffix ? ` ${suffix}` : ''}`} def={def === undefined ? undefined : toU(def)} bipolar={bipolar} />
    <span className="knob-num"><input ref={box} type="number" aria-label={label} defaultValue={shown} step={step ?? 'any'} min={min} max={max}
      onChange={live ? (e) => { const v = Number(e.target.value); if (e.target.value !== '' && ok(v) && v !== value) onChange(v) } : undefined}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      onBlur={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && ok(v) && v !== value) onChange(v); else e.target.value = String(shown) }} />{suffix && <i>{suffix}</i>}</span>
  </div>
}
