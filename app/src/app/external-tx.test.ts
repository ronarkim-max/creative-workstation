/**
 * PK-18 외부 쓰기 거래(스펙 PK-18 시험 목록): 쓰기 뒤·답 전 끊김 · 사람이 그새 바꿈 · 읽기 전용 · 묶음(짓기) 중간 죽음 · 두 번 누르기 ·
 * 프로젝트 판이 바뀜 · TD/Blender/Max/Live 되돌리기 차이(가짜) · 다시 켜도 열린 거래가 보임.
 * 등급: unit(가짜 데스크톱 다리 — 진짜 IPC·진짜 프로그램 아님). 진짜 TCP loopback은 desktop 시험, 실제 프로그램은 real-app 대기.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ExternalResult } from './connections.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { structureStores, type TdStructure } from '../loop/td-structure.ts'
import { key } from '../loop/external-transaction.ts'
import { buildExternal, describeResult, editExternalValue, externalHistory, makeUnifiedUndo, plugExternal } from './external-edits.ts'
import { ExternalTxStore, externalTx, planOf, undoHow } from './external-tx.ts'
import type { ExternalItem } from '../loop/external-fragment.ts'

type Edit = { path: string; par: string; value: number | boolean; confirm?: true; expect?: number | boolean }
const W = window as unknown as { creativeConnections?: Record<string, unknown> }
const flush = () => new Promise((r) => setTimeout(r, 0))
const later = (ms: number) => new Promise((r) => setTimeout(r, ms))
const op = (path: string, value: number, root = '/cw_probe'): TdStructure => ({ v: 1, root, ops: [{ path, name: path.split('/').at(-1)!, type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value0', label: 'v', value, mode: 'constant' }] }] })
/** 가짜 프로그램: 값 하나 + Q-01 expect 비교(네 다리와 같은 문구) */
function fakeProgram(name = 'TouchDesigner') {
  const st = { value: 1, calls: [] as Edit[], answer: 'applied' as 'applied' | 'unknown' | 'drop' | 'readonly', delayMs: 0 }
  const set = async (e: Edit): Promise<ExternalResult> => {
    st.calls.push(e)
    if (st.delayMs) await later(st.delayMs)
    if (st.answer === 'readonly') return { status: 'rejected', detail: `${name}: the file is read-only` }
    if (e.expect !== undefined && e.expect !== st.value) return { status: 'rejected', detail: `changed in ${name} since the app saw it (now ${st.value}); not overwritten` }
    if (st.answer === 'drop') return { status: 'unknown', detail: 'connection closed before the answer' } // 보내기 전 끊김이 아니라 답 전 끊김: 값은 바뀌지 않음
    st.value = e.value as number
    return st.answer === 'unknown' ? { status: 'unknown', detail: 'no answer in 3 s' } : { status: 'applied' }
  }
  return { st, set }
}
beforeEach(() => { window.localStorage.clear(); for (const s of ['td', 'blender', 'max', 'ableton'] as const) structureStores[s].set(null) })
afterEach(() => { delete W.creativeConnections })
const uniq = (() => { let n = 0; return () => `/cw_probe/c${++n}` })()

