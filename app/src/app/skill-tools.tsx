/**
 * CW-605/606 화면: 방금 한 작업을 **도구**로 저장(초안 → 기록할 때 작품에서 격리 시험 → 사람이 등록) · 고른 노드에 도구 쓰기(실행 취소 한 칸).
 * DL-058/060/061: 등록은 사람만, 시험 통과한 것만, 판(지문)이 바뀌면 다시 초안. 저장 장소는 라이브러리(같은 저장소 — 기능마다 새 DB 없음).
 * 지금은 역할 1개(고른 노드 하나)짜리 도구만 화면에서 쓸 수 있다 — 역할이 여럿이면 그렇다고 말함.
 */
import { useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { useLibrary } from './library-hooks.ts'
import { MAX_SKILLS } from '../loop/library.ts'
import { dryRun, exampleBindings, registerSkill, skillFromOps, testSkill, type Skill } from '../loop/skill.ts'

const STATE = { draft: '초안(시험 안 됨)', tested: '시험 통과 · 등록 전', registered: '등록됨' } as const

export function SkillTools({ store, library, selectedId, onError, onNotice }: { store: DocumentStore; library: ReturnType<typeof useLibrary>; selectedId: string | null; onError: (m: string) => void; onNotice: (m: string) => void }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const past = store.getHistory().past
  const [count, setCount] = useState(1), [pick, setPick] = useState('')
  const skills = library.state.skills ?? []
  const save = () => {
    const take = past.slice(-count)
    if (!take.length) { onError('저장할 변경이 없어요 — 먼저 구조에서 무언가를 해 보세요.'); return }
    if (skills.length >= MAX_SKILLS) { onError(`도구는 ${MAX_SKILLS}개까지예요.`); return }
    const name = take.map((e) => e.label).join(' → ').slice(0, 80)
    const draft = skillFromOps(name, take.map((e) => ({ id: e.transactionId, label: e.label, origin: e.origin, ops: [...e.ops] })), take[0]!.beforeDocument, 'tool')
    // 격리 시험: 기록할 때 작품에서, 기록 때 그 노드를 역할에 넣어
    const tested = testSkill(draft, exampleBindings(draft))
    library.commit({ ...library.state, skills: [tested, ...skills] })
    onNotice(`도구로 저장했어요 · ${name} — ${tested.test?.message ?? ''}`)
  }
  const setOne = (id: string, f: (s: Skill) => Skill | { error: string }) => {
    const s = skills.find((x) => x.id === id); if (!s) return
    const next = f(s); if ('error' in next) { onError(next.error); return }
    library.commit({ ...library.state, skills: skills.map((x) => x.id === id ? next : x) })
  }
  const use = () => {
    const s = skills.find((x) => x.id === pick); if (!s) return
    if (s.state !== 'registered') { onError('등록한 도구만 작품에 쓸 수 있어요(시험 → 등록).'); return }
    if (s.roles.length > 1) { onError(`이 도구는 노드 ${s.roles.length}개가 필요해요 — 지금 화면은 1개짜리만 써요.`); return }
    if (s.roles.length === 1 && !selectedId) { onError(`먼저 ${s.roles[0]!.kind} 노드를 골라 주세요(예: ${s.roles[0]!.example}).`); return }
    const r = dryRun(s, store.getCommittedState(), s.roles.length ? { [s.roles[0]!.role]: selectedId! } : {})
    if (!r.ok) { onError(`이 노드에는 쓸 수 없어요: ${r.message}`); return }
    const d = store.dispatch({ id: `skill-${s.id}-${Date.now()}`, label: `도구 · ${s.name}`, origin: 'user', ops: r.ops })
    if (!d.ok) onError(d.error.message); else onNotice(`도구를 썼어요 · ${s.name} — 실행 취소 한 번으로 되돌려요`)
  }
  void snap
  return <section className="skill-tools" aria-label="도구">
    <label>방금 한 것<select aria-label="도구로 저장할 변경 수" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[1, 2, 3, 5].map((n) => <option key={n} value={n}>마지막 {n}개</option>)}</select></label>
    <button disabled={!past.length} onClick={save} title="방금 한 변경을 다른 노드·작품에도 쓸 수 있는 도구로 — 쓰인 노드는 역할로 바뀌고, 새로 만든 노드는 쓸 때마다 새로">도구로 저장</button>
    {skills.length > 0 && <>
      <select aria-label="도구 고르기" value={pick} onChange={(e) => setPick(e.target.value)}><option value="">도구…</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name} · {STATE[s.state]}</option>)}</select>
      {(() => { const s = skills.find((x) => x.id === pick); if (!s) return null
        return <>
          {s.state === 'tested' && <button onClick={() => setOne(s.id, (x) => registerSkill(x, 'user'))} title="사람만 등록해요(AI가 만든 초안도). 시험은 기록할 때 작품에서만 — 장치·외부 프로그램은 시험 안 함">등록</button>}
          {s.state === 'draft' && <span className="muted" role="status">시험 실패: {s.test?.message ?? '시험 안 됨'}</span>}
          <button disabled={s.state !== 'registered'} onClick={use} title={s.roles.length ? `고른 노드를 ${s.roles[0]!.role}(예: ${s.roles[0]!.example}) 자리에` : '노드를 고르지 않아도 됨'}>고른 노드에 쓰기</button>
          <small className="muted">판 {s.revision}{s.roles.length ? ` · 필요: ${s.roles.map((r) => `${r.kind}(${[...r.ports, ...r.params].join(',')})`).join(', ')}` : ''}</small>
        </> })()}
    </>}
  </section>
}
