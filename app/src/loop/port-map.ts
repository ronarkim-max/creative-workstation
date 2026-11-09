/**
 * PK-10 이식할 때 값을 어떻게 옮기나(BUILD_SPEC §12.3 MappingPlan의 앱 안 조절 값 부분).
 *
 * 사용자 결정(원문 DESIGN_CLAUDE_20261103.md 표 · DECISIONS_CURRENT 2026-11-08):
 *  - MAP-01 "끌어다 놓으면 기본 Mapping 객체가 자동 생성되어 연결 위에 보임. 펼쳐서 범위·곡선·대상 수정. AI는 요청 시 후보만, 몰래 변경 금지."
 *    → 여기 Mapping은 새 엔진·새 노드 종류가 아니라 **연결 위에 끼우는 보통 식 노드**(`(x - a) * k + b`)다. 구조에 보이고, 식을 직접 고칠 수 있고, 지우면 그대로 이어짐.
 *  - MAP-02 "포착 데이터의 관찰 범위 → 대상 선언 범위 선형, 고정" · 2026-11-08 재확인 "관찰한 범위에서 대상 범위로"(선언 없으면 지금 값부터, 화면에 밝힘).
 *    §12.3 "관찰이 부족하면 무단 확정하지 않고 제한/예외 표시".
 *  - TYPE-01 "값 형태·실행 도메인·물리 단위는 강제, 의미 태그는 열림. 같은 차원 단위는 자동 변환+배지, 차원·형태가 다르면 Mapping."
 *
 * 기본을 고르는 규칙(ASSUMPTION Claude 2026-11-09 — 위 결정을 조각 이식에 옮긴 해석, 사용자 확인 전):
 *  - 두 쪽 단위가 **같으면** 그대로(물리 뜻 유지 — 범위를 늘리면 440Hz가 다른 Hz가 됨). 범위는 보여만 줌.
 *  - **같은 차원 다른 단위**(ms↔s 등)면 단위만 바꿈(배율, TYPE-01).
 *  - 단위를 모르면(지금 대부분의 조절 포트) MAP-02: 보내는 쪽 **관찰 범위** → 받는 쪽 범위(선언이 없으므로 **받는 쪽이 실제로 받던 범위** — 조각 소켓이면 A에서 기록된 값,
 *    작품 B의 입력이면 지금 B에서 그 입력에 들어오는 값). 둘 중 하나라도 관찰이 없거나 한 값뿐이면 **범위를 정하지 않고 그대로 + 확인 필요**(지어내지 않음).
 *  - 차원이 다르면 애초에 후보에서 빠짐(bindings.ts·port-plan.ts — 이유를 보여 줌).
 */
import type { GraphNode } from '../model/types.ts'
import type { EvidenceGrade } from './executor-contract.ts'
import { unitRelation } from '../model/units.ts'
import { exprNode } from './templates.ts'

/** 실제로 지켜본 값의 범위(어디서·몇 바퀴·근거 등급) */
export interface RangeObs { min: number; max: number; mean: number; n: number; missing: number; where: string; evidence: EvidenceGrade }

export function observedRange(values: readonly (number | null | undefined)[], where: string, evidence: EvidenceGrade = 'RUNTIME_OBSERVED'): RangeObs | null {
  let min = Infinity, max = -Infinity, sum = 0, n = 0, missing = 0
  for (const v of values) { if (typeof v !== 'number' || !Number.isFinite(v)) { missing++; continue } min = Math.min(min, v); max = Math.max(max, v); sum += v; n++ }
  return n ? { min, max, mean: sum / n, n, missing, where, evidence } : null
}
/** 범위가 사실상 한 점(늘 같은 값)인가 — 그러면 선형 범위 바꾸기가 뜻이 없음(나누기 0 · 상대 값을 지움) */
export const flat = (r: Pick<RangeObs, 'min' | 'max'>) => !(r.max - r.min > 1e-12 * Math.max(1, Math.abs(r.min), Math.abs(r.max)))

export type MapMode = 'range' | 'units' | 'none'
export interface PortMapping {
  mode: MapMode
  /** range: x를 [inMin,inMax] → [outMin,outMax] 선형(자르지 않음 — 범위 밖도 그대로 늘림, routes.ts와 같음) */
  inMin: number; inMax: number; outMin: number; outMax: number
  /** units: x × factor */
  factor: number
  /** 이 기본이 어디서 왔나: MAP-02(관찰 범위) · TYPE-01(단위) · person(사람이 고침) · none(정할 근거 없음) */
  basis: 'MAP-02' | 'TYPE-01' | 'person' | 'none'
  why: string
  /** 사람이 확인해야 할 것(관찰 부족·한 값뿐·단위 모름) — 숨기지 않음 */
  flags: string[]
}

export interface MappingInput { srcUnit?: string | undefined; dstUnit?: string | undefined; src: RangeObs | null; dst: RangeObs | null; srcName: string; dstName: string }

const fmt = (v: number) => (Math.abs(v) >= 1e4 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(2) : String(Math.round(v * 1e4) / 1e4))
export const rangeText = (r: RangeObs | null) => (r ? `${fmt(r.min)}~${fmt(r.max)}` : '관찰 없음')

