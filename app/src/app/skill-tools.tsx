/**
 * CW-605/606 화면: 방금 한 작업을 **도구**로 저장(초안 → 기록할 때 작품에서 격리 시험 → 사람이 등록) · 고른 노드에 도구 쓰기(실행 취소 한 칸).
 * DL-058/060/061: 등록은 사람만, 시험 통과한 것만, 판(지문)이 바뀌면 다시 초안. 저장 장소는 라이브러리(같은 저장소 — 기능마다 새 DB 없음).
 * PD-10: 역할이 여럿인 도구도 — 역할마다 이 작품에서 모양이 맞는 노드를 고름(고른 노드가 맞으면 먼저). 다른 작품에서도 같은 길.
 * 고치기: 기록한 값을 바꾸면 새 판 + 다시 시험·등록(이미 쓴 작품은 그대로 — V-C). 버리기 = 휴지통(되살리기·완전히 지우기).
 * AI는 이 화면·도구를 스스로 바꾸지 않는다(등록·쓰기·버리기 모두 사람이 누름).
 * PK-17: 같은 자리에서(새 패널 없음) 도구가 **받는 것·만드는 것·확인된 정도**를 펼쳐 보고, 쓰기 전 **미리 보기**(값 규칙·범위 맞추기·외부 프로그램·판 고정·전후 값),
 * 다른 작품에서 같은 절차를 다시 했으면 **시연으로 더하기**(규칙 확인 → 새 판). 쓰기는 미리 본 그대로 한 트랜잭션(실행 취소 한 칸).
 */
import { useMemo, useState, useSyncExternalStore } from 'react'
import type { DocumentStore, HistoryEntry } from '../model/history.ts'
import type { useLibrary } from './library-hooks.ts'
import { MAX_SKILLS, unlinkSkill } from '../loop/library.ts'
import { editValue, exampleBindings, recordedValueName, recordedValues, registerSkill, restoreSkill, roleCandidates, skillFromOps, testSkill, trashSkill, withGeneralize, type Bindings, type Skill } from '../loop/skill.ts'
import { demoFrom, generalizeOf, linkPrinciples, mergeDemos, RULE_TEXT, skillCard, VALUE_RULES, type ValueRuleKind } from '../loop/skill-evidence.ts'
import { pinStatus, previewSkill, skillTransaction, trialOf, withEvidence, type ApplyChoices, type Program, type SkillPreview } from '../loop/skill-apply.ts'
import { rangeText } from '../loop/port-map.ts'
import { PrincipleArchive } from './principle-archive.tsx'
import { PrincipleMapPanel } from './principle-map-panel.tsx'
import { useSansLayout } from './sans-layout.ts'
import { mapOfProject } from '../loop/principle-map.ts'

/** 외부 프로그램 상태: 데스크톱 연결이 없으면 붙어 있지 않음, 있으면 모름(미리 보기가 막고 사람이 "없이 더하기"를 고름) */
const externalStatus = (): Partial<Record<Program, 'not-connected' | 'unknown'>> => {
  const s = typeof window !== 'undefined' && (window as { creativeConnections?: unknown }).creativeConnections ? 'unknown' as const : 'not-connected' as const
  return { td: s, 'td-par': s, blender: s, ableton: s, max: s, midi: s }
}

const STATE = { draft: '초안(시험 안 됨)', tested: '시험 통과 · 등록 전', registered: '등록됨' } as const

/**
 * onPendingState(요청 PK-17-skill (4)): 붙인 조각의 출발 상태를 결과 바퀴 장부에 넣는 길(App의 simLive.pendingState — 조각 붙이기와 같은 길).
 * 없으면 상태는 처음부터이고 미리 보기·알림이 그렇다고 말함. 쓰기의 기록 칸(entry)을 함께 넘김 — 그 쓰기를 다시 실행하면 같은 상태에서(R0-STATE-REDO-01, 조각 붙이기와 같은 묶음).
 */
