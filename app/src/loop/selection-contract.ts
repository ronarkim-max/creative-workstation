/**
 * PK-05 결과 선택 계약 v0(BUILD_SPEC §20 PK-05 — AI 제안 [P]). 단일 작성자: 총괄. 병렬 작업자(PK-06 Blender·PK-07 TD·PK-08 소리)는
 * 이 모양으로 **답(SelectionReply)** 을 만들고, 모양을 바꾸려면 `docs/working/parallel/requests/`에 제안한다.
 * 저장 형식(v3)에 들어가지 않는다 — 선택은 작품이 아니라 작업공간 상태(types.ts Selection과 같은 원칙).
 *
 * 원칙: 결과를 고르면 "그 결과를 실제로 만든 것"을 근거 등급과 함께 돌려준다. 모르면 모른다(unknown + 이유) — 가장 그럴듯한 하나로 단정하지 않음.
 * 매체마다 좌표가 다르다(그림 = 프레임·픽셀, 소리 = 샘플 시계·주파수, 3D = 물체 경로) — 하나의 숫자로 뭉개지 않는다(§7).
 */
import type { EvidenceGrade, OwnerRef } from './executor-contract.ts'

/** 그림 한 장의 좌표 근거: 어느 장(frameId)을, 화면의 어디(contain 맞춤 뒤 실제 그림 영역)에 그렸나 */
export interface FrameManifest {
  source: string            // 'app' | 'td' | 'blender' | …(그 그림을 낸 엔진 이름)
  frameId: number           // 그 연결(session)에서 몇 번째 장인가
  session?: number
  width: number; height: number            // 그림의 실제 픽셀
  view: { x: number; y: number; w: number; h: number } // 화면에서 그림이 그려진 영역(빈 테두리 제외, CSS px)
  receivedAt: number        // 받은 시각(monotonic ms) — 그 프로그램이 그린 시각이라고 하지 않음
  sourceRevision?: string
}

/** 소리 구간: 샘플 시계로(초가 아니라 — 장치 샘플률이 바뀌어도 원래 샘플을 가리킴). 주파수 범위는 선택(시간-주파수 영역) */
export interface AudioWindow {
  clockId: string           // 'app-audio:<context id>' 등 그 샘플 시계
  sampleRate: number
  startSample: number; endSample: number   // [start, end)
  fMin?: number; fMax?: number             // Hz
  channel?: number
}

export type SelectionQuery =
  | { kind: 'pixel'; frame: FrameManifest; x: number; y: number }          // 화면 좌표(CSS px) — 그림 좌표로 바꾸는 것은 받는 쪽
  | { kind: 'audio-window'; window: AudioWindow }
  | { kind: 'object'; owner: OwnerRef }                                    // 이미 아는 물체(경로)를 바로

export interface SelectionCandidate {
  owner: OwnerRef
  /** 우리 작품 그래프 안 노드면 그 id(외부 물체는 없을 수 있음) */
  nodeId?: string
  evidence: EvidenceGrade
  /** 0..1 — 근거의 세기(확률이라고 하지 않음). 정할 수 없으면 없음 */
  weight?: number
  why: string
}
export interface SelectionReply {
  query: SelectionQuery
  candidates: SelectionCandidate[]
  /** 하나로 정할 수 없을 때(겹친 소리·합성 그림의 비선형 섞임 등) — 후보를 여럿 두고 그 이유 */
  ambiguous?: string
  /** 아무것도 모를 때: 이유(오래된 장 · 그림 영역 밖 · 연결 없음 · 이 엔진은 아직 고르기 없음) */
  unknown?: string
}

/** 화면 좌표 → 그림 픽셀(맞춤 영역 밖이면 null — 빈 테두리를 고른 것) */
export function framePixel(f: FrameManifest, x: number, y: number): { px: number; py: number } | null {
  const u = (x - f.view.x) / f.view.w, v = (y - f.view.y) / f.view.h
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null
  return { px: Math.floor(u * f.width), py: Math.floor(v * f.height) }
}

/** 답의 기본 검사(작업자 시험에서도 씀): 후보가 없으면 unknown이 있어야 · weight는 0..1 · 소리 구간은 start < end */
export function replyProblems(r: SelectionReply): string[] {
  const out: string[] = []
  if (!r.candidates.length && !r.unknown) out.push('후보도 이유(unknown)도 없음')
  for (const c of r.candidates) if (c.weight !== undefined && !(c.weight >= 0 && c.weight <= 1)) out.push(`weight ${c.weight}`)
  if (r.query.kind === 'audio-window') {
    const w = r.query.window
    if (!(Number.isInteger(w.startSample) && Number.isInteger(w.endSample) && w.startSample >= 0 && w.startSample < w.endSample)) out.push('소리 구간 start < end(정수 샘플)')
    if (!(w.sampleRate > 0)) out.push('sampleRate')
    if (w.fMin !== undefined && w.fMax !== undefined && !(w.fMin < w.fMax)) out.push('fMin < fMax')
  }
  if (r.candidates.length > 1 && !r.ambiguous && r.candidates.every((c) => c.weight === undefined)) out.push('후보가 여럿인데 왜 하나로 못 정하는지(ambiguous)가 없음')
  return out
}
