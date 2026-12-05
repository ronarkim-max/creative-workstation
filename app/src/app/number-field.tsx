// CW-903(11-14): 패널마다 숫자 칸의 뜻을 Inspector와 같게 — 치는 동안은 초안, Enter·칸 떠나기 = 반영, Esc = 취소, 범위 밖·숫자 아님 = 반영 안 하고 이유(원래 값 그대로),
// 화살표 = 한 칸(Shift = 열 칸). 전에는 값이 바뀌는 순간 범위를 보고 버려서, 키보드로 "140"을 치면 첫 글자 "1"에서 되돌아가 칠 수 없었음(템포 칸).
// CW-903(11-22, 디자인 5차 승인 뒤 남은 차이): Mapping 범위 칸·TD 값 칸도 같은 칸으로 — 정해진 한계가 없는 값은 min·max를 비워 두고(숫자 아님만 막음),
// 그 프로그램이 선언한 **조절 범위**(TD 슬라이더 범위처럼 막지는 않는 범위)는 soft로: 범위 밖도 그대로 보내고 그렇다고 알림(막으면 그 프로그램에서 되는 값을 못 씀).
import { useState, type CSSProperties } from 'react'

export function NumberField({ label, value, min = -Infinity, max = Infinity, step = 1, integer, disabled, onCommit, style, soft, softWhat = '조절 범위', snap = true }: {
  label: string; value: number; min?: number; max?: number; step?: number; integer?: boolean; disabled?: boolean
  /** 맞는 값일 때만 부름(같은 값이면 부르지 않음) */ onCommit: (v: number) => void; style?: CSSProperties
  /** 막지 않는 범위(예: TD가 선언한 슬라이더 범위) — 밖이면 반영하되 알림 */ soft?: readonly [number, number]; softWhat?: string
  /** 화살표로 움직일 때 step 눈금에 맞춤(기본) — 끄면 지금 값에서 step만큼(0.37 → 0.47) */ snap?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null), [why, setWhy] = useState<string | null>(null), [hint, setHint] = useState<string | null>(null)
  const lo = Number.isFinite(min), hi = Number.isFinite(max)
  const span = lo && hi ? `${min}~${max} 사이여야 해요` : lo ? `${min} 이상이어야 해요` : `${max} 이하여야 해요`
  const check = (v: number): string | null => !Number.isFinite(v) ? '숫자가 아니에요' : v < min || v > max ? span : integer && !Number.isInteger(v) ? '정수여야 해요' : null
  const done = (v: number) => {
    setWhy(null)
    setHint(soft && (v < soft[0] || v > soft[1]) ? `${label}: ${softWhat} ${soft[0]}~${soft[1]} 밖이에요 — 막지 않고 ${v}(으)로 보냈어요` : null)
    if (v !== value) onCommit(v)
  }
  const commit = (text: string) => {
    setDraft(null)
    if (text.trim() === '') { setWhy(null); return }
    const v = Number(text), bad = check(v)
    if (bad) { setWhy(`${label}: ${bad} — 그대로 ${value}`); setHint(null); return }
    done(v)
  }
  const nudge = (dir: 1 | -1, big: boolean) => {
    const raw = (draft !== null && Number.isFinite(Number(draft)) ? Number(draft) : value) + dir * step * (big ? 10 : 1)
    const v = Number(Math.min(max, Math.max(min, integer ? Math.round(raw) : snap ? Math.round(raw / step) * step : raw)).toPrecision(12)) // 0.1+0.2 같은 꼬리 지움
    setDraft(null); done(v)
  }
  return <>
    <input type="text" inputMode="decimal" role="spinbutton" aria-label={label} aria-valuemin={lo ? min : undefined} aria-valuemax={hi ? max : undefined} aria-valuenow={value} aria-invalid={why ? true : undefined}
      disabled={disabled} style={style} title={soft ? `${softWhat} ${soft[0]}~${soft[1]} (막지 않음)` : undefined} value={draft ?? String(value)}
      onChange={(e) => { setDraft(e.target.value); setWhy(null); setHint(null) }}
      onBlur={() => { if (draft !== null) commit(draft) }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') { e.preventDefault(); if (draft !== null) commit(draft) }
        else if (e.key === 'Escape') { if (draft !== null || why) { e.preventDefault(); e.stopPropagation(); setDraft(null); setWhy(null) } }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey) }
      }} />
    {why && <small className="conflict" role="status" data-testid="number-field-why">{why}</small>}
    {!why && hint && <small role="status" data-testid="number-field-hint">{hint}</small>}
  </>
}
