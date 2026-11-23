/**
 * REF-ATTACH-01(GitHub #111, 사용자 2026-11-17 08:24) — 새 작품 시작에 붙인 참고 자료(사진·영상·기존 프로젝트)에서 읽은 **근거**의 공통 계약.
 * 세 갈래가 함께 쓴다: 첨부(받기·빼기·파일별 상태) · 분석(사진·영상·프로젝트에서 근거 읽기) · 계획(근거 → AI 계획 → 미리보기 '무엇이 어디에').
 * - 근거는 파일에서 **실제로 관찰한 값**과 그 출처(파일·구간·방법)를 함께 둔다. 읽지 못한 범위·추정은 따로 표시(사실로 넘기지 않음).
 * - 원본 파일은 읽기만. 첨부 안의 스크립트는 실행하지 않음.
 */

/** 첨부 하나 — 사람이 붙인 순서가 번호(프롬프트의 "첫 사진"·"두 번째 영상"과 맞춤) */
export type RefKind = 'image' | 'video' | 'project'
/** 프로젝트 형식 — renat(.cw.json) · max(.maxpat) · td(.toe) · blender(.blend) · 그 밖 */
export type ProjectFormat = 'renat' | 'max' | 'td' | 'blender' | 'other'

export interface RefAttachment {
  /** 이 요청 안에서 고유(같은 이름 파일도 구분) */
  id: string
  kind: RefKind
  name: string
  bytes: number
  mime: string
  format?: ProjectFormat
  /** 같은 종류 안 순번(1부터) — "첫 사진" = image 1 */
  ordinal: number
}

/** 근거의 확실성: 파일에서 직접 잰 값 / 원본 구조를 읽은 사실 / 미리보기·결과만 보고 추정 */
export type EvidenceGrade = 'measured' | 'structure' | 'estimated'

/** 시간 구간(초) — 영상·소리 근거에 붙음 */
export interface TimeSpan { from: number; to: number }

/** 근거 한 조각 — 계획이 이것을 받아 노드·값·연결에 씀 */
export interface Evidence {
  /** 근거 id(계획·미리보기가 가리킴) */
  id: string
  attachmentId: string
  /** 무엇을 잰 것인가 — 예: 'palette' · 'brightness' · 'layout' · 'texture' · 'motion' · 'period' · 'onsets' · 'audio-tempo' · 'graph' · 'modulation' · 'expr' */
  feature: string
  grade: EvidenceGrade
  /** 사람이 읽는 한 줄(한국어) — 예: "주된 색 #d9643a·#2b4c7e (이미지 전체 픽셀 k-means 4)" */
  summary: string
  /** 기계가 쓰는 값 — feature마다 모양이 정해짐(아래 EVIDENCE_SHAPES 설명) */
  data: Record<string, unknown>
  /** 영상·소리 구간 */
  span?: TimeSpan
  /** 어떻게 읽었나 — 예: 'canvas 픽셀 k-means' · 'maxpat JSON 파싱' */
  method: string
}

/** 파일별 분석 결과 — 하나가 실패해도 나머지로 계속 */
export type AnalysisStatus =
  | { state: 'pending' }
  | { state: 'ok'; evidence: Evidence[]; notRead: string[] }
  | { state: 'partial'; evidence: Evidence[]; notRead: string[]; why: string }
  | { state: 'failed'; why: string }
  | { state: 'unsupported'; why: string }

export interface AnalyzedRef { attachment: RefAttachment; status: AnalysisStatus }

/** 프롬프트가 자료의 어느 부분을 어디에 쓰라고 했나(예: "사진의 색감은 입자에") — 계획 갈래가 채움 */
export interface RefDirective {
  attachmentId: string
  /** 원하는 특성(근거 feature 중 하나 이상) */
  features: string[]
  span?: TimeSpan
  /** 어디에 — 사람 말 그대로(예: "입자") + 추정한 대상 매체 */
  target: string
  medium?: 'particles' | 'picture' | 'sound' | 'rhythm' | 'motion' | 'three-d' | 'structure'
}

/** 계획이 실제로 쓴 근거 — 미리보기 '무엇이 어디에' 표시 · 검증 시험이 봄 */
export interface EvidenceUse {
  evidenceId: string
  /** 반영된 노드 id 또는 연결 id */
  nodeId?: string
  edgeId?: string
  param?: string
  /** 한 줄: 예 "영상 0:04–0:10 떨림 주기 0.42초 → LFO 주기" */
  note: string
}

/**
 * EVIDENCE_SHAPES(문서용): feature별 data 모양
 * - palette: { colors: string[] (#rrggbb), weights: number[] }
 * - brightness: { mean: number, contrast: number }  (0..1)
 * - layout: { centroid: [x,y], spread: number, symmetry: number }
 * - texture: { edgeDensity: number, grain: number }
 * - motion: { energy: number[] (구간 안 프레임마다), mean: number }
 * - period: { seconds: number, strength: number }   (반복·떨림 주기)
 * - onsets: { times: number[] }                      (영상 오디오의 소리 시작점, 초)
 * - audio-tempo: { bpm: number, confidence: number }
 * - graph: { nodes: {id,kind,label}[], edges: {from,to}[] }   (프로젝트 구조)
 * - modulation: { chains: string[][] }              (발진기 → 변조 → … 같은 생성 관계)
 * - expr: { exprs: string[] }                       (읽은 식)
 */
export const EVIDENCE_FEATURES = ['palette', 'brightness', 'layout', 'texture', 'motion', 'period', 'onsets', 'audio-tempo', 'graph', 'modulation', 'expr'] as const

/** 근거 묶음을 계획 프롬프트용 글로(상한) — 계획 갈래가 더 다듬어도 됨 */
export function evidenceDigest(refs: readonly AnalyzedRef[], max = 3000): string {
  const lines: string[] = []
  for (const r of refs) {
    const a = r.attachment, head = `[${a.kind} ${a.ordinal} · ${a.name}]`
    const s = r.status
    if (s.state === 'ok' || s.state === 'partial') {
      for (const e of s.evidence) lines.push(`${head} ${e.id} ${e.feature}${e.span ? ` ${e.span.from.toFixed(1)}–${e.span.to.toFixed(1)}s` : ''} (${e.grade}): ${e.summary}`)
      if (s.notRead.length) lines.push(`${head} 읽지 못함: ${s.notRead.join(', ')}`)
    } else if (s.state !== 'pending') lines.push(`${head} 제외(${s.state}): ${s.why}`)
  }
  const out = lines.join('\n')
  return out.length > max ? out.slice(0, max) + '\n…(줄임)' : out
}
