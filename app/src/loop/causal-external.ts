/**
 * PK-14 외부 프로그램(TD·Blender) 개입 실험 — **설계와 판정만. 지금 켜지 않는다**(EXTERNAL_INTERVENTIONS_ENABLED = false).
 * 켜는 조건: PK-18 외부 쓰기 거래가 실기기 T1~T6을 통과하고 사용자가 켜기로 정한 뒤(PK-18 보고서 "사용자 결정 필요 1"). 그 전에는 계획을 만들어도
 * enabled:false + 거절 이유만 돌려준다 — 이 모듈은 아무것도 보내지 않는다(보내는 길은 데스크톱 IPC, 총괄 소유).
 *
 * 원칙(사용자 결정·스펙):
 *  - 사본·우리 공간에서만(ADR-05 "사본 기본", MCP-COPY-01): TD = /cw_probe 안 우리 lab 사본(PK-07 experiment와 같은 자리), Blender = 우리가 만든 사본 장면.
 *    사람의 연산자·물체·원본 파일(user-file)·살아 있는 값(live-value)에 개입하지 않는다 — 그런 요청은 계획 단계에서 거절.
 *  - 사람이 누를 때만(PK-07 contrib "앱이 저절로 보내지 않음"과 같은 규칙). AI·자동 시작은 거절.
 *  - 같은 때 움직이기만 한 것은 원인이 아니다: 살아 있는 프로그램은 시간이 흘러 같은 단계도 값이 바뀐다. 그래서 개입 전 A1 → 개입 B → 되돌려 A2
 *    (A-B-A, 단일 사례 되돌림 설계)로 **개입 없이 다시 잰 값**(A2)과 비교해 시간 흐름(drift)을 바닥값으로 삼는다. A2가 없는 한 번 측정은
 *    'uncontrolled' — 등급을 HYPOTHESIS로 둔다(지금 PK-07 contrib 답에는 A2가 없음 → requests/PK-14-causal.md §1).
 *  - Blender는 같은 프레임에서 잰다(frame_set 같은 프레임 → 시간이 흐르지 않음 — 그래도 A2로 확인: 시뮬레이션 캐시·드라이버가 바뀔 수 있음).
 *
 * ASSUMPTION(Claude 2026-11-09, 사용자 승인 아님): 바닥값 = max(1/255 밝기, 3 × |A1 − A2|) · TD 밝기 = td_pick.luma(같은 식) ·
 * Blender 측정 = 그 물체의 평가된 꼭짓점 위치 변화(RMS, 장면 단위) 또는 그 픽셀 밝기 — 실기기에서 API 이름 확인 필요(PK-06·16과 같음).
 */
import type { SelectionCandidate } from './selection-contract.ts'
import type { EvidenceGrade } from './executor-contract.ts'
import { prepare, type Tx, type TxTarget } from './external-transaction.ts'

/** 켜기 = PK-18 실기기 T1~T6 + 사용자 결정 뒤. 이 값을 바꾸는 것은 총괄·사용자 결정(LIVE_WRITE_SAFE와 같은 급) */
export const EXTERNAL_INTERVENTIONS_ENABLED = false as boolean
export const EXTERNAL_LUMA_FLOOR = 1 / 255
export const EXTERNAL_DRIFT_FACTOR = 3

export type ExternalInterventionKind = 'bypass' | 'without' | 'hide' | 'mute-modifier' | 'mute-driver' | 'set'
export interface ExternalInterventionRequest {
  engine: 'td' | 'blender'
  /** 개입할 단계·물체(사람 네트워크·장면의 경로 — 사본에서 같은 이름을 찾음) */
  path: string
  kind: ExternalInterventionKind
  par?: string
  value?: number
  /** 어디를 재나: 그림의 한 점(u,v — 그림 왼쪽 위 기준) 또는 Blender 물체(평가된 모양) */
  measure: { at: 'pixel'; u: number; v: number } | { at: 'object'; objectPath: string }
  /** Blender: 이 프레임에서(같은 프레임에서 A1·B·A2) */
  frame?: number
  /** 누가 시작했나 — 사람이 누를 때만 */
  initiatedBy: 'person' | 'ai' | 'auto'
  /** 어디에: 사본(기본). 'original'은 늘 거절 */
  where?: 'copy' | 'original'
}
export interface ExternalInterventionPlan {
  enabled: boolean
  runnable: boolean
  refused: string[]
  /** 실기기에서 할 순서(사람이 읽는 말) */
  steps: string[]
  /** PK-18 거래(사본·우리 공간 대상, CAS: 사본의 그 값이 계획 때와 같을 때만) — 거절되면 null */
  tx: Tx | null
}