export function SkillTools({ store, library, selectedId, onError, onNotice, onPendingState }: { store: DocumentStore; library: ReturnType<typeof useLibrary>; selectedId: string | null; onError: (m: string) => void; onNotice: (m: string) => void; onPendingState?: (m: SkillPreview['stateFor'], entry: HistoryEntry) => void }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  // PERF-WORKER-01: 원리 지도는 작품 문서가 바뀔 때만 다시 읽음(전에는 이 칸이 다시 그려질 때마다 — 같은 문서면 같은 답)
  const analysed = useSansLayout(snap.document) // FX-17: 끌기(자리만 바뀜) 동안 원리 지도를 다시 안 셈
  const principleMap = useMemo(() => mapOfProject(analysed), [analysed])
  const past = store.getHistory().past
  const [count, setCount] = useState(1), [pick, setPick] = useState(''), [chosen, setChosen] = useState<Bindings>({}), [showTrash, setShowTrash] = useState(false), [query, setQuery] = useState('')
  const [choices, setChoices] = useState<ApplyChoices>({}), [preview, setPreview] = useState<SkillPreview | null>(null)
  const all = library.state.skills ?? [], skills = all.filter((x) => !x.trashed), trash = all.filter((x) => !!x.trashed)
  const save = () => {
    const take = past.slice(-count)
    if (!take.length) { onError('저장할 변경이 없어요 — 먼저 구조에서 무언가를 해 보세요.'); return }
    if (skills.length >= MAX_SKILLS) { onError(`도구는 ${MAX_SKILLS}개까지예요.`); return }
    const name = take.map((e) => e.label).join(' → ').slice(0, 80)
    const txs = take.map((e) => ({ id: e.transactionId, label: e.label, origin: e.origin, ops: [...e.ops] }))
    const draft = skillFromOps(name, txs, take[0]!.beforeDocument, 'tool')
    // 격리 시험: 기록할 때 작품에서, 기록 때 그 노드를 역할에 넣어 + PK-17 관찰(역할 포트 범위)·시연 재현(일반화한 절차 = 시연?)
    // PK-16 원리 기록(외부 조각 knowledge 칸)이 있으면 근거 등급을 그대로 옮기고, 원리 기록 쪽에 도구 판을 이음(§15.2 — 출처는 하나, 링크만)
    // + 라이브러리 원리 기록 칸(요청 (3) — "이 파일의 원리"에서 작품에 넣은 기록)
    const records = [...library.state.externals.flatMap((e) => e.knowledge ?? []), ...(library.state.principles ?? [])]
    const tested = withEvidence(testSkill(draft, exampleBindings(draft)), txs, { records })
    const ids = new Set(tested.evidence?.principles.filter((x) => x.source).map((x) => x.id) ?? [])
    const externals = ids.size ? library.state.externals.map((e) => (e.knowledge?.some((k) => ids.has(k.principleId)) ? { ...e, knowledge: linkPrinciples(e.knowledge, tested) } : e)) : library.state.externals
    const principles = ids.size && library.state.principles?.some((k) => ids.has(k.principleId)) ? linkPrinciples(library.state.principles, tested) : library.state.principles
    library.commit({ ...library.state, externals, ...(principles ? { principles } : {}), skills: [tested, ...all] })
    onNotice(`도구로 저장했어요 · ${name} — ${tested.test?.message ?? ''}`)
  }
  const setOne = (id: string, f: (s: Skill) => Skill | { error: string }) => {
    const s = all.find((x) => x.id === id); if (!s) return
    const next = f(s); if ('error' in next) { onError(next.error); return }
    library.commit({ ...library.state, skills: all.map((x) => x.id === id ? next : x) })
  }
  const previewOf = (s: Skill, measure = true, c: ApplyChoices = choices) => previewSkill(s, store.getCommittedState(), bindingsFor(s), { choices: c, external: externalStatus(), measure, library: library.state.items })
  const use = () => {
    const s = skills.find((x) => x.id === pick); if (!s) return
    if (s.state !== 'registered') { onError('등록한 도구만 작품에 쓸 수 있어요(시험 → 등록).'); return }
    const b = bindingsFor(s)
    const missing = s.roles.filter((r) => !b[r.role])
    if (missing.length) { onError(`이 작품에 맞는 노드가 없어 못 썼어요(작품은 그대로): ${missing.map((r) => `${r.role}(${r.kind} 종류${[...r.ports, ...r.params].length ? `에 ${[...r.ports, ...r.params].join('·')}` : ''}, 시연 때는 ${r.example})`).join(', ')} — 그런 노드를 더한 뒤 다시 쓰세요`); return }
    const pv = previewOf(s)
    const t = skillTransaction(pv, 'user')
    if ('error' in t) { setPreview(pv); onError(`이 노드에는 쓸 수 없어요: ${t.error}`); return }
    const d = store.dispatch(t)
    if (!d.ok) { onError(d.error.message); return }
    setPreview(null)
    const states = pv.stateFor.size ? (onPendingState ? (onPendingState(pv.stateFor, d.entry), ` · 조각 ${pv.stateFor.size}개는 돌기 시작할 때 뜯은 순간 상태를 넣어 봐요(안 맞으면 처음부터 시작 — 그때 알려요)`) : ' · 조각 상태는 처음부터(앱 연결 대기)') : ''
    // 다른 작품에서 쓴 기록(판 그대로 — 실행을 바꾸지 않음)
    const doc = store.getCommittedState().document
    if (doc.id !== s.fixture.id) library.commit({ ...library.state, skills: all.map((x) => x.id === s.id ? { ...x, evidence: recordTrialSafe(x, pv, doc) } : x) })
    onNotice(`도구를 썼어요 · ${s.name} (판 ${pv.revision})${states} — 실행 취소 한 번으로 되돌려요`)
  }
  /** 같은 절차를 이 작품에서 다시 한 것 → 이 도구의 시연으로(규칙 확인 → 새 판, 다시 등록) */
  const addDemo = (s: Skill) => {
    const take = past.slice(-count)
    if (!take.length) { onError('시연으로 더할 변경이 없어요.'); return }
    const again = skillFromOps(s.name, take.map((e) => ({ id: e.transactionId, label: e.label, origin: e.origin, ops: [...e.ops] })), take[0]!.beforeDocument, 'tool')
    const add = demoFrom(s, again)
    if ('error' in add) { onError(add.error); return }
    setOne(s.id, (x) => testSkill(withGeneralize(x, mergeDemos(generalizeOf(x), add.values)), exampleBindings(x)))
    onNotice('시연으로 더했어요 — 규칙을 다시 따져 새 판(다시 등록해야 써요)')
  }
  void snap
  const cands = (s: Skill) => roleCandidates(s, snap.document, selectedId)
  /** 사람이 고른 것 → 없으면 첫 후보(고른 노드가 맞으면 그것) */
  const bindingsFor = (s: Skill): Bindings => { const c = cands(s); return Object.fromEntries(s.roles.map((r) => [r.role, chosen[r.role] && c[r.role]!.some((x) => x.id === chosen[r.role]) ? chosen[r.role]! : c[r.role]![0]?.id ?? ''])) }
  // DL-059 찾는 길 둘(같은 도구·같은 규칙): 이름 검색 · 고른 노드에 맞는 도구(맥락). 찾는다고 쓰지는 않음
  const q = query.trim().toLowerCase()
  const fitsSelected = (s: Skill) => !!selectedId && s.roles.some((r) => cands(s)[r.role]!.some((x) => x.id === selectedId))
  const shown = skills.filter((s) => !q || s.id === pick || s.name.toLowerCase().includes(q))
  const forSelected = selectedId ? skills.filter(fitsSelected) : []
  return <section className="skill-tools" aria-label="도구">
    <label>방금 한 것<select aria-label="도구로 저장할 변경 수" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[1, 2, 3, 5].map((n) => <option key={n} value={n}>마지막 {n}개</option>)}</select></label>
    <button disabled={!past.length} onClick={save} title="방금 한 변경을 다른 노드·작품에도 쓸 수 있는 도구로 — 쓰인 노드는 역할로 바뀌고, 새로 만든 노드는 쓸 때마다 새로">도구로 저장</button>
    {skills.length > 0 && <>
      <input type="search" aria-label="도구 찾기" placeholder="도구 찾기" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: '8em' }} />
      {forSelected.length > 0 && <span className="muted" aria-label="고른 노드에 맞는 도구">이 노드에 맞음: {forSelected.map((s) => <button key={s.id} onClick={() => setPick(s.id)} aria-pressed={pick === s.id}>{s.name}</button>)}</span>}
      <select aria-label="도구 고르기" value={pick} onChange={(e) => { setPick(e.target.value); setPreview(null); setChoices({}) }}><option value="">도구…</option>{shown.map((s) => <option key={s.id} value={s.id}>{s.name} · {STATE[s.state]}</option>)}</select>
      {(() => { const s = skills.find((x) => x.id === pick); if (!s) return null
        return <>
          {s.state === 'tested' && <button onClick={() => setOne(s.id, (x) => registerSkill(x, 'user'))} title="사람만 등록해요(AI가 만든 초안도). 시험은 기록할 때 작품에서만 — 장치·외부 프로그램은 시험 안 함">등록</button>}
          {s.state === 'draft' && <span className="muted" role="status">시험 실패: {s.test?.message ?? '시험 안 됨'}</span>}
          {s.roles.map((r) => { const c = cands(s)[r.role]!, b = bindingsFor(s)[r.role]; return <label key={r.role}>{r.role} {r.pd ? `Pd 원천 [send ${r.pd.chan}]` : r.kind}<select aria-label={r.pd ? `도구 역할 ${r.role}에 쓸 Pd 트랙` : `도구 역할 ${r.role}에 쓸 노드`} value={b} onChange={(e) => setChosen({ ...chosen, [r.role]: e.target.value })}>{c.length ? c.map((x) => <option key={x.id} value={x.id}>{x.label}</option>) : <option value="">맞는 노드 없음</option>}</select></label> })}
          <button onClick={() => setPreview(previewOf(s))} title="작품을 바꾸지 않고: 역할·값 규칙·범위 맞추기·외부 프로그램·판·전후 값">미리 보기</button>
          <button disabled={s.state !== 'registered'} onClick={use} title="역할마다 고른 노드에 이 도구를 씀 — 미리 본 그대로 한 트랜잭션, 실행 취소 한 칸">이 작품에 쓰기</button>
          <button onClick={() => addDemo(s)} title="같은 절차를 이 작품에서 다시 했으면 그 변경을 이 도구의 시연으로 — 값이 '그대로'인지 '범위 안 같은 자리'인지 시연끼리 맞춰 봄">시연으로 더하기</button>
          {(() => { const ps = pinStatus(snap.document, s); return ps.text ? <span className="muted" data-testid="skill-pin">{ps.text}{ps.changed && <label><input type="checkbox" checked={!!choices.useLatest} onChange={(e) => setChoices({ ...choices, useLatest: e.target.checked })} />새 판으로</label>}</span> : null })()}
          <SkillCardView s={s} />
          {preview && preview.skill.id === s.id && <SkillPreviewView pv={preview} choices={choices} stateWired={!!onPendingState} setChoices={(c) => { setChoices(c); setPreview(previewOf(s, true, c)) }} />}
          {recordedValues(s).map((v) => { const name = recordedValueName(s, v, snap.document.composition.nodes[bindingsFor(s)[v.role] ?? '']); return <label key={v.index} className="skill-value" title={name.text === name.exact ? undefined : `기록된 이름: ${name.exact}`}>{name.text}<input type="number" step="any" aria-label={`도구 값 ${v.role}.${v.paramId}`} defaultValue={v.base} onBlur={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n !== v.base) { setOne(s.id, (x) => testSkill(editValue(x, v.index, n), exampleBindings(x))); onNotice(`도구 값을 고쳤어요 — 새 판(다시 등록해야 써요) · 이미 쓴 작품은 그대로`) } }} /></label> })}
          <button onClick={() => { setOne(s.id, (x) => trashSkill(x)); setPick(''); onNotice(`휴지통으로 · ${s.name} — 되살릴 수 있어요`) }}>휴지통으로</button>
          <small className="muted">판 {s.revision}{s.roles.length ? ` · 필요: ${s.roles.map((r) => `${r.kind}(${[...r.ports, ...r.params].join(',')})`).join(', ')}` : ''}</small>
        </> })()}
    </>}
    {trash.length > 0 && <><button aria-expanded={showTrash} onClick={() => setShowTrash((x) => !x)}>휴지통 {trash.length}</button>
      {showTrash && <ul aria-label="도구 휴지통">{trash.map((s) => <li key={s.id}>{s.name} <button onClick={() => setOne(s.id, restoreSkill)}>되살리기</button><button onClick={() => { library.commit(unlinkSkill({ ...library.state, skills: all.filter((x) => x.id !== s.id) }, s.id)); onNotice(`완전히 지웠어요 · ${s.name}`) }}>완전히 지우기</button></li>)}</ul>}</>}
    <PrincipleArchive library={library} onNotice={onNotice} onError={onError} />
    <PrincipleMapPanel map={principleMap} project={analysed} />
  </section>
}

