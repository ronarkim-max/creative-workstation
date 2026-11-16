/**
 * PICK-AMBIG-01: 결과 화면에서 겹친 후보가 애매할 때만 누른 자리 옆에 뜨는 작은 고르기 목록.
 * 누름은 평소처럼 규칙의 1번을 이미 골랐다 — 목록은 "다른 것을 원했으면 바꾸기"만 한다.
 * Esc·바깥 누름 = 닫기(규칙의 1번 그대로 — 평소 한 번 클릭과 같은 결과). ↑↓로 옮기고 Enter로 고름.
 */
import { useEffect, useRef, useState } from 'react'
import './pick-ambig.css'
import type { ObjectSelection } from '../loop/object.ts'
import { ambiguousList, type PickCandidate } from '../loop/pick-ambig.ts'

interface Offer { x: number; y: number; list: PickCandidate[]; additive: boolean }

/** 결과 화면이 쓰는 고리: offer(후보, 자리, Shift) — 애매하지 않으면 아무 일도 안 함 */
export function usePickAmbig(onPick: ((sel: ObjectSelection, additive: boolean) => void) | undefined) {
  const [offer, setOffer] = useState<Offer | null>(null)
  const offerAt = (cands: readonly PickCandidate[], x: number, y: number, additive: boolean) => {
    const list = ambiguousList(cands)
    setOffer(list.length >= 2 ? { x, y, list, additive } : null)
  }
  const view = offer && onPick ? <PickAmbigList offer={offer} onClose={() => setOffer(null)} onChoose={(c) => {
    const first = offer.list[0]!
    if (c.key !== first.key) {
      // Shift(더하기)였으면 누름이 넣은 1번을 빼고 고른 것을 넣음 · 아니면 고른 것으로 바꿈
      if (offer.additive) { onPick(first.sel, true); onPick(c.sel, true) } else onPick(c.sel, false)
    }
    setOffer(null)
  }} /> : null
  return { offerAt, view, close: () => setOffer(null) }
}

function PickAmbigList({ offer, onChoose, onClose }: { offer: Offer; onChoose: (c: PickCandidate) => void; onClose: () => void }) {
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.querySelector<HTMLButtonElement>('button[aria-selected="true"]')?.focus() }, [at])
  useEffect(() => {
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose() }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [onClose])
  // 키는 목록이 떠 있는 동안 문서 단계에서 먼저 받음(초점이 결과 화면에 남아 있어도 · 결과 화면의 Esc '고른 것 풀기'가 같이 돌지 않게 막음)
  const st = useRef({ at, list: offer.list, onChoose, onClose })
  useEffect(() => { st.current = { at, list: offer.list, onChoose, onClose } })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const { at: a, list, onChoose: ch, onClose: cl } = st.current, n = list.length
      if (e.key === 'ArrowDown') setAt((a + 1) % n)
      else if (e.key === 'ArrowUp') setAt((a - 1 + n) % n)
      else if (e.key === 'Escape') cl()
      else if (e.key === 'Enter') ch(list[a]!)
      else return
      e.preventDefault(); e.stopPropagation()
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [])
  return <div ref={box} className="pick-ambig" role="listbox" aria-label="겹친 것 고르기" style={{ left: offer.x + 12, top: offer.y + 12 }}>
    <div className="pick-ambig-head" aria-hidden="true">겹쳐 있어요 — 고른 것: 1번</div>
    {offer.list.map((c, i) => <button key={c.key} role="option" aria-selected={i === at} tabIndex={i === at ? 0 : -1}
      onClick={() => onChoose(c)} onMouseEnter={() => setAt(i)}>
      <b>{i + 1}. {c.label}</b> <span className="muted">· {c.nodeLabel}</span>
    </button>)}
  </div>
}
