/**
 * TD-BACK-01 (ART-TIDEWELL-01 고리 4 — "빛·형태 → 소리"가 찾은 구조적 한계를 고침):
 * TouchDesigner가 **계산한** 값(최종 그림의 밝기·움직임 에너지·커스틱 비율·TD가 들은 대역 에너지 등)을 이름 붙여 앱으로 받아,
 * 기존 TD 받기 노드(MESH-01 readNode)로 작품 구조에서 쓴다. 새 엔진·새 저장 형식 없음:
 *   - 받기 노드의 external = { program: 'td', path: TD_BACK_PATH, chan: <이름> } — 기존 형식 그대로(검사·저장·열기·실행 취소 그대로)
 *   - 값 = 데스크톱 desktop/td-back.cjs(127.0.0.1:7414, OSC /cw/td/<이름>)가 넘긴 묶음 → 그물 중계기가 읽는 tdChannelValues에 같은 열쇠로
 *   - 앱 안 Pd 트랙: 패치에 [r cw_td_<이름>]이 있으면 그 이름의 값이 바로 감(월드 시계 [r cw_time]과 같은 꼴)
 * 정직성: 이 길로 온 값은 "TD가 보냈다고 한 값"이다 — TD가 무엇으로 계산했는지는 TD 구조(그림 다리 스냅숏)에서 따로 봄.
 */
import type { ExternalBinding, GraphNode, NodeId, Project } from '../model/types.ts'
import { isMeshRead, readNode } from './mesh.ts'

/** 받기 노드 external.path(TD 연산자 경로가 아님 — 그림 다리의 watch로 보내지 않는 표시) */
export const TD_BACK_PATH = '/cw/td'
export const TD_BACK_PORT = 7414
export const TD_BACK_NAME = /^[a-z][a-z0-9_]{0,31}$/
export const TD_BACK_MAX_NAMES = 32
export const PD_PREFIX = 'cw_td_'
/** 이 시간보다 오래된 값은 "지금 값"이 아님(그물 중계기 FRESH_MS와 같은 생각) */
export const TD_BACK_FRESH_MS = 2500

export const tdBackBinding = (name: string): ExternalBinding => ({ program: 'td', path: TD_BACK_PATH, chan: name })
export const isTdBackRead = (n: GraphNode | undefined): boolean => isMeshRead(n) && n.external.program === 'td' && n.external.path === TD_BACK_PATH
export const tdBackKey = (name: string) => `${TD_BACK_PATH}\u0000${name}`
/** MESH-01: TD가 보낸 채널 값(path·chan → 값·받은 시각) — 그물 중계기·결과 바퀴 바깥 입력 장부(external-inputs)가 함께 읽는 한 곳(app/route-runner가 다시 내보냄) */
export const tdChannelValues = new Map<string, { value: number; at: number }>()

/** 받기 노드 하나(이 값을 0으로·1로 = 지켜본 범위, 없으면 0..1) */
export function tdBackReadNode(id: NodeId, name: string, lo = 0, hi = 1): GraphNode {
  const n = readNode(id, tdBackBinding(name), `${name} (TD가 계산해 보냄 · /cw/td)`, lo, hi)
  return { ...n, tags: [...(n.tags ?? []), 'td-back'] }
}

/** Pd 패치 글에서 [r cw_td_<이름>] / [receive …]가 듣는 TD 이름들 */
export function pdTdNames(patch: string): Set<string> {
  const out = new Set<string>()
  for (const m of patch.matchAll(/\b(?:r|receive)\s+cw_td_([a-z][a-z0-9_]{0,31})\b/g)) out.add(m[1]!)
  return out
}

/** 이 작품이 TD 되돌림 값을 쓰나(받기 노드 · Pd [r cw_td_…]) — 쓰면 데스크톱 받기를 켬 */
export function usesTdBack(p: Project | undefined): boolean {
  if (!p) return false
  if (p.composition.nodeOrder.some((id) => isTdBackRead(p.composition.nodes[id]))) return true
  return (p.music?.tracks ?? []).some((t) => !!t.pd && pdTdNames(t.pd.patch).size > 0)
}

export interface TdBackValue { value: number; at: number; min: number; max: number; count: number }
/** 받은 값 기억(이름마다 지금 값 + 지켜본 범위) — 화면 목록과 "받기 노드로"의 기본 범위 */
export class TdBackValues {
  private map = new Map<string, TdBackValue>()
  private subs = new Set<() => void>()
  private ver = 0
  version = () => this.ver
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  /** 묶음 하나 반영 — 규칙에 안 맞는 이름·값은 버림(데스크톱이 이미 걸렀어도 한 번 더). 반영한 이름 목록 */
  offer(batch: unknown, at: number): string[] {
    if (!batch || typeof batch !== 'object' || Array.isArray(batch)) return []
    const took: string[] = []
    for (const [name, v] of Object.entries(batch as Record<string, unknown>)) {
      if (!TD_BACK_NAME.test(name) || typeof v !== 'number' || !Number.isFinite(v)) continue
      const cur = this.map.get(name)
      if (!cur && this.map.size >= TD_BACK_MAX_NAMES) continue
      this.map.set(name, cur ? { value: v, at, min: Math.min(cur.min, v), max: Math.max(cur.max, v), count: cur.count + 1 } : { value: v, at, min: v, max: v, count: 1 })
      took.push(name)
    }
    if (took.length) { this.ver++; this.subs.forEach((f) => f()) }
    return took
  }
  get(name: string): TdBackValue | undefined { return this.map.get(name) }
  names(): string[] { return [...this.map.keys()].sort() }
  /** 지금 값(오래되면 null) */
  fresh(name: string, now: number): number | null { const v = this.map.get(name); return v && now - v.at < TD_BACK_FRESH_MS ? v.value : null }
  clear() { this.map.clear(); this.ver++; this.subs.forEach((f) => f()) }
}

/** "받기 노드로": 이 이름의 받기 노드가 이미 있으면 그 id, 없으면 더할 노드(범위 = 지켜본 범위 · 같으면 0..1) */
export function tdBackNodeFor(p: Project, name: string, seen: TdBackValue | undefined, stamp: string): { existing: NodeId } | { node: GraphNode } {
  const c = p.composition
  const have = c.nodeOrder.find((id) => { const n = c.nodes[id]; return isTdBackRead(n) && n!.external!.program === 'td' && (n!.external as { chan: string }).chan === name })
  if (have) return { existing: have }
  const lo = seen && seen.max > seen.min ? seen.min : 0, hi = seen && seen.max > seen.min ? seen.max : 1
  return { node: tdBackReadNode(`node-td-back-${name}-${stamp}`, name, lo, hi) }
}
