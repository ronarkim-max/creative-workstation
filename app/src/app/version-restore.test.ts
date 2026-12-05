/**
 * FX-02 8차: 복원 상태기계(version-restore.ts)의 **전수 순서 시험**.
 * 시도 최대 3개 · 각 답(none / 옛 at 50 / 같은 at 100(= 이 컴퓨터 저장소) / 새 at 200 / 실패 / 무응답 = 끝까지 안 보냄) · 3초 시간 초과 · 사람 편집 ·
 * 요청 교체 · 같은 수명 재설치(Activity·StrictMode)를 끼워 넣는 모든 순서를 깊이 우선으로 돌리고(상한으로 자름), **매 단계** 불변식 ①~④를 확인한다.
 * 등급: 단위(순수 상태기계 · 가짜 없음). 훅과 디스크 다리를 붙인 경로는 version-autosave*.test.tsx.
 */
import { describe, expect, it } from 'vitest'
import type { VersionsRead } from './recovery.ts'
import { MSG, RestoreLife, classify, nextRead, onAnswer, onTimeout, wantsRetry, type Answer, type Effect, type Machine, type Source } from './version-restore.ts'

const rec = (at: number): VersionsRead & { at: number } => ({ versions: [], dropped: 0, at })
const MINE: VersionsRead = { versions: [], dropped: 0, at: 100 }
type Kind = 'none' | 'old' | 'same' | 'new' | 'fail'
const KINDS: Kind[] = ['none', 'old', 'same', 'new', 'fail']
const answerOf = (k: Kind): Answer => (k === 'none' ? { kind: 'none' } : k === 'fail' ? { kind: 'fail', why: 'EIO' } : { kind: 'record', read: rec(k === 'old' ? 50 : k === 'same' ? 100 : 200) })

/** 시험이 따로 들고 가는 참값(상태기계 안의 값을 쓰지 않음) */
interface World {
  R: RestoreLife
  gen: number
  /** 요청 id → 그 요청의 기준 세대(시작 · 마지막으로 넣은 때) */ base: Map<number, number>
  /** 요청 id → 넣은 것 */ applied: Map<number, { source: Source; at: number | undefined } | null>
  /** 요청 id → 넣기 전에 받은 디스크 기록 시각(그 요청이 아직 끝나지 않았을 때 받은 것) */ seen: Map<number, number[]>
  /** 아직 답하지 않은 읽기 시도(요청 id · 시도 번호) */ open: { id: number; attempt: number; m: Machine }[]
  timers: { id: number; m: Machine }[]
  replacedIds: Set<number>
  nextId: number
  edits: number; replaces: number; reinstalls: number
  /** 9차: 수명이 깔려 있나(숨김·진짜 내림이면 거짓) · 진짜 내렸나 · 숨긴 동안 온 새 요청이 있나 · 숨김 횟수 */ installed: boolean; unmounted: boolean; pendingReq: boolean; hides: number
  /** 시험이 관찰한 '보호를 풂'(상태기계 안의 phase가 아니라 바깥에 보이는 diskHeld가 꺼진 것을 본 요청 id) */ released: Set<number>
  log: string[]
}
const clone = (w: World): World => {
  // 상태기계까지 깊이 복제(같은 객체 참조는 같은 복제로)
  const map = new Map<Machine, Machine>()
  const cm = (m: Machine) => { let c = map.get(m); if (!c) { c = { ...m, applied: m.applied ? { ...m.applied } : null }; map.set(m, c) } return c }
  const R = new RestoreLife(); R.cur = w.R.cur ? cm(w.R.cur) : null
  return {
    R, gen: w.gen, base: new Map(w.base), applied: new Map([...w.applied].map(([k, v]) => [k, v ? { ...v } : null])), seen: new Map([...w.seen].map(([k, v]) => [k, [...v]])),
    open: w.open.map((o) => ({ ...o, m: cm(o.m) })), timers: w.timers.map((t) => ({ ...t, m: cm(t.m) })), replacedIds: new Set(w.replacedIds), nextId: w.nextId,
    edits: w.edits, replaces: w.replaces, reinstalls: w.reinstalls, installed: w.installed, unmounted: w.unmounted, pendingReq: w.pendingReq, hides: w.hides, released: new Set(w.released), log: [...w.log],
  }
}

