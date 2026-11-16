/**
 * WEK-01 배운 대응 노드의 Inspector — Wekinator식 고리를 한 칸에서: 시연 패드로 입력을 보여 주고 · 출력 목표를 정해 "예 기록" · "학습" · 실행(패드를 움직이면 배운 값).
 * 뜯기·고치기: 예 표(입력·출력 숫자를 직접 고침·지움) · 학습 방식/이웃 수/숨은 칸/시드 · **학습 결과(가중치) 글로 직접 고치기** · 대응 표(보기용).
 * 모든 바꿈 = 명령 node.wek.set 한 번 = 실행 취소 한 칸. 예가 바뀌면 학습 결과는 빠지고 "다시 학습"이라 말함(낡은 가중치로 움직이는 척 안 함).
 */
import { useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { WEK_ALGOS, WEK_ALGO_LABEL, WEK_LIMITS, type WekSpec } from '../model/wek.ts'
import { transaction } from './editing.ts'
import { wekEdit, wekRecord, wekRemove, wekRun, wekSetModel, wekSettings, wekTable, wekTrained } from '../loop/wek-learn.ts'
import { pointerAxis, pointerConnectOps, pointerInputs } from '../loop/pointer-input.ts'

const f3 = (v: number) => (Number.isFinite(v) ? v.toFixed(3) : '0.000')
interface Props { node: GraphNode & { wek: WekSpec }; project: Project; store: DocumentStore; onError: (m: string) => void }
export function WekEditor({ node, project, store, onError }: Props) {
  const spec = node.wek, c = project.composition
  const pad = useSyncExternalStore(pointerInputs.subscribe, () => pointerInputs.now)
  const [target, setTarget] = useState('0.5')
  const [modelText, setModelText] = useState<string | null>(null)
  const set = (r: { ok: true; spec: WekSpec } | { ok: false; why: string }, label: string) => {
    if (!r.ok) { onError(r.why); return false }
    const d = store.dispatch(transaction([{ type: 'node.wek.set', args: { nodeId: node.id, wek: r.spec } }], label))
    if (!d.ok) { onError(d.error.message); return false }
    return true
  }
  const padIn = (['x', 'y'] as const).every((ax) => c.edgeOrder.some((e) => { const d = c.edges[e]!; return d.target.nodeId === node.id && d.target.portId === ax && pointerAxis(c.nodes[d.source.nodeId]) === ax }))
  const connectPad = () => {
    const pos = project.layout.nodes[node.id] ?? { x: 0, y: 0 }
    const ops = pointerConnectOps(project, node.id, { x: `node-pad-x-${node.id}`, y: `node-pad-y-${node.id}` }, { x: pos.x - 240, y: pos.y })
    if (!ops.length) return
    const r = store.dispatch(transaction(ops, '시연 패드를 입력으로 잇기')); if (!r.ok) onError(r.error.message)
  }
  const xy = pad ? [pad.x, pad.y] : [0, 0]
  const trained = !!spec.model && spec.model.n === spec.examples.length && spec.model.algo === spec.algo
  const out = trained ? wekRun(spec, xy) : 0
  const table = trained ? wekTable(spec, 5) : null
  const record = () => { const y = Number(target); if (!target.trim() || !Number.isFinite(y)) { onError('출력 목표에 숫자를 넣어 주세요'); return } if (!pad) { onError('먼저 패드 위에 마우스를 올려 입력을 보여 주세요'); return } set(wekRecord(spec, xy, y), '배운 대응: 예 기록') }
  const onPad = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); pointerInputs.set((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) }
  // CW-906 키보드 대안: 화살표로 패드 자리 옮기기(마우스와 같은 입력)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.shiftKey ? 0.01 : 0.05, cur = pointerInputs.now ?? { x: 0.5, y: 0.5 }
    const mv: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }
    const m = mv[e.key]; if (!m) return
    e.preventDefault(); pointerInputs.set(cur.x + m[0], cur.y + m[1])
  }
  const num = (v: string, fallback: number) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : fallback)
  return <div className="inspector-code inspector-wek" data-testid="wek" data-wek-trained={trained} data-wek-n={spec.examples.length} data-wek-out={f3(out)} data-wek-pad={padIn}>
    <p className="muted">예를 보여 주면 배워서 대응해요(Wekinator식 · 사람이 고르는 학습 — 점수로 거르지 않음). 예·가중치는 모두 작품 안 숫자예요.</p>
    <label>학습 방식<select aria-label="학습 방식" value={spec.algo} onChange={(e) => set(wekSettings(spec, { algo: e.target.value as WekSpec['algo'] }), '배운 대응: 방식 바꾸기')}>
      {WEK_ALGOS.map((a) => <option key={a} value={a}>{WEK_ALGO_LABEL[a]}</option>)}</select></label>
    {!padIn && <button onClick={connectPad} title="패드 가로·세로를 이 노드의 입력 1·2에 이음(실행 취소 한 칸)">시연 패드를 입력으로 잇기</button>}
    <div className="wek-pad" data-testid="wek-pad" role="application" aria-label="시연 패드" aria-description="마우스로 움직이거나, 초점을 두고 화살표 키(Shift = 작게)로 자리를 옮겨요" tabIndex={0}
      onKeyDown={onKey} onPointerMove={onPad} onPointerDown={onPad} onPointerLeave={() => pointerInputs.leave()}
      style={{ position: 'relative', width: 200, height: 120, border: '1px solid currentColor', borderRadius: 6, cursor: 'crosshair', touchAction: 'none' }}>
      {spec.examples.map((e, i) => <span key={i} title={`예 ${i + 1}: ${e.y}`} style={{ position: 'absolute', left: `${(e.x[0] ?? 0) * 100}%`, top: `${(e.x[1] ?? 0) * 100}%`, transform: 'translate(-50%,-50%)', fontSize: 10 }}>●{i + 1}</span>)}
      {pad && <span aria-hidden="true" style={{ position: 'absolute', left: `${pad.x * 100}%`, top: `${pad.y * 100}%`, transform: 'translate(-50%,-50%)' }}>＋</span>}
    </div>
    <p role="status" data-testid="wek-now">{pad ? `패드 ${f3(pad.x)} · ${f3(pad.y)}${pointerInputs.inside ? '' : '(패드 밖 — 마지막 자리)'}` : '패드에 마우스를 올려 보세요'} → {trained ? `배운 값 ${f3(out)}` : '학습 안 됨'}</p>
    <div className="control-row"><label>출력 목표<input aria-label="출력 목표" type="number" step="0.01" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
      <button onClick={record} disabled={spec.examples.length >= WEK_LIMITS.examples}>예 기록</button>
      <button onClick={() => set(wekTrained(spec), '배운 대응: 학습')} disabled={!spec.examples.length}>학습</button></div>
    <p className={trained ? undefined : 'muted'} data-testid="wek-status">{trained ? `학습됨 · 예 ${spec.examples.length}개 · ${WEK_ALGO_LABEL[spec.algo]}` : spec.examples.length ? '예가 바뀌었어요 — 다시 학습을 누르세요(지금은 0을 냄)' : '예가 없어요'}</p>
    {spec.examples.length > 0 && <table className="wek-examples"><thead><tr><th>#</th>{Array.from({ length: spec.inputs }, (_, i) => <th key={i}>입력 {i + 1}</th>)}<th>출력</th><th /></tr></thead><tbody>
      {spec.examples.map((e, i) => <tr key={`${i}/${e.x.join(',')}/${e.y}`}><td>{i + 1}</td>
        {e.x.map((v, k) => <td key={k}><input aria-label={`예 ${i + 1} 입력 ${k + 1}`} type="number" step="0.01" defaultValue={v} onBlur={(ev) => { const n = num(ev.target.value, v); if (n !== v) set(wekEdit(spec, i, { x: e.x.map((q, j) => (j === k ? n : q)) }), '배운 대응: 예 고치기') }} /></td>)}
        <td><input aria-label={`예 ${i + 1} 출력`} type="number" step="0.01" defaultValue={e.y} onBlur={(ev) => { const n = num(ev.target.value, e.y); if (n !== e.y) set(wekEdit(spec, i, { y: n }), '배운 대응: 예 고치기') }} /></td>
        <td><button aria-label={`예 ${i + 1} 지우기`} onClick={() => set(wekRemove(spec, i), '배운 대응: 예 지우기')}>×</button></td></tr>)}
    </tbody></table>}
    <details><summary>학습 설정 · 학습 결과(가중치) 직접 고치기</summary>
      <div className="control-row">
        <label>이웃 수<input aria-label="이웃 수" type="number" min={1} max={WEK_LIMITS.k} key={`k${spec.k}`} defaultValue={spec.k} onBlur={(e) => { const k = num(e.target.value, spec.k); if (k !== spec.k) set(wekSettings(spec, { k }), '배운 대응: 이웃 수') }} /></label>
        <label>숨은 칸<input aria-label="숨은 칸" type="number" min={1} max={WEK_LIMITS.hidden} key={`h${spec.hidden}`} defaultValue={spec.hidden} onBlur={(e) => { const hidden = num(e.target.value, spec.hidden); if (hidden !== spec.hidden) set(wekSettings(spec, { hidden }), '배운 대응: 숨은 칸') }} /></label>
        <label>시드<input aria-label="학습 시드" type="number" min={0} key={`s${spec.seed}`} defaultValue={spec.seed} onBlur={(e) => { const seed = num(e.target.value, spec.seed); if (seed !== spec.seed) set(wekSettings(spec, { seed }), '배운 대응: 시드') }} /></label>
      </div>
      <textarea aria-label="학습 결과(가중치)" rows={5} spellCheck={false} value={modelText ?? JSON.stringify(spec.model ?? null)} onChange={(e) => setModelText(e.target.value)} />
      <button disabled={modelText === null} onClick={() => { let m: unknown; try { m = JSON.parse(modelText ?? 'null') } catch { onError('가중치 글을 읽을 수 없어요(JSON)'); return } if (set(wekSetModel(spec, m), '배운 대응: 가중치 직접 고치기')) setModelText(null) }}>가중치 적용</button>
      {table && <table className="wek-map" aria-label="대응 표"><tbody>{table.v.map((row, j) => <tr key={j}>{row.map((v, i) => <td key={i} title={`입력 ${f3(table.xs[i]!)} · ${f3(table.ys[j]!)}`}>{v.toFixed(2)}</td>)}</tr>)}</tbody></table>}
    </details>
  </div>
}