/** 기본 Mapping(MAP-02·TYPE-01). 정할 근거가 없으면 'none' + flags — 몰래 정하지 않는다 */
export function defaultMapping(i: MappingInput): PortMapping {
  const base = { inMin: 0, inMax: 1, outMin: 0, outMax: 1, factor: 1 }
  const rel = unitRelation(i.srcUnit, i.dstUnit)
  if (rel.kind === 'mismatch') return { ...base, mode: 'none', basis: 'none', why: `단위 차원이 달라요(${i.srcUnit} ↔ ${i.dstUnit}) — 이을 수 없어요`, flags: ['차원이 다른 단위'] }
  if (rel.kind === 'same') return { ...base, ...(i.src ? { inMin: i.src.min, inMax: i.src.max } : {}), ...(i.dst ? { outMin: i.dst.min, outMax: i.dst.max } : {}), mode: 'none', basis: 'TYPE-01', why: `같은 단위(${i.srcUnit}) — 그대로 이음(값의 물리 뜻을 지킴)`, flags: [] }
  if (rel.kind === 'convert') return { ...base, factor: rel.factor, mode: 'units', basis: 'TYPE-01', why: `같은 차원 다른 단위 ${i.srcUnit} → ${i.dstUnit}: 값 ×${fmt(rel.factor)}`, flags: [] }
  const flags: string[] = ['단위를 몰라 관찰한 범위로 맞춤']
  if (!i.src) return { ...base, mode: 'none', basis: 'none', why: `${i.srcName}의 값을 아직 관찰하지 못해 범위를 정하지 않았어요 — 그대로 이음`, flags: [`${i.srcName} 관찰 없음 — 확인 필요`] }
  if (!i.dst) return { ...base, inMin: i.src.min, inMax: i.src.max, mode: 'none', basis: 'none', why: `${i.dstName}이(가) 받던 범위를 몰라(선언·관찰 없음) 범위를 정하지 않았어요 — 그대로 이음`, flags: [`${i.dstName} 범위 없음 — 확인 필요`] }
  if (flat(i.src)) return { ...base, inMin: i.src.min, inMax: i.src.max, outMin: i.dst.min, outMax: i.dst.max, mode: 'none', basis: 'none', why: `${i.srcName}이(가) 관찰하는 동안 늘 ${fmt(i.src.min)}이었어요 — 범위를 정할 수 없어 그대로 이음`, flags: ['보내는 쪽이 한 값뿐 — 확인 필요'] }
  if (flat(i.dst)) return { ...base, inMin: i.src.min, inMax: i.src.max, outMin: i.dst.min, outMax: i.dst.max, mode: 'none', basis: 'none', why: `${i.dstName}은(는) 늘 ${fmt(i.dst.min)}만 받았어요 — 그 한 값으로 바꾸면 보내는 쪽 움직임이 지워져서 그대로 이음`, flags: ['받는 쪽이 한 값뿐 — 확인 필요'] }
  return { ...base, inMin: i.src.min, inMax: i.src.max, outMin: i.dst.min, outMax: i.dst.max, mode: 'range', basis: 'MAP-02', why: `관찰한 범위 → 받던 범위: ${i.srcName} ${rangeText(i.src)}(${i.src.where}) → ${i.dstName} ${rangeText(i.dst)}(${i.dst.where}) · 선형 고정`, flags }
}

/** 값 하나에 적용(미리 계산·시험용 — 실제 작품에서는 아래 식 노드가 같은 계산을 함) */
export function mapNumber(m: PortMapping, x: number): number {
  if (m.mode === 'units') return x * m.factor
  if (m.mode === 'range') return m.inMax === m.inMin ? m.outMin : (x - m.inMin) * ((m.outMax - m.outMin) / (m.inMax - m.inMin)) + m.outMin
  return x
}
const lit = (v: number) => (v < 0 ? `(0 - ${String(-v)})` : String(v))
/** 식 노드의 글(사람이 구조에서 그대로 읽고 고칠 수 있게 숫자는 전체 자리). none이면 null(끼우지 않음) */
export function mappingSource(m: PortMapping): string | null {
  if (m.mode === 'units') return `x * ${lit(m.factor)}`
  if (m.mode === 'range') { if (!(m.inMax !== m.inMin) || ![m.inMin, m.inMax, m.outMin, m.outMax].every(Number.isFinite)) return null; return `(x - ${lit(m.inMin)}) * ${lit((m.outMax - m.outMin) / (m.inMax - m.inMin))} + ${lit(m.outMin)}` }
  return null
}
export const PORT_MAPPING_TAG = 'port-mapping'
/** 연결 위에 보이는 Mapping = 보통 식 노드(MAP-01). 태그로 "이식이 끼운 범위 바꾸기"임을 표시(지우거나 고쳐도 됨) */
export function mappingNode(id: string, m: PortMapping, label: string): GraphNode | null {
  const src = mappingSource(m)
  if (!src) return null
  const n = exprNode(id, src)
  n.label = `범위 바꾸기 · ${label}`.slice(0, 120)
  n.tags = [PORT_MAPPING_TAG, m.basis]
  return n
}
