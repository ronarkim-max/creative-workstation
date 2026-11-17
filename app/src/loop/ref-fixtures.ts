/**
 * REF-ATTACH-01(#111) 시험·실측 공통 고정 근거 — **파일 이름이 같은** 두 벌(A·B)에서 내용만 다름(이슈 수용 조건 2).
 * 분석 갈래(B)의 실제 파일 분석기가 붙기 전에도 계획 갈래를 결정적으로 시험하려고, 근거 값을 직접 적는다(등급은 분석기가 낼 것과 같게).
 * 같은 프롬프트(REF_PROMPT) + A/B → 관련 노드 값·식 구조가 달라져야 함.
 */
import type { AnalyzedRef, Evidence, RefAttachment } from './ref-evidence.ts'

export const REF_PROMPT = '사진의 색감은 입자에, 영상 4~10초의 떨림은 리듬에, Max 패치의 변조 구조는 소리에 써줘'

export const REF_ATTACHMENTS: RefAttachment[] = [
  { id: 'a1', kind: 'image', name: 'ref.png', bytes: 120_000, mime: 'image/png', ordinal: 1 },
  { id: 'a2', kind: 'video', name: 'ref.mp4', bytes: 2_400_000, mime: 'video/mp4', ordinal: 1 },
  { id: 'a3', kind: 'project', name: 'ref.maxpat', bytes: 8_000, mime: 'application/json', format: 'max', ordinal: 1 },
]

export interface RefVariant { color: string; period: number; earlyMotion: number; chains: string[][] }
export const VARIANT_A: RefVariant = { color: '#d9402a', period: 0.42, earlyMotion: 0.2, chains: [['cycle~ 3', '*~ 120', '+~ 220', 'cycle~']] }
export const VARIANT_B: RefVariant = { color: '#2a5ad9', period: 0.8, earlyMotion: 0.7, chains: [['cycle~ 5', '*~ 40', '+~ 330', 'cycle~', '*~ 200', '+~ 110', 'cycle~']] }

const ev = (e: Evidence) => e
export function refsFor(v: RefVariant, opts: { failVideo?: boolean } = {}): AnalyzedRef[] {
  const [img, vid, max] = REF_ATTACHMENTS as [RefAttachment, RefAttachment, RefAttachment]
  return [
    { attachment: img, status: { state: 'ok', notRead: [], evidence: [
      ev({ id: 'a1-palette', attachmentId: 'a1', feature: 'palette', grade: 'measured', summary: `주된 색 ${v.color} (픽셀 k-means)`, data: { colors: [v.color, '#101010'], weights: [0.7, 0.3] }, method: 'canvas 픽셀 k-means' }),
      ev({ id: 'a1-brightness', attachmentId: 'a1', feature: 'brightness', grade: 'measured', summary: '평균 밝기 0.45', data: { mean: 0.45, contrast: 0.3 }, method: 'canvas 픽셀 평균' }),
    ] } },
    opts.failVideo ? { attachment: vid, status: { state: 'failed', why: '이 컴퓨터에서 영상 코덱을 읽을 수 없어요' } } : { attachment: vid, status: { state: 'ok', notRead: ['오디오 트랙(없음)'], evidence: [
      ev({ id: 'a2-motion-0', attachmentId: 'a2', feature: 'motion', grade: 'measured', span: { from: 0, to: 3 }, summary: `0–3초 움직임 세기 ${v.earlyMotion}`, data: { energy: [v.earlyMotion], mean: v.earlyMotion }, method: '프레임 차이' }),
      ev({ id: 'a2-period-4', attachmentId: 'a2', feature: 'period', grade: 'measured', span: { from: 4, to: 10 }, summary: `4–10초 떨림 주기 ${v.period}초`, data: { seconds: v.period, strength: 0.8 }, method: '프레임 차이 자기상관' }),
      ev({ id: 'a2-motion-4', attachmentId: 'a2', feature: 'motion', grade: 'measured', span: { from: 4, to: 10 }, summary: '4–10초 움직임 세기 0.5', data: { energy: [0.5], mean: 0.5 }, method: '프레임 차이' }),
    ] } },
    { attachment: max, status: { state: 'ok', notRead: [], evidence: [
      ev({ id: 'a3-mod', attachmentId: 'a3', feature: 'modulation', grade: 'structure', summary: `변조 사슬 ${v.chains[0]!.join(' → ')}`, data: { chains: v.chains }, method: 'maxpat JSON 파싱' }),
    ] } },
  ]
}