describe('PK-18 외부 쓰기 거래', () => {
  it('쓰기 뒤·답 전 연결 끊김: 성공으로 치지 않음(확인 안 됨) → 다시 켜도 보임 → 다음 구조 관찰로 정리', async () => {
    const td = fakeProgram(); W.creativeConnections = { tdSet: td.set }
    const path = uniq()
    td.st.answer = 'unknown' // 그 프로그램은 적용했지만 답이 사라짐
    const r = await editExternalValue('td', { path, par: 'value0', before: 1, after: 4, label: 'v' }) as { tx?: { id: string; phase: string } }
    expect(r.tx?.phase).toBe('unconfirmed')
    expect(externalHistory.unconfirmed().some((c) => c.kind === 'set' && c.path === path)).toBe(true)
    // 앱을 다시 켬: 같은 저장소에서 새 실행 → 열린 거래가 보이고 한 번 알림
    const next = new ExternalTxStore(() => window.localStorage, 'run-next')
    expect(next.open().map((t) => t.id)).toContain(r.tx!.id)
    const notice = next.previousRunNotice()
    expect(notice).toContain('지난 실행에서 정리되지 않은 외부 쓰기 1개'); expect(notice).toContain('확인 안 됨'); expect(notice).toContain('작업 기록')
    expect(next.previousRunNotice()).toBe('') // 한 번만
    // 새 실행에서 구조가 오면 정리: 쓴 값(4)이 보임 → 적용 확인
    expect(next.observe('td', op(path, 4).ops).get(r.tx!.id)).toBe('committed')
    expect(next.get(r.tx!.id)!.phase).toBe('committed')
  })

  it('보내는 중에 앱이 꺼짐(답 기다리던 거래) → 다시 켜면 "확인 안 됨" · 보내기 전에 꺼진 것은 "보내지 않음"', async () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } } as unknown as Storage
    const a = new ExternalTxStore(() => storage, 'run-a')
    void a.run({ kind: 'set', source: 'blender', path: '/obj/Cube', par: 'location.x', before: 0, after: 1, label: 'x', at: 1 }, 'do', () => new Promise(() => undefined)) // 답이 오지 않음
    await flush()
    const id = a.open()[0]!.id
    expect(a.get(id)!.phase).toBe('applying')
    const b = new ExternalTxStore(() => storage, 'run-b') // 꺼졌다 켬
    expect(b.get(id)!.phase).toBe('unconfirmed')
    expect(b.describe(id)).toContain('답을 받기 전에 앱이 꺼졌어요')
  })

  it('사람이 그새 바꿈: 우리 쓰기 뒤에 받은 구조가 다른 값이면 보내지 않음 · 그 프로그램의 CAS 거절도 덮지 않음으로 남김 · 되돌리기도 사람 값을 덮지 않음', async () => {
    const td = fakeProgram(); W.creativeConnections = { tdSet: td.set }
    const path = uniq(), store = createDocumentStore(createSeedProject()), errors: string[] = []
    const u = makeUnifiedUndo((m) => errors.push(m))
    expect((await editExternalValue('td', { path, par: 'value0', before: 1, after: 2, label: 'v' })).status).toBe('applied')
    // 사람이 TD에서 3으로 돌림 — 앱이 그 구조를 받음(우리 쓰기보다 나중)
    td.st.value = 3; structureStores.td.set(op(path, 3), Date.now() + 5)
    const sent = td.st.calls.length
    u.undo(store); await flush(); await flush()
    expect(td.st.calls.length).toBe(sent) // 보내지도 않음
    expect(td.st.value).toBe(3)
    expect(errors.at(-1)).toMatch(/그새 바뀌어 보내지 않았어요.*앱이 본 2 → 지금 3/)
    expect(u.undoLabel(store)).toContain('v') // 기록은 그대로(나중에 사람이 되돌리면 다시 할 수 있게)
    // 앱의 구조가 오래된 경우: 그 프로그램이 적용 순간 비교(expect) — 거절하면 덮지 않음으로 기록
    const p2 = uniq()
    td.st.value = 1; structureStores.td.set(op(p2, 1), Date.now() - 5) // 우리 쓰기 전에 받은 구조
    expect((await editExternalValue('td', { path: p2, par: 'value0', before: 1, after: 5, label: 'w' })).status).toBe('applied')
    td.st.value = 7 // 사람이 바꿨지만 앱은 아직 구조를 못 받음
    u.undo(store); await flush(); await flush()
    expect(td.st.value).toBe(7)
    expect(td.st.calls.at(-1)).toMatchObject({ path: p2, value: 1, expect: 5 })
    const undoTx = externalTx.all().filter((t) => t.writes[0]?.path === p2 && externalTx.info(t.id)?.role === 'undo').at(-1)!
    expect(undoTx.phase).toBe('failed'); expect(externalTx.info(undoTx.id)!.conflict).toBe(true); expect(externalTx.info(undoTx.id)!.cas).toBe('program')
    expect(externalTx.describe(undoTx.id)).toContain('그새 바뀌어 그 프로그램이 덮지 않음')
  })

  it('읽기 전용·원본 파일: 거래 대상은 모두 우리 공간/살아 있는 값(원본 파일 아님) · 그 프로그램이 거절하면 실행 취소 기록에 넣지 않음', async () => {
    for (const c of [
      { kind: 'set' as const, source: 'td' as const, path: '/a', par: 'b', before: 0, after: 1, label: '', at: 0 },
      { kind: 'plug' as const, source: 'td' as const, id: 'p', root: '/x', ops: [], label: '', at: 0 },
      { kind: 'branch' as const, source: 'blender' as const, id: 'v', root: '/x', ops: [], momentAt: 0, label: '', at: 0 },
      { kind: 'remove-copy' as const, source: 'td' as const, id: 'v', root: '/x', ops: [], momentAt: 0, label: '', at: 0 },
      { kind: 'build' as const, source: 'max' as const, build: 'probe-test-max', label: '', at: 0 },
    ]) for (const f of [true, false]) expect(planOf(c, f).target.kind).not.toBe('user-file')
    const td = fakeProgram(); W.creativeConnections = { tdSet: td.set }
    td.st.answer = 'readonly'
    const before = externalHistory.entries().length, path = uniq()
    const r = await editExternalValue('td', { path, par: 'value0', before: 1, after: 2, label: 'v' })
    expect(r.status).toBe('rejected'); expect(externalHistory.entries().length).toBe(before)
    expect(describeResult('td', r, '')).toContain('read-only')
  })

  it('묶음 중간 죽음(MCP 짓기): 허브가 짓는 중 멈추면 거절이 아니라 "어디까지 지었는지 모름" · 실행 취소 = 그 짓기가 만든 것만 지우기', async () => {
    const calls: string[] = []
    W.creativeConnections = {
      mcpBuild: async ({ build }: { build: string }) => { calls.push(`build:${build}`); return { status: 'rejected', detail: 'MCP 허브가 멈췄어요(1) — 보낸 뒤라 그 프로그램에서 어디까지 됐는지 몰라요' } },
      mcpUndo: async ({ build }: { build: string }) => { calls.push(`undo:${build}`); return { status: 'applied', detail: 'removed 3 of 5 objects' } },
    }
    const store = createDocumentStore(createSeedProject()), errors: string[] = [], notes: string[] = []
    const u = makeUnifiedUndo((m) => errors.push(m), (m) => notes.push(m))
    const r = await buildExternal('probe-test-max', 'max', '시험 짓기 Max')
    expect(r.status).toBe('unknown'); expect(r.detail).toContain('어디까지 지었는지 몰라요')
    expect(r.tx?.phase).toBe('unconfirmed')
    expect(externalHistory.peekUndo()).toMatchObject({ kind: 'build', unconfirmed: true })
    expect(u.undoLabel(store)).toContain('어디까지 지었는지 몰라요')
    expect(externalTx.info(r.tx!.id)!.undoBy).toContain('이름이 적힌 물체만')
    u.undo(store); await flush(); await flush()
    expect(calls).toEqual(['build:probe-test-max', 'undo:probe-test-max'])
    expect(notes.at(-1)).toContain('실행 취소: 뒤에서 짓기: 시험 짓기 Max')
  })

  it('두 번 누르기: 답을 기다리는 동안 같은 행동이 또 와도 한 번만 보냄(값 바꾸기·짓기) · 끝난 뒤 같은 값을 또 바꾸면 CAS가 막음', async () => {
    const td = fakeProgram(); td.st.delayMs = 20
    let builds = 0
    W.creativeConnections = { tdSet: td.set, mcpBuild: async () => { builds++; await later(20); return { status: 'applied', detail: 'ok' } } }
    const path = uniq(), n0 = externalHistory.entries().length
    const [a, b] = await Promise.all([
      editExternalValue('td', { path, par: 'value0', before: 1, after: 6, label: 'v' }),
      editExternalValue('td', { path, par: 'value0', before: 1, after: 6, label: 'v' }),
    ])
    expect(td.st.calls.filter((c) => c.path === path)).toHaveLength(1)
    expect([a.status, b.status]).toEqual(['applied', 'applied'])
    expect((b as { tx?: { duplicate?: true } }).tx?.duplicate).toBe(true)
    expect(externalHistory.entries().length).toBe(n0 + 1)
    const [x, y] = await Promise.all([buildExternal('probe-test', 'blender', 'B'), buildExternal('probe-test', 'blender', 'B')])
    expect(builds).toBe(1); expect(x.status).toBe('applied'); expect(y.tx?.duplicate).toBe(true)
    expect(externalHistory.entries().length).toBe(n0 + 2)
    // 끝난 뒤 한 번 더(사람이 진짜로 다시 누름) — 새 거래지만 값이 이미 6이라 before=1 기대가 틀려 그 프로그램이 덮지 않음
    td.st.delayMs = 0
    expect((await editExternalValue('td', { path, par: 'value0', before: 1, after: 6, label: 'v' })).status).toBe('rejected')
    expect(td.st.value).toBe(6)
  })

  it('프로젝트 판이 바뀜: 받은 구조에 그 OP가 없거나(지워짐·다른 프로젝트) 구조 뿌리가 바뀌면 보내지 않음', async () => {
    const td = fakeProgram(); W.creativeConnections = { tdSet: td.set }
    const path = uniq(), store = createDocumentStore(createSeedProject()), errors: string[] = []
    const u = makeUnifiedUndo((m) => errors.push(m))
    structureStores.td.set(op('/cw_probe/other', 0), Date.now() - 10) // 그 OP가 없는 구조(우리 쓰기 전)
    const r = await editExternalValue('td', { path, par: 'value0', before: 1, after: 2, label: 'v' })
    expect(r.status).toBe('rejected'); expect(td.st.calls).toHaveLength(0)
    expect(describeResult('td', r, '')).toContain('지금 없음')
    // OP가 있을 때 바꾸고, 그 뒤 다른 프로젝트(뿌리)가 열림 → 되돌리기를 보내지 않음
    structureStores.td.set(op(path, 1), Date.now() - 5)
    expect((await editExternalValue('td', { path, par: 'value0', before: 1, after: 2, label: 'v' })).status).toBe('applied')
    structureStores.td.set(op(path, 2, '/project2'), Date.now() + 5)
    const sent = td.st.calls.length
    u.undo(store); await flush(); await flush()
    expect(td.st.calls.length).toBe(sent)
    const undoTx = externalTx.all().filter((t) => t.writes[0]?.path === path && externalTx.info(t.id)?.role === 'undo').at(-1)!
    expect(undoTx.phase).toBe('conflict')
    expect(externalTx.describe(undoTx.id)).toContain('구조 뿌리가 바뀌었어요(/cw_probe → /project2)')
  })

  it('막지 않는 경우(쓰기를 줄이지 않음): 받은 구조 밖의 경로·구조에 없는 매개변수는 앱이 판단하지 않고 그 프로그램의 expect에 맡김', async () => {
    const td = fakeProgram(); W.creativeConnections = { tdSet: td.set }
    structureStores.td.set(op('/cw_probe/known', 1), Date.now() - 5)
    const r1 = await editExternalValue('td', { path: '/project1/elsewhere', par: 'value0', before: 1, after: 2, label: 'a' }) as { status: string; tx?: { id: string } }
    expect(r1.status).toBe('applied'); expect(externalTx.info(r1.tx!.id)!.cas).toBe('program')
    td.st.value = 1
    const r2 = await editExternalValue('td', { path: '/cw_probe/known', par: 'other', before: 1, after: 3, label: 'b' }) as { status: string; tx?: { id: string } }
    expect(r2.status).toBe('applied'); expect(externalTx.describe(r2.tx!.id)).toContain('적용 확인')
    expect(td.st.calls.map((c) => c.expect)).toEqual([1, 1])
  })

  it('TD·Blender·Max·Live 되돌리기 차이(가짜): 값은 네 프로그램 모두 CAS로(expect=우리가 넣은 값) · 꽂기는 우리 것만 지움 · Max 짓기는 이름 붙은 물체만', async () => {
    const progs = { td: fakeProgram('TouchDesigner'), blender: fakeProgram('Blender'), max: fakeProgram('Max'), ableton: fakeProgram('Ableton') }
    const unplugged: string[] = []
    W.creativeConnections = {
      tdSet: progs.td.set, blenderSet: progs.blender.set, maxSet: progs.max.set, abletonSet: progs.ableton.set,
      blenderPlug: async () => ({ status: 'applied' }), blenderUnplug: async ({ id }: { id: string }) => { unplugged.push(id); return { status: 'applied' } },
    }
    const store = createDocumentStore(createSeedProject()), errors: string[] = []
    const u = makeUnifiedUndo((m) => errors.push(m))
    for (const src of ['td', 'blender', 'max', 'ableton'] as const) {
      const p = progs[src], path = `/${src}/k`
      p.st.value = 1
      await editExternalValue(src, { path, par: 'v', before: 1, after: 9, label: `${src} 값` })
      u.undo(store); await flush(); await flush()
      expect(p.st.calls.at(-1)).toEqual({ path, par: 'v', value: 1, confirm: true, expect: 9 })
      expect(p.st.value).toBe(1)
    }
    const item = { id: 'frag', name: '조각', source: 'blender', rootPath: '/obj/Cube', ops: [{ path: '/obj/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] }, { path: '/obj/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [] }] } as unknown as ExternalItem
    expect(await plugExternal(item, 'Sphere')).toContain('CW_Plugged')
    u.undo(store); await flush(); await flush()
    expect(unplugged).toHaveLength(1); expect(unplugged[0]).toMatch(/^frag-/)
    // TEAR-SEPARATE-01(2안): 움직임만 담긴 조각도 꽂고(무엇을 다시 만드는지 말함) 실행 취소로 뺀다 · 물체뿐이거나 표본 없는 움직임은 보내기 전에 거절
    const anim = (pars: unknown[]) => ({ id: 'mot', name: '움직임', source: 'blender', rootPath: '/obj/Cube/cw_motion', ops: [{ path: '/obj/Cube/cw_motion', name: 'Cube motion', type: 'ACTION', family: 'ANIM', x: 0, y: 0, inputs: [], refs: [], pars }] }) as unknown as Parameters<typeof plugExternal>[0]
    const said = await plugExternal(anim([{ name: 'location_z', label: 'z', value: 0, mode: 'constant', keys: [[1, 0], [25, 4]] }]), 'Sphere')
    expect(said).toContain('CW_Plugged'); expect(said).toContain('위치·회전·크기 곡선만')
    u.undo(store); await flush(); await flush()
    expect(unplugged).toHaveLength(2); expect(unplugged[1]).toMatch(/^mot-/)
    expect(await plugExternal(anim([{ name: 'fps', label: 'fps', value: 24, mode: 'constant' }]), 'Sphere')).toContain('모디파이어나 움직임이나 빛이 있는')
    expect(unplugged).toHaveLength(2)
    // 되돌리는 방법은 프로그램·종류마다 다르고 화면에 그대로 말한다(그 프로그램 자체 실행 취소와 같다고 하지 않음)
    expect(undoHow({ kind: 'set', source: 'td' })).toContain('CAS')
    expect(undoHow({ kind: 'set', source: 'ableton' })).toContain('실기기로 확인 전')
    expect(undoHow({ kind: 'build', source: 'max' })).toContain('Max MCP에는 실행 취소가 없음')
    expect(undoHow({ kind: 'build', source: 'blender' })).toContain('되돌리기 파일')
    expect(undoHow({ kind: 'plug', source: 'blender' })).toContain('CW_Plugged')
    expect(errors).toEqual([])
  })

  it('거래 기록: 하기·되돌리기·다시 하기가 각자 거래(되돌리기 = 쓰기를 뒤집은 것) · 열린 거래만 open', async () => {
    const td = fakeProgram(); W.creativeConnections = { tdSet: td.set }
    const path = uniq(), store = createDocumentStore(createSeedProject())
    const u = makeUnifiedUndo(() => undefined)
    await editExternalValue('td', { path, par: 'value0', before: 1, after: 3, label: 'v' })
    u.undo(store); await flush(); await flush()
    u.redo(store); await flush(); await flush()
    const mine = externalTx.all().filter((t) => t.writes[0]?.path === path)
    expect(mine.map((t) => externalTx.info(t.id)!.role)).toEqual(['do', 'undo', 'redo'])
    expect(mine.map((t) => t.phase)).toEqual(['committed', 'committed', 'committed'])
    expect(mine[1]!.writes[0]).toMatchObject({ before: 3, after: 1 }); expect(mine[1]!.reads[0]).toMatchObject({ expect: 3 })
    expect(mine.every((t) => !externalTx.open().includes(t))).toBe(true)
    // 저장 모양: 작품 파일이 아니라 작업 기록 키 하나
    const saved = JSON.parse(window.localStorage.getItem('cw.externalTx.v1')!) as { v: number; txs: { id: string }[] }
    expect(saved.v).toBe(1); expect(saved.txs.some((t) => t.id === mine[0]!.id)).toBe(true)
    expect(key(path, 'value0')).toContain(path)
  })
})
