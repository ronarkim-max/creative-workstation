import type { PdGraph } from '../model/music-pd.ts'

/** pd-kernel.ts PdHealth와 같은 꼴(처리기 보고 pdHealth → 메인 · 이 파일은 DOM 없는 시험에서도 읽힘) */
export interface PdHealthReport { late: number; overflow: number; note: string; building: boolean; stale: boolean; dspMs: number; dspRes: number; dspN: number; dspWhat: number; held: number }

/**
 * 이 패치가 받는 보이스 번호(커널은 [r cw_note]에 "번호 음높이 세기"를 1..32로 보냄): [r cw_note]의 출구가 모두 수만 든 [route …]로 가면 그 수들, 아니면 null(다 받음 · 모름).
 * 기본 패치(지금 8 · 예전 4)·좌표만 고친 기본 패치·사람이 만든 같은 꼴 모두 같은 규칙(글이 기본 패치와 같은지로 가리지 않음 — 3차 검토).
 */
export function routedVoices(g: PdGraph | null): number[] | null {
  if (!g) return null
  const rs = g.objects.filter((o) => o.kind === 'obj' && /^(r|receive)\s+cw_note\s*$/.test(o.text)).map((o) => o.i)
  if (!rs.length) return null
  const to = g.connections.filter((c) => rs.includes(c[0])).map((c) => g.objects.find((o) => o.i === c[2]))
  if (!to.length) return null
  const out = new Set<number>()
  for (const o of to) {
    const w = o?.text.trim().split(/\s+/) ?? []
    if (!o || o.kind !== 'obj' || w[0] !== 'route' || w.length < 2 || !w.slice(1).every((x) => /^\d+$/.test(x))) return null
    for (const x of w.slice(1)) out.add(Number(x))
  }
  return [...out].sort((a, b) => a - b)
}
const span = (v: number[]) => (v.length > 1 && v.every((x, i) => x === v[0]! + i) ? `${v[0]}~${v.at(-1)}` : v.join('·'))
const WHAT = ['처음 켤 때', '바꿔 끼울 때', '이어 짓기(DSP 켠 채 문장 넣기 전체)']

/** 처리기 보고의 Pd 건강을 한 줄로(다시 짓는 중 · DSP 켜기 ms · 저장 글 ≠ 도는 그래프 · 늦은 음 · 넘침 · 받지 않는 보이스에 걸린 음 · 이유) */
export function pdHealthText(h: PdHealthReport, voices: number[] | null) {
  const out: string[] = []
  if (h.building) out.push('다시 짓는 중(소리 줄임)')
  else if (h.dspN) {
    // 음수 = 시계가 거꾸로(측정 안 됨) · 해상도 밑 = 그 해상도 미만(0을 '빠름'으로 단정하지 않음)
    const v = h.dspMs < 0 ? '측정 안 됨' : h.dspMs < h.dspRes ? `${h.dspRes} ms 미만(시계 해상도)` : `${h.dspMs} ms`
    out.push(`DSP 다시 짜기 ${v} · ${WHAT[h.dspWhat] ?? ''} — 처리기 한 번에, 쪼갤 수 없음`)
  }
  if (h.stale) out.push('저장 글과 도는 그래프가 달라요')
  if (h.late) out.push(`미리 못 보내 블록 처음으로 늦게 보낸 음 ${h.late}개`)
  if (h.overflow) out.push(`시계 넘침 ${h.overflow}`)
  if (voices && h.held) {
    const deaf: number[] = []
    for (let i = 0; i < 32; i++) if ((h.held >>> i) & 1 && !voices.includes(i + 1)) deaf.push(i + 1)
    if (deaf.length) out.push(`이 패치는 보이스 번호 ${span(voices)}만 받음 — 지금 걸린 보이스 ${deaf.join('·')}번은 안 들림([route]·보이스를 늘려 고침)`)
  }
  if (h.note) out.push(h.note)
  return out.join(' · ')
}
