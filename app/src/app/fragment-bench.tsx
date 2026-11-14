import { useMemo, useState } from 'react'
import type { GraphNode, Project } from '../model/types.ts'
import type { LibraryItem } from '../loop/library.ts'
import { runFragment, socketKey, type AssemblyChoice, type FragmentEdits } from '../loop/cut.ts'
import { observeChange } from '../loop/ai-observe.ts'
import { conflictsOf, fillByRole, mappingFor, planPort, type PortPlan } from '../loop/port-plan.ts'
import { comparePort, type ComparedSeries, type PortComparison } from '../loop/port-compare.ts'
import { mapNumber, rangeText, type MapMode, type PortMapping, type RangeObs } from '../loop/port-map.ts'
import { environmentOf } from '../loop/port-run.ts'
import type { TrajectoryRecorder } from '../loop/trajectory.ts'
import { closureLine } from '../loop/closure.ts'
import { Sparkline } from './sparkline.tsx'
import { isJsBox } from '../loop/js-box.ts'
import { BenchJsEditor, BenchJsRecompute, recomputeJs, useJsRecompute } from './bench-js.tsx'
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
export function FragmentBench({ item, onPaste, onClose, project, onAssemble, recorder }: { item: LibraryItem; onPaste?: (edits: FragmentEdits) => void; onClose: () => void; /** PD-05: 지금 작품(이을 곳 찾기·전체 미리 돌려 보기) */ project?: Project; onAssemble?: (edits: FragmentEdits, choice: AssemblyChoice) => void
  /** PK-10: 지금 작품(B) 결과 화면의 궤적 기록기 — 있으면 B의 실제 바퀴·바깥 입력으로 관찰·미리 보기(없으면 앱 안에서 미리 돌림 — 그렇다고 표시) */ recorder?: TrajectoryRecorder | null }) {
  const obj = item.object!
  const nodes = useMemo(() => { try { return (JSON.parse(obj.ruleJson) as { nodes: GraphNode[] }).nodes } catch { return [] } }, [obj.ruleJson])
  const closure = useMemo(() => obj.closure ?? { sockets: [], outlets: [], state: [], bindings: [] } as unknown as NonNullable<typeof obj.closure>, [obj.closure])
  const [params, setParams] = useState<Record<string, Record<string, number>>>({}), [code, setCode] = useState<Record<string, string>>({})
  const [sockets, setSockets] = useState<Record<string, string>>({}), [useState0, setUseState] = useState(true)
  const [run, setRun] = useState<{ base: ReturnType<typeof runFragment>; edited: ReturnType<typeof runFragment> } | null>(null)
  const [js, setJs] = useState<Record<string, string>>({}), jsRun = useJsRecompute()
  const jsEdits = () => Object.fromEntries(Object.entries(js).filter(([id, t]) => t !== nodes.find((n) => n.id === id)?.js?.source))
  /** 다시 계산 결과가 어느 글·값으로 낸 것인지 표시(같으면 같은 글) */
  /** 4차: 어느 조각(item)인지도 넣음 — 다른 조각의 결과를 지금 조각 것으로 보이지 않게 · 고정 값 이름은 그 실행 때 것을 이 표시에서 읽음 */
  const runTag = (e: FragmentEdits) => JSON.stringify([e.params ?? {}, e.code ?? {}, e.js ?? {}, e.sockets ?? {}, e.useState ?? true, item.id])
  const edits = (): FragmentEdits => ({ params, code, ...(Object.keys(jsEdits()).length ? { js: jsEdits() } : {}), sockets: Object.fromEntries(Object.entries(sockets).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, Number(v)])), useState: useState0 })
  // PK-09: 뜯을 때 기록한 궤적이 있으면 "원래와 같은가"(고치지 않은 조각) + "고친 조각을 원래 입력으로"(고쳤을 때) — 돌려 볼 때만(평소 화면에 검증을 늘 띄우지 않음)
  const [fid, setFid] = useState<{ check: TrajectoryReplay; drive: TrajectoryReplay | null } | null>(null)
  const go = () => {
    const e = edits()
    setRun({ base: runFragment(obj.ruleJson, closure, obj.state ?? [], { useState: useState0 }), edited: runFragment(obj.ruleJson, closure, obj.state ?? [], e) })
    if (obj.trajectory) {
      const check = replayTrajectory(obj.trajectory, obj.ruleJson, closure, { legacyState: obj.state ?? [] })
      const touched = Object.values(e.params ?? {}).some((x) => Object.keys(x).length) || Object.keys(e.code ?? {}).length > 0 || Object.keys(e.sockets ?? {}).length > 0 || e.useState === false
      // 자유 코드만 고친 경우의 "고친 조각을 원래 입력으로"는 아래 "자유 코드로 다시 계산"이 맡는다(기록으로는 고친 글의 값을 알 수 없음)
      setFid({ check, drive: touched ? replayTrajectory(obj.trajectory, obj.ruleJson, closure, { edits: e, legacyState: obj.state ?? [] }) : null })
      // JS-BOX-REPLAY-02: 자유 코드가 든 조각이면 지금 글(고쳤으면 고친 글)을 상자에서 다시 계산 — 같은 입력·시각·출발 상태. 승인 안 한 글은 0(상자가 막음)
      if (nodes.some((n) => isJsBox(n))) {
        const traj = obj.trajectory
        jsRun.start((signal) => recomputeJs(traj, obj.ruleJson, closure, e, obj.state ?? [], signal), runTag(e))
      }
    } else { setFid(null); jsRun.clear() }
  }
  // PD-05·PK-10 어디에 다시 이을까(다른 작품 B로 이식): 잘린 입력 ← B의 출력 · 조각의 출력 → B의 입력. 기본은 안 이음(지어서 잇지 않음).
  // 후보는 분야·단위·형태가 맞는 것만, 역할·이름·의미 태그로 순서만 · 고르면 기본 Mapping(MAP-02 관찰 범위 → 받던 범위, 관찰 부족이면 그대로 + 확인 필요)을 보여 주고 고칠 수 있음
  const [sockPick, setSockPick] = useState<Record<string, string>>({}), [outPick, setOutPick] = useState<Record<string, string>>({})
  const [maps, setMaps] = useState<Record<string, PortMapping>>({})
  const env = useMemo(() => (project && recorder ? environmentOf(recorder, project) : null), [project, recorder])
  const plan = useMemo<PortPlan | null>(() => (project && onAssemble ? planPort(obj, project, { env }) : null), [project, onAssemble, obj, env])
  const [carry, setCarry] = useState<Record<string, boolean>>(() => Object.fromEntries((plan?.state ?? []).map((s) => [s.nodeId, s.carry])))
  const [whole, setWhole] = useState<{ facts: string[]; problems: string[] } | null>(null)
  const [cmp, setCmp] = useState<PortComparison | null>(null)
  const parse = (v: string | undefined) => { if (!v) return undefined; const i = v.lastIndexOf('.'); return { nodeId: v.slice(0, i), portId: v.slice(i + 1) } }
  const pick = (kind: 's' | 'o', key: string, v: string) => {
    (kind === 's' ? setSockPick : setOutPick)((x) => ({ ...x, [key]: v }))
    const m = plan && v ? mappingFor(plan, key, parse(v)!) : null
    setMaps((x) => { const n = { ...x }; if (m) n[key] = m; else delete n[key]; return n })
    setCmp(null); setWhole(null)
  }
  const choice = (): AssemblyChoice => ({
    sockets: Object.fromEntries(Object.entries(sockPick).filter(([, v]) => v).map(([k, v]) => [k, parse(v)!])),
    outlets: Object.fromEntries(Object.entries(outPick).filter(([, v]) => v).map(([k, v]) => [k, parse(v)!])),
    maps: Object.fromEntries(Object.entries(maps).filter(([k]) => sockPick[k] || outPick[k])),
    carry, ...(obj.trajectory?.end ? { records: obj.trajectory.end.state } : {}), ...(plan ? { lineage: plan.lineage } : {}),
  })
  const previewWhole = () => {
    if (!project || !plan) return
    try {
      const c = comparePort(project, obj, plan, edits(), choice(), { env }); setCmp(c)
      if (!c.after) { setWhole({ facts: [], problems: c.problems }); return }
      const seen = observeChange(project, c.after, 4); setWhole({ facts: seen.facts, problems: [...c.problems, ...seen.problems] })
    } catch (e) { setCmp(null); setWhole({ facts: [], problems: [e instanceof Error ? e.message : String(e)] }) }
  }
  const fill = plan ? fillByRole(plan) : null
  const doFill = () => { if (!fill) return; for (const [k, v] of Object.entries(fill.sockets ?? {})) pick('s', k, `${v.nodeId}.${v.portId}`); for (const [k, v] of Object.entries(fill.outlets ?? {})) pick('o', k, `${v.nodeId}.${v.portId}`) }
  const conflicts = plan ? conflictsOf(plan, choice()) : null
  const blocked = (cmp?.conflicts.blocked.length ?? 0) > 0
  const linked = Object.values(sockPick).filter(Boolean).length + Object.values(outPick).filter(Boolean).length
  const changed = Object.values(params).reduce((n, p) => n + Object.keys(p).length, 0) + Object.keys(code).length + Object.keys(jsEdits()).length
  return <section className="fragment-bench" aria-label="조각 작업대" data-testid="fragment-bench" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>조각 펼치기 · {item.name}</strong><button aria-label="작업대 닫기" onClick={onClose}>×</button></header>
    <p className="muted">{closureLine(closure)}{obj.cutOut?.length ? ` · 뜯을 때 자른 것 ${obj.cutOut.length}개` : ''}</p>
    <h3>안의 법칙 <span className="muted">값·식을 고쳐 보세요(원래 조각은 그대로)</span></h3>
    <ul className="bench-nodes">{nodes.map((n) => <li key={n.id}><b>{n.label}</b>
      {isJsBox(n) && <BenchJsEditor node={n} text={js[n.id] ?? n.js.source} onText={(t) => setJs((x) => ({ ...x, [n.id]: t }))} />}
      {n.code?.lang === 'expr' && <label className="bench-code">식<input aria-label={`${n.label} 식`} value={code[n.id] ?? n.code.source} onChange={(e) => setCode((c) => ({ ...c, [n.id]: e.target.value }))} spellCheck={false} /></label>}
      <span className="bench-params">{n.params.filter((q) => q.id !== 'seed').map((q) => <BenchParam key={q.id} label={`${n.label} ${q.label}`} name={q.label} min={q.min} max={q.max} value={params[n.id]?.[q.id] ?? q.base} onValue={(v) => setParams((p) => ({ ...p, [n.id]: { ...p[n.id], [q.id]: v } }))} />)}</span></li>)}</ul>
    {closure.sockets.length > 0 && <>
      <h3>잘린 입력 <span className="muted">비우면 0(안 이음) · 조절 입력만 숫자로 구동</span></h3>
      <ul className="bench-sockets">{closure.sockets.map((s) => <li key={socketKey(s.nodeId, s.portId)}><span>{s.label} <span className="muted">원래 {s.from}에서 · {s.domain}</span></span>
        {s.domain === 'control' ? <input type="number" step="any" aria-label={`${s.label} 고정 값`} placeholder="0" value={sockets[socketKey(s.nodeId, s.portId)] ?? ''} onChange={(e) => setSockets((x) => ({ ...x, [socketKey(s.nodeId, s.portId)]: e.target.value }))} /> : <span className="muted">숫자로 못 채움 — 붙인 뒤 구조에서 이어요</span>}</li>)}</ul>
    </>}
    {!!obj.state?.length && <label><input type="checkbox" checked={useState0} onChange={(e) => setUseState(e.target.checked)} />담은 그 순간 상태에서 시작({obj.state.map((s) => s.slot).join(', ')})</label>}
    <div className="start-actions"><button className="primary" onClick={go}>돌려 보기 {changed ? `· 고친 것 ${changed}개` : ''}</button>{onPaste && <button onClick={() => onPaste(edits())} title="고친 대로 지금 작품 구조에 새 노드로 붙여요(실행 취소 한 번). 결과·다른 매체에 잇는 건 구조에서">고친 대로 작품에 붙이기</button>}</div>
    {project && onAssemble && plan && <section className="bench-assemble" aria-label="어디에 다시 이을까" data-testid="bench-port">
      <h3>어디에 다시 이을까 <span className="muted">지금 작품의 다른 대상·매체 · 비우면 안 이음 · 범위는 {plan.gridB.from}로 잼</span></h3>
      {plan.warnings.map((w) => <p key={w} className="muted">{w}</p>)}
      {fill && fill.filled.length > 0 && <button onClick={doFill} title={fill.filled.join(' · ')}>역할·이름이 같은 곳으로 채우기 ({fill.filled.length})</button>}
      {plan.sockets.map((s) => <div key={s.key} className="bench-port-row" data-key={s.key}>
        <label>{s.socket.label} ← <select aria-label={`${s.socket.label} 받을 곳`} value={sockPick[s.key] ?? ''} onChange={(e) => pick('s', s.key, e.target.value)}><option value="">안 이음{s.need === 'optional' ? '(0)' : '(비어 있음)'}</option>{s.candidates.map((c) => <option key={`${c.nodeId}.${c.portId}`} value={`${c.nodeId}.${c.portId}`} title={[...c.match, ...(c.external ? ['바깥 입력(장치)'] : [])].join(' · ') || undefined}>{c.label}{c.unit === 'convert' ? ` (×${c.factor})` : ''}</option>)}</select></label>
        <small className="muted"> A에서 받던 범위 {rangeText(s.a)}{s.need === 'required' ? ` · ${s.needWhy}` : ''}{(() => { const c = s.candidates.find((x) => `${x.nodeId}.${x.portId}` === sockPick[s.key]) ?? (!sockPick[s.key] ? s.candidates.find((x) => x.match.length) : undefined); return c?.match.length ? ` · ${sockPick[s.key] ? '고른 곳' : '후보'} ${c.label}: ${c.match.join(', ')}` : '' })()}{!s.candidates.length ? ` · B에 이을 곳 없음${s.excluded.length ? `(${s.excluded.map((x) => `${x.label}: ${x.why}`).join(' · ')})` : ''}` : ''}</small>
        {maps[s.key] && <MapEditor m={maps[s.key]!} src={s.candidates.find((c) => `${c.nodeId}.${c.portId}` === sockPick[s.key])?.observed ?? null} dst={s.a} onChange={(m) => { setMaps((x) => ({ ...x, [s.key]: m })); setCmp(null) }} label={s.socket.label} />}
      </div>)}
      {plan.outlets.map((o) => <div key={o.key} className="bench-port-row" data-key={o.key}>
        <label>{o.label} → <select aria-label={`${o.label} 보낼 곳`} value={outPick[o.key] ?? ''} onChange={(e) => pick('o', o.key, e.target.value)}><option value="">안 보냄</option>{o.targets.map((t) => <option key={`${t.nodeId}.${t.portId}`} value={`${t.nodeId}.${t.portId}`} title={t.match.join(' · ') || undefined}>{t.label}{t.replaces ? ` (지금 ${t.replaces} 대신)` : ''}</option>)}</select></label>
        <small className="muted"> A에서 낸 범위 {rangeText(o.a)}{o.originalTo ? ` · 원래 ${o.originalTo}(으)로` : ''}{(() => { const t = o.targets.find((x) => `${x.nodeId}.${x.portId}` === outPick[o.key]); return t?.match.length ? ` · 고른 곳: ${t.match.join(', ')}` : '' })()}{o.excluded.length ? ` · 뺀 곳 ${o.excluded.length}개(${o.excluded[0]!.why})` : ''}</small>
        {maps[o.key] && <MapEditor m={maps[o.key]!} src={o.a} dst={o.targets.find((t) => `${t.nodeId}.${t.portId}` === outPick[o.key])?.observed ?? null} onChange={(m) => { setMaps((x) => ({ ...x, [o.key]: m })); setCmp(null) }} label={o.label} />}
      </div>)}
      {plan.state.length > 0 && <fieldset className="bench-port-state"><legend className="muted">붙일 때 상태(요소마다 따로)</legend>{plan.state.map((s) => <label key={s.nodeId} title={s.why}><input type="checkbox" disabled={s.available === 'none'} checked={!!carry[s.nodeId]} onChange={(e) => { setCarry((x) => ({ ...x, [s.nodeId]: e.target.checked })); setCmp(null) }} />{s.label}: {carry[s.nodeId] ? (s.available === 'exact' ? '뜯은 순간 상태에서(반올림 없음)' : '뜯을 때 담은 상태에서(0.0001 반올림)') : '처음부터'} <small className="muted">{s.why}</small></label>)}</fieldset>}
      {conflicts && (conflicts.required.length > 0 || conflicts.missing.length > 0) && <ul className="bench-port-conflicts" data-testid="bench-port-conflicts">{conflicts.required.map((c) => <li key={c.key} className="conflict">꼭 있어야 함: {c.label} — {c.why}</li>)}{conflicts.missing.map((c) => <li key={`m-${c.key}`} className="muted">{c.label}: {c.why}</li>)}</ul>}
      <div className="start-actions"><button disabled={!linked} onClick={previewWhole} title="붙이기 전에(작품은 그대로): 조각을 A의 원래 입력으로 돌린 기준선과 이 작품에 이었을 때를 나란히 + 작품 전체가 어떻게 바뀌나">전체 작품에서 미리 돌려 보기</button><button className="primary" disabled={!linked || blocked} onClick={() => onAssemble(edits(), choice())} title="고친 조각을 붙이고 고른 곳에 이어요(범위 바꾸기는 연결 위 식 노드로 보임) — 실행 취소 한 번">이렇게 붙이고 잇기</button></div>
      {cmp && <PortPreview c={cmp} />}
      {whole && <ul className="bench-whole" data-testid="bench-whole">{whole.problems.map((p) => <li key={p} className="conflict">{p}</li>)}{whole.facts.map((f) => <li key={f} className="muted">{f}</li>)}</ul>}
    </section>}
    {run && <div className="bench-run" data-testid="bench-run">
      {[...run.edited.problems, ...run.base.problems].filter((x, i, a) => a.indexOf(x) === i).map((p) => <p key={p} className="conflict" role="alert">{p}</p>)}
      {run.edited.outputs.length === 0 && !run.edited.problems.length && <p className="muted">이 조각만으로는 결과에 닿는 출력이 없어요(그림·소리를 내는 노드가 없음).</p>}
      {run.edited.outputs.map((o) => { const b = run.base.outputs.find((x) => x.id === o.id && x.what === o.what), same = !!b && b.values.every((v, i) => Math.abs(v - o.values[i]!) < 1e-6)
        return <div key={`${o.id}|${o.what}`} className="bench-series" data-what={o.what} data-same={same ? 'true' : 'false'}><span>{o.label} · {o.what}{same ? ' · 안 바뀜' : ''}</span>
          {b && <Sparkline values={b.values} width={200} height={28} label={`원래 ${o.what}`} />}<Sparkline values={o.values} width={200} height={28} label={`고친 ${o.what}`} /></div> })}
      <small className="muted">조각만 따로 {run.edited.startedFromState.length ? '담은 상태에서 ' : '처음부터 '}4초 돌린 근사(1/30초 간격) · 위 = 원래, 아래 = 고친 것</small>
      {nodes.some((n) => n.js) && <p className="muted" data-testid="bench-js-note">자유 코드가 든 조각이에요. 조각만 따로 4초 돌리는 위 칸에서는 자유 코드를 돌리지 않아 그 값이 0으로 나와요. 아래 "원래와 같은가"는 뜯을 때 실제로 나간 값(기록)으로 돌리고, "자유 코드로 다시 계산"은 지금 글을 상자에서 다시 돌려요{obj.trajectory ? '' : ' — 이 조각에는 뜯을 때의 기록이 없어 다시 계산도 할 수 없어요'}.</p>}
      {obj.trajectoryBroken && <p className="conflict" role="alert" data-testid="bench-trajectory-broken">원래 입력·상태 기록을 읽지 못했어요({obj.trajectoryBroken}) — 원래와 같은지 확인할 수 없어요(미검증)</p>}
      {!obj.trajectory && !obj.trajectoryBroken && <p className="muted" data-testid="bench-fidelity-none">이 조각에는 뜯을 때의 원래 입력·상태 기록이 없어 단독 실행이 원래와 같은지 확인할 수 없어요(미검증)</p>}
      {obj.trajectory && fid && <Fidelity fid={fid} traj={obj.trajectory} />}
      {obj.trajectory && <BenchJsRecompute r={jsRun.r} busy={jsRun.busy} error={jsRun.error} nodes={nodes} stale={!!jsRun.r && jsRun.tag !== runTag(edits())} fixedSockets={((): string[] => { const ran = jsRun.tag ? (JSON.parse(jsRun.tag) as [unknown, unknown, unknown, Record<string, number>])[3] : {}; return closure.sockets.filter((s) => ran[socketKey(s.nodeId, s.portId)] !== undefined).map((s) => s.label) })()} />}
    </div>}
  </section>
}