const KIND_TEXT: Record<ExternalInterventionKind, string> = { bypass: '우회(bypass)', without: '입력을 끊음', hide: '렌더에서 숨김', 'mute-modifier': '모디파이어 끔', 'mute-driver': '드라이버 끔', set: '값 바꾸기' }
const PAR_OF: Record<ExternalInterventionKind, string> = { bypass: 'bypass', without: 'input', hide: 'hide_render', 'mute-modifier': 'show_render', 'mute-driver': 'mute', set: '' }

export function planExternalIntervention(req: ExternalInterventionRequest, ctx: { id: string; at: number; copyRef?: string; before?: unknown }): ExternalInterventionPlan {
  const refused: string[] = []
  if (!EXTERNAL_INTERVENTIONS_ENABLED) refused.push('외부 개입 실험은 아직 꺼져 있어요 — PK-18 외부 쓰기 거래가 실기기(T1~T6)에서 확인되고 사용자가 켜기로 정한 뒤에만')
  if (req.initiatedBy !== 'person') refused.push(`사람이 누를 때만 해요(${req.initiatedBy === 'ai' ? 'AI' : '자동'}가 시작한 실험은 보내지 않음)`)
  if (req.where === 'original') refused.push('사람의 원래 연산자·물체·파일에는 개입하지 않아요 — 사본에서만')
  if (req.engine === 'td' && (req.kind === 'hide' || req.kind === 'mute-modifier' || req.kind === 'mute-driver')) refused.push(`${KIND_TEXT[req.kind]}는 Blender 개입이에요`)
  if (req.engine === 'blender' && (req.kind === 'bypass' || req.kind === 'without')) refused.push(`${KIND_TEXT[req.kind]}는 TD 개입이에요`)
  if (req.kind === 'set' && (!req.par || typeof req.value !== 'number' || !Number.isFinite(req.value))) refused.push('값 바꾸기에는 파라미터 이름과 숫자가 필요해요')
  if (req.measure.at === 'pixel' && !(req.measure.u >= 0 && req.measure.u < 1 && req.measure.v >= 0 && req.measure.v < 1)) refused.push('잴 점(u,v)이 그림 밖이에요')
  if (!req.path || req.path.startsWith('/cw_') || req.path.startsWith('CW_')) refused.push('개입할 대상은 사람 네트워크·장면의 단계·물체여야 해요(우리 공간 것은 원인 후보가 아님)')
  const copyRef = ctx.copyRef ?? (req.engine === 'td' ? '/cw_probe/lab_causal' : 'CW_Lab(사본 장면)')
  const target: TxTarget = { engine: req.engine, kind: req.engine === 'td' ? 'own-scope' : 'copy', ref: copyRef }
  const par = req.kind === 'set' ? req.par ?? '' : PAR_OF[req.kind]
  const after: unknown = req.kind === 'set' ? req.value : req.kind === 'mute-modifier' ? false : true
  const where = `${copyRef} 안 사본의 ${req.path}`
  const measure = req.measure.at === 'pixel' ? `그림의 (${req.measure.u.toFixed(3)}, ${req.measure.v.toFixed(3)}) 밝기` : `${req.measure.objectPath}의 평가된 모양(꼭짓점 위치)`
  const steps = req.engine === 'td'
    ? [`1. 보이는 그림까지의 사슬을 ${copyRef}로 복사(PK-07 experiment와 같은 방법 — 사람 연산자는 읽기만)`, `2. A1: 사본을 다시 쿡하고 ${measure}`,
        `3. B: ${where}를 ${KIND_TEXT[req.kind]} → 다시 쿡 → 같은 점`, `4. A2: 되돌림(우리 사본 값 그대로일 때만 — CAS) → 다시 쿡 → 같은 점`, `5. 사본 지움 · 판정 = |B − 평균(A1,A2)| > max(1/255, 3·|A1 − A2|)`]
    : [`1. 지금 장면을 ${copyRef}로 복사(사람 장면·파일은 읽기만)`, `2. 프레임 ${req.frame ?? '지금'}에 맞춤(frame_set — 시간이 흐르지 않게)`, `3. A1: 평가된 장면(depsgraph)에서 ${measure}`,
        `4. B: ${where}를 ${KIND_TEXT[req.kind]} → 평가 갱신 → 같은 측정`, `5. A2: 되돌림(CAS) → 같은 측정 — 캐시·드라이버가 그새 바뀌었는지`, `6. 사본 장면 지움 · 판정은 TD와 같음(바닥값 = 3·|A1 − A2|)`]
  const runnable = !refused.length
  return { enabled: EXTERNAL_INTERVENTIONS_ENABLED, runnable, refused, steps,
    tx: refused.length && (req.where === 'original' || req.initiatedBy !== 'person') ? null
      : prepare(ctx.id, target, [{ path: req.path, par, expect: ctx.before ?? null }], [{ path: req.path, par, before: ctx.before ?? null, after }], ctx.at) }
}