/** 효과를 적용하고 불변식 ②·③·④를 그 자리에서 확인 */
function apply(w: World, effects: Effect[], m: Machine | null, what: string): void {
  const applies: Effect[] = [] // 지금까지(이 효과 앞까지) 넣은 것 — say가 apply보다 앞서면 잡음
  for (const e of effects) {
    if (e.type === 'apply') {
      applies.push(e)
      expect(w.replacedIds.has(e.id), `③ 교체된 요청이 넣음 · ${what} · ${w.log.join(' ')}`).toBe(false)
      expect(w.gen, `④ 사람 편집 뒤 자동으로 넣음 · ${what} · ${w.log.join(' ')}`).toBe(w.base.get(e.id))
      w.applied.set(e.id, { source: e.source, at: e.read.at })
    } else if (e.type === 'say') {
      if (e.text.includes('열었어요')) {
        expect(applies.length, `② 넣은 것 없이 "열었어요" · ${what} · ${w.log.join(' ')}`).toBe(1)
        if (e.text.includes('이 컴퓨터 저장소의 기록으로')) expect(applies[0]!.type === 'apply' && applies[0]!.source).toBe('local')
      }
      if (e.text.startsWith('디스크의 버전 기록을 다시 읽지 못했어요 · 지금 버전(')) {
        const a = m ? w.applied.get(m.id) : null
        expect(a, `② 넣은 것 없이 "지금 버전" · ${w.log.join(' ')}`).toBeTruthy()
        expect(e.text, `② 출처가 틀림 · ${w.log.join(' ')}`).toBe(MSG.failShown(a!.source))
      }
    } else if (e.type === 'read') w.open.push({ id: e.id, attempt: e.attempt, m: m! })
    else w.timers.push({ id: e.id, m: m! })
  }
  for (const e of applies) if (e.type === 'apply') w.base.set(e.id, w.gen)
  observe(w)
}
/** 바깥에 보이는 것(diskHeld)만 보고 '풂'을 기록 */
function observe(w: World): void { if (w.installed && w.R.cur && !w.R.diskHeld && !w.replacedIds.has(w.R.cur.id)) w.released.add(w.R.cur.id) }
/** 불변식 ①: 보호를 풀었으면, 그 요청이 받은 디스크 기록 중 지금 가진 것(넣은 기록 at · 넣은 것이 없으면 저장소 at — 같은 at은 충돌)보다 같거나 새 것이 없다 */
function checkHold(w: World): void {
  const m = w.R.cur
  if (!m || m.phase !== 'released') return
  const a = w.applied.get(m.id) ?? null
  for (const at of w.seen.get(m.id) ?? []) {
    const ok = a ? at <= (a.at ?? -Infinity) : at < (MINE.at ?? -Infinity)
    expect(ok, `① 넣지 않은 디스크 기록(at ${at})이 있는데 보호를 풂 · 넣은 것 ${JSON.stringify(a)} · ${w.log.join(' ')}`).toBe(true)
  }
}

function startReq(w: World): void {
  const id = w.nextId++
  if (w.R.cur) w.replacedIds.add(w.R.cur.id)
  w.base.set(id, w.gen); w.applied.set(id, null); w.seen.set(id, [])
  const out = w.R.start(id, MINE, w.gen, true)
  apply(w, out, w.R.cur, 'start')
}