/** PK-09 원래와 같은가: 출력마다 구간 띠 + 수치 + 근거 · 담지 못한 구간 · 소리 같은 샘플 대조 · 고친 조각을 원래 입력으로 돌린 차이 */
/** CW-903(11-14): 작업대 값 칸도 Inspector·NumberField와 같은 뜻 — 범위 밖·숫자 아님은 반영하지 않고 이유를 보임(원래 값 그대로).
 * 전에는 범위 밖 값이 그대로 담겨, 붙일 때 명령 층이 'out-of-range'로 붙이기 전체를 거절했음(어느 칸 때문인지 작업대에서 안 보임). 치는 대로 바로 반영(작업대는 붙이기 전 초안이라 Undo는 붙인 한 번). */
function BenchParam({ label, name, min, max, value, onValue }: { label: string; name: string; min: number; max: number; value: number; onValue: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null), [left, setLeft] = useState<string | null>(null), [start, setStart] = useState<number | null>(null)
  // 4차(Codex): 빈칸도 이유를 말함(잘린 입력 고정 값의 "비우면 0"과 다름 — 여기 빈칸은 그대로) · Esc = 고치기 시작 전 값으로 되돌림
  const v = text === null ? value : Number(text), now = text === null ? null : text.trim() === '' ? '비우면 바뀌지 않아요' : !Number.isFinite(v) ? '숫자가 아니에요' : v < min || v > max ? `${min}~${max} 사이여야 해요` : null, bad = now ?? left
  return <label>{name}<input type="number" aria-label={label} step="any" min={min} max={max} aria-invalid={bad ? true : undefined} value={text ?? value}
    onChange={(e) => { const t = e.target.value, n = Number(t); if (start === null) setStart(value); setText(t); setLeft(null); if (t.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onValue(n) }}
    onBlur={() => { setLeft(now); setText(null); setStart(null) }} onKeyDown={(e) => { if (e.key === 'Escape' && (text !== null || left)) { e.stopPropagation(); if (start !== null && start !== value) onValue(start); setText(null); setLeft(null); setStart(null) } }} />
    {bad && <small className="conflict" role="status" data-testid="number-field-why">{name}: {bad} — 그대로 {value}</small>}</label>
}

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

const MODE_NAME: Record<MapMode, string> = { range: '범위 바꾸기', units: '단위만 바꾸기', none: '그대로' }
/** PK-10 연결 위 Mapping 펼치기(MAP-01): 기본이 왜 그런지 + 사람이 바로 고침. 붙이면 이 값 그대로 식 노드가 됨(구조에서 다시 고칠 수 있음) */
function MapEditor({ m, src, dst, onChange, label }: { m: PortMapping; src: RangeObs | null; dst: RangeObs | null; onChange: (m: PortMapping) => void; label: string }) {
  const set = (patch: Partial<PortMapping>) => onChange({ ...m, ...patch, basis: 'person', why: '사람이 고침' })
  const numIn = (k: 'inMin' | 'inMax' | 'outMin' | 'outMax' | 'factor', name: string) => <label>{name}<input type="number" step="any" aria-label={`${label} ${name}`} value={m[k]} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) set({ [k]: v }) }} /></label>
  return <div className="bench-map" data-testid="bench-map" data-mode={m.mode} data-basis={m.basis}>
    <small className="muted">보내는 쪽 {rangeText(src)} → 받는 쪽 {rangeText(dst)} · {m.why}</small>
    {m.flags.filter((f) => /확인 필요|차원/.test(f)).map((f) => <small key={f} className="conflict"> {f}</small>)}
    <label>바꾸기<select aria-label={`${label} 바꾸기`} value={m.mode} onChange={(e) => set({ mode: e.target.value as MapMode, ...(e.target.value === 'range' && src && dst ? { inMin: src.min, inMax: src.max, outMin: dst.min, outMax: dst.max } : {}) })}>{(['range', 'units', 'none'] as const).map((x) => <option key={x} value={x}>{MODE_NAME[x]}</option>)}</select></label>
    {m.mode === 'range' && <>{numIn('inMin', '들어오는 최소')}{numIn('inMax', '들어오는 최대')}{numIn('outMin', '내보낼 최소')}{numIn('outMax', '내보낼 최대')}<small className="muted"> 예: {src ? `${rangeText(src)} 중간 → ${mapNumber(m, (src.min + src.max) / 2).toPrecision(3)}` : ''}</small></>}
    {m.mode === 'units' && numIn('factor', '배율')}
  </div>
}
const vals = (xs: readonly (number | null)[]) => xs.map((v) => v ?? 0)
/** PK-10 미리 보기: 기준선(A 원래 입력) vs B — 출력마다 두 곡선 + 원시 수치(점수 없음). B가 받는 값의 전·후도 같은 방식 */
function PortPreview({ c }: { c: PortComparison }) {
  const row = (x: ComparedSeries, aName: string, bName: string) => <li key={x.key} data-key={x.key} data-ran={x.ran ? 'true' : 'false'} data-diverged={x.diff.divergedAt === null ? 'false' : 'true'}>
    <span>{x.label} · {x.note ?? (x.diff.compared === 0 ? '비교할 값 없음' : x.diff.divergedAt === null ? '같음' : `${x.diff.divergedAt.toFixed(2)}초부터 달라짐 · 최대 차 ${num(x.diff.maxAbs)} · RMS ${num(x.diff.rms)}`)}</span>
    <Sparkline values={vals(x.a)} width={200} height={24} label={`${aName} ${x.label}`} /><Sparkline values={vals(x.b)} width={200} height={24} label={`${bName} ${x.label}`} />
    <small className="muted">{aName} {rangeText(x.aRange)} · {bName} {rangeText(x.bRange)}</small>
  </li>
  return <section className="bench-port-preview" data-testid="bench-port-preview" aria-label="이식 미리 보기">
    <p className="muted">기준선: {c.baseline.grid}{c.baseline.reproducesA === true ? ' · A에서 난 것과 전 구간 같음(재현 검사)' : c.baseline.reproducesA === false ? ' · A에서 난 것과 다른 구간이 있음' : ''} · B: {c.bGrid} · 출발 상태는 양쪽 같게({c.start.map((s) => `${s.nodeId}: ${s.from === 'fresh' ? '처음부터' : s.from === 'rounded' ? '반올림 상태' : 'A 기록 시작 상태'}`).join(', ') || '상태 없음'}) — 붙이면 고른 대로(뜯은 순간 상태/처음부터) 시작</p>
    {c.conflicts.blocked.map((b) => <p key={b} className="conflict" role="alert">{b}</p>)}
    {c.warnings.map((w) => <p key={w} className="muted">{w}</p>)}
    <h4>조각의 출력 <span className="muted">위 = A의 원래 입력으로 · 아래 = B에 이었을 때</span></h4>
    <ul className="bench-port-outputs">{c.outputs.map((x) => row(x, '기준선', 'B에서'))}</ul>
    {c.targets.length > 0 && <><h4>B가 받는 값 <span className="muted">위 = 이식 전 · 아래 = 이식 후</span></h4><ul className="bench-port-targets">{c.targets.map((x) => row(x, '이식 전', '이식 후'))}</ul></>}
  </section>
}
