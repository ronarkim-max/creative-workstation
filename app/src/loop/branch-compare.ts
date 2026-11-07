/**
 * PD-09 버전 나란히 재기(DL-062 "갤러리 → 매체별 비교 → 실제 변경 구조 Diff → 선택 채택"의 비교 칸, CW-602):
 * 원래 작품과 버전들을 **처음부터 같은 시계·같은 seed로 다시 돌려**(결과 바퀴와 같은 SimLive.step · 식 소리는 샘플마다) 출력마다 나란히.
 * 정직:
 *  - 지금 화면에서 돌고 있는 상태를 비교하는 것이 아니다(같은 순간 상태 비교 아님 — 다시 돌린 것).
 *  - 바깥 입력(Live 값·센서)은 0으로 돌림. 실행 판정이 막힌 버전도 **지우지 않고** 이유와 함께 남김(RANDOM-BROKEN-Q, GAP-009).
 *  - 점수·순위·추천 없음(무목적 실험을 거르지 않음) — "원래와 다르다/같다"와 범위만.
 */
import type { Project } from '../model/types.ts'
import { analyzeExecution } from '../model/execution.ts'
import { runOutputs } from './ai-observe.ts'
import { mergePlan } from './merge.ts'

export interface CompareColumn { id: string; name: string; executable: boolean; blocked: string[]; changes: { params: number; nodes: number; edges: number; other: number } }
export interface CompareRow { key: string; label: string; what: string; series: (number[] | null)[]; differs: boolean[] }
export interface Comparison { columns: CompareColumn[]; rows: CompareRow[]; seconds: number; note: string }

export const COMPARE_NOTE = '처음부터 같은 시계·같은 seed로 다시 돌림(지금 화면 상태 아님) · 바깥 입력은 0 · 점수·순위 없음'

export function compareVersions(original: { name: string; document: Project }, versions: readonly { id: string; name: string; base: Project; document: Project }[], seconds = 6): Comparison {
  const all = [{ id: 'original', name: original.name, base: original.document, document: original.document }, ...versions]
  const runs = all.map((v) => {
    const ex = analyzeExecution(v.document.composition)
    const executable = ex.ok && ex.executable
    const blocked = ex.ok ? ex.edges.filter((e) => e.status === 'blocked').map((e) => `${e.edgeId}: ${e.reasons.join(', ')}`) : ex.structureIssues.map((i) => i.message)
    const items = v.id === 'original' ? [] : mergePlan(v.base, original.document, v.document)
    const changes = { params: items.filter((i) => i.kind === 'param').length, nodes: items.filter((i) => i.kind === 'node-add' || i.kind === 'node-remove').length, edges: items.filter((i) => i.kind === 'edge-add' || i.kind === 'edge-remove').length, other: items.filter((i) => i.kind === 'rename' || i.kind === 'link' || i.kind === 'code').length }
    const out = executable ? runOutputs(v.document, seconds).outputs : []
    return { col: { id: v.id, name: v.name, executable, blocked, changes } satisfies CompareColumn, out }
  })
  const keys = new Map<string, { label: string; what: string }>()
  for (const r of runs) for (const o of r.out) { const k = `${o.id}|${o.what}`; if (!keys.has(k)) keys.set(k, { label: o.label, what: o.what }) }
  const rows: CompareRow[] = [...keys].map(([key, m]) => {
    const series = runs.map((r) => r.out.find((o) => `${o.id}|${o.what}` === key)?.values ?? null)
    const base = series[0] ?? null
    const differs = series.map((s, i) => i > 0 && (s === null || base === null || s.length !== base.length || s.some((x, j) => Math.abs(x - base[j]!) > 1e-6)))
    return { key, label: m.label, what: m.what, series, differs }
  })
  return { columns: runs.map((r) => r.col), rows, seconds, note: COMPARE_NOTE }
}
