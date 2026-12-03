/**
 * RUE P3 자동 섬 나누기(사용자 12-03 21:52) — 진짜 wasm 검증기 + 가짜 포트(워커 자리 — 같은 verifyIslands를 다음 차례에)로:
 * 기본 끔 · 작품/트랙/하위 패치 상속·덮어쓰기 · 통과 = 작품 명령 한 칸(기록) · 실행 취소 뒤 같은 글로 다시 안 넣음 · 연속 편집(앞 것 취소·오래된 결과 버림)
 * · 실패 이유 · 동시 작업(넣기 실패) · 저장→열기 뒤 다시 판단 안 함 · 증분 검증(바뀐 섬만 다시 그림) · 분할 경계 지정 원인·대안.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { IslandAuto, type AutoCancel, type AutoReply, type AutoReq } from '../src/loop/pd-island-auto.ts'
import { verifyIslands } from '../src/loop/pd-island-verify.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { emptyMusic, musicProblems, type MusicSection } from '../src/model/music.ts'
import { addTrack } from '../src/model/music-edit.ts'
import { pdProblems, type MusicPd } from '../src/model/music-pd.ts'
import { proposeIslands } from '../src/model/pd-island.ts'
import { withSource, type PdStore } from '../src/model/pd-defs.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as never
const TWO = 'obj 10 10 osc~ 220;\nobj 10 40 *~ 0.3;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nobj 99 10 phasor~ 3;\nobj 99 40 dac~;\nconnect 3 0 4 0;'
const flush = () => new Promise((r) => setTimeout(r, 0))
function rig(fake?: (q: AutoReq) => AutoReply | null, later?: (f: () => void, ms: number) => void) {
  const store = createDocumentStore(createSeedProject())
  const base = addTrack(emptyMusic(), 'empty', (() => { let k = 0; return () => `a${++k}` })(), 'Pd').music
  const posts: (AutoReq | AutoCancel)[] = []
  let reply: (r: AutoReply) => void = () => {}
  const port = { post: (m: AutoReq | AutoCancel) => { posts.push(m); if (m.kind !== 'verify') return; setTimeout(() => { const r = fake ? fake(m) : null; if (r) { reply({ ...r, id: m.id }); return } const v = verifyIslands(m.pd, m.trackId, mod, m.islands); reply(v.ok ? { id: m.id, ok: true, plan: v.plan } : { id: m.id, ok: false, why: v.why }) }, 0) }, onReply: (f: (r: AutoReply) => void) => { reply = f } }
  const music = () => store.getSnapshot().document.music ?? null
  let failApply = false
  const auto = new IslandAuto(port, music, (trackId, plan, label) => {
    if (failApply) return false
    const m = music()!; return store.dispatch({ id: `auto-${Math.random()}`, label, origin: 'system', ops: [{ type: 'music.set', args: { music: { ...m, tracks: m.tracks.map((t) => (t.id === trackId ? { ...t, pd: { ...t.pd!, plan } } : t)) } } }] }).ok
  }, () => 1000, later)
  store.subscribe(() => auto.consider(music()))
  const set = (pd: MusicPd, extra: Partial<MusicSection> = {}) => { const m: MusicSection = { ...base, ...extra, tracks: base.tracks.map((t) => ({ ...t, pd })) }; const r = store.dispatch({ id: `u-${Math.random()}`, label: 'edit', origin: 'user', ops: [{ type: 'music.set', args: { music: m } }] }); if (!r.ok) throw new Error(r.error.message) }
  const pd = () => store.getSnapshot().document.music!.tracks[0]!.pd!
  return { store, auto, posts, set, pd, id: base.tracks[0]!.id, fail: (v: boolean) => { failApply = v } }
}

describe('자동 섬 나누기 — 기본 끔 · 상속 · 덮어쓰기', () => {
  it('기본(설정 없음)은 제안만: 요청도 계획도 없음', async () => {
    const r = rig(); r.set({ patch: TWO }); await flush(); await flush()
    expect(r.posts).toEqual([]); expect(r.pd().plan).toBeUndefined(); expect(r.auto.status.get(r.id)?.state).toBe('off')
  })
  it('작품 기본 허용 → 워커 검증 → 통과만 작품 명령 한 칸(원인·바뀐 경계·검증 기록) → 실행 취소 → 같은 글로 다시 안 넣음', async () => {
    const r = rig(); r.set({ patch: TWO }, { pdIslandAuto: true })
    expect(r.auto.status.get(r.id)?.state).toBe('checking'); expect(r.pd().plan).toBeUndefined() // 검증하는 동안 지금 실행 그대로(계획 없음 = track)
    const n0 = r.store.getHistory().past.length
    await flush(); await flush()
    expect(r.pd().plan).toMatchObject({ islands: [['3', '4'], ['0', '1', '2']], auto: { cause: expect.stringContaining('자동 허용'), prev: null, at: 1000 }, check: { frames: 12288 } })
    expect(r.store.getHistory().past.length).toBe(n0 + 1); expect(r.auto.status.get(r.id)?.state).toBe('applied')
    expect(r.store.undo().ok).toBe(true); expect(r.pd().plan).toBeUndefined()
    await flush(); await flush()
    expect(r.pd().plan).toBeUndefined(); expect(r.posts.filter((p) => p.kind === 'verify')).toHaveLength(1) // 사람이 되돌린 것을 다시 넣지 않음
  })
  it('트랙 끔이 작품 허용을 덮어씀 · 트랙 끔 + 하위 패치 허용 = 그 하위 패치만 따로', async () => {
    const off = rig(); off.set({ patch: TWO, islandAuto: false }, { pdIslandAuto: true }); await flush()
    expect(off.posts).toEqual([])
    const src = '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 330;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X obj 200 10 phasor~ 1;\n#X obj 200 40 dac~;\n#X connect 2 0 3 0;\n#N canvas 0 0 200 200 sub 0;\n#X obj 10 10 osc~ 110;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X restore 100 100 pd sub;\n'
    const st = (withSource({ patch: '' }, src) as { ok: true; store: PdStore }).store as MusicPd
    expect(proposeIslands({ id: 't', pd: st }).islands).toHaveLength(3) // 사람 제안: 셋
    expect(proposeIslands({ id: 't', pd: { ...st, islandAutoSub: { '4': true } } }, { auto: false }).islands).toEqual([['0', '1', '2', '3'], ['4']]) // 자동: 허용된 하위 패치만 따로
    // 이 꼴은 [dac~] 셋의 합 차례가 섬 둘로는 Pd와 비트가 안 맞아 검증이 거절(ASSUMPTION P3-SUM-ORDER — 의미 보존 못 하면 자동 적용 안 함)
    const r = rig(); r.set({ ...st, islandAuto: false, islandAutoSub: { '4': true } }); await flush(); await flush()
    expect(r.pd().plan).toBeUndefined(); expect(r.auto.status.get(r.id)?.why).toMatch(/자동 적용 안 함 — 출력 표본이 달라요/)
    // [dac~]가 둘인 꼴은 통과 → 허용된 하위 패치만 따로 섬
    const src2 = '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 330;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X obj 200 10 loadbang;\n#X obj 200 40 print a;\n#X connect 2 0 3 0;\n#N canvas 0 0 200 200 sub 0;\n#X obj 10 10 osc~ 110;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X restore 100 100 pd sub;\n'
    const st2 = (withSource({ patch: '' }, src2) as { ok: true; store: PdStore }).store as MusicPd
    const q = rig(); q.set({ ...st2, islandAuto: false, islandAutoSub: { '4': true } }); await flush(); await flush()
    expect(q.pd().plan?.islands.map((g) => g.join()).sort()).toEqual(['0,1,2,3', '4'])
  })
})

describe('연속 편집 · 실패 · 동시 작업 · 저장→열기', () => {
  it('연속 편집: 앞 요청은 취소(포트에 cancel) · 앞 결과는 버림 · 최신 판만 넣음', async () => {
    const r = rig(); r.set({ patch: TWO }, { pdIslandAuto: true })
    r.set({ patch: TWO.replace('phasor~ 3', 'phasor~ 7') }, { pdIslandAuto: true })
    expect(r.posts.map((p) => p.kind)).toEqual(['verify', 'cancel', 'verify'])
    await flush(); await flush()
    expect(r.auto.dropped).toBe(1)
    expect(r.pd().plan?.texts?.join()).toContain('phasor~ 7')
  })
  it('검증 실패·판정 불가면 넣지 않고 이유 · 넣기 실패(그 사이 다른 작업)도 이유', async () => {
    const r = rig(() => ({ id: 0, ok: false, why: 'Pd 인쇄 순서·내용이 달라요' }))
    r.set({ patch: TWO }, { pdIslandAuto: true }); await flush()
    expect(r.pd().plan).toBeUndefined(); expect(r.auto.status.get(r.id)).toMatchObject({ state: 'refused', why: expect.stringContaining('인쇄 순서') })
    const q = rig(); q.fail(true); q.set({ patch: TWO }, { pdIslandAuto: true }); await flush(); await flush()
    expect(q.pd().plan).toBeUndefined(); expect(q.auto.status.get(q.id)?.state).toBe('refused')
  })
  it('검토 3차 2: 판정 불가(엔진 준비 전)는 기억하지 않음 — 준비되면(ready) 다시 판단해 적용 · 3번 넘게 판정 불가면 그때 기억', async () => {
    let n = 0
    const later: (() => void)[] = []
    const r = rig(() => (n++ === 0 ? { id: 0, ok: false, why: 'Pd 엔진(wasm)이 아직 준비 안 됨' } : null), (f) => { later.push(f) })
    r.set({ patch: TWO }, { pdIslandAuto: true }); await flush()
    expect(r.pd().plan).toBeUndefined(); expect(r.auto.status.get(r.id)?.why).toMatch(/판정 불가라 다시 판단 대기\(1\/3\)/)
    r.auto.ready(); await flush(); await flush() // 워커가 모듈을 받음
    expect(r.pd().plan?.islands).toHaveLength(2); expect(r.auto.status.get(r.id)?.state).toBe('applied')
    const q = rig(() => ({ id: 0, ok: false, why: '검증 렌더 실패(판정 불가): x' }), (f) => { later.push(f) })
    later.length = 0
    q.set({ patch: TWO }, { pdIslandAuto: true }); await flush()
    for (let k = 0; k < 5; k++) { const f = later.shift(); if (f) f(); await flush() }
    expect(q.posts.filter((p) => p.kind === 'verify')).toHaveLength(4); expect(q.auto.status.get(q.id)?.state).toBe('refused') // 처음 + 다시 3번 → 그 뒤 기억
    q.auto.ready(); await flush() // 다시 해 보기를 다 쓴 뒤라도 엔진이 오면 다시(검토 4차 b)
    expect(q.posts.filter((p) => p.kind === 'verify')).toHaveLength(5)
  })
  it('저장→열기: 설정·계획이 그대로 열리고 다시 판단해도 같은 나눔이면 요청 없음', async () => {
    const r = rig(); r.set({ patch: TWO }, { pdIslandAuto: true }); await flush(); await flush()
    const saved = JSON.parse(JSON.stringify(r.store.getSnapshot().document.music)) as MusicSection
    expect(musicProblems(saved)).toEqual([]); expect(pdProblems(saved.tracks[0]!.pd!, 'pd')).toEqual([])
    const posts: unknown[] = []
    const again = new IslandAuto({ post: (m) => { posts.push(m) }, onReply: () => {} }, () => saved, () => true)
    again.consider(saved)
    expect(posts).toEqual([]); expect(again.status.get(r.id)?.state).toBe('idle')
  })
})

describe('증분 검증 · 분할 경계 지정', () => {
  it('한 섬만 바꾸면 안 바뀐 섬은 다시 안 그림(기억)', () => {
    const a = verifyIslands({ patch: TWO }, 't', mod), b = verifyIslands({ patch: TWO.replace('phasor~ 3', 'phasor~ 9') }, 't', mod)
    expect(a.ok && b.ok).toBe(true)
    expect(b.measured?.cacheHits).toBeGreaterThanOrEqual(1)
  })
  it('지정한 경계가 의미와 부딪치면 의미 우선 — 구체 원인과 대안(공유 [dac~] · 이름 · 고정)', () => {
    const shared = 'obj 0 0 osc~ 1;\nobj 99 0 osc~ 2;\nobj 50 50 dac~;\nconnect 0 0 2 0;\nconnect 1 0 2 1;'
    const c = proposeIslands({ id: 't', pd: { patch: shared, islandCut: [['0', '1']] } }).cuts![0]!
    expect(c.ok).toBe(false); expect(c.why).toMatch(/선 #0\[osc~ 1\] → #2\[dac~\]/); expect(c.alt).toMatch(/\[dac~\]\(#2\)를 덩어리마다 하나씩/)
    const named = proposeIslands({ id: 't', pd: { patch: 'obj 0 0 s foo;\nobj 99 0 r foo;', islandCut: [['0', '1']] } }).cuts![0]!
    expect(named.why).toMatch(/이름 'foo'/); expect(named.alt).toMatch(/같은 쪽으로 함께 옮기거나/)
    const ok = proposeIslands({ id: 't', pd: { patch: TWO, islandCut: [['0', '3']] } })
    expect(ok.cuts![0]).toEqual({ a: '0', b: '3', ok: true }); expect(ok.islands).toHaveLength(2)
    const fixed = proposeIslands({ id: 't', pd: { patch: TWO, islandCut: [['0', '3']], islandFix: [['0', '3']] } }).cuts![0]!
    expect(fixed.alt).toMatch(/고정 1.*풀면/) // 묶기와 나누기가 부딪침
    expect(pdProblems({ patch: TWO, islandCut: [['0', '0']] } as never, 'pd').join()).toMatch(/islandCut/)
  })
})
