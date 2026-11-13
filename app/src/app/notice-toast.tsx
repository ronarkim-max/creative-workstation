/** 알림 하나(예전 Toast 그대로의 글·역할·닫히는 시간) + 아래 설명 줄 안의 알림 자리(NOTICE-INLINE). loop-ui.tsx에서 옮김(파일 크기 상한) */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export function Toast({ text, action, onAction, onDone, onShown, leaving = false }: { text: string; action?: string; onAction?: () => void; onDone: () => void; onShown?: (at: number) => void; leaving?: boolean }) {
  // TOAST-STUCK(real-app 2026-11-07): onDone은 부모가 그릴 때마다 새 함수라, 그것을 기다림 조건에 넣으면 TD 그림·구조가 올 때마다
  // 시계가 처음부터 다시 돌아 알림이 영영 안 닫혔다. 최신 onDone은 ref로 보고, 시계는 글·단추가 바뀔 때만 다시 건다.
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })
  useEffect(() => { const t = setTimeout(() => done.current(), action ? 6000 : 2600); return () => clearTimeout(t) }, [text, action])
  // NOTICE-PAINT-01: 이 알림이 화면 구조에 들어온 뒤 **처음 그려지는 장**의 시각을 한 번 알린다(그 장이 실제로 나간 것은 다음 장이 올 때 안다 — 그때 알림).
  // 화면이 멈칫하는 동안에는 장이 안 오므로 알리지 않는다 → 줄의 "적어도 1초"가 그려진 뒤부터 센다.
  const shown = useRef(onShown)
  useEffect(() => { shown.current = onShown })
  useEffect(() => { let b = 0; const a = requestAnimationFrame(() => { const at = performance.now(); b = requestAnimationFrame(() => shown.current?.(at)) }); return () => { cancelAnimationFrame(a); cancelAnimationFrame(b) } }, [])
  // NOTICE-ONE-STATUS(2026-11-11): 새 알림에 자리를 내주고 사라지는 중(약 0.2초)인 알림은 더 이상 "지금 알림"이 아니다 — role=status는 늘 하나(예전 그대로).
  // NOTICE-INLINE(사용자 결정 2026-11-13 "기존 코드 수정으로"): 알림은 화면 위에 떠서 조작 칸을 덮지 않고, 아래 설명 줄 안의 자기 자리에 들어간다(좁은 창에서 조각 작업대의 고르기 칸을 가리던 것).
  // 설명 줄이 없거나 숨겨져 있을 때(시작 화면 · 결과만 보는 중)는 예전처럼 아래 가운데에 뜬다 — 그때는 가릴 조작이 없다.
  const slot = useNoticeSlot()
  const node = <div className={`loop-toast${slot ? ' in-line' : ''}`} role={leaving ? undefined : 'status'} aria-hidden={leaving || undefined} title={slot ? text : undefined}>{text}{action && <button tabIndex={leaving ? -1 : undefined} onClick={() => { onAction?.(); onDone() }}>{action}</button>}</div>
  return slot ? createPortal(node, slot) : node
}
/** 아래 설명 줄의 알림 자리 — 그 줄이 보일 때만(결과 화면에서 도구가 숨으면 null) */
function useNoticeSlot(): HTMLElement | null {
  const find = () => { const s = document.querySelector<HTMLElement>('[data-notice-slot]'), w = s?.closest('.workstation'); return s && w && w.getAttribute('data-chrome') !== 'off' ? s : null }
  const [slot, setSlot] = useState<HTMLElement | null>(find)
  useEffect(() => {
    const w = document.querySelector('.workstation'); if (!w) return
    const o = new MutationObserver(() => setSlot(find())); o.observe(w, { attributes: true, attributeFilter: ['data-chrome', 'data-started', 'data-view'] })
    return () => o.disconnect()
  }, [])
  return slot
}
