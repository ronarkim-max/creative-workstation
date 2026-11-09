import { useMemo, useState } from 'react'
import type { GraphNode, Project } from '../model/types.ts'
import type { LibraryItem } from '../loop/library.ts'
import { assemblyTargets, buildAssembly, fragmentOutlets, runFragment, socketKey, type AssemblyChoice, type FragmentEdits } from '../loop/cut.ts'
import { suggestBindings } from '../loop/bindings.ts'
import { observeChange } from '../loop/ai-observe.ts'
import { closureLine } from '../loop/closure.ts'
import { Sparkline } from './loop-ui.tsx'
import { replayTrajectory, type AudioSegment, type Grade, type Segment, type TrajectoryReplay } from '../loop/trajectory.ts'

const GRADE_NAME: Record<Grade, string> = { EXACT: '정확 재현', BOUNDED: '근사(허용치 안)', DIVERGED: '달라짐', UNVERIFIED: '미검증' }
const GRADE_COLOR: Record<Grade, string> = { EXACT: '#3f9f6f', BOUNDED: '#9aae45', DIVERGED: '#d0623a', UNVERIFIED: '#8a8a8a' }
const num = (v: number | null) => (v === null ? '—' : v === 0 ? '0' : v.toExponential(1))
/** PK-09 구간 띠: 시간 비율대로 등급 칸(색 + 글 — 색만으로 뜻을 싣지 않음) */
function GradeStrip({ segs, from, to, label }: { segs: readonly { a: number; b: number; grade: Grade; title: string }[]; from: number; to: number; label: string }) {
  const span = Math.max(1e-9, to - from)
  return <span className="bench-strip" role="img" aria-label={label} style={{ display: 'flex', width: 200, height: 10, border: '1px solid var(--line, #555)' }}>
    {segs.map((s, i) => <span key={i} data-grade={s.grade} title={s.title} style={{ flex: `${Math.max(0.002, (s.b - s.a) / span)} 0 0`, background: GRADE_COLOR[s.grade], backgroundImage: s.grade === 'UNVERIFIED' ? 'repeating-linear-gradient(45deg, transparent 0 3px, rgba(0,0,0,.35) 3px 5px)' : undefined }} />)}
  </span>
}
const segText = (s: Segment) => `${GRADE_NAME[s.grade]} ${s.from.toFixed(2)}–${s.to.toFixed(2)}초${s.grade !== 'EXACT' && s.maxAbs !== null ? ` · 최대 차 ${num(s.maxAbs)}` : ''} · 근거 ${s.evidence}${s.warnings.length ? ` · ${s.warnings.join(' · ')}` : ''}`
const audioText = (s: AudioSegment, sr: number) => `${GRADE_NAME[s.grade]} 샘플 ${s.fromSample}–${s.toSample}(${((s.toSample - s.fromSample) / sr * 1000).toFixed(0)}ms)${s.grade !== 'EXACT' && s.maxAbs !== null ? ` · 최대 차 ${num(s.maxAbs)}` : ''}${s.warnings.length ? ` · ${s.warnings.join(' · ')}` : ''}`

/**
 * PD-04 조각 작업대: 뜯은 조각을 **펼쳐서** 그 안의 실제 법칙(값·식)·잘린 입력(소켓)·담은 상태를 직접 바꾸고, 조각만 따로 돌려
 * 원래 조각과 실제 출력을 나란히 본다(같은 결과 바퀴 함수, 근사). 고친 대로 지금 작품에 붙일 수 있다(실행 취소 한 번).
 * 점수·추천 없음 — 무엇이 바뀌었는지만.
 */
