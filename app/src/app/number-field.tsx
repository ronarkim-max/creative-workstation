// CW-903(11-14): 패널마다 숫자 칸의 뜻을 Inspector와 같게 — 치는 동안은 초안, Enter·칸 떠나기 = 반영, Esc = 취소, 범위 밖·숫자 아님 = 반영 안 하고 이유(원래 값 그대로),
// 화살표 = 한 칸(Shift = 열 칸). 전에는 값이 바뀌는 순간 범위를 보고 버려서, 키보드로 "140"을 치면 첫 글자 "1"에서 되돌아가 칠 수 없었음(템포 칸).
import { useState, type CSSProperties } from 'react'

export function NumberField({ label, value, min, max, step = 1, integer, disabled, onCommit, style }: {
  label: string; value: number; min: number; max: number; step?: number; integer?: boolean; disabled?: boolean
  /** 맞는 값일 때만 부름(같은 값이면 부르지 않음) */ onCommit: (v: number) => void; style?: CSSProperties
}) {
  const [draft, setDraft] = useState<string | null>(null), [why, setWhy] = useState<string | null>(null)
  const check = (v: number): string | null => !Number.isFinite(v) ? '숫자가 아니에요' : v < min || v > max ? `${min}~${max} 사이여야 해요` : integer && !Number.isInteger(v) ? '정수여야 해요' : null
  const commit = (text: string) => {
    setDraft(null)
    if (text.trim() === '') { setWhy(null); return }
    const v = Number(text), bad = check(v)
    if (bad) { setWhy(`${label}: ${bad} — 그대로 ${value}`); return }
    setWhy(null); if (v !== value) onCommit(v)
  }
  const nudge = (dir: 1 | -1, big: boolean) => {
    const raw = (draft !== null && Number.isFinite(Number(draft)) ? Number(draft) : value) + dir * step * (big ? 10 : 1)
    const v = Math.min(max, Math.max(min, integer ? Math.round(raw) : Math.round(raw / step) * step))
    setDraft(null); setWhy(null); if (v !== value) onCommit(v)
  }
  return <>
    <input type="text" inputMode="decimal" role="spinbutton" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-invalid={why ? true : undefined}
      disabled={disabled} style={style} value={draft ?? String(value)}
      onChange={(e) => { setDraft(e.target.value); setWhy(null) }}
      onBlur={() => { if (draft !== null) commit(draft) }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') { e.preventDefault(); if (draft !== null) commit(draft) }
        else if (e.key === 'Escape') { if (draft !== null || why) { e.preventDefault(); e.stopPropagation(); setDraft(null); setWhy(null) } }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey) }
      }} />
    {why && <small className="conflict" role="status" data-testid="number-field-why">{why}</small>}
  </>
}