type Step = { name: string; run: (w: World) => void }
type Lim = { edits: number; replaces: number; reinstalls: number; attempts: number; hides?: number; unmounts?: number; hiddenReqs?: number }
function steps(w: World, lim: Lim): Step[] {
  const out: Step[] = []
  const cur = w.R.cur!
  if (w.installed) w.timers.forEach((t, i) => out.push({ name: `T${t.id}`, run: (x) => { const tt = x.timers.splice(i, 1)[0]!; const r = onTimeout(tt.m, x.gen, 3); if (x.replacedIds.has(tt.id)) expect(r, '③ 교체된 요청의 시간 초과가 일함').toEqual([]); if (x.R.cur === tt.m) apply(x, r, tt.m, 'timeout') } }))
  if (w.installed && wantsRetry(cur) && cur.attempts < lim.attempts) out.push({ name: 'R', run: (x) => { const m = x.R.cur!; apply(x, [nextRead(m)], m, 'retry') } })
  w.open.forEach((o, i) => {
    for (const k of KINDS) out.push({ name: `A${o.id}.${o.attempt}=${k}`, run: (x) => {
      const oo = x.open.splice(i, 1)[0]!
      const a = answerOf(k)
      // 참값의 '살아 있음'은 시험이 따로 셈(상태기계의 phase·suspended를 보지 않음): 교체되지 않음 · 깔려 있음 · 바깥에서 풂을 보지 않음
      const live = !x.replacedIds.has(oo.id) && x.installed && !x.released.has(oo.id)
      if (a.kind === 'record' && live) x.seen.get(oo.id)!.push(a.read.at)
      const r = onAnswer(oo.m, oo.attempt, a, x.gen)
      if (x.replacedIds.has(oo.id)) expect(r, `③ 교체된 요청이 답에 반응 · ${x.log.join(' ')}`).toEqual([])
      if (!x.installed) expect(r, `숨김·내린 동안 온 답이 일함 · ${x.log.join(' ')}`).toEqual([]) // 훅은 이때 상태기계를 부르지도 않음(life.active)
      if (x.released.has(oo.id) && !x.replacedIds.has(oo.id)) expect(r.filter((e) => e.type === 'apply'), `푼 뒤 넣음 · ${x.log.join(' ')}`).toEqual([])
      if (x.installed) apply(x, r, oo.m, 'answer')
    } })
  })
  if (w.unmounted) return out // 진짜 내린 뒤에는 늦은 답만
  if (w.edits < lim.edits && w.installed) out.push({ name: 'E', run: (x) => { x.gen++; x.edits++ } })
  if (w.replaces < lim.replaces && w.installed) out.push({ name: 'X', run: (x) => { x.replaces++; startReq(x) } })
  if (w.reinstalls < lim.reinstalls && w.installed) out.push({ name: 'I', run: (x) => { x.reinstalls++; x.R.suspend(); x.timers = []; const m = x.R.cur!; apply(x, x.R.wake(), m, 'wake') } })
  // 9차: 숨김(H) · 다시 보임(S — 숨긴 동안 온 새 요청이 있으면 그것을 먼저 시작, 훅과 같은 순서) · 숨긴 동안 새 요청(Q) · 진짜 내림(U)
  if (w.installed && w.hides < (lim.hides ?? 0)) out.push({ name: 'H', run: (x) => { x.hides++; x.installed = false; x.R.suspend(); x.timers = [] } })
  if (!w.installed && !w.pendingReq && w.replaces < (lim.hiddenReqs ?? 0)) out.push({ name: 'Q', run: (x) => { x.pendingReq = true } })
  if (!w.installed) out.push({ name: 'S', run: (x) => { x.installed = true; if (x.pendingReq) { x.pendingReq = false; x.replaces++; startReq(x) } else { const m = x.R.cur!; apply(x, x.R.wake(), m, 'wake') } } })
  if (w.installed && (lim.unmounts ?? 0) > 0) out.push({ name: 'U', run: (x) => { x.unmounted = true; x.installed = false; x.R.suspend(); x.timers = [] } })
  return out
}

