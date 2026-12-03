import type { PdGraph } from '../model/music-pd.ts'

/** pd-kernel.ts PdHealth와 같은 꼴(처리기 보고 pdHealth → 메인 · 이 파일은 DOM 없는 시험에서도 읽힘) */
export interface PdHealthReport { late: number; overflow: number; note: string; building: boolean; stale: boolean; dspMs: number; dspN: number; dspWhat: number; held: number
  /** RUE P1-msg(예전 보고엔 없음) */ msgLate?: number; msgEarly?: number; msgNoRecv?: number; msgBad?: number; msgDrop?: number; evDrop?: number; msgSymCap?: number; msgNoEngine?: number; evSymOver?: number; evSymCut?: number; evCut?: number }

/**
 * 이 패치가 받는 보이스 번호(커널은 [r cw_note]에 "번호 음높이 세기"를 1..32로 보냄): [r cw_note]의 출구가 모두 수만 든 [route …]로 가고 그 [route]의 불일치(마지막) 출구가 아무 데도 안 이어지면 그 수들,
 * 아니면 null(다 받음 · 모름 — 불일치 출구가 다른 보이스 길로 가면 다른 번호도 받을 수 있음, 4차 검토).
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
    if (g.connections.some((c) => c[0] === o.i && c[1] === w.length - 1)) return null // 불일치 출구가 쓰임 → 모름
    for (const x of w.slice(1)) out.add(Number(x))
  }
  return [...out].sort((a, b) => a - b)
}
const span = (v: number[]) => (v.length > 1 && v.every((x, i) => x === v[0]! + i) ? `${v[0]}~${v.at(-1)}` : v.join('·'))
const WHAT = ['처음 켤 때', '바꿔 끼울 때', '이어 짓기(DSP 켠 채 문장 넣기 전체)']

/** 처리기 보고의 Pd 건강을 한 줄로(다시 짓는 중 · DSP 켜기 ms · 저장 글 ≠ 도는 그래프 · 늦은 음 · 넘침 · 받지 않는 보이스에 걸린 음 · 이유) */
export function pdHealthText(h: PdHealthReport, voices: number[] | null, cut?: ReadonlyMap<string, number>) {
  const out: string[] = []
  const isl = (h as { isl?: number; dspIsl?: number[] }).isl, dspIsl = (h as { dspIsl?: number[] }).dspIsl
  const prep = (h as { islPrep?: number; prepWait?: boolean })
  if (prep.islPrep) out.push(prep.prepWait ? `섬 ${prep.islPrep}개 계획 — 재생 중이라 지금 계획으로 돎(정지하면 바꿈 · 엔진 준비는 정지 중에만)` : `섬 ${prep.islPrep}개 엔진 준비 중(정지 중 · 지금 계획 소리 그대로 · 다 되면 겹쳐 바꿈)`)
  if (isl) out.push(`섬 ${isl}개로 도는 중(섬마다 엔진 하나${dspIsl?.length ? ` · 섬별 마지막 DSP 정렬 ${dspIsl.map((v) => (!(v >= 0) ? '측정 안 됨' : v === 0 ? '0(시계 정밀도 밑)' : `${Number(v.toPrecision(3))} ms`)).join(' · ')}` : ''})`)
  if (h.building) out.push(isl ? '바뀐 섬 다시 짓는 중(그 섬만 소리 줄임)' : '다시 짓는 중(소리 줄임)')
  const ps = (h as { prepSteps?: number; prepMaxMs?: number }).prepSteps, pm = (h as { prepMaxMs?: number }).prepMaxMs
  if (ps) out.push(`섬 엔진 준비 걸음 ${ps}번(처리기 부름 하나에 하나 — 준비하는 동안 지금 소리 그대로) · 가장 긴 걸음 ${pm !== undefined && pm > 0 ? `${Number(pm.toPrecision(3))} ms` : '0(시계 정밀도 밑)'}${pm !== undefined && pm > 2.667 ? ' — 블록 기한 2.67 ms를 넘음(끊길 수 있음)' : ''}`)
  else if (h.dspN) {
    // 음수 = 시계가 거꾸로(측정 안 됨) · 0 = 시계가 구분 못 함(해상도를 가정해 '미만'이라 하지 않음, 4차 검토) · 그 밖 = 잰 값(유효 숫자 셋)
    const v = !(h.dspMs >= 0) ? '측정 안 됨' : h.dspMs === 0 ? '측정값 0 — 시계 정밀도로 구분 안 됨' : `${Number(h.dspMs.toPrecision(3))} ms`
    out.push(`DSP 다시 짜기 ${v} · ${WHAT[h.dspWhat] ?? ''} — 처리기 한 번에, 쪼갤 수 없음`)
  }
  if (h.stale) out.push('저장 글과 도는 그래프가 달라요')
  if (h.late) out.push(`미리 못 보내 블록 처음으로 늦게 보낸 음 ${h.late}개`)
  if (h.overflow) out.push(`시계 넘침 ${h.overflow}`)
  if (h.msgLate) out.push(`시각이 지나 블록 처음으로 늦게 보낸 메시지 ${h.msgLate}개`)
  if (h.msgEarly) out.push(`예약 칸이 모자라 시각보다 앞당겨(블록 처음) 보낸 메시지 ${h.msgEarly}개`)
  if (h.msgNoRecv) out.push(`받는 [r]가 없어 사라진 메시지 ${h.msgNoRecv}개`)
  if (h.msgBad) out.push(`잘못된 꼴이라 안 보낸 메시지 ${h.msgBad}개`)
  if (h.msgDrop) out.push(`메시지 큐가 차서 버린 메시지 ${h.msgDrop}개`)
  if (h.msgSymCap) out.push(`새 글(기호) 상한에 걸려 안 보낸 메시지 ${h.msgSymCap}개`)
  if (h.msgNoEngine) out.push(`엔진이 준비 안 돼(또는 예전 판) 안 보낸 메시지 ${h.msgNoEngine}개`)
  if (h.evDrop) out.push(`Pd → 앱 사건 큐(칸 1024)가 넘쳐 버린 사건 ${h.evDrop}개`)
  if (h.evCut) out.push(`보고 크기 상한(2.3 KB/보고)으로 줄인 수 사건 ${h.evCut}개 — 드물게 바뀌는 이름은 다 보내고 나머지는 이름마다 돌아가며 줄임 · 마지막 값은 그대로${cut && cut.size ? ` (${[...cut].map(([n, c]) => `${n} ${c}`).join(' · ')})` : ''}`)
  if (h.evSymCut) out.push(`1000자를 넘어 앞 1000자만 보낸(잘린) 기호 ${h.evSymCut}개`)
  if (h.evSymOver) out.push(`이름표가 넘쳐 이름 없이 보낸 기호 ${h.evSymOver}번(받는 쪽은 '?'로 둠)`)
  if (voices && h.held) {
    const deaf: number[] = []
    for (let i = 0; i < 32; i++) if ((h.held >>> i) & 1 && !voices.includes(i + 1)) deaf.push(i + 1)
    if (deaf.length) out.push(`이 패치는 보이스 번호 ${span(voices)}만 받음 — 지금 걸린 보이스 ${deaf.join('·')}번은 안 들림([route]·보이스를 늘려 고침)`)
  }
  if (h.note) out.push(h.note)
  return out.join(' · ')
}
