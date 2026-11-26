import { PD_DEFAULT_VOICES } from '../model/music-pd.ts'

/** pd-kernel.ts PdHealth와 같은 꼴(처리기 보고 pdHealth → 메인 · 이 파일은 DOM 없는 시험에서도 읽힘) */
export interface PdHealthReport { late: number; overflow: number; note: string; building: boolean; stale: boolean; dspMs: number; dspN: number; maxVoice: number }

/** W1 2차 검토: 처리기 보고의 Pd 건강을 한 줄로(다시 짓는 중 · DSP 다시 짜기 ms · 저장 글 ≠ 도는 그래프 · 늦은 음 · 넘침 · 기본 패치 보이스 넘음 · 이유) */
export function pdHealthText(h: PdHealthReport, isDefault: boolean) {
  const out: string[] = []
  if (h.building) out.push('다시 짓는 중(소리 줄임)')
  else if (h.dspN) out.push(`DSP 다시 짜기 ${h.dspMs > 0 ? `${h.dspMs} ms` : '1 ms 미만'}(마지막 · 처리기 한 번에 — 쪼갤 수 없음)`) // 0 = 처리기 범위에 performance가 없어 ms 단위 시계로 잰 1 ms 미만
  if (h.stale) out.push('저장 글과 도는 그래프가 달라요')
  if (h.late) out.push(`미리 못 보내 블록 처음으로 늦게 보낸 음 ${h.late}개`)
  if (h.overflow) out.push(`시계 넘침 ${h.overflow}`)
  if (isDefault && h.maxVoice > PD_DEFAULT_VOICES) out.push(`기본 패치는 보이스 ${PD_DEFAULT_VOICES}까지 소리 — ${PD_DEFAULT_VOICES + 1}번째 동시 음부터 안 들림(route·보이스를 늘려 고침)`)
  if (h.note) out.push(h.note)
  return out.join(' · ')
}