export function FragmentBench({ item, onPaste, onClose, project, onAssemble }: { item: LibraryItem; onPaste?: (edits: FragmentEdits) => void; onClose: () => void; /** PD-05: 지금 작품(이을 곳 찾기·전체 미리 돌려 보기) */ project?: Project; onAssemble?: (edits: FragmentEdits, choice: AssemblyChoice) => void }) {
  const obj = item.object!
  const nodes = useMemo(() => { try { return (JSON.parse(obj.ruleJson) as { nodes: GraphNode[] }).nodes } catch { return [] } }, [obj.ruleJson])
  const closure = useMemo(() => obj.closure ?? { sockets: [], outlets: [], state: [], bindings: [] } as unknown as NonNullable<typeof obj.closure>, [obj.closure])
  const [params, setParams] = useState<Record<string, Record<string, number>>>({}), [code, setCode] = useState<Record<string, string>>({})
  const [sockets, setSockets] = useState<Record<string, string>>({}), [useState0, setUseState] = useState(true)
  const [run, setRun] = useState<{ base: ReturnType<typeof runFragment>; edited: ReturnType<typeof runFragment> } | null>(null)
  const edits = (): FragmentEdits => ({ params, code, sockets: Object.fromEntries(Object.entries(sockets).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, Number(v)])), useState: useState0 })
  // PK-09: 뜯을 때 기록한 궤적이 있으면 "원래와 같은가"(고치지 않은 조각) + "고친 조각을 원래 입력으로"(고쳤을 때) — 돌려 볼 때만(평소 화면에 검증을 늘 띄우지 않음)
  const [fid, setFid] = useState<{ check: TrajectoryReplay; drive: TrajectoryReplay | null } | null>(null)
  const go = () => {
    const e = edits()
    setRun({ base: runFragment(obj.ruleJson, closure, obj.state ?? [], { useState: useState0 }), edited: runFragment(obj.ruleJson, closure, obj.state ?? [], e) })
    if (obj.trajectory) {
      const check = replayTrajectory(obj.trajectory, obj.ruleJson, closure, { legacyState: obj.state ?? [] })
      const touched = Object.values(e.params ?? {}).some((x) => Object.keys(x).length) || Object.keys(e.code ?? {}).length > 0 || Object.keys(e.sockets ?? {}).length > 0 || e.useState === false
      setFid({ check, drive: touched ? replayTrajectory(obj.trajectory, obj.ruleJson, closure, { edits: e, legacyState: obj.state ?? [] }) : null })
    } else setFid(null)
  }
  // PD-05 어디에 다시 이을까: 잘린 입력 ← 지금 작품의 같은 분야 출력 · 조각의 출력 → 지금 작품의 입력. 기본은 안 이음(지어서 잇지 않음)
  const [sockPick, setSockPick] = useState<Record<string, string>>({}), [outPick, setOutPick] = useState<Record<string, string>>({})
  const binds = useMemo(() => project ? suggestBindings(closure, project) : [], [project, closure])
  const outlets = useMemo(() => fragmentOutlets(obj.ruleJson), [obj.ruleJson]), targets = useMemo(() => project ? assemblyTargets(project) : [], [project])
  const [whole, setWhole] = useState<{ facts: string[]; problems: string[] } | null>(null)
  const parse = (v: string | undefined) => { if (!v) return undefined; const i = v.lastIndexOf('.'); return { nodeId: v.slice(0, i), portId: v.slice(i + 1) } }
  const choice = (): AssemblyChoice => ({ sockets: Object.fromEntries(Object.entries(sockPick).filter(([, v]) => v).map(([k, v]) => [k, parse(v)!])), outlets: Object.fromEntries(Object.entries(outPick).filter(([, v]) => v).map(([k, v]) => [k, parse(v)!])) })
  const previewWhole = () => {
    if (!project) return
    try { const a = buildAssembly(project, obj.ruleJson, edits(), closure, choice(), 'preview', obj.state ?? []); const seen = observeChange(project, a.after, 4); setWhole({ facts: seen.facts, problems: seen.problems }) }
    catch (e) { setWhole({ facts: [], problems: [e instanceof Error ? e.message : String(e)] }) }
  }
  const linked = Object.values(sockPick).filter(Boolean).length + Object.values(outPick).filter(Boolean).length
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
    {project && onAssemble && <section className="bench-assemble" aria-label="어디에 다시 이을까">
      <h3>어디에 다시 이을까 <span className="muted">지금 작품의 다른 대상·매체 · 비우면 안 이음</span></h3>
      {binds.filter((b) => b.socket.domain === 'control').map((b) => { const k = socketKey(b.socket.nodeId, b.socket.portId); return <label key={k}>{b.socket.label} ← <select aria-label={`${b.socket.label} 받을 곳`} value={sockPick[k] ?? ''} onChange={(e) => setSockPick((x) => ({ ...x, [k]: e.target.value }))}><option value="">안 이음(0)</option>{b.candidates.map((c) => <option key={`${c.nodeId}.${c.portId}`} value={`${c.nodeId}.${c.portId}`}>{c.label}{c.unit === 'convert' ? ` (×${c.factor})` : ''}</option>)}</select></label> })}
      {outlets.map((o) => { const k = `${o.nodeId}.${o.portId}`; return <label key={k}>{o.label} → <select aria-label={`${o.label} 보낼 곳`} value={outPick[k] ?? ''} onChange={(e) => setOutPick((x) => ({ ...x, [k]: e.target.value }))}><option value="">안 보냄</option>{targets.map((t) => <option key={`${t.nodeId}.${t.portId}`} value={`${t.nodeId}.${t.portId}`}>{t.label}{t.replaces ? ` (지금 ${t.replaces} 대신)` : ''}</option>)}</select></label> })}
      <div className="start-actions"><button disabled={!linked} onClick={previewWhole}>전체 작품에서 미리 돌려 보기</button><button className="primary" disabled={!linked} onClick={() => onAssemble(edits(), choice())} title="고친 조각을 붙이고 고른 곳에 이어요 — 실행 취소 한 번">이렇게 붙이고 잇기</button></div>
      {whole && <ul className="bench-whole" data-testid="bench-whole">{whole.problems.map((p) => <li key={p} className="conflict">{p}</li>)}{whole.facts.map((f) => <li key={f} className="muted">{f}</li>)}</ul>}
    </section>}
    {run && <div className="bench-run" data-testid="bench-run">
      {[...run.edited.problems, ...run.base.problems].filter((x, i, a) => a.indexOf(x) === i).map((p) => <p key={p} className="conflict" role="alert">{p}</p>)}
      {run.edited.outputs.length === 0 && !run.edited.problems.length && <p className="muted">이 조각만으로는 결과에 닿는 출력이 없어요(그림·소리를 내는 노드가 없음).</p>}
      {run.edited.outputs.map((o) => { const b = run.base.outputs.find((x) => x.id === o.id && x.what === o.what), same = !!b && b.values.every((v, i) => Math.abs(v - o.values[i]!) < 1e-6)
        return <div key={`${o.id}|${o.what}`} className="bench-series" data-what={o.what} data-same={same ? 'true' : 'false'}><span>{o.label} · {o.what}{same ? ' · 안 바뀜' : ''}</span>
          {b && <Sparkline values={b.values} width={200} height={28} label={`원래 ${o.what}`} />}<Sparkline values={o.values} width={200} height={28} label={`고친 ${o.what}`} /></div> })}
      <small className="muted">조각만 따로 {run.edited.startedFromState.length ? '담은 상태에서 ' : '처음부터 '}4초 돌린 근사(1/30초 간격) · 위 = 원래, 아래 = 고친 것</small>
      {obj.trajectoryBroken && <p className="conflict" role="alert" data-testid="bench-trajectory-broken">원래 입력·상태 기록을 읽지 못했어요({obj.trajectoryBroken}) — 원래와 같은지 확인할 수 없어요(미검증)</p>}
      {!obj.trajectory && !obj.trajectoryBroken && <p className="muted" data-testid="bench-fidelity-none">이 조각에는 뜯을 때의 원래 입력·상태 기록이 없어 단독 실행이 원래와 같은지 확인할 수 없어요(미검증)</p>}
      {obj.trajectory && fid && <Fidelity fid={fid} traj={obj.trajectory} />}
    </div>}
  </section>
}

