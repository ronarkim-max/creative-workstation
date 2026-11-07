/**
 * CW-605/606 화면: 방금 한 작업을 **도구**로 저장(초안 → 기록할 때 작품에서 격리 시험 → 사람이 등록) · 고른 노드에 도구 쓰기(실행 취소 한 칸).
 * DL-058/060/061: 등록은 사람만, 시험 통과한 것만, 판(지문)이 바뀌면 다시 초안. 저장 장소는 라이브러리(같은 저장소 — 기능마다 새 DB 없음).
 * PD-10: 역할이 여럿인 도구도 — 역할마다 이 작품에서 모양이 맞는 노드를 고름(고른 노드가 맞으면 먼저). 다른 작품에서도 같은 길.
 * 고치기: 기록한 값을 바꾸면 새 판 + 다시 시험·등록(이미 쓴 작품은 그대로 — V-C). 버리기 = 휴지통(되살리기·완전히 지우기).
 * AI는 이 화면·도구를 스스로 바꾸지 않는다(등록·쓰기·버리기 모두 사람이 누름).
 */
import { useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { useLibrary } from './library-hooks.ts'
import { MAX_SKILLS } from '../loop/library.ts'
import { dryRun, editValue, exampleBindings, recordedValues, registerSkill, restoreSkill, roleCandidates, skillFromOps, testSkill, trashSkill, type Bindings, type Skill } from '../loop/skill.ts'

const STATE = { draft: '초안(시험 안 됨)', tested: '시험 통과 · 등록 전', registered: '등록됨' } as const

export function SkillTools({ store, library, selectedId, onError, onNotice }: { store: DocumentStore; library: ReturnType<typeof useLibrary>; selectedId: string | null; onError: (m: string) => void; onNotice: (m: string) => void }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const past = store.getHistory().past
  const [count, setCount] = useState(1), [pick, setPick] = useState(''), [chosen, setChosen] = useState<Bindings>({}), [showTrash, setShowTrash] = useState(false), [query, setQuery] = useState('')
  const all = library.state.skills ?? [], skills = all.filter((x) => !x.trashed), trash = all.filter((x) => !!x.trashed)
  const save = () => {
    const take = past.slice(-count)
    if (!take.length) { onError('저장할 변경이 없어요 — 먼저 구조에서 무언가를 해 보세요.'); return }
    if (skills.length >= MAX_SKILLS) { onError(`도구는 ${MAX_SKILLS}개까지예요.`); return }
    const name = take.map((e) => e.label).join(' → ').slice(0, 80)
    const draft = skillFromOps(name, take.map((e) => ({ id: e.transactionId, label: e.label, origin: e.origin, ops: [...e.ops] })), take[0]!.beforeDocument, 'tool')
    // 격리 시험: 기록할 때 작품에서, 기록 때 그 노드를 역할에 넣어
    const tested = testSkill(draft, exampleBindings(draft))
    library.commit({ ...library.state, skills: [tested, ...all] })
    onNotice(`도구로 저장했어요 · ${name} — ${tested.test?.message ?? ''}`)
  }
  const setOne = (id: string, f: (s: Skill) => Skill | { error: string }) => {
    const s = all.find((x) => x.id === id); if (!s) return
    const next = f(s); if ('error' in next) { onError(next.error); return }
    library.commit({ ...library.state, skills: all.map((x) => x.id === id ? next : x) })
  }
  const use = () => {
    const s = skills.find((x) => x.id === pick); if (!s) return
    if (s.state !== 'registered') { onError('등록한 도구만 작품에 쓸 수 있어요(시험 → 등록).'); return }
    const b = bindingsFor(s)
    const missing = s.roles.filter((r) => !b[r.role])
    if (missing.length) { onError(`이 작품에 맞는 노드가 없는 역할: ${missing.map((r) => `${r.role}(${r.kind}, 예: ${r.example})`).join(', ')}`); return }
    const r = dryRun(s, store.getCommittedState(), b)
    if (!r.ok) { onError(`이 노드에는 쓸 수 없어요: ${r.message}`); return }
    const d = store.dispatch({ id: `skill-${s.id}-${Date.now()}`, label: `도구 · ${s.name} (판 ${s.revision})`, origin: 'user', ops: r.ops })
    if (!d.ok) onError(d.error.message); else onNotice(`도구를 썼어요 · ${s.name} — 실행 취소 한 번으로 되돌려요`)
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
      <select aria-label="도구 고르기" value={pick} onChange={(e) => setPick(e.target.value)}><option value="">도구…</option>{shown.map((s) => <option key={s.id} value={s.id}>{s.name} · {STATE[s.state]}</option>)}</select>
      {(() => { const s = skills.find((x) => x.id === pick); if (!s) return null
        return <>
          {s.state === 'tested' && <button onClick={() => setOne(s.id, (x) => registerSkill(x, 'user'))} title="사람만 등록해요(AI가 만든 초안도). 시험은 기록할 때 작품에서만 — 장치·외부 프로그램은 시험 안 함">등록</button>}
          {s.state === 'draft' && <span className="muted" role="status">시험 실패: {s.test?.message ?? '시험 안 됨'}</span>}
          {s.roles.map((r) => { const c = cands(s)[r.role]!, b = bindingsFor(s)[r.role]; return <label key={r.role}>{r.role} {r.kind}<select aria-label={`도구 역할 ${r.role}에 쓸 노드`} value={b} onChange={(e) => setChosen({ ...chosen, [r.role]: e.target.value })}>{c.length ? c.map((x) => <option key={x.id} value={x.id}>{x.label}</option>) : <option value="">맞는 노드 없음</option>}</select></label> })}
          <button disabled={s.state !== 'registered'} onClick={use} title="역할마다 고른 노드에 이 도구를 씀 — 실행 취소 한 칸">이 작품에 쓰기</button>
          {recordedValues(s).map((v) => <label key={v.index} className="skill-value">{v.role}.{v.paramId}<input type="number" step="any" aria-label={`도구 값 ${v.role}.${v.paramId}`} defaultValue={v.base} onBlur={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n !== v.base) { setOne(s.id, (x) => testSkill(editValue(x, v.index, n), exampleBindings(x))); onNotice(`도구 값을 고쳤어요 — 새 판(다시 등록해야 써요) · 이미 쓴 작품은 그대로`) } }} /></label>)}
          <button onClick={() => { setOne(s.id, (x) => trashSkill(x)); setPick(''); onNotice(`휴지통으로 · ${s.name} — 되살릴 수 있어요`) }}>휴지통으로</button>
          <small className="muted">판 {s.revision}{s.roles.length ? ` · 필요: ${s.roles.map((r) => `${r.kind}(${[...r.ports, ...r.params].join(',')})`).join(', ')}` : ''}</small>
        </> })()}
    </>}
    {trash.length > 0 && <><button aria-expanded={showTrash} onClick={() => setShowTrash((x) => !x)}>휴지통 {trash.length}</button>
      {showTrash && <ul aria-label="도구 휴지통">{trash.map((s) => <li key={s.id}>{s.name} <button onClick={() => setOne(s.id, restoreSkill)}>되살리기</button><button onClick={() => { library.commit({ ...library.state, skills: all.filter((x) => x.id !== s.id) }); onNotice(`완전히 지웠어요 · ${s.name}`) }}>완전히 지우기</button></li>)}</ul>}</>}
  </section>
}
