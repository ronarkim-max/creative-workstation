/**
 * PD-11 숫자 조절 부품: ScrubNumber(끌어서 바꾸는 숫자 칸) · Knob(A 링 노브 / B 가로 막대).
 *
 * 차용(BORROWING_LEDGER): Ableton·Houdini의 "숫자 위에서 끌기 = 값" · Shift 미세 · Alt 크게 · 눌러서 입력,
 * React Aria `useMove`의 원리(포인터를 잡고 움직인 만큼만 더하기 — 처음 누른 자리로 값이 튀지 않음).
 * 라이브러리 `react-knob-headless`는 React 19를 지원하지 않아 코드를 쓰지 않고 원리만(270° 호, 세로 끌기).
 *
 * 값 바꾸기는 기존과 같은 길만 쓴다: 문서 저장소의 제스처(beginGesture → updateGesture → commitGesture).
 * 끌기 한 번 = 실행 취소 한 칸, 끄는 중 Esc = 취소(App의 Esc 처리가 cancelGesture), 바뀐 것이 없으면 기록 없음.
 */
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { Transaction } from '../model/commands.ts'

export interface DragTarget {
  store: DocumentStore
  gestureKey: string
  label: string
  min: number
  max: number
  value: number
  tx: (value: number) => Transaction
  onError: (message: string) => void
}

/** 범위를 몇 px 끌면 끝에서 끝까지 가나: 기본 200px · Shift 2000px(미세) · Alt 20px(크게). 키보드 ↑↓(parameter-step)와 같은 비율. */
export const pixelsForSpan = (e: { shiftKey: boolean; altKey: boolean }) => e.shiftKey ? 2000 : e.altKey ? 20 : 200

/** 범위의 1/2000 눈금에 맞춘 소수 자리(0~1이면 4자리) — 숫자 칸이 0.60000000001처럼 보이지 않게. */
export function quantize(v: number, min: number, max: number): number {
  const span = max - min
  if (!(span > 0) || !Number.isFinite(span)) return Math.min(max, Math.max(min, v))
  const decimals = Math.min(10, Math.max(0, Math.ceil(-Math.log10(span / 2000))))
  const r = Number(v.toFixed(decimals))
  return Math.min(max, Math.max(min, r))
}

type Drag = { pointerId: number; x: number; y: number; ox: number; oy: number; value: number; started: boolean; threshold: number; el: Element; onClick?: () => void }

export function useValueDrag(t: DragTarget) {
  const drag = useRef<Drag | null>(null)
  const [active, setActive] = useState(false)
  const mine = () => t.store.getSnapshot().gesture?.key === t.gestureKey
  const start = () => {
    const r = t.store.beginGesture(t.gestureKey, `${t.label} 변경`)
    if (!r.ok) { t.onError(r.error.message); return false }
    return true
  }
  const stop = (commit: boolean) => {
    const d = drag.current
    drag.current = null; setActive(false)
    if (!d) return
    try { if (d.el.hasPointerCapture?.(d.pointerId)) d.el.releasePointerCapture(d.pointerId) } catch { /* 떨어진 요소 */ }
    if (!d.started) { if (commit) d.onClick?.(); return }
    if (!mine()) return // Esc 등으로 이미 취소됨
    if (commit) { const r = t.store.commitGesture(); if (!r.ok) t.onError(r.error.message) }
    else t.store.cancelGesture()
  }
  const onPointerDown = (e: ReactPointerEvent<Element>, opts: { threshold?: number; onClick?: () => void } = {}) => {
    if (e.button !== 0 || e.isPrimary === false || drag.current) return
    if (!(t.max > t.min)) return
    e.preventDefault()
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* jsdom */ }
    const threshold = opts.threshold ?? 0
    drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, value: t.value, started: false, threshold, el: e.currentTarget, onClick: opts.onClick }
    if (threshold === 0) { if (!start()) { drag.current = null; return } drag.current.started = true; setActive(true) }
  }
  const onPointerMove = (e: ReactPointerEvent<Element>) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    if (!d.started) {
      if (Math.hypot(e.clientX - d.ox, e.clientY - d.oy) < d.threshold) return
      if (!start()) { drag.current = null; return }
      d.started = true; setActive(true); d.x = e.clientX; d.y = e.clientY
      return
    }
    if (!mine()) { drag.current = null; setActive(false); return } // Esc로 취소된 뒤의 움직임은 버림
    const moved = (e.clientX - d.x) - (e.clientY - d.y) // 오른쪽·위 = 커짐
    d.x = e.clientX; d.y = e.clientY
    if (!moved) return
    const next = quantize(d.value + moved * (t.max - t.min) / pixelsForSpan(e), t.min, t.max)
    // 범위 밖으로 끌어도 쌓이지 않게(돌아올 때 바로 반응): 기억하는 값도 잘린 값
    d.value = Math.min(t.max, Math.max(t.min, d.value + moved * (t.max - t.min) / pixelsForSpan(e)))
    const r = t.store.updateGesture(t.tx(next)); if (!r.ok) t.onError(r.error.message)
  }
  return {
    active,
    handlers: {
      onPointerMove,
      onPointerUp: (e: ReactPointerEvent<Element>) => { if (drag.current?.pointerId === e.pointerId) stop(true) },
      onPointerCancel: (e: ReactPointerEvent<Element>) => { if (drag.current?.pointerId === e.pointerId) stop(false) },
      onLostPointerCapture: (e: ReactPointerEvent<Element>) => { if (drag.current?.pointerId === e.pointerId) stop(true) },
    },
    onPointerDown,
  }
}

const ARC = 270, R = 15, C = 2 * Math.PI * R
/** A안 링 노브: 270° 호(매체 색) + 가운데 점. 값은 옆 숫자 칸이 정확히 보여 줌. */
export function RingKnob({ ratio, active }: { ratio: number; active: boolean }) {
  const len = (C * ARC) / 360, on = Math.max(0, Math.min(1, ratio)) * len
  const angle = -135 + ratio * ARC
  return <svg className="knob-ring" data-active={active || undefined} viewBox="0 0 40 40" aria-hidden="true">
    <circle className="knob-track" cx="20" cy="20" r={R} strokeDasharray={`${len} ${C}`} transform="rotate(135 20 20)" />
    <circle className="knob-value" cx="20" cy="20" r={R} strokeDasharray={`${on} ${C}`} transform="rotate(135 20 20)" />
    <circle className="knob-cap" cx="20" cy="20" r="10.5" />
    <line className="knob-pointer" x1="20" y1="20" x2="20" y2="12.5" transform={`rotate(${angle} 20 20)`} />
  </svg>
}
/** B안 가로 막대: 채움 + 얇은 눈금선. */
export function BarKnob({ ratio, active }: { ratio: number; active: boolean }) {
  const pct = `${Math.max(0, Math.min(1, ratio)) * 100}%`
  return <span className="bar-track" data-active={active || undefined} aria-hidden="true"><span className="bar-fill" style={{ width: pct }} /><span className="bar-mark" style={{ left: pct }} /></span>
}
