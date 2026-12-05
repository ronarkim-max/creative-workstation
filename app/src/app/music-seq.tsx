/**
 * 스텝 시퀀서 한 트랙 줄(MUSIC-SEQ-DESIGN, 사용자 11-16 "Chassis·Bitwig를 참고해 … 트랙·스텝·재생 위치·선택 상태가 한눈에").
 *
 * 정보 위계(참고: Bitwig 클립/스텝 화면의 왼쪽 트랙 머리 + 오른쪽 격자, Bitwig Operators의 스텝 위 기호(확률·조건·반복),
 * Elektron 스텝 LED의 "락 있음" 표시, PR #103 Chassis 랙의 어두운 패널·색 띠 — 모양만 빌림, 값·파일 없음):
 *  · 트랙 머리(고정 폭): 색 띠 · 이름 · 음원 요약 · M/S · **지금 재생 스텝·회차**(트랙마다 — 폴리미터면 다름) · 그 아래 길이/분할/정리 단추.
 *  · 격자: 마디 시작 = 굵은 줄, 박 시작 = 가는 줄, 박 묶음마다 바탕 명암 번갈아(박·마디가 셀 수를 세지 않아도 보임).
 *  · 셀 한 칸 안에서 겹치지 않는 자리: 위 가장자리 = 확률 막대 · 왼쪽 위 = 락(◆ 음과 함께 / ◇ 락만) · 오른쪽 위 = 조건 글자 ·
 *    가운데 = 연타 눈금·화음 수 · 아래 = 세기 막대(켜진 셀) · 아래 삼각 = 미세 타이밍 방향과 크기 · 오른쪽 가장자리 = 이음.
 *  · 재생 위치: 셀 전체 테두리 + 위쪽 밝은 띠 + aria-current="step" — 선택(노란 두꺼운 테두리 + "선택됨")과 모양이 다름.
 *  · 선택 상태: 고른 셀이 있는 트랙은 머리에 "편집 n칸", 체인 패널이 보는 트랙은 "체인" 표시 — 둘이 다를 수 있음.
 * 상태는 색만이 아니라 글자·모양으로도(접근성). 셀 이름은 예전과 같은 앞부분("<트랙> <n>번 스텝: <상태>")을 지키고 뒤에만 덧붙임.
 */
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { DIV_TICKS, MUSIC_PPQ, ticksPerBar, type MusicTrack } from '../model/music.ts'
import { cellLabel, condGlyph } from './music-seq-view.ts'

/** 셀 폭은 시간에 비례(16분 = 34px) — 트랙마다 분할·길이가 달라도 같은 시각이 같은 가로 위치(Bitwig처럼 시간 축 공유). 너무 좁거나 넓지 않게 자름 */
const cellPx = (dur: number) => Math.max(18, Math.min(136, Math.round((dur / 960) * 34)))

export interface SeqRowProps {
  track: MusicTrack
  /** FX-10: 작품 박자(마디 눈금) — 없으면 4/4 */
  beatsPerBar?: number
  index: number
  selIdx: number[] | null
  chainHere: boolean
  head: ReactNode
  focusable: (i: number) => boolean
  onDown: (e: ReactPointerEvent, i: number) => void
  onEnter: (i: number) => void
  onKey: (e: ReactKeyboardEvent, i: number) => void
}

export function SeqRow({ track: t, beatsPerBar, selIdx, chainHere, head, focusable, onDown, onEnter, onKey }: SeqRowProps) {
  const TPB = ticksPerBar(beatsPerBar)
  const dur = DIV_TICKS[t.div]
  const nSel = selIdx?.length ?? 0
  return (
    <div className="music-row seq-row" data-track={t.id} data-color={t.color} data-focus={chainHere || undefined} data-seltrack={nSel ? '1' : undefined} data-muted={t.mute || undefined}>
      <div className="seq-headcol">
        {head}
        <div className="seq-now" aria-label={`${t.name} 재생 위치`}>
          <span className="seq-now-step" data-now-readout>—</span>
          {nSel > 0 && <span className="seq-chip seq-chip-sel">편집 {nSel}칸</span>}
          {chainHere && <span className="seq-chip seq-chip-chain">체인</span>}
        </div>
      </div>
      <div className="music-steps seq-lane" role="group" aria-label={`${t.name} 스텝`} style={{ gridTemplateColumns: `repeat(${t.length}, ${cellPx(dur)}px)` }}>
        {t.steps.slice(0, t.length).map((s, i) => {
          const selected = !!selIdx?.includes(i)
          const at = i * dur
          const bar = at % TPB === 0, beat = !bar && at % MUSIC_PPQ === 0
          const beatNo = Math.floor(at / MUSIC_PPQ)
          const on = s.state !== 'off'
          const vel = Math.max(1, Math.min(127, s.velocity ?? t.velocity)) / 127
          return <button key={s.id} data-step={i} data-state={s.state} data-bar={bar || undefined} data-beat={beat || undefined} data-shade={beatNo % 2 || undefined}
            aria-pressed={on} data-sel={selected || undefined} aria-label={cellLabel(t, s, i, selected)} className="music-cell seq-cell" tabIndex={focusable(i) ? 0 : -1}
            onPointerDown={(e) => onDown(e, i)} onPointerEnter={() => onEnter(i)} onKeyDown={(e) => onKey(e, i)}>
            {bar && <span className="seq-ruler" aria-hidden="true">{Math.floor(at / TPB) + 1}</span>}
            {s.prob !== undefined && s.prob < 1 && <span className="seq-g seq-prob" aria-hidden="true" style={{ width: `${Math.round(s.prob * 100)}%` }} />}
            {s.locks?.length ? <span className="seq-g seq-lock" aria-hidden="true">{s.lockOnly && !on ? '◇' : '◆'}</span> : null}
            {s.cond && <span className="seq-g seq-cond" aria-hidden="true">{condGlyph(s.cond)}</span>}
            {s.ratchet ? <span className="seq-g seq-rat" aria-hidden="true">{s.ratchet.at.map((x, k) => <i key={k} style={{ left: `${x * 100}%` }} />)}</span>
              : s.pitches && s.pitches.length > 1 ? <span className="seq-g seq-chord" aria-hidden="true">{s.pitches.length}♪</span> : null}
            {on && <span className="seq-g seq-vel" aria-hidden="true" style={{ height: `${Math.round(vel * 55)}%` }} />}
            {s.offset ? <span className="seq-g seq-off" aria-hidden="true" data-dir={s.offset > 0 ? '+' : '-'} style={{ left: `${50 + s.offset * 100}%` }} /> : null}
            {s.tie && <span className="seq-g seq-tie" aria-hidden="true" />}
          </button>
        })}
      </div>
    </div>
  )
}
