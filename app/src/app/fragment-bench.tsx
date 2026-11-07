import { useMemo, useState } from 'react'
import type { GraphNode } from '../model/types.ts'
import type { LibraryItem } from '../loop/library.ts'
import { runFragment, socketKey, type FragmentEdits } from '../loop/cut.ts'
import { closureLine } from '../loop/closure.ts'
import { Sparkline } from './loop-ui.tsx'

/**
 * PD-04 조각 작업대: 뜯은 조각을 **펼쳐서** 그 안의 실제 법칙(값·식)·잘린 입력(소켓)·담은 상태를 직접 바꾸고, 조각만 따로 돌려
 * 원래 조각과 실제 출력을 나란히 본다(같은 결과 바퀴 함수, 근사). 고친 대로 지금 작품에 붙일 수 있다(실행 취소 한 번).
 * 점수·추천 없음 — 무엇이 바뀌었는지만.
 */
export function FragmentBench({ item, onPaste, onClose }: { item: LibraryItem; onPaste?: (edits: FragmentEdits) => void; onClose: () => void }) {
  const obj = item.object!
  const nodes = useMemo(() => { try { return (JSON.parse(obj.ruleJson) as { nodes: GraphNode[] }).nodes } catch { return [] } }, [obj.ruleJson])
  const closure = obj.closure ?? { sockets: [], outlets: [], state: [], bindings: [] } as unknown as NonNullable<typeof obj.closure>
  const [params, setParams] = useState<Record<string, Record<string, number>>>({}), [code, setCode] = useState<Record<string, string>>({})
  const [sockets, setSockets] = useState<Record<string, string>>({}), [useState0, setUseState] = useState(true)
  const [run, setRun] = useState<{ base: ReturnType<typeof runFragment>; edited: ReturnType<typeof runFragment> } | null>(null)
  const edits = (): FragmentEdits => ({ params, code, sockets: Object.fromEntries(Object.entries(sockets).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, Number(v)])), useState: useState0 })
  const go = () => setRun({ base: runFragment(obj.ruleJson, closure, obj.state ?? [], { useState: useState0 }), edited: runFragment(obj.ruleJson, closure, obj.state ?? [], edits()) })
  const changed = Object.values(params).reduce((n, p) => n + Object.keys(p).length, 0) + Object.keys(code).length
  return <section className="fragment-bench" aria-label="조각 작업대" data-testid="fragment-bench" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>조각 펼치기 · {item.name}</strong><button aria-label="작업대 닫기" onClick={onClose}>×</button></header>
    <p className="muted">{closureLine(closure)}{obj.cutOut?.length ? ` · 뜯을 때 자른 것 ${obj.cutOut.length}개` : ''}</p>
    <h3>안의 법칙 <span className="muted">값·식을 고쳐 보세요(원래 조각은 그대로)</span></h3>
    <ul className="bench-nodes">{nodes.map((n) => <li key={n.id}><b>{n.label}</b>
      {n.code?.lang === 'expr' && <label className="bench-code">식<input aria-label={`${n.label} 식`} value={code[n.id] ?? n.code.source} onChange={(e) => setCode((c) => ({ ...c, [n.id]: e.target.value }))} spellCheck={false} /></label>}
      <span className="bench-params">{n.params.filter((q) => q.id !== 'seed').map((q) => <label key={q.id}>{q.label}<input type="number" aria-label={`${n.label} ${q.label}`} step="any" min={q.min} max={q.max} value={params[n.id]?.[q.id] ?? q.base} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setParams((p) => ({ ...p, [n.id]: { ...p[n.id], [q.id]: v } })) }} /></label>)}</span></li>)}</ul>
    {closure.sockets.length > 0 && <>
      <h3>잘린 입력 <span className="muted">비우면 0(안 이음) · 조절 입력만 숫자로 구동</span></h3>
      <ul className="bench-sockets">{closure.sockets.map((s) => <li key={socketKey(s.nodeId, s.portId)}><span>{s.label} <span className="muted">원래 {s.from}에서 · {s.domain}</span></span>
        {s.domain === 'control' ? <input type="number" step="any" aria-label={`${s.label} 고정 값`} placeholder="0" value={sockets[socketKey(s.nodeId, s.portId)] ?? ''} onChange={(e) => setSockets((x) => ({ ...x, [socketKey(s.nodeId, s.portId)]: e.target.value }))} /> : <span className="muted">숫자로 못 채움 — 붙인 뒤 구조에서 이어요</span>}</li>)}</ul>
    </>}
    {!!obj.state?.length && <label><input type="checkbox" checked={useState0} onChange={(e) => setUseState(e.target.checked)} />담은 그 순간 상태에서 시작({obj.state.map((s) => s.slot).join(', ')})</label>}
    <div className="start-actions"><button className="primary" onClick={go}>돌려 보기 {changed ? `· 고친 것 ${changed}개` : ''}</button>{onPaste && <button onClick={() => onPaste(edits())} title="고친 대로 지금 작품 구조에 새 노드로 붙여요(실행 취소 한 번). 결과·다른 매체에 잇는 건 구조에서">고친 대로 작품에 붙이기</button>}</div>
    {run && <div className="bench-run" data-testid="bench-run">
      {[...run.edited.problems, ...run.base.problems].filter((x, i, a) => a.indexOf(x) === i).map((p) => <p key={p} className="conflict" role="alert">{p}</p>)}
      {run.edited.outputs.length === 0 && !run.edited.problems.length && <p className="muted">이 조각만으로는 결과에 닿는 출력이 없어요(그림·소리를 내는 노드가 없음).</p>}
      {run.edited.outputs.map((o) => { const b = run.base.outputs.find((x) => x.id === o.id && x.what === o.what), same = !!b && b.values.every((v, i) => Math.abs(v - o.values[i]!) < 1e-6)
        return <div key={`${o.id}|${o.what}`} className="bench-series" data-what={o.what} data-same={same ? 'true' : 'false'}><span>{o.label} · {o.what}{same ? ' · 안 바뀜' : ''}</span>
          {b && <Sparkline values={b.values} width={200} height={28} label={`원래 ${o.what}`} />}<Sparkline values={o.values} width={200} height={28} label={`고친 ${o.what}`} /></div> })}
      <small className="muted">조각만 따로 {run.edited.startedFromState.length ? '담은 상태에서 ' : '처음부터 '}4초 돌린 근사(1/30초 간격) · 위 = 원래, 아래 = 고친 것</small>
    </div>}
  </section>
}
