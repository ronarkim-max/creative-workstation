/** 스텝 시퀀서 보기 계산(MUSIC-SEQ-DESIGN) — 셀 이름·조건 글자·트랙별 재생 스텝·재생 표시 칠하기. 화면 부품은 music-seq.tsx */
import { DIV_TICKS, type MusicTrack, type Step, type StepCond, type StepState } from '../model/music.ts'

const STATE_LABEL: Record<StepState, string> = { off: '끔', on: '켬', accent: '강세' }

/** 조건 짧은 글자(셀 오른쪽 위) */
export const condGlyph = (c?: StepCond): string => (!c ? '' : c.kind === 'first' ? '1st' : c.kind === 'fill' ? 'F' : c.kind === 'notfill' ? '!F' : `${c.at}:${c.of}`)

/** 셀 접근성 이름 — 앞부분은 예전 그대로(시험·화면 읽기가 기대), 뒤에 속성·선택·재생 */
export function cellLabel(t: MusicTrack, s: Step, i: number, selected: boolean): string {
  const extra = [s.pitches && s.pitches.length > 1 ? `화음 ${s.pitches.length}` : '', s.ratchet ? `연타 ${s.ratchet.n}` : '', s.prob !== undefined && s.prob < 1 ? `확률 ${Math.round(s.prob * 100)}%` : '', s.offset ? `시점 ${s.offset > 0 ? '+' : ''}${Math.round(s.offset * 100)}%` : '', s.cond ? `조건 ${condGlyph(s.cond)}` : '', s.locks?.length ? `락 ${s.locks.length}${s.lockOnly ? '(락만)' : ''}` : '', s.tie ? '이음' : '', selected ? '선택됨' : ''].filter(Boolean)
  return `${t.name} ${i + 1}번 스텝: ${STATE_LABEL[s.state]}${extra.length ? ` · ${extra.join(' · ')}` : ''}`
}

/** 이 트랙에서 tick이 가리키는 스텝(트랙 오프셋 포함, 길이로 돌기)과 회차(1부터). 재생 중이 아니면 -1 */
export function stepAt(t: MusicTrack, tick: number): { step: number; cycle: number } {
  const dur = DIV_TICKS[t.div], rel = tick - t.offset * dur
  if (rel < 0) return { step: -1, cycle: 0 }
  const k = Math.floor(rel / dur)
  return { step: k % t.length, cycle: Math.floor(k / t.length) + 1 }
}

/**
 * 재생 표시(다시 그리지 않고 속성만 — 화면이 느려도 소리는 오디오 시계). 트랙마다 들리는 스텝에 data-now·aria-current="step",
 * 머리에 "▶ n/길이 · m회". tick은 transport.heardTick()(출력·리미터 지연을 뺀 들리는 위치), 재생 중 아니면 null.
 */
export function paintPlayheads(grid: HTMLElement, tracks: MusicTrack[], tick: number | null, local?: (t: MusicTrack, tick: number) => number | null): void {
  for (const row of grid.querySelectorAll<HTMLElement>('[data-track]')) {
    const t = tracks.find((x) => x.id === row.dataset.track)
    const lt = tick !== null && t ? (local ? local(t, tick) : tick) : null // ARRANGE-01: 편곡한 트랙은 클립 안 위치(이 줄이 보이는 내용이 지금 안 울리면 null)
    const p = lt !== null && t ? stepAt(t, lt) : { step: -1, cycle: 0 }
    const key = `${p.step}:${p.cycle}`
    if (row.dataset.at === key) continue
    row.dataset.at = key
    row.querySelectorAll<HTMLElement>('[data-step]').forEach((c) => {
      if (Number(c.dataset.step) === p.step) { c.dataset.now = '1'; c.setAttribute('aria-current', 'step') } else { delete c.dataset.now; c.removeAttribute('aria-current') }
    })
    const r = row.querySelector<HTMLElement>('[data-now-readout]')
    if (r && t) r.textContent = p.step < 0 ? '—' : `▶ ${p.step + 1}/${t.length} · ${p.cycle}회`
  }
}