/** 가짜 AI 답(근거 id와 노드만 고름 — 숫자는 앱이 넣음). 같은 프롬프트면 A/B 모두 같은 답(첨부 내용을 모르는 가짜) */
export function fakePlanAnswer(opts: { uses?: boolean; videoEvidence?: string } = {}): string {
  return JSON.stringify({
    summary: '입자·박 발진기·식 소리를 참고 자료대로',
    steps: [
      { add: 'sim', as: 'parts', label: '참고 색 입자' },
      { connect: { from: '$parts.out', to: 'node-result.image' } },
      { add: 'osc', as: 'beat', label: '떨림 박' },
      { connect: { from: '$beat.order', to: '$parts.force' } },
      { add: 'expr-voice', as: 'voice', label: '변조 소리' },
      { connect: { from: '$beat.beat', to: '$voice.in' } },
      { connect: { from: '$voice.out', to: 'node-result.audio' } },
    ],
    ...(opts.uses === false ? {} : { uses: [
      { evidence: 'a1-palette', node: '$parts' },
      { evidence: opts.videoEvidence ?? 'a2-period-4', node: '$beat' },
      { evidence: 'a3-mod', node: '$voice' },
    ] }),
  })
}

/**
 * 가짜 AI(시험용 · 실제 AI 아님)가 **근거 목록만 보고** 지시마다 근거 id 하나를 고름 — 진짜 분석기가 낸 id(예 'video-1:period:ask4-10')에 맞추려고.
 * 고르는 법: 그 자료 · 지시한 특성 · 지시한 구간과 겹침 · 사람이 적은 구간 근거(ask…)를 먼저. 숫자는 고르지 않음(앱이 넣음).
 */
export function pickUses(refs: readonly AnalyzedRef[], directives: readonly import('./ref-evidence.ts').RefDirective[], aliasOf: Partial<Record<string, string>> = { particles: '$parts', rhythm: '$beat', sound: '$voice' }) {
  const prefer: Record<string, string[]> = { particles: ['palette', 'brightness', 'motion'], rhythm: ['period', 'audio-tempo', 'onsets'], sound: ['modulation', 'expr'] }
  const uses: { evidence: string; node: string }[] = []
  for (const d of directives) {
    const node = d.medium ? aliasOf[d.medium] : undefined; if (!node) continue
    const r = refs.find((x) => x.attachment.id === d.attachmentId); const s = r?.status
    if (!s || (s.state !== 'ok' && s.state !== 'partial')) continue
    const feats = (prefer[d.medium!] ?? []).filter((f) => !d.features.length || d.features.includes(f))
    const over = (e: Evidence) => !d.span || !e.span || (e.span.from < d.span.to && d.span.from < e.span.to)
    const cands = s.evidence.filter((e) => feats.includes(e.feature) && over(e)).sort((a, b) => feats.indexOf(a.feature) - feats.indexOf(b.feature) || Number(b.id.includes(':ask')) - Number(a.id.includes(':ask')))
    if (cands[0]) uses.push({ evidence: cands[0].id, node })
  }
  return uses
}
/** pickUses로 고른 uses를 붙인 가짜 답(나머지 단계는 fakePlanAnswer와 같음 — 첨부 내용을 모르는 같은 답) */
export function fakePlanAnswerFor(uses: readonly { evidence: string; node: string }[]): string {
  const base = JSON.parse(fakePlanAnswer({ uses: false })) as Record<string, unknown>
  return JSON.stringify({ ...base, uses })
}
