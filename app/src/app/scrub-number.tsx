/**
 * PD-11 숫자 칸 공통 동작(DESIGN_SYSTEM_V2_PD11.md §4): 위아래·좌우로 끌면 값이 바뀌고, Shift = 미세 · Alt = 크게,
 * 더블클릭 = 글자로 입력, Esc = 취소, 한 번 끌기 = 실행 취소 한 칸(작품 기록의 gesture).
 * 출처 차용: Ableton·Houdini Value Ladder의 끌어서 바꾸는 숫자 칸, React Aria `useMove`의 포인터 이동 처리 방식(코드는 우리 것).
 * 값을 바꾸는 방법(begin/update/commit/cancel)은 부르는 쪽이 정한다 — 여기서는 작품 기록을 직접 만지지 않는다.
 */
import { useRef, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'

export interface ScrubHandlers {
  /** 끌기가 실제로 시작될 때 한 번(작은 흔들림은 무시) */
  begin: () => void
  /** 끄는 동안 새 값 */
  update: (value: number) => void
  /** 손을 뗐을 때 확정(한 번 끌기 = 실행 취소 한 칸) */
  commit: () => void
  /** Esc·포인터 취소 */
  cancel: () => void
}

interface ScrubOptions extends ScrubHandlers {
  value: number
  min: number
  max: number
  /** 전체 범위를 지나가는 데 드는 화면 거리(px). 작을수록 민감 */
  pxPerRange?: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** 범위가 클수록 소수 자리를 줄여 의미 없는 긴 꼬리가 안 붙게 */
const tidy = (v: number, range: number) => Number(v.toFixed(range >= 100 ? 2 : 4))

const THRESHOLD_PX = 3

/** 끌기 동작. 돌려주는 핸들러를 끌 자리(라벨·노브)에 펼쳐 쓴다. `dragged()`가 참이면 방금 끌었으니 클릭을 무시하면 된다. */
export function useScrub(o: ScrubOptions) {
  const live = useRef(o)
  live.current = o
  const s = useRef<{ id: number; x: number; y: number; startX: number; startY: number; acc: number; begun: boolean } | null>(null)
  const justDragged = useRef(false)

  // finish·onKey는 다시 그려도 같은 함수여야 한다(끌기 도중 값이 바뀌어 다시 그려지므로, 아니면 Esc 감시가 새어 남음)
  const stable = useRef<{ finish: (commit: boolean) => void; onKey: (e: KeyboardEvent) => void } | null>(null)
  if (!stable.current) {
    const finish = (commit: boolean) => {
      const cur = s.current
      window.removeEventListener('keydown', onKey, true)
      s.current = null
      if (!cur?.begun) return
      justDragged.current = true
      window.setTimeout(() => { justDragged.current = false }, 0)
      if (commit) live.current.commit(); else live.current.cancel()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(false) }
    stable.current = { finish, onKey }
  }
  const { finish, onKey } = stable.current

  const onPointerDown = (e: ReactPointerEvent<Element>) => {
    if (e.button !== 0 || !Number.isFinite(live.current.value)) return
    s.current = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, acc: live.current.value, begun: false }
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    window.addEventListener('keydown', onKey, true)
  }
  const onPointerMove = (e: ReactPointerEvent<Element>) => {
    const cur = s.current
    if (!cur || cur.id !== e.pointerId) return
    if (!cur.begun) {
      if (Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY) < THRESHOLD_PX) return
      cur.begun = true
      live.current.begin()
    }
    const { min, max, pxPerRange = 180 } = live.current
    const range = Number.isFinite(max - min) && max > min ? max - min : Math.max(1, Math.abs(cur.acc))
    const mult = e.shiftKey ? 0.1 : e.altKey ? 4 : 1
    const delta = ((e.clientX - cur.x) + (cur.y - e.clientY)) * (range / pxPerRange) * mult
    cur.x = e.clientX; cur.y = e.clientY
    cur.acc = Number.isFinite(min) && Number.isFinite(max) && max > min ? clamp(cur.acc + delta, min, max) : cur.acc + delta
    live.current.update(tidy(cur.acc, range))
  }
  const onPointerUp = (e: ReactPointerEvent<Element>) => {
    if (s.current?.id !== e.pointerId) return
    ;(e.currentTarget as Element).releasePointerCapture?.(e.pointerId)
    finish(true)
  }
  const onPointerCancel = (e: ReactPointerEvent<Element>) => { if (s.current?.id === e.pointerId) finish(false) }
  const onClickCapture = (e: ReactMouseEvent<Element>) => { if (justDragged.current) { e.preventDefault(); e.stopPropagation() } }
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClickCapture }
}

/** 링 노브(안 A): 270° 호에 색으로 값을 보여 주고, 끌어서 바꾼다. 숫자는 아래 숫자 칸이 맡는다. */
export function RingKnob({ value, min, max, scrub, title }: { value: number; min: number; max: number; scrub: ScrubHandlers; title?: string }) {
  const handlers = useScrub({ value, min, max, pxPerRange: 160, ...scrub })
  const f = max > min ? clamp((value - min) / (max - min), 0, 1) : 0
  const R = 16, C = 22, START = 135, SWEEP = 270
  const pt = (deg: number) => { const r = (deg * Math.PI) / 180; return [C + R * Math.cos(r), C + R * Math.sin(r)] as const }
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from), [x2, y2] = pt(to)
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
  }
  const end = START + SWEEP * f
  const [dx, dy] = pt(end)
  const style = { touchAction: 'none' } satisfies CSSProperties
  return <svg className="ring-knob" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" style={style} {...handlers}>
    <title>{title ?? '위아래·좌우로 끌어 바꾸기 · Shift 미세 · Alt 크게 · Esc 취소'}</title>
    <path className="ring-track" d={arc(START, START + SWEEP)} />
    {f > 0.002 && <path className="ring-value" d={arc(START, end)} />}
    <circle className="ring-dot" cx={dx} cy={dy} r="2.6" />
  </svg>
}