/** 같은 상태(시험 참값 + 상태기계)를 두 번 펼치지 않음 — 불변식은 상태와 그 상태에서의 한 걸음으로 정해지므로 도달 가능한 상태를 모두 덮으면 전수 */
const keyOf = (w: World, depth: number) => JSON.stringify([depth, w.gen, w.edits, w.replaces, w.reinstalls, w.installed, w.unmounted, w.pendingReq, w.hides, [...w.released], w.nextId, w.R.cur, [...w.base], [...w.applied], [...w.seen], w.open.map((o) => [o.id, o.attempt, o.m.id, o.m === w.R.cur]), w.timers.map((t) => [t.id, t.m === w.R.cur]), [...w.replacedIds]])
function explore(lim: Lim & { depth: number; cap: number }): { paths: number; capped: boolean; states: number } {
  let paths = 0, capped = false
  const seen = new Set<string>()
  const w0: World = { R: new RestoreLife(), gen: 0, base: new Map(), applied: new Map(), seen: new Map(), open: [], timers: [], replacedIds: new Set(), nextId: 1, edits: 0, replaces: 0, reinstalls: 0, installed: true, unmounted: false, pendingReq: false, hides: 0, released: new Set(), log: [] }
  startReq(w0)
  const go = (w: World, depth: number) => {
    if (paths >= lim.cap) { capped = true; return }
    const k = keyOf(w, depth)
    if (seen.has(k)) return
    seen.add(k)
    const next = depth < lim.depth ? steps(w, lim) : []
    if (!next.length) { paths++; return }
    for (const s of next) {
      const x = clone(w); x.log.push(s.name)
      s.run(x); checkHold(x)
      go(x, depth + 1)
      if (paths >= lim.cap) { capped = true; return }
    }
  }
  go(w0, 0)
  return { paths, capped, states: seen.size }
}