// ───────────────────────────── 답 판정(지금 PK-07 contrib 답도 받음 — A2가 없으면 uncontrolled) ─────────────────────────────

export interface ExternalJudgement {
  verdict: 'effect' | 'none' | 'uncontrolled' | 'copy-mismatch' | 'invalid'
  evidence: EvidenceGrade
  effect: number | null
  floor: number | null
  why: string
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const rgb = (v: unknown): [number, number, number] | null => Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((x) => typeof x === 'number' && Number.isFinite(x)) ? [v[0] as number, v[1] as number, v[2] as number] : null
/** td_pick.luma와 같은 식 */
export const luma = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!

/**
 * TD 사본 실험 답(PK-07 experiment: target·kind·original·before·after·copyMatches, + 요청 §1의 before2) → 판정.
 * - before2(개입 없이 다시 잰 값)가 없으면 시간 흐름과 개입을 가를 수 없음 → 'uncontrolled'(HYPOTHESIS). 차이가 커 보여도 원인이라 하지 않음.
 * - 사본이 원래 그림과 다르면(copyMatches false) → 'copy-mismatch'(HYPOTHESIS).
 * - before2가 있으면 바닥값 = max(1/255, 3·|A1 − A2|) — 그 위로 바뀌면 'effect'(EXPERIMENT_SUPPORTED), 아니면 'none'(이 단독으로는 그 점이 안 바뀜).
 */
export function judgeTdExperiment(target: string, data: unknown): ExternalJudgement {
  if (!isObj(data) || data.target !== target || !(data.kind === 'bypass' || data.kind === 'without') || typeof data.copyMatches !== 'boolean') return { verdict: 'invalid', evidence: 'UNAVAILABLE', effect: null, floor: null, why: '실험 답 모양이 맞지 않아요(믿지 않는 입력 — 쓰지 않음)' }
  const a1 = rgb(data.before), b = rgb(data.after), a2 = data.before2 === undefined ? undefined : rgb(data.before2)
  if (!a1 || !b || a2 === null) return { verdict: 'invalid', evidence: 'UNAVAILABLE', effect: null, floor: null, why: '실험 답에 잰 색이 없거나 깨졌어요' }
  const kind = data.kind === 'bypass' ? '우회' : '입력을 끊음'
  if (!data.copyMatches) return { verdict: 'copy-mismatch', evidence: 'HYPOTHESIS', effect: Math.abs(luma(a1) - luma(b)), floor: null, why: `사본(${kind})이 원래 그림과 처음부터 달라(시간·되먹임) 실험 바탕이 약해요` }
  if (!a2) return { verdict: 'uncontrolled', evidence: 'HYPOTHESIS', effect: Math.abs(luma(a1) - luma(b)), floor: null, why: `${target} ${kind} 뒤 그 점 밝기가 ${Math.abs(luma(a1) - luma(b)).toFixed(3)} 달라졌지만, 개입 없이 다시 잰 값(A2)이 없어 시간이 흘러 바뀐 몫과 가를 수 없어요 — 원인이라 하지 않음` }
  const drift = Math.abs(luma(a1) - luma(a2)), floor = Math.max(EXTERNAL_LUMA_FLOOR, EXTERNAL_DRIFT_FACTOR * drift), effect = Math.abs(luma(b) - (luma(a1) + luma(a2)) / 2)
  return effect > floor
    ? { verdict: 'effect', evidence: 'EXPERIMENT_SUPPORTED', effect, floor, why: `사본 실험(A-B-A) · ${target} ${kind} → 그 점 밝기 ${effect.toFixed(3)} 바뀜(개입 없이 다시 잰 흔들림 ${drift.toFixed(3)}, 바닥값 ${floor.toFixed(3)})` }
    : { verdict: 'none', evidence: 'EXPERIMENT_SUPPORTED', effect, floor, why: `사본 실험(A-B-A) · ${target} ${kind}해도 그 점 밝기가 바닥값(${floor.toFixed(3)}) 안 — 이 단독으로는 그 점을 만들지 않음(다른 것과 겹쳐 있을 수 있음)` }
}
/** 판정 → "누가 만들었나" 후보: 실제로 바뀐 것만(EXPERIMENT_SUPPORTED). 바닥값 안·통제 없음·사본 다름은 후보로 올리지 않음 */
export function judgedCandidate(target: string, j: ExternalJudgement, engine: 'td' | 'blender' = 'td'): SelectionCandidate | null {
  if (j.verdict !== 'effect') return null
  return { owner: { engineId: engine, objectPath: target, access: 'OBSERVABLE_ONLY', readPermission: true, writePermission: false }, evidence: 'EXPERIMENT_SUPPORTED', why: j.why }
}