/** PK-09 원래와 같은가: 출력마다 구간 띠 + 수치 + 근거 · 담지 못한 구간 · 소리 같은 샘플 대조 · 고친 조각을 원래 입력으로 돌린 차이 */
function Fidelity({ fid, traj }: { fid: { check: TrajectoryReplay; drive: TrajectoryReplay | null }; traj: NonNullable<NonNullable<LibraryItem['object']>['trajectory']> }) {
  const { check, drive } = fid, from = traj.window.from, to = traj.window.to
  return <section className="bench-fidelity" data-testid="bench-fidelity" aria-label="원래와 같은가" data-mode={check.mode}>
    <h3>원래와 같은가 <span className="muted">조각만 따로 · 뜯을 때의 시각·간격·입력·상태로 {from.toFixed(2)}–{to.toFixed(2)}초 · 허용치 {check.tolerance}</span></h3>
    {check.problems.map((p) => <p key={p} className="conflict" role="alert">{p}</p>)}
    {check.warnings.map((w) => <p key={w} className="conflict">{w}</p>)}
    <ul className="bench-fidelity-outputs">{check.outputs.map((o) => <li key={o.key} data-key={o.key} data-worst={o.worst}>
      <span>{o.label} · <b>{o.worst === 'EXACT' ? '전 구간 정확 재현' : o.divergedAt !== null ? `${o.divergedAt.toFixed(2)}초부터 달라짐` : GRADE_NAME[o.worst]}</b></span>
      <GradeStrip label={`${o.label} 구간별 재현`} from={from} to={to} segs={o.segments.map((s) => ({ a: s.from, b: s.to, grade: s.grade, title: segText(s) }))} />
      <small className="muted">{o.segments.map(segText).join(' / ')}</small>
    </li>)}</ul>
    {traj.unknown.length > 0 && <ul className="bench-fidelity-unknown">{traj.unknown.map((u, i) => <li key={i} className="muted" data-grade="UNVERIFIED">담지 못한 구간 {u.from.toFixed(2)}–{u.to.toFixed(2)}초: {u.why}</li>)}</ul>}
    {traj.audio.filter((a) => a.fidelity).map((a) => { const f = a.fidelity!; return <div key={a.voiceId} className="bench-fidelity-audio" data-voice={a.voiceId}>
      <span>소리 {a.voiceId} · 같은 샘플 대조(탭) · 원래 RMS {f.original.rms.toFixed(4)} / 다시 그림 {f.replay.rms.toFixed(4)}{f.gain !== null ? ` · 세기 비 ×${f.gain.toFixed(3)}` : ''}</span>
      <GradeStrip label={`소리 ${a.voiceId} 구간별 재현`} from={a.window.startSample} to={a.window.endSample} segs={f.segments.map((s) => ({ a: s.fromSample, b: s.toSample, grade: s.grade, title: audioText(s, a.window.sampleRate) }))} />
      {f.why.map((w) => <small key={w} className="muted">{w}</small>)}
    </div> })}
    {traj.limits.length > 0 && <details><summary className="muted">이 기록이 담지 않는 것</summary><ul>{traj.limits.map((l) => <li key={l} className="muted">{l}</li>)}</ul></details>}
    {drive && <div className="bench-fidelity-drive" data-testid="bench-fidelity-drive"><b>고친 조각을 원래 입력으로 돌림</b> <span className="muted">(재현 검사 아님 — 고쳐서 생긴 차이)</span>
      <ul>{drive.outputs.map((o) => { const d = o.segments.reduce((m, s) => Math.max(m, s.maxAbs ?? 0), 0); return <li key={o.key} data-key={o.key}>{o.label}: {o.divergedAt !== null ? `${o.divergedAt.toFixed(2)}초부터 달라짐 · 최대 차 ${num(d)}` : d > 0 ? `허용치 안 차이(최대 ${num(d)})` : '원래와 같음'}</li> })}</ul>
    </div>}
  </section>
}
