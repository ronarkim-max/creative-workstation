import { useMemo, useState } from 'react'
import type { Project } from '../model/types.ts'
import type { PickedItem, Version } from '../loop/branch.ts'
import type { SimLive } from '../loop/sim-live.ts'
import type { TrajectoryRecorder } from '../loop/trajectory.ts'
import { adoptNeeds, adoptPlan, touchedBy, type AdoptItem } from '../loop/adopt-plan.ts'
import { ADOPT_MODES, compareAdoption, type AdoptComparison, type AdoptGrade, type AdoptMode, type AdoptSegment } from '../loop/adopt-compare.ts'
import { adoptedDoc, conflictsIn, measureContribution, segmentPick, type Contribution } from '../loop/adopt-apply.ts'

/** 버전에서 고른 것만 원래 작품으로. 원래 작품에서도 그새 바뀐 값이면 확인을 한 번 더 받는다. */
export type BringResult = { status: 'applied'; message: string } | { status: 'confirm'; message: string } | { status: 'error'; message: string }

const num = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3))
const KIND: Record<PickedItem['kind'], string> = { param: '값', code: '식', rename: '이름', 'node-add': '노드 더함', 'node-remove': '노드 뺌', 'edge-add': '연결 더함', 'edge-remove': '연결 뺌', segment: '궤적 구간' }
const GRADE: Record<AdoptGrade, string> = { EXACT: '정확히 같음', BOUNDED: '허용치 안', EQUIVALENT: '같다고 본 범위 안', DIVERGED: '다름', UNVERIFIED: '모름' }
const VERDICT = { kept: '그대로(고르지 않은 곳)', 'unexpected-change': '고르지 않았는데 바뀜', 'like-version': '버전처럼 됨', 'not-like-version': '바뀌었지만 버전과 다름', 'no-effect': '바뀌기로 했는데 그대로', unverified: '일부 모름' } as const

function Band({ segs, total }: { segs: readonly AdoptSegment[]; total: number }) {
  const span = total || 1
  return <span className="adopt-band" aria-hidden="true" style={{ display: 'flex', width: 90, flexShrink: 0, height: 6, gap: 1 }}>{segs.map((s, i) => <span key={i} data-grade={s.grade} style={{ width: `${Math.max(2, ((s.to - s.from) / span) * 100)}%`, background: BAND[s.grade] }} title={`${s.from.toFixed(2)}~${s.to.toFixed(2)}초 · ${GRADE[s.grade]}${s.maxAbs !== null ? ` · 최대 차 ${s.maxAbs.toExponential(2)}` : ''}${s.why ? ` · ${s.why}` : ''}`} />)}</span>
}
// 임시 외관(ASSUMPTION) — 색만으로 뜻을 전하지 않음(글자 등급이 옆에 있음)
const BAND: Record<AdoptGrade, string> = { EXACT: '#3a8f5c', BOUNDED: '#6fae7f', EQUIVALENT: '#b8a24a', DIVERGED: '#c0573f', UNVERIFIED: '#8a8a8a' }
const firstDiff = (segs: readonly AdoptSegment[]) => segs.find((s) => s.grade === 'DIVERGED')

/**
 * PK-11 원래 작품으로 이것만 가져오기(부분 채택): 고른 물체를 만드는 규칙 안에서 이 버전이 바꾼 것(값·식·이름·노드·연결) + 버전이 낸 궤적 구간.
 * 지금 원래 작품(original)을 받으면 3-way(원래에서도 바뀐 것은 충돌 표시 · 원래에 없는 노드는 더하기 항목) — 없으면 갈라질 때와만.
 * "채택 전후 비교"는 누를 때만(무거움): 채택 전 원래 · 채택 뒤(사본) · 버전을 같은 바퀴로 — 원하는 것만 바뀌었나. 점수·순위 없음.
 * 넣는 것은 원래 작품 실행 취소 1번(App의 onBring — 기존 길).
 */