/** 카드·미리 보기는 도구 줄 아래 한 줄 전체(새 패널 아님 — 같은 도구 자리) */
const WIDE = { flexBasis: '100%', minWidth: 0, overflowWrap: 'anywhere' } as const

function recordTrialSafe(s: Skill, pv: SkillPreview, doc: Parameters<typeof trialOf>[1]): Skill['evidence'] {
  const t = trialOf(pv, doc), e = s.evidence
  return e ? { ...e, trials: [t, ...e.trials].slice(0, 16) } : { observed: [], reproduction: null, principles: [], lineage: [], trials: [t], at: t.at }
}

/** PK-17 도구 카드: 받는 것(역할·포트·시연 범위) · 만드는 것(노드·식) · 확인된 정도(시험·재현·원리 등급·다른 작품) · 규칙(가설인지) · 한계 */
function SkillCardView({ s }: { s: Skill }) {
  const c = skillCard(s)
  return <details className="skill-card" data-testid="skill-card" style={WIDE}><summary>받는 것 · 만드는 것 · 확인된 정도</summary>
    <ul aria-label="도구가 받는 것">{c.inputs.map((r) => <li key={r.role}>{r.role} {r.kind}(예: {r.example}) — {r.ports.map((p) => `${p.direction === 'in' ? '받는' : '내는'} ${p.id}${p.unit ? `(${p.unit})` : ''}: 시연 범위 ${rangeText(p.observed)}`).join(' · ')}{r.params.length ? ` · 값 ${r.params.map((p) => `${p.id} ${p.min}~${p.max}`).join(', ')}` : ''}</li>)}
      {c.cutInputs.length > 0 && <li>잘린 입력(바깥에서 받음): {c.cutInputs.join(', ')}</li>}</ul>
    <ul aria-label="도구가 만드는 것">{c.makes.nodes.map((n) => <li key={n.id}>{n.what === 'mapping' ? '' : `${n.what === 'principle' ? '원리' : n.what === 'fragment' ? '조각' : '노드'} · `}{n.label}{n.expr ? <code> {n.expr}</code> : null}</li>)}
      <li>연결 {c.makes.edges}{c.makes.disconnects ? ` · 끊기 ${c.makes.disconnects}` : ''}{c.makes.values.length ? ` · 값 ${c.makes.values.map((v) => `${v.role}.${v.paramId}=${v.value}`).join(', ')}` : ''}</li></ul>
    <ul aria-label="도구가 확인된 정도">{c.verified.map((v, i) => <li key={i} data-grade={v.grade}>{v.what}: <b>{v.grade}</b> — {v.detail}</li>)}</ul>
    {c.rules.length > 0 && <ul aria-label="도구 규칙">{c.rules.map((r) => <li key={r.index} data-status={r.status}>{r.text}</li>)}</ul>}
    <small className="muted">{c.limits.join(' · ')}</small>
  </details>
}

