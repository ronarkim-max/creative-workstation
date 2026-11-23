/**
 * IMAGE-LAYERS-01 화면(사용자 결정 2026-11-16 14:5x — 식 그림을 레이어처럼 여러 장, 연결마다 합치는 방식 · 기본 더하기).
 *  - 구조에서 식 그림을 결과 그림 입력에 꽂을 때 이미 식 그림이 있으면 **레이어로 더함**(바꿔 끼우지 않음) — "기존 연결 교체"를 켜면 예전처럼 바꿔 끼움.
 *  - 구조 선에 "레이어 n · 방식 · 불투명도" 글.
 *  - 결과 노드 속성(Inspector)에 레이어 목록: 순서(위·아래) · 방식 · 불투명도 — 바꿀 때마다 실행 취소 한 칸(edge.layer.set).
 */
import { useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { layerContributions, type LayerContribution } from '../loop/picture-contribution.ts'
import { transaction } from './editing.ts'
import { BLEND_LABEL, BLEND_MODES, DEFAULT_LAYER, isResultImageInput, layerEdges } from '../model/image-layers.ts'
import type { BlendMode, GraphNode, Project } from '../model/types.ts'

export function ImageLayersPanel({ project, node, store, onError }: { project: Project; node: GraphNode; store: DocumentStore; onError: (m: string) => void }) {
  // TRACE-01: 레이어마다 기여(측정) — 그 레이어를 빼고 같은 식·같은 합성으로 다시 그려 차이를 봄. 작품이 바뀌면 지난 값은 버림(그 작품의 값만 보임)
  const [contrib, setContrib] = useState<{ of: Project; rows: LayerContribution[] } | null>(null)
  const measured = contrib?.of === project ? new Map(contrib.rows.map((r) => [r.edgeId, r])) : null
  const port = node.ports.find((q) => isResultImageInput(node, q.id))
  if (!port) return null
  const list = layerEdges(project.composition.edges, project.composition.edgeOrder, node.id, port.id)
  if (list.length < 2) return null
  const run = (edgeId: string, args: { layer?: { mode: BlendMode; opacity: number }; move?: 1 | -1 }, label: string) => { const r = store.dispatch(transaction([{ type: 'edge.layer.set', args: { edgeId, ...args } }], label)); if (!r.ok) onError(r.error.message) }
  return <section className="image-layers" aria-label="그림 레이어">
    <h4>그림 레이어 {list.length}장 <small className="muted">(아래 → 위 · 맨 아래는 바탕)</small></h4>
    <button onClick={() => setContrib({ of: project, rows: layerContributions(project) })} title="레이어를 하나씩 빼고 같은 식으로 다시 그려, 결과 그림이 얼마나 달라지는지 재요(작품은 그대로)">레이어마다 기여 재기</button>
    <ol>{list.map((e, i) => {
      const src = project.composition.nodes[e.source.nodeId], b = e.layer ?? DEFAULT_LAYER, name = src?.label ?? e.source.nodeId
      return <li key={e.id} data-edge={e.id} data-mode={i === 0 ? 'base' : b.mode}>
        <b>{i + 1}. {name}</b>
        {i === 0 ? <span className="muted"> 바탕(덮기)</span> : <>
          <label> 방식<select aria-label={`${name} 합치는 방식`} value={b.mode} onChange={(ev) => run(e.id, { layer: { ...b, mode: ev.target.value as BlendMode } }, '레이어 방식 바꾸기')}>
            {BLEND_MODES.map((m) => <option key={m} value={m}>{BLEND_LABEL[m]}</option>)}</select></label>
        </>}
        <label> 불투명도<input aria-label={`${name} 불투명도`} type="number" min={0} max={100} step={1} key={`${e.id}/${b.opacity}`} defaultValue={Math.round(b.opacity * 100)}
          onBlur={(ev) => { const v = Number(ev.target.value); if (!Number.isFinite(v) || v < 0 || v > 100) { onError('불투명도는 0~100'); return } if (v / 100 !== b.opacity) run(e.id, { layer: { ...b, opacity: v / 100 } }, '레이어 불투명도 바꾸기') }} />%</label>
        <button aria-label={`${name} 아래로`} disabled={i === 0} onClick={() => run(e.id, { move: -1 }, '레이어 아래로')}>↓</button>
        <button aria-label={`${name} 위로`} disabled={i === list.length - 1} onClick={() => run(e.id, { move: 1 }, '레이어 위로')}>↑</button>
        {measured?.get(e.id) && <small className="muted" data-layer-contribution={measured.get(e.id)!.changedShare ?? ''} data-grade="measured" style={{ display: 'block' }}><b>측정</b> {measured.get(e.id)!.why}</small>}
      </li>
    })}</ol>
  </section>
}