describe('FX-02 8차 복원 상태기계 — 전수 순서', () => {
  it('시도 2개 · 편집 1 · 교체 1 · 재설치 1: 깊이 10까지 모든 끼워 넣기 순서에서 불변식 ①~④', () => {
    const r = explore({ edits: 1, replaces: 1, reinstalls: 1, attempts: 2, depth: 10, cap: 2_000_000 })
    expect(r.capped).toBe(false); expect(r.states).toBeGreaterThan(1000)
    console.log(`전수 1: 상태 ${r.states}개 · 끝 경로 ${r.paths}개(자르지 않음)`)
  }, 120_000)

  it('시도 3개 · 편집 2 · 교체 0 · 재설치 1: 깊이 10까지 모든 끼워 넣기 순서(같은 상태는 한 번 · 상한 200만)', () => {
    const r = explore({ edits: 2, replaces: 0, reinstalls: 1, attempts: 3, depth: 10, cap: 2_000_000 })
    expect(r.capped).toBe(false); expect(r.states).toBeGreaterThan(1000)
    console.log(`전수 2: 상태 ${r.states}개 · 끝 경로 ${r.paths}개${r.capped ? '(상한에서 자름)' : '(자르지 않음)'}`)
  }, 120_000)

  it('9차 수명 묶음: 숨김·다시 보임·숨긴 동안 온 답·숨긴 동안 새 요청·진짜 내린 뒤 온 답 — 깊이 10까지 모든 순서', () => {
    const r = explore({ edits: 1, replaces: 1, reinstalls: 0, attempts: 2, hides: 2, unmounts: 1, hiddenReqs: 1, depth: 10, cap: 3_000_000 })
    expect(r.capped).toBe(false); expect(r.states).toBeGreaterThan(1000)
    console.log(`전수 3: 상태 ${r.states}개 · 끝 경로 ${r.paths}개(자르지 않음)`)
  }, 240_000)

  // ---- Codex 8차 재현 셋(반드시 포함 — 이름 붙인 순서로도 돌림) ----
  const fresh = () => { const w: World = { R: new RestoreLife(), gen: 0, base: new Map(), applied: new Map(), seen: new Map(), open: [], timers: [], replacedIds: new Set(), nextId: 1, edits: 0, replaces: 0, reinstalls: 0, installed: true, unmounted: false, pendingReq: false, hides: 0, released: new Set(), log: [] }; startReq(w); return w }
  const doStep = (w: World, name: string, lim = { edits: 3, replaces: 2, reinstalls: 2, attempts: 3 }) => { const s = steps(w, lim).find((x) => x.name === name); expect(s, `단계 ${name} 없음 · ${w.log.join(' ')}`).toBeTruthy(); w.log.push(name); s!.run(w); checkHold(w) }

  it('재현 1 — 거절 뒤 같은 at=200: 편집 → 시간 초과(거절) → 다시 읽기 → 옛 시도 at 200 → 최신 시도도 at 200 → 보호 유지', () => {
    const w = fresh()
    for (const s of ['E', 'T1', 'R', 'A1.1=new', 'A1.2=new']) doStep(w, s)
    expect(w.R.cur!.phase).toBe('kept'); expect(w.R.diskHeld).toBe(true); expect(w.applied.get(1)).toBeNull()
  })
  it('재현 1b — 저장소 것을 넣은 뒤 편집 → 옛 시도 at 200(못 넣음) → 최신 시도 at 200 → 보호 유지', () => {
    const w = fresh()
    for (const s of ['T1', 'R', 'E', 'A1.1=new', 'A1.2=new']) doStep(w, s)
    expect(w.R.cur!.phase).toBe('shown'); expect(w.R.diskHeld).toBe(true)
  })
  it('재현 2 — A 대기 → B로 교체 → B 끝남 → 재설치 → A는 다시 읽지도 넣지도 않음', () => {
    const w = fresh()
    doStep(w, 'X'); doStep(w, 'A2.1=new')
    expect(w.R.cur!.id).toBe(2); expect(w.R.cur!.phase).toBe('released')
    const before = w.open.length
    doStep(w, 'I')
    expect(w.open.length).toBe(before) // 새 읽기 없음
    doStep(w, 'A1.1=new') // A의 늦은 답
    expect(w.applied.get(1)).toBeNull()
  })
  it('재현 3 — 저장소 것을 넣은 뒤 옛 시도의 디스크 at 200을 넣고 최신 시도가 실패 → "디스크에서 넣은 기록"이라고 말함', () => {
    const w = fresh()
    doStep(w, 'T1'); doStep(w, 'R')
    const r = onAnswer(w.R.cur!, 1, answerOf('new'), w.gen); apply(w, r, w.R.cur, 'old')
    const f = onAnswer(w.R.cur!, 2, answerOf('fail'), w.gen)
    expect(f).toEqual([{ type: 'say', text: MSG.failShown('disk') }])
    expect(w.R.diskHeld).toBe(true)
  })

  it('9차 문구: 거절(kept) 뒤 저장소와 같은 at의 디스크 기록은 "더 새"라 하지 않음 · 더 새 at이면 "더 새"', () => {
    const w = fresh(); doStep(w, 'E'); doStep(w, 'T1'); doStep(w, 'R')
    expect(onAnswer(w.R.cur!, 1, answerOf('same'), w.gen)).toEqual([{ type: 'say', text: MSG.conflictKeptSame }])
    expect(onAnswer(w.R.cur!, 2, answerOf('new'), w.gen)).toEqual([{ type: 'say', text: MSG.conflictKept }])
    expect(w.R.diskHeld).toBe(true)
  })

  it("근거 있는 none: 이 요청에서 디스크 기록을 본 적 없을 때만 none으로 풂 · 본 뒤 none이면 실패로(보호 유지)", () => {
    const a = fresh(); doStep(a, 'A1.1=none'); expect(a.R.diskHeld).toBe(false)
    const b = fresh(); doStep(b, 'R'); doStep(b, 'A1.1=new'); doStep(b, 'A1.2=none'); expect(b.R.diskHeld).toBe(true)
  })

  it('classify: 다른 작품의 정상 기록 = none · 중간 형태 = 실패 · 이 작품 기록 = record', () => {
    expect(classify({ status: 'ok', text: JSON.stringify({ v: 1, workId: 'other', at: 5, versions: [] }) }, 'w')).toEqual({ kind: 'none' })
    expect(classify({ status: 'ok', text: '{"v":1,"versions":[]}' }, 'w').kind).toBe('fail')
    expect(classify({ status: 'error', detail: 'EIO' }, 'w')).toEqual({ kind: 'fail', why: 'EIO' })
    expect(classify({ status: 'none' }, 'w')).toEqual({ kind: 'none' })
    expect(classify({ status: 'ok', text: JSON.stringify({ v: 1, workId: 'w', at: 7, versions: [] }) }, 'w')).toMatchObject({ kind: 'record', read: { at: 7 } })
  })
})