/** PK-17 미리 보기: 작품은 그대로 — 막히는 것(이유)·확인할 것·값 규칙 고르기·범위 다시 맞추기/그대로·외부 프로그램·전후 값 */
function SkillPreviewView({ pv, choices, setChoices, stateWired }: { pv: SkillPreview; choices: ApplyChoices; setChoices: (c: ApplyChoices) => void; stateWired: boolean }) {
  return <div className="skill-preview" data-testid="skill-preview" data-ok={pv.ok} style={{ ...WIDE, display: 'flex', flexDirection: 'column', gap: 4, padding: '4px 0', borderTop: '1px solid var(--border)' }}>
    <b>{pv.ok ? '쓸 수 있어요' : '이대로는 못 써요'}</b> <small className="muted">판 {pv.revision} · {pv.grid}</small>
    {pv.issues.length > 0 && <ul aria-label="미리 보기 확인할 것">{pv.issues.map((i, k) => <li key={k} data-blocking={i.blocking}>{i.blocking ? '막힘: ' : '확인: '}{i.text}</li>)}</ul>}
    {pv.values.map((v) => <label key={v.index} className="skill-rule">{v.target} = {v.value === null ? '?' : Math.round(v.value * 1e4) / 1e4}
      <select aria-label={`값 규칙 ${v.role}.${v.paramId}`} value={typeof choices.values?.[v.index] === 'string' ? choices.values[v.index] as string : ''} onChange={(e) => { const values = { ...(choices.values ?? {}) }; if (e.target.value) values[v.index] = e.target.value as ValueRuleKind; else delete values[v.index]; setChoices({ ...choices, values }) }}>
        <option value="">기본</option>{VALUE_RULES.map((k) => { const a = v.alternatives.find((x) => x.rule === k)!; return <option key={k} value={k}>{RULE_TEXT[k]} → {a.value === null ? '없음' : Math.round(a.value * 1e4) / 1e4}{a.inRange ? '' : ' (범위 밖)'}{a.holds && v.status === 'supported' ? ' · 시연과 맞음' : ''}</option> })}
      </select></label>)}
    {pv.maps.map((m) => <label key={m.index} className="skill-map" data-mode={m.mode}>{m.label}: <code>{m.source}</code> <small className="muted">{m.why}</small>
      <select aria-label={`범위 맞추기 ${m.label}`} value={m.mode} onChange={(e) => setChoices({ ...choices, maps: { ...(choices.maps ?? {}), [m.index]: e.target.value as 'refit' | 'literal' } })}><option value="refit">이 작품 범위로 다시 맞춤</option><option value="literal">숫자 그대로</option></select></label>)}
    {pv.states.map((v) => <label key={v.key} className="skill-state" data-from={v.from}><input type="checkbox" checked={v.chosen === 'captured'} onChange={(e) => setChoices({ ...choices, state: { ...(choices.state ?? {}), [v.key]: e.target.checked ? 'captured' : 'fresh' } })} />{v.label}: {v.why}{v.from !== 'fresh' && !stateWired && <small className="muted"> — 지금 화면은 앱 연결 전이라 실제로는 처음부터 시작해요</small>}</label>)}
    {pv.external.some((x) => x.status !== 'connected') && <label><input type="checkbox" checked={!!choices.allowMissingExternal} onChange={(e) => setChoices({ ...choices, allowMissingExternal: e.target.checked })} />외부 프로그램 없이 더하기(그 부분은 붙기 전까지 계산 안 됨)</label>}
    {pv.changes.length > 0 && <ul aria-label="미리 보기 전후 값">{pv.changes.map((c) => <li key={c.key} data-changed={(c.maxAbs ?? 0) > 1e-9}>{c.key}: 전 {rangeText(c.before)} → 후 {rangeText(c.after)}{c.maxAbs !== null ? ` · 최대 차 ${Math.round(c.maxAbs * 1e4) / 1e4}` : ''}</li>)}</ul>}
  </div>
}