export function BringSection({ version, producers, included, project, onBring, original, simLive, onCarryState, carried = [] }: {
  version: Version; producers: string[]; included: string[]; project: Project
  onBring: (picks: PickedItem[], confirm: boolean) => BringResult
  /** 지금 원래 작품(있으면 3-way · 채택 전 = 지금 원래) */
  original?: Project
  /** 결과 화면 장부(기록 → "결과 화면 기록으로" 비교) */
  simLive?: SimLive
  /**
   * STATE-SWITCH-01(사용자 2026-11-09 14:3x "떠날 때 상태"): 원래로 돌아가면 원래는 떠나던 순간 상태에서 이어감 —
   * 여기서 사람이 고른 노드만 이 버전의 지금 상태를 원래로 가져감(App의 StateShelf · 되돌리기는 돌아간 뒤 알림의 "되돌리기").
   */
  onCarryState?: (ids: string[]) => void
  /** 지금 가져가기로 고른 노드(App이 기억 — 패널을 다시 열어도 보이게) */
  carried?: readonly string[]
}) {
  // 이 물체를 만드는 노드 중 결과 화면 장부에 상태가 있는 것(입자·3D 형태·발진기) — 작품 문서가 아닌 "돌면서 생긴 상태"
  const stateful = [...new Set([...producers, ...included])].filter((id) => !!simLive && (simLive.entries.has(id) || simLive.forms.has(id) || simLive.oscs.has(id)))
  const [carry, setCarry] = useState<string[]>(() => carried.filter((id) => stateful.includes(id)))
  const toggleCarry = (id: string, on: boolean) => { const next = on ? [...carry.filter((x) => x !== id), id] : carry.filter((x) => x !== id); setCarry(next); onCarryState?.(next) }
  // project가 바뀔 때(이 버전에서 고칠 때)·원래가 바뀔 때 다시 센다
  const scope = [...producers, '|', ...included].join('\u0000')
  const plan = useMemo(() => { const [p, i] = scope.split('\u0000|\u0000'); return adoptPlan(version, p ? p.split('\u0000').filter(Boolean) : [], i ? i.split('\u0000').filter(Boolean) : [], original) }, [version, scope, project, original]) // eslint-disable-line react-hooks/exhaustive-deps
  const [segments, setSegments] = useState<AdoptItem[]>([])
  const items: AdoptItem[] = [...plan.items, ...segments]
  const [off, setOff] = useState<string[]>([])
  const [result, setResult] = useState<BringResult | null>(null)
  const picked = items.filter((c) => !off.includes(c.key) && !c.blocked)
  const take = new Set(picked.map((c) => c.key))
  const needs = adoptNeeds(plan, take, original)
  const on = original ? { document: original, revision: 0 } : undefined
  const bring = (confirm: boolean) => {
    const clash = conflictsIn(picked)
    if (original && !confirm && clash.length) { setResult({ status: 'confirm', message: `원래 작품에서도 그새 바뀐 값이 있어요: ${clash.map((c) => c.label).join(', ')}. 덮어쓸까요?` }); return }
    const r = onBring(picked, confirm)
    if (r.status === 'applied') setSegments([])
    setResult(r)
  }
  const choose = (keys: string[]) => { setResult(null); setOff((l) => l.filter((k) => !keys.includes(k))) }
  // ── 채택 전후 비교 ──
  const [mode, setMode] = useState<AdoptMode>('same-seed'), [eqText, setEqText] = useState(''), [cmp, setCmp] = useState<AdoptComparison | null>(null), [cmpError, setCmpError] = useState('')
  const [contrib, setContrib] = useState<Map<string, Contribution> | null>(null)
  const [from, setFrom] = useState('1'), [to, setTo] = useState('2')
  const before = original ?? version.experiment.base.document
  const rec = (simLive?.recorder ?? null) as TrajectoryRecorder | null
  const measure = () => {
    setCmpError('')
    const a = adoptedDoc(version, picked, on)
    if (!a.ok) { setCmp(null); setCmpError(a.message); return }
    const eq = eqText.trim() === '' ? null : Number(eqText)
    setCmp(compareAdoption({ before, after: a.document, version: version.experiment.store.getCommittedState().document }, mode, { touched: touchedBy(picked), seconds: 4, recorder: rec, equivalent: eq !== null && Number.isFinite(eq) && eq >= 0 ? eq : null, beforeIsFork: !original }))
  }
  const addSegment = (row: AdoptComparison['rows'][number]) => {
    const vdoc = version.experiment.store.getCommittedState().document, at = vdoc.layout.nodes[row.nodeId] ?? { x: 0, y: 0 }
    const s = segmentPick({ versionId: version.id, versionName: version.name, key: row.key, label: `${row.label} · ${row.what}`, elapsed: row.elapsed, values: row.version, from: Number(from), to: Number(to), position: { x: at.x + 40, y: at.y + 160 } })
    if (!s.ok) { setCmpError(s.message); return }
    setResult(null)
    setSegments((l) => (l.some((x) => x.key === s.item.key) ? l : [...l, { ...s.item, conflict: false }]))
  }
  const detail = (c: AdoptItem) => c.kind === 'param' ? `${num(c.change.before)} → ${num(c.change.after)}` : c.kind === 'code' ? <><code>{c.before}</code> → <code>{c.after}</code></> : KIND[c.kind]
  return <section className="object-bring" aria-label="원래 작품으로 이것만 가져오기">
    <h3>원래 작품으로 이것만 가져오기 <span className="muted">이 버전에서 바꾼 것 중 이 물체를 만드는 것만</span></h3>
    <p className="muted" data-testid="adopt-against" data-against={plan.against}>{plan.against === 'original' ? '갈라질 때 · 지금 원래 · 지금 버전을 비교' : '갈라질 때와 지금 버전을 비교(지금 원래와는 가져올 때 확인)'}{plan.outside ? ` · 이 물체와 상관없는 바뀜 ${plan.outside}개는 목록 밖(버전 나무의 "원래로 합치기"에서)` : ''}</p>
    {items.length === 0 ? <p className="muted">이 물체를 만드는 규칙에서는 이 버전이 바꾼 것이 없어요.</p> : <>
      <ul className="object-connected">{items.map((c) => {
        const k = contrib?.get(c.key)
        return <li key={c.key} data-kind={c.kind} data-conflict={c.conflict || undefined} data-blocked={c.blocked || undefined}><label><input type="checkbox" disabled={c.blocked} checked={!off.includes(c.key) && !c.blocked} onChange={(e) => { setResult(null); setOff((l) => e.target.checked ? l.filter((x) => x !== c.key) : [...l, c.key]) }} />{c.label}</label>
          <span className="muted">{detail(c)}</span>
          {c.conflict && !c.blocked && <small className="muted" data-testid="adopt-conflict">원래도 바뀜: {typeof c.ours === 'number' ? num(c.ours) : c.ours ?? '?'} — 가져오면 한 번 더 확인하고 덮어씀</small>}
          {c.note && <small className="muted">{c.note}</small>}
          {k && <small className="muted" data-effect={k.effect}>{k.effect === 'changes' ? '기여: ' : k.effect === 'same' ? '기여 없음: ' : '혼자 못 넣음: '}{k.why}</small>}
        </li>
      })}</ul>
      {needs.length > 0 && <div className="merge-needs" role="note" aria-label="함께 와야 하는 것">
        {needs.map((x) => <p key={`${x.item.key}>${x.needs.key}`} data-hard={x.hard}>{x.hard ? '필수' : '함께 오면 버전처럼'}: {x.item.label} → {x.needs.label} ({x.why})</p>)}
        {needs.some((x) => x.hard) && <button onClick={() => choose(needs.filter((x) => x.hard).map((x) => x.needs.key))}>필요한 것 함께 고르기</button>}
        {needs.some((x) => !x.hard) && <button onClick={() => choose(needs.filter((x) => !x.hard).map((x) => x.needs.key))}>버전처럼 잇는 것도 함께 고르기</button>}
      </div>}
      <button disabled={!picked.length} onClick={() => bring(false)}>원래 작품으로 가져오기 ({picked.length}개)</button>
      {result?.status === 'confirm' && <button onClick={() => bring(true)}>그래도 가져오기</button>}
    </>}
    {onCarryState && stateful.length > 0 && <fieldset className="adopt-carry" aria-label="상태 가져가기">
      <legend>상태 가져가기 <span className="muted">원래로 돌아갈 때 이 버전의 지금 상태도 함께(고르지 않으면 원래는 떠날 때 상태에서 이어감)</span></legend>
      {stateful.map((id) => <label key={id}><input type="checkbox" checked={carry.includes(id)} onChange={(e) => toggleCarry(id, e.target.checked)} />{project.composition.nodes[id]?.label ?? id}의 지금 상태</label>)}
      <small className="muted">상태는 작품 문서가 아니라 실행 취소 대신 돌아간 뒤 알림의 "되돌리기"로 되돌려요. 떠나 있던 동안 원래의 상태(입자 자리·위상)는 멈춰 있던 셈이고, 시계로 정해지는 입력(바람 등)은 돌아온 지금 시각을 따라요.</small>
    </fieldset>}
    {/* 가져온 뒤 3-way에서는 항목이 사라질 수 있음(원래가 버전과 같아짐) — 결과 글은 목록 밖에 남김 */}
    {result && <p className="muted" role="status">{result.message}</p>}
    <details className="adopt-compare" aria-label="채택 전후 비교">
      <summary>채택 전후 비교 <span className="muted">같은 시간축 · 원하는 것만 바뀌었나</span></summary>
      <fieldset className="adopt-modes" aria-label="비교 방식">{ADOPT_MODES.map((m) => <label key={m.mode} title={m.hint}><input type="radio" name={`adopt-mode-${version.id}`} checked={mode === m.mode} onChange={() => setMode(m.mode)} /> {m.label}</label>)}</fieldset>
      <label className="muted">같다고 볼 최대 차(비우면 안 씀) <input aria-label="같다고 볼 최대 차" inputMode="decimal" value={eqText} onChange={(e) => setEqText(e.target.value)} size={6} /></label>
      <div className="object-sim-ops">
        <button onClick={measure} disabled={!picked.length && !segments.length}>고른 것으로 비교하기</button>
        <button onClick={() => { const c = measureContribution(version, plan, [...producers, ...included], on); setContrib(new Map(c.map((x) => [x.key, x]))) }} disabled={!plan.items.length} title="항목마다 그것만(+필수) 넣어 같은 seed로 3초 돌려, 고른 물체 출력이 실제로 바뀌는지 재요 — 순위 없음">기여 재기</button>
      </div>
      {!original && <p className="muted">"채택 전" = 갈라질 때 원래(지금 원래 작품 연결 대기)</p>}
      <p className="muted">상태(입자 자리·표면·위상)는 작품 문서가 아니라서 가져오기·실행 취소에 들지 않아요 — 원래로 돌아가면 원래는 떠날 때 상태에서 이어가요. 이 버전의 상태를 쓰려면 위 "상태 가져가기"에서 고르세요.</p>
      {cmpError && <p role="alert" className="muted">{cmpError}</p>}
      {cmp && <div className="adopt-result" data-testid="adopt-result" data-mode={cmp.mode} data-unexpected={cmp.unexpected.length}>
        <p className="muted">{cmp.grid}{cmp.equivalent !== null ? ` · 같다고 본 최대 차 ${cmp.equivalent}` : ''} · 점수·순위 없음</p>
        {cmp.problems.map((p) => <p key={p} className="muted" data-testid="adopt-problem">{p}</p>)}
        {cmp.unexpected.length > 0 && <p role="alert" data-testid="adopt-unexpected">고르지 않았는데 바뀐 것: {cmp.unexpected.join(', ')}</p>}
        {cmp.rows.length > 0 && <p className="muted">구간 <input aria-label="구간 시작(초)" value={from} onChange={(e) => setFrom(e.target.value)} size={4} />~<input aria-label="구간 끝(초)" value={to} onChange={(e) => setTo(e.target.value)} size={4} />초 — 아래 "기록으로 넣기"에 씀</p>}
        {cmp.rows.length > 0 && <ul className="adopt-rows" aria-label="출력 비교" style={{ listStyle: 'none', padding: 0, margin: 0 }}>{cmp.rows.map((r) => <li key={r.key} data-key={r.key} data-expected={r.expected} data-verdict={r.verdict} data-vs-before={r.worstBefore} data-vs-version={r.worstVersion} style={{ marginBottom: 6, overflowWrap: 'anywhere' }}>
          <strong>{r.label}</strong> <small className="muted">{r.what} · {r.expected === 'change' ? '바뀌기로 한 곳' : '고르지 않은 곳'}</small>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><small style={{ minWidth: 56 }}>채택 전과</small><Band segs={r.vsBefore} total={cmp.seconds} /><small>{GRADE[r.worstBefore]}{firstDiff(r.vsBefore) ? ` · ${firstDiff(r.vsBefore)!.from.toFixed(2)}초부터` : ''}</small></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><small style={{ minWidth: 56 }}>버전과</small><Band segs={r.vsVersion} total={cmp.seconds} /><small>{GRADE[r.worstVersion]}{firstDiff(r.vsVersion) ? ` · ${firstDiff(r.vsVersion)!.from.toFixed(2)}초부터` : ''}</small></div>
          <small>{VERDICT[r.verdict]}{r.why !== VERDICT[r.verdict] ? ` — ${r.why}` : ''}</small> <button className="link" onClick={() => addSegment(r)} title="버전이 이 구간에 실제로 낸 값을 기록 재료 노드로 원래 작품에 더해요(계산이 아니라 결과 값 · 이어 쓰는 것은 구조에서)">버전의 이 구간을 기록으로 넣기</button>
        </li>)}</ul>}
        {cmp.audio.length > 0 && <ul className="adopt-audio" aria-label="소리 비교">{cmp.audio.map((a) => <li key={a.voiceId} data-voice={a.voiceId} data-kind={a.kind} data-vs-before={a.worstBefore} data-vs-version={a.worstVersion}>{a.label} · 소리: 채택 전과 {GRADE[a.worstBefore]} · 버전과 {GRADE[a.worstVersion]} <small className="muted">{a.why}</small></li>)}</ul>}
        {cmp.state.length > 0 && <ul className="adopt-state" aria-label="상태 비교">{cmp.state.map((s) => <li key={s.nodeId} data-node={s.nodeId} data-vs-before={s.vsBefore} data-vs-version={s.vsVersion}>{s.label} 상태({s.expected === 'change' ? '바뀌기로 한 곳' : '고르지 않은 곳'}): 채택 전과 {GRADE[s.vsBefore]} · 버전과 {GRADE[s.vsVersion]} <small className="muted">{s.why}</small></li>)}</ul>}
        {cmp.missing.length > 0 && <ul className="muted" aria-label="버전과 다른 곳">{cmp.missing.map((m) => <li key={m}>{m}</li>)}</ul>}
        {cmp.idle.length > 0 && <p className="muted">결과에 안 닿아 돌지 않음: {cmp.idle.join(', ')}</p>}
        {cmp.warnings.map((w) => <p key={w} className="muted">{w}</p>)}
      </div>}
    </details>
    <small className="muted">값·식·노드·연결·궤적 구간을 고른 것만 한 번에. 원래 작품에서 실행 취소 1번으로 되돌려요.</small>
  </section>
}
