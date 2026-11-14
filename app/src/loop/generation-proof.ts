/**
 * CW-607 "원본 포착과 이식된 생성 원리, 새 도구가 각기 실제 코드/graph로 남고 결과 출력만 복제한 데모가 아니라는 사실을 제3자가 검증할 수 있다"(11-14 밤).
 * 저장한 작품 파일만 보고(앱 없이) 노드마다 "무엇으로 값을 내나"를 가린다: 규칙(종류·식·자유 코드·매개변수) / 뜯어 온 기록의 재생(material) / 바깥 프로그램 값 / 결과.
 * 실행 여부(runs·used)는 공통 실행 계약(executionContract — 결과 바퀴와 같은 판정)에서 그대로 가져온다. 어디서 왔는지는 붙일 때 단 lineage 꼬리표(조각 지문).
 * 이것은 판정 도구이지 보증이 아님: 규칙 노드라도 사람이 고친 것인지·원래와 같은지는 작업대의 재현 등급(PK-09)이 따로 말한다.
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { executionContract } from './executor-contract.ts'
import { LINEAGE_TAG } from './cut.ts'
import { isSimNode } from './particles.ts'
import { isFormNode } from './form3d.ts'
import { isOscNode } from './oscillators.ts'
import { isFmNode } from './fm.ts'
import { isJsBox } from './js-box.ts'

export type GenerationHow = 'rule' | 'replay' | 'external' | 'sink'
export interface GenerationRow { nodeId: NodeId; label: string; how: GenerationHow; detail: string; mock: boolean; lineage: string | null; runs: boolean | null; used: boolean | null }

function how(n: GraphNode): { how: GenerationHow; detail: string } {
  if (n.kind === 'output') return { how: 'sink', detail: '결과' }
  if (n.external) return { how: 'external', detail: `바깥 프로그램 값(${n.external.program} ${n.external.path})` }
  if (n.material) {
    const m = n.material, len = m.kind === 'motion' ? `${m.samples.length}개 표본` : m.kind === 'notes' ? `음 ${m.notes.length}개` : '녹음'
    return { how: 'replay', detail: `뜯어 온 기록 재생(${m.kind} · ${len}) — 계산 규칙이 아니라 기록값` }
  }
  const params = n.params.length ? ` · 매개변수 ${n.params.length}개(${n.params.slice(0, 4).map((q) => q.id).join(', ')}${n.params.length > 4 ? '…' : ''})` : ''
  if (isJsBox(n)) return { how: 'rule', detail: `자유 코드 ${n.js.source.length}자${params}` }
  if (n.code?.lang === 'expr') return { how: 'rule', detail: `식 "${n.code.source.slice(0, 60)}"${params}` }
  const kind = isSimNode(n) ? '입자' : isFormNode(n) ? '3D 형태(표면 계산)' : isOscNode(n) ? '결합 발진기' : isFmNode(n) ? 'FM 소리' : n.kind
  return { how: 'rule', detail: `${kind}${params}` }
}

export function generationProof(p: Project): { rows: GenerationRow[]; counts: Record<GenerationHow, number>; transplanted: number; transplantedReplay: number } {
  const k = executionContract(p), byId = new Map(k.nodes.map((n) => [n.nodeId, n]))
  const rows = p.composition.nodeOrder.map((id): GenerationRow => {
    const n = p.composition.nodes[id]!, c = byId.get(id), h = how(n)
    return { nodeId: id, label: n.label, ...h, mock: n.mock, lineage: n.tags?.find((t) => t.startsWith(LINEAGE_TAG)) ?? null, runs: c?.runs ?? null, used: c?.used ?? null }
  })
  const counts = { rule: 0, replay: 0, external: 0, sink: 0 } as Record<GenerationHow, number>
  for (const r of rows) counts[r.how]++
  const moved = rows.filter((r) => r.lineage)
  return { rows, counts, transplanted: moved.length, transplantedReplay: moved.filter((r) => r.how === 'replay').length }
}

export function generationText(g: ReturnType<typeof generationProof>): string {
  const yn = (b: boolean | null) => (b === null ? '—' : b ? '예' : '아니오')
  return [`노드 ${g.rows.length}개 · 규칙 ${g.counts.rule} · 기록 재생 ${g.counts.replay} · 바깥 값 ${g.counts.external} · 결과 ${g.counts.sink}`,
    `다른 작품에서 옮겨 온 노드 ${g.transplanted}개(그중 기록 재생 ${g.transplantedReplay}개)`,
    ...g.rows.map((r) => `  ${r.nodeId} "${r.label}" — ${r.detail}${r.mock ? ' · MOCK 표시' : ''} · 바퀴마다 계산 ${yn(r.runs)} · 결과에 닿음 ${yn(r.used)}${r.lineage ? ` · 옮겨 옴 ${r.lineage}` : ''}`)].join('\n')
}
