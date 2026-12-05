/**
 * RUE P3 · D2 적용 — 모델 쪽 수용 기준(실제 엔진 렌더 비교는 tools/pd-islands.test.ts):
 * D2-T01(숨은 공유·동기 경계 안 자름 — 제안기 + 실행 제약) · T04(못 하면 원래 계획) · T05(채택 전 미적용) · T06(적용 Undo 한 칸) · 원본 바이트 그대로.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { fastFp, islandRun, planFp, planShapeProblems, refreshPdPlans, samePartition, setPdPlanVerifier, PD_ENGINE_ID, type PdIslandPlan } from './pd-island-plan.ts'
import { applicableIslands, execLimits, splitIslands } from './pd-island-split.ts'
import { pdStoreProblems, withSource, type PdStore } from './pd-defs.ts'
import { pdProblems, type MusicPd } from './music-pd.ts'
import { createDocumentStore } from './history.ts'
import { createSeedProject } from './seed.ts'
import { emptyMusic, type MusicSection } from './music.ts'
import { addTrack } from './music-edit.ts'
import { engineGraph } from '../loop/music-graph.ts'

const FLAT = 'obj 10 10 osc~ 220;\nobj 10 40 dac~;\nconnect 0 0 1 0;\nobj 99 10 phasor~ 3;\nobj 99 40 *~ 0.1;\nobj 99 70 dac~;\nconnect 2 0 3 0;\nconnect 3 0 4 0;'
const SRC = '#N canvas 0 50 450 300 12;\n#X text 5 5 note;\n#X obj 10 10 osc~ 330;\n#X obj 10 40 dac~;\n#X connect 1 0 2 0;\n#N canvas 0 0 200 200 sub 0;\n#X obj 10 10 osc~ 110;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X restore 100 100 pd sub;\n#X array arr 4 float 0;\n#A 0 0.1 0.2 0.3 0.4;\n#X obj 200 10 tabread arr, f 12;\n'
const file = () => (withSource({ patch: '' }, SRC) as { ok: true; store: PdStore }).store
const planFor = (pd: MusicPd): PdIslandPlan => {
  const a = applicableIslands({ id: 't', pd }), s = splitIslands(pd, a.islands)
  if (!s.ok) throw new Error(s.why)
  return { v: 1, policy: 'suggest', islands: a.islands, texts: s.texts, engine: PD_ENGINE_ID, fp: planFp(pd, s.texts), check: { frames: 1, channels: 2, lines: 0, outs: 0, inputs: 0, audioIn: false } }
}
afterEach(() => setPdPlanVerifier(null))

describe('섬 글 가르기 — 정본에서 이끌어 냄(원본은 그대로)', () => {
  it('평평한 글: 맨 위 상자·선을 섬마다 다시 번호 매김', () => {
    const s = splitIslands({ patch: FLAT }, [['0', '1'], ['2', '3', '4']])
    expect(s.ok && s.texts).toEqual(['obj 10 10 osc~ 220;\nobj 10 40 dac~;\nconnect 0 0 1 0;', '\nobj 99 10 phasor~ 3;\nobj 99 40 *~ 0.1;\nobj 99 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;'])
  })
  it('.pd 정본: 하위 패치 통째 · #A는 배열 · `, f` 폭 그대로 · 주석은 첫 섬 · 같은 생성기(pdRuntime)', () => {
    const pd = file(), a = applicableIslands({ id: 't', pd })
    expect(a.blocked).toEqual([]); expect(a.islands).toEqual([['1', '2'], ['3'], ['4', '5']]) // 배열 arr ↔ [tabread arr]는 이름으로 한 섬(T01)
    const s = splitIslands(pd, a.islands) as { ok: true; sources: string[]; texts: string[] }
    expect(s.sources[0]).toBe('#N canvas 0 50 450 300 12;\n#X text 5 5 note;\n#X obj 10 10 osc~ 330;\n#X obj 10 40 dac~;\n#X connect 1 0 2 0;\n')
    expect(s.sources[1]).toContain('#N canvas 0 0 200 200 sub 0;\n#X obj 10 10 osc~ 110;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X restore 100 100 pd sub;')
    expect(s.sources[2]).toContain('#X array arr 4 float 0;\n#A 0 0.1 0.2 0.3 0.4;\n#X obj 200 10 tabread arr, f 12;')
    expect(s.texts[2]).toMatch(/^__pdx 1;/)
    expect(pd.source).toBe(SRC) // 논리 그래프 바이트 그대로
  })
  it('섬을 넘는 선·덮지 않은 상자는 거절(이유)', () => {
    expect(splitIslands({ patch: FLAT }, [['0'], ['1', '2', '3', '4']])).toMatchObject({ ok: false, why: expect.stringContaining('섬을 넘음') })
    expect(splitIslands({ patch: FLAT }, [['0', '1'], ['2', '3']])).toMatchObject({ ok: false, why: expect.stringContaining('#4') })
  })
})

describe('D2-T01 숨은 공유·동기 경계', () => {
  it('제안기가 묶는 것(이름 · ; 메시지 · block~)에 더해 실행 1판 제약: [s cw_out_…]가 여러 섬이면 안 나눔', () => {
    const two = 'obj 0 0 osc~ 1;\nobj 0 30 snapshot~;\nobj 0 60 s cw_out_a;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nobj 90 0 osc~ 2;\nobj 90 30 snapshot~;\nobj 90 60 s cw_out_b;\nconnect 3 0 4 0;\nconnect 4 0 5 0;'
    expect(execLimits({ patch: two }, [['0', '1', '2'], ['3', '4', '5']])[0]).toMatch(/cw_out/)
    expect(applicableIslands({ id: 't', pd: { patch: two } }).islands).toEqual([])
    expect(applicableIslands({ id: 't', pd: { patch: 'obj 0 0 s~ x;\nobj 9 9 r~ x;' } }).islands).toEqual([]) // send~/receive~ 같은 이름 = 한 덩어리
    expect(applicableIslands({ id: 't', pd: { patch: 'obj 0 0 osc~;\nobj 0 9 switch~;\nobj 50 0 osc~;' } }).blocked.join()).toContain('switch~')
  })
})

describe('D2-T05 제안 우선 — 채택 전 미적용 · D2-T04 못 맞추면 원래 계획', () => {
  const track = (pd: MusicPd): MusicSection => { const m = addTrack(emptyMusic(), 'empty', (() => { let k = 0; return () => `p${++k}` })(), 'Pd').music; return { ...m, tracks: m.tracks.map((t) => ({ ...t, pd })) } }
  const rack = (m: MusicSection) => engineGraph(m).tracks[0]!.rack as { patch: string; islands?: string[] }
  it('계획 없음 → 엔진 그래프에 섬 없음(트랙 = 섬 하나) · 검증된 계획 → 섬마다 엔진 글', () => {
    expect(rack(track({ patch: FLAT })).islands).toBeUndefined()
    const pd: MusicPd = { patch: FLAT }; pd.plan = planFor(pd)
    expect(rack(track(pd)).islands).toEqual(pd.plan.texts)
    expect(rack(track(pd)).patch).toBe(FLAT) // 트랙 글(비교군·복구 경로)도 그대로 감
  })
  it('지문이 글과 다름 · 엔진 판 다름 · stale → 원래 track + 이유', () => {
    const pd: MusicPd = { patch: FLAT }; const plan = planFor(pd)
    expect(islandRun({ patch: FLAT + '\nobj 1 1 osc~;', plan }).why).toMatch(/지문/)
    expect(islandRun({ patch: FLAT, plan: { ...plan, engine: 'pd-lite@old' } }).why).toMatch(/엔진 판/)
    expect(islandRun({ patch: FLAT, plan: { v: 1, policy: 'suggest', islands: plan.islands, engine: PD_ENGINE_ID, stale: 'x' } })).toEqual({ texts: null, why: '원래 계획(track)으로 돎 — x' })
  })
  it('편집 뒤(같은 명령 안): 다시 검증할 엔진이 없으면 stale · 검증기가 맞다면 새 섬 · 지문이 맞으면 그대로', () => {
    const pd: MusicPd = { patch: FLAT }; pd.plan = planFor(pd)
    const same = [{ id: 't', pd }]; expect(refreshPdPlans(same)).toBe(same)
    const inside = { patch: FLAT.replace('phasor~ 3', 'phasor~ 5') + '\nobj 99 99 print x;\nconnect 4 0 5 0;', plan: pd.plan } // 같은 나눔(섬 안에 상자 더함)
    const split3 = { patch: FLAT + '\nobj 200 10 osc~ 5;\nobj 200 40 dac~;\nconnect 5 0 6 0;', plan: pd.plan } // 새 덩어리 → 섬 셋
    expect(refreshPdPlans([{ id: 't', pd: inside }])[0]!.pd.plan).toMatchObject({ stale: expect.stringContaining('판정 불가') }) // wasm 안 실림
    setPdPlanVerifier((x) => ({ ok: true, plan: planFor(x) }))
    const kept = refreshPdPlans([{ id: 't', pd: inside }])[0]!.pd.plan!
    expect(kept.stale).toBeUndefined(); expect(kept.islands).toEqual([['0', '1'], ['2', '3', '4', '5']])
    expect(refreshPdPlans([{ id: 't', pd: split3 }])[0]!.pd.plan!.stale).toMatch(/나눔이 바뀜\(섬 2개 → 3개/) // 다른 나눔은 사람이(T05)
    expect(refreshPdPlans([{ id: 't', pd: { patch: FLAT, plan: { ...pd.plan, engine: 'pd-lite@old' } } }])[0]!.pd.plan!.stale).toMatch(/엔진 판이 바뀜/) // 엔진 판 → 관계없는 편집에도 저절로 다시 채택 안 함
    setPdPlanVerifier(() => ({ ok: false, why: '출력 표본이 달라요' }))
    expect(refreshPdPlans([{ id: 't', pd: inside }])[0]!.pd.plan!.stale).toMatch(/출력 표본/)
  })
})

describe('같은 나눔 판정', () => {
  it('섬 수·구성 같음(덧붙임 됨) · 번호 사라짐·합침·나눔은 다름', () => {
    expect(samePartition([['0', '1'], ['2']], [['2', '5'], ['0', '1']])).toBe(true)
    expect(samePartition([['0', '1'], ['2']], [['0'], ['1', '2']])).toBe(false)
    expect(samePartition([['0', '1'], ['2']], [['0', '1', '2']])).toBe(false)
    expect(samePartition([['0', '1'], ['3']], [['0', '1'], ['2']])).toBe(false)
  })
})

describe('저장 꼴 · 원본 보호', () => {
  it('모양 검사 · 이끌어 낸 글을 손으로 고치면 거절(정본 하나) · 지문 대조', () => {
    const pd: MusicPd = { ...file() }; pd.plan = planFor(pd)
    expect(pdProblems(pd, 'pd')).toEqual([]); expect(pdStoreProblems(pd, 'pd')).toEqual([])
    const texts = pd.plan.texts!.map((t, i) => (i ? t : t + '\n#X obj 0 0 osc~;'))
    const bad = { ...pd, plan: { ...pd.plan, texts, fp: planFp(pd, texts) } } // 지문까지 맞춘 손 고친 글 → 거절
    expect(pdStoreProblems(bad, 'pd').join()).toMatch(/이끌어 낸 섬 글과 달라요/)
    const off = { ...pd, plan: { ...pd.plan, texts, fp: '0'.repeat(28) } } // 지문이 안 맞으면 저장은 되지만 엔진에 안 감
    expect(pdStoreProblems(off, 'pd')).toEqual([]); expect(islandRun(off).texts).toBeNull()
    expect(planShapeProblems({ v: 1, policy: 'auto', islands: [['0']], engine: 'x' }, 'p').join()).toMatch(/suggest.*섬 2/)
    expect(fastFp('abc')).toMatch(/^[0-9a-f]{28}$/); expect(fastFp('abc')).not.toBe(fastFp('abd'))
  })
})

describe('D2-T06 적용 · 되돌리기 = 작품 명령 한 칸', () => {
  it('적용 한 칸 → 실행 취소 한 칸이면 원래 track · 정본 바이트 그대로', () => {
    const store = createDocumentStore(createSeedProject())
    const base = addTrack(emptyMusic(), 'empty', (() => { let k = 0; return () => `q${++k}` })(), 'Pd').music
    const set = (pd: MusicPd, id: string) => store.dispatch({ id, label: id, origin: 'user', ops: [{ type: 'music.set', args: { music: { ...base, tracks: base.tracks.map((t) => ({ ...t, pd })) } } }] })
    const pd: MusicPd = file()
    expect(set(pd, 'start').ok).toBe(true)
    const n0 = store.getHistory().past.length
    expect(set({ ...pd, plan: planFor(pd) }, 'apply').ok).toBe(true)
    const tr = () => store.getSnapshot().document.music!.tracks[0]!.pd!
    expect(store.getHistory().past.length).toBe(n0 + 1); expect(tr().plan?.islands).toHaveLength(3); expect(tr().source).toBe(SRC)
    expect(store.undo().ok).toBe(true); expect(tr().plan).toBeUndefined(); expect(tr().source).toBe(SRC)
    expect(store.redo().ok).toBe(true); expect(tr().plan?.fp).toBe(planFor(pd).fp)
  })
})

describe('섬 경계 고정(사용자 12-03 21시 승인) — 실행 계획 정책 · 한 칸 · 저장 꼴', () => {
  const THREE = FLAT + '\nobj 300 10 osc~ 5;\nobj 300 40 dac~;\nconnect 5 0 6 0;'
  it('제안기는 고정을 지키는 안에서만 나눔 · 없는 번호면 못 나눔(이유)', () => {
    expect(applicableIslands({ id: 't', pd: { patch: THREE } }).islands).toHaveLength(3)
    expect(applicableIslands({ id: 't', pd: { patch: THREE, islandFix: [['0', '5']] } }).islands).toEqual([['0', '1', '5', '6'], ['2', '3', '4']])
    expect(applicableIslands({ id: 't', pd: { patch: THREE, islandFix: [['0', '2'], ['2', '5']] } }).islands).toEqual([]) // 다 묶임 → 한 덩어리
    expect(applicableIslands({ id: 't', pd: { patch: THREE, islandFix: [['0', '9']] } }).blocked.join()).toMatch(/고정 묶음 1의 상자 #9가 없음/)
  })
  it('채택한 계획이 고정과 다르면 실행은 원래 track · 편집 명령 안에서 stale', () => {
    const pd: MusicPd = { patch: THREE }; pd.plan = planFor(pd)
    expect(islandRun(pd).texts).not.toBeNull()
    const fixed = { ...pd, islandFix: [['0', '5']] }
    expect(islandRun(fixed).why).toMatch(/고정한 섬 경계/)
    expect(refreshPdPlans([{ id: 't', pd: fixed }])[0]!.pd.plan!.stale).toMatch(/고정한 섬 경계가 바뀜/)
  })
  it('모양 검사 · 저장/열기(JSON 왕복) · 고정 = 작품 명령 한 칸(정본 바이트 그대로)', () => {
    expect(pdProblems({ patch: THREE, islandFix: [['0', '5']] }, 'pd')).toEqual([])
    expect(pdProblems({ patch: THREE, islandFix: [['0']] } as never, 'pd').join()).toMatch(/islandFix/)
    const back = JSON.parse(JSON.stringify({ patch: THREE, islandFix: [['0', '5']] })) as MusicPd
    expect(pdProblems(back, 'pd')).toEqual([]); expect(back.islandFix).toEqual([['0', '5']])
    const store = createDocumentStore(createSeedProject())
    const base = addTrack(emptyMusic(), 'empty', (() => { let k = 0; return () => `f${++k}` })(), 'Pd').music
    const set = (x: MusicPd, id: string) => store.dispatch({ id, label: id, origin: 'user', ops: [{ type: 'music.set', args: { music: { ...base, tracks: base.tracks.map((t) => ({ ...t, pd: x })) } } }] })
    expect(set({ patch: THREE }, 'a').ok).toBe(true)
    expect(set({ patch: THREE, islandFix: [['0', '5']] }, 'fix').ok).toBe(true)
    const tr = () => store.getSnapshot().document.music!.tracks[0]!.pd!
    expect(tr().islandFix).toEqual([['0', '5']]); expect(tr().patch).toBe(THREE)
    expect(store.undo().ok).toBe(true); expect(tr().islandFix).toBeUndefined()
  })
})

describe('검토 3차 3 — 상자 지우기 · 옮기기 때 섬 정책 번호(같은 명령 안)', () => {
  it('지운 상자 뒤 번호는 당기고 · 지운 상자를 가리킨 정책은 풀고 알림 · 옮기기는 그대로 · 실행 취소 한 칸', async () => {
    const { onPolicyNote } = await import('./pd-island-policy.ts')
    const { pdRemove, pdMove } = await import('./pd-record.ts')
    const src = '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 1;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X obj 99 10 osc~ 2;\n#X obj 99 40 dac~;\n#X connect 2 0 3 0;\n#X obj 200 10 osc~ 3;\n#X obj 200 40 dac~;\n#X connect 4 0 5 0;\n'
    const st = (withSource({ patch: '' }, src) as { ok: true; store: PdStore }).store as MusicPd
    const store = createDocumentStore(createSeedProject())
    const base = addTrack(emptyMusic(), 'empty', (() => { let k = 0; return () => `r${++k}` })(), 'Pd').music
    const set = (x: MusicPd, id: string) => store.dispatch({ id, label: id, origin: 'user', ops: [{ type: 'music.set', args: { music: { ...base, tracks: base.tracks.map((t) => ({ ...t, pd: x })) } } }] })
    const tr = () => store.getSnapshot().document.music!.tracks[0]!.pd!
    expect(set({ ...st, islandFix: [['4', '5'], ['0', '2']], islandCut: [['2', '4']] }, 'a').ok).toBe(true)
    const notes: string[] = []; const off = onPolicyNote((_id, t) => notes.push(t))
    const moved = withSource(tr(), (pdMove(tr().source!, '4', 300, 300) as { ok: true; text: string }).text) as { ok: true; store: PdStore }
    expect(set({ ...tr(), ...moved.store }, 'move').ok).toBe(true)
    expect(tr().islandFix).toEqual([['4', '5'], ['0', '2']]); expect(notes).toEqual([]) // 자리만 → 그대로
    const removed = withSource(tr(), (pdRemove(tr().source!, '1') as { ok: true; text: string }).text) as { ok: true; store: PdStore }
    expect(set({ ...tr(), ...removed.store }, 'remove').ok).toBe(true)
    expect(tr().islandFix).toEqual([['3', '4'], ['0', '1']]); expect(tr().islandCut).toEqual([['1', '3']]) // 2→1 · 4→3 · 5→4
    const removed0 = withSource(tr(), (pdRemove(tr().source!, '0') as { ok: true; text: string }).text) as { ok: true; store: PdStore }
    expect(set({ ...tr(), ...removed0.store }, 'remove0').ok).toBe(true)
    expect(tr().islandFix).toEqual([['2', '3']]); expect(tr().islandCut).toEqual([['0', '2']]); expect(notes.join()).toMatch(/고정 묶음 2\(#0 #1\)/) // 지운 #0을 가리킨 묶음은 풀고 알림
    expect(store.undo().ok).toBe(true); expect(tr().islandFix).toEqual([['3', '4'], ['0', '1']]) // 지우기 + 번호 고침 = 한 칸
    off()
  })
})

describe('검토 4차 3 — 내용으로 번호 맞추기(여러 상자 지우기 · 지우기 + 더하기)', () => {
  it('한 번에 #1·#2를 지우면 #3·#4 정책은 #1·#2로 · 지운 것 가리킨 것은 풂 · 하나 지우고 하나 더해 수가 같아도 내용으로 맞춤', async () => {
    const { remapPolicies } = await import('./pd-island-policy.ts')
    const flat = (xs: string[]) => xs.map((x, i) => `obj ${i * 50} 10 ${x};`).join('\n')
    const A: MusicPd = { patch: flat(['osc~ 0', 'osc~ 1', 'osc~ 2', 'osc~ 3', 'osc~ 4']), islandFix: [['1', '3']], islandCut: [['3', '4']] }
    const del2 = { ...A, patch: [0, 3, 4].map((i) => `obj ${i * 50} 10 osc~ ${i};`).join('\n') }
    const r1 = remapPolicies([{ id: 't', pd: A }], [{ id: 't', pd: del2 }])[0]!.pd
    expect(r1.islandFix).toBeUndefined() // #1을 가리킨 묶음 — 풂
    expect(r1.islandCut).toEqual([['1', '2']]) // #3 → #1 · #4 → #2(osc~ 4가 아닌 다른 상자로 옮지 않음)
    const swap = { ...A, patch: [0, 2, 3, 4].map((i) => `obj ${i * 50} 10 osc~ ${i};`).join('\n') + '\nobj 400 10 noise~;' } // #1 지우고 끝에 하나 더함(수 같음)
    const r2 = remapPolicies([{ id: 't', pd: A }], [{ id: 't', pd: swap }])[0]!.pd
    expect(r2.islandFix).toBeUndefined(); expect(r2.islandCut).toEqual([['2', '3']])
    const moveOnly = { ...A, patch: A.patch.replace('obj 150 10 osc~ 3', 'obj 155 90 osc~ 3') } // 자리만 옮김
    expect(remapPolicies([{ id: 't', pd: A }], [{ id: 't', pd: moveOnly }])[0]!.pd.islandCut).toEqual([['3', '4']])
  })
})
