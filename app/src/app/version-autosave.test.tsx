/**
 * FX-02: 버전(실험 갈래) 자동 저장 — (1) 계속 바뀌어도 2초 안에 한 번 (2) 데스크톱이면 디스크 칸 'versions'에도 같은 글 ·
 * 이 컴퓨터 저장소에 못 써도 디스크에는 남기고 그렇다고 알림 (3) 되살릴 때 더 새 기록 · (4) 직전 작업 칸으로 옮기기.
 * 등급: 단위(진짜 훅 · 진짜 문서 저장소 · jsdom localStorage · 가짜 시계 · 데스크톱 다리는 가짜 함수).
 */
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Version } from '../loop/branch.ts'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { transaction } from './editing.ts'
import { PREVIOUS_VERSIONS_KEY, VERSIONS_KEY, versionsText } from './recovery.ts'
import { keepPreviousVersionsAll, restoreVersions, restoreVersionsInto, useVersionAutosave } from './version-autosave.ts'
import { toSaved } from './version-save.ts'

type W = { slot: string; at: number; text: string }
const setBridge = (b: unknown) => { (window as unknown as { creativeConnections?: unknown }).creativeConnections = b }
const mkVersion = (): Version => {
  const doc = createSeedProject(), base = Object.freeze({ document: structuredClone(doc), revision: 0 })
  return { id: 'ver-1', name: '실험 1', experiment: Object.freeze({ base, store: createDocumentStore(structuredClone(doc)) }), startT: 0, sourceId: null, parentId: null, createdAt: 1 }
}
const amountOf = (text: string | null): number | null => {
  if (!text) return null
  const cur = (JSON.parse(text) as { versions: { current: string }[] }).versions[0]?.current
  const doc = (cur ? JSON.parse(cur) : null) as { composition?: { nodes: Record<string, { params: { id: string; base: number }[] }> } } | null
  return doc?.composition?.nodes['node-mapper']?.params.find((p) => p.id === 'amount')?.base ?? null
}
const set = (v: Version, base: number) => act(() => { v.experiment.store.dispatch(transaction([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base } }], 'a')) })

function Probe({ versions, original, paused, warn }: { versions: Version[]; original: DocumentStore; paused: boolean; warn: (m: string) => void }) {
  useVersionAutosave(versions, original, paused, warn)
  return null
}

describe('FX-02 version-autosave', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }) })
  afterEach(() => { vi.useRealTimers(); setBridge(undefined) })

  it('버전 값이 0.3초마다 바뀌는 동안에도 2초 안에 씀(예전: 멈출 때까지 안 씀) · 멈추면 0.8초 뒤 마지막 값', () => {
    const v = mkVersion(), original = createDocumentStore(createSeedProject())
    render(<Probe versions={[v]} original={original} paused={false} warn={() => undefined} />)
    act(() => { vi.advanceTimersByTime(900) }) // 처음 한 번(지금 상태)
    localStorage.removeItem(VERSIONS_KEY)
    for (let i = 0; i < 8; i++) { set(v, 0.31 + i / 100); act(() => { vi.advanceTimersByTime(300) }) }
    expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBeGreaterThan(0.31) // 2.4초 동안 계속 바뀜 — 그사이 기록됨
    set(v, 0.77); act(() => { vi.advanceTimersByTime(700) })
    expect(amountOf(localStorage.getItem(VERSIONS_KEY))).not.toBe(0.77)
    act(() => { vi.advanceTimersByTime(200) })
    expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBe(0.77)
  })

  it('복구를 정하기 전(paused)에는 쓰지 않음', () => {
    const v = mkVersion()
    render(<Probe versions={[v]} original={createDocumentStore(createSeedProject())} paused={true} warn={() => undefined} />)
    set(v, 0.5); act(() => { vi.advanceTimersByTime(3000) })
    expect(localStorage.getItem(VERSIONS_KEY)).toBeNull()
  })

  it('데스크톱: 디스크 칸 versions에도 같은 글 · 이 컴퓨터 저장소가 막혀도 디스크에 남기고 그렇다고 알림', async () => {
    const writes: W[] = []
    setBridge({ autosaveDisk: (a: W & { action: string }) => { writes.push({ slot: a.slot, at: a.at, text: a.text }); return Promise.resolve({ status: 'written', file: 'x' }) } })
    const quota = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    const warn = vi.fn(), v = mkVersion()
    render(<Probe versions={[v]} original={createDocumentStore(createSeedProject())} paused={false} warn={warn} />)
    set(v, 0.66); act(() => { vi.advanceTimersByTime(900) })
    quota.mockRestore()
    await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(writes.at(-1)?.slot).toBe('versions'); expect(amountOf(writes.at(-1)!.text)).toBe(0.66)
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/버전을 자동 저장하지 못했어요.*앱 데이터 폴더\(autosave\)의 파일에는 버전을 남겼어요/))
    // 직전 작업 칸으로 옮기기 = 이번 실행에서 쓴 글 그대로 디스크 previous-versions에
    keepPreviousVersionsAll()
    expect(writes.at(-1)?.slot).toBe('previous-versions'); expect(writes.at(-1)?.text).toBe(writes.at(-2)?.text)
  })

  it('되살리기: 저장소와 디스크 중 더 새 기록 · 디스크가 없거나 다른 작품이면 저장소 것', async () => {
    const v = mkVersion(), wid = 'work-1'
    const older = versionsText(wid, [toSaved(v)], 100)
    set(v, 0.88)
    const newer = versionsText(wid, [toSaved(v)], 200)
    localStorage.setItem(VERSIONS_KEY, older)
    setBridge({ autosaveDisk: () => Promise.resolve({ status: 'ok', text: newer, file: 'x', broken: 0 }) })
    const r = await restoreVersions(wid, 'recovery')
    expect(r.at).toBe(200); expect(r.versions[0]!.current.composition.nodes['node-mapper' as never]).toBeDefined()
    expect((r.versions[0]!.current.composition.nodes['node-mapper' as never] as unknown as { params: { id: string; base: number }[] }).params.find((p) => p.id === 'amount')?.base).toBe(0.88)
    expect((await restoreVersions('other-work', 'recovery')).versions).toHaveLength(0)
    localStorage.setItem(VERSIONS_KEY, versionsText(wid, [toSaved(v)], 300))
    expect((await restoreVersions(wid, 'recovery')).at).toBe(300)
    setBridge(undefined); localStorage.clear()
    expect((await restoreVersions(wid, 'recovery')).versions).toHaveLength(0)
  })

  // ---- Codex 검토(11-26) 보강 ----
  it('② 더 새 기록이 빈 목록이어도 그것을 씀(사람이 지운 버전을 되살리지 않음) — 반대도', async () => {
    const v = mkVersion(), wid = 'work-1'
    localStorage.setItem(VERSIONS_KEY, versionsText(wid, [toSaved(v)], 100))
    setBridge({ autosaveDisk: () => Promise.resolve({ status: 'ok', text: versionsText(wid, [], 200), file: 'x', broken: 0 }) })
    let r = await restoreVersions(wid, 'recovery')
    expect(r.at).toBe(200); expect(r.versions).toHaveLength(0)
    localStorage.setItem(VERSIONS_KEY, versionsText(wid, [], 300))
    setBridge({ autosaveDisk: () => Promise.resolve({ status: 'ok', text: versionsText(wid, [toSaved(v)], 100), file: 'x', broken: 0 }) })
    r = await restoreVersions(wid, 'recovery')
    expect(r.at).toBe(300); expect(r.versions).toHaveLength(0)
  })

  it('③ 늦게 온 복원 답: 그사이 다른 작품으로 바뀌었거나 새 복원이 시작됐으면 버림 · 복원을 기다리는 동안 자동 저장이 남은 기록을 덮지 않음', async () => {
    const v = mkVersion(), A = createDocumentStore(createSeedProject()), wid = A.getSnapshot().document.id
    localStorage.setItem(VERSIONS_KEY, versionsText(wid, [toSaved(v)], 100))
    let answer: (x: unknown) => void = () => undefined
    setBridge({ autosaveDisk: (a: { action: string }) => (a.action === 'read' ? new Promise((r) => { answer = r }) : Promise.resolve({ status: 'written', file: 'x' })) })
    const applied: number[] = []
    const view = render(<Probe versions={[]} original={A} paused={false} warn={() => undefined} />)
    const p = restoreVersionsInto(wid, 'recovery', (r) => applied.push(r.versions.length))
    act(() => { vi.advanceTimersByTime(1500) }) // 빈 목록 자동 저장이 돌 때
    expect(JSON.parse(localStorage.getItem(VERSIONS_KEY)!).versions).toHaveLength(1) // 남은 기록 그대로
    // 그사이 다른 작품(B)으로 바뀜
    const B = createDocumentStore({ ...createSeedProject(), id: 'other-work' as never })
    view.rerender(<Probe versions={[]} original={B} paused={false} warn={() => undefined} />)
    await act(async () => { answer({ status: 'none', broken: 0 }); await p })
    expect(applied).toEqual([]) // A의 버전을 B에 붙이지 않음
    // 같은 작품에서 새 복원이 앞의 것을 대신하면 앞의 늦은 답은 버림
    view.rerender(<Probe versions={[]} original={A} paused={false} warn={() => undefined} />)
    const first = restoreVersionsInto(wid, 'recovery', (r) => applied.push(100 + r.versions.length))
    const firstAnswer = answer
    const second = restoreVersionsInto(wid, 'recovery', (r) => applied.push(200 + r.versions.length))
    await act(async () => { answer({ status: 'none', broken: 0 }); firstAnswer({ status: 'none', broken: 0 }); await first; await second })
    expect(applied).toEqual([201])
  })

  it('④ 다른 작품으로 바꾸기 직전: 아직 안 쓴 지금 버전 값을 먼저 쓰고 직전 작업 칸으로(저장소·디스크)', async () => {
    const writes: W[] = []
    setBridge({ autosaveDisk: (a: W & { action: string }) => { writes.push({ slot: a.slot, at: a.at, text: a.text }); return Promise.resolve({ status: 'written', file: 'x' }) } })
    const v = mkVersion()
    render(<Probe versions={[v]} original={createDocumentStore(createSeedProject())} paused={false} warn={() => undefined} />)
    act(() => { vi.advanceTimersByTime(900) })
    set(v, 0.55); act(() => { vi.advanceTimersByTime(100) }) // 자동 저장 기다림(0.8초) 전에
    keepPreviousVersionsAll()
    expect(amountOf(localStorage.getItem(PREVIOUS_VERSIONS_KEY))).toBe(0.55)
    expect(writes.filter((w) => w.slot === 'previous-versions').map((w) => amountOf(w.text)).at(-1)).toBe(0.55)
    const n = writes.length
    act(() => { vi.advanceTimersByTime(3000) }) // 기다리던 타이머는 취소됨(같은 것을 또 쓰지 않음)
    expect(writes.length).toBe(n)
  })

  it('⑤ 이 컴퓨터 저장소는 됐는데 디스크 쓰기만 실패(거절·예외)해도 알림', async () => {
    for (const bad of [() => Promise.reject(new Error('ipc down')), () => { throw new Error('sync') }]) {
      const warn = vi.fn(), v = mkVersion()
      setBridge({ autosaveDisk: bad })
      const view = render(<Probe versions={[v]} original={createDocumentStore(createSeedProject())} paused={false} warn={warn} />)
      set(v, 0.42); act(() => { vi.advanceTimersByTime(900) })
      await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/버전 자동 저장 파일을 쓰지 못했어요.*이 컴퓨터 저장소에는 남아 있어요/))
      view.unmount()
    }
  })

  it('⑥ 버전 목록이 계속 새로 바뀌어(effect 다시 돎) 0.3초마다 다시 걸어도 첫 바뀜부터 2초에는 씀', () => {
    const v = mkVersion(), original = createDocumentStore(createSeedProject())
    const view = render(<Probe versions={[v]} original={original} paused={false} warn={() => undefined} />)
    act(() => { vi.advanceTimersByTime(900) })
    localStorage.removeItem(VERSIONS_KEY)
    set(v, 0.61)
    for (let i = 0; i < 6; i++) { act(() => { vi.advanceTimersByTime(300) }); view.rerender(<Probe versions={[{ ...v }]} original={original} paused={false} warn={() => undefined} />) }
    expect(localStorage.getItem(VERSIONS_KEY)).toBeNull() // 1.8초: 아직
    act(() => { vi.advanceTimersByTime(200) }) // 2.0초
    expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBe(0.61)
  })

  // ---- Codex 2차 검토(11-26) ----
  const work = (id: string) => createDocumentStore({ ...createSeedProject(), id: id as never })
  const slowDisk = () => { const reads: ((x: unknown) => void)[] = []; setBridge({ autosaveDisk: (a: { action: string }) => (a.action === 'read' ? new Promise((r) => { reads.push(r) }) : Promise.resolve({ status: 'written', file: 'x' })) }); return reads }

  it('2-P1a 옛 작품(A)의 복원 읽기가 늦게(또는 영영) 오는 동안에도 지금 작품(B)은 2초 안에 자동 저장', () => {
    slowDisk()
    const A = work('wA'), B = work('wB'), vb = mkVersion()
    const view = render(<Probe versions={[]} original={A} paused={false} warn={() => undefined} />)
    void restoreVersionsInto('wA', 'recovery', () => undefined) // 답이 안 옴
    view.rerender(<Probe versions={[vb]} original={B} paused={false} warn={() => undefined} />)
    localStorage.removeItem(VERSIONS_KEY)
    set(vb, 0.73)
    act(() => { vi.advanceTimersByTime(2000) })
    const rec = JSON.parse(localStorage.getItem(VERSIONS_KEY) ?? 'null') as { workId: string } | null
    expect(rec?.workId).toBe('wB'); expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBe(0.73)
  })

  it('2-P1b A→B→A: 새 복원 없이 A로 돌아와도 처음 A 복원의 늦은 답은 버림', async () => {
    const reads = slowDisk()
    const A = work('wA'), B = work('wB'), applied: number[] = []
    const view = render(<Probe versions={[]} original={A} paused={false} warn={() => undefined} />)
    const p = restoreVersionsInto('wA', 'recovery', (r) => applied.push(r.versions.length))
    view.rerender(<Probe versions={[]} original={B} paused={false} warn={() => undefined} />)
    view.rerender(<Probe versions={[]} original={work('wA')} paused={false} warn={() => undefined} />) // 다시 A(새로 연 것)
    await act(async () => { reads[0]!({ status: 'none', broken: 0 }); await p })
    expect(applied).toEqual([])
  })

  it('2-P1c 복원으로 그 작품을 여는 정상 길(복원 시작 → 그 작품으로 바뀜 → 답)은 그대로 넣음', async () => {
    const reads = slowDisk()
    const v = mkVersion(), applied: number[] = []
    localStorage.setItem(VERSIONS_KEY, versionsText('wR', [toSaved(v)], 100))
    const view = render(<Probe versions={[]} original={work('wStart')} paused={false} warn={() => undefined} />)
    const p = restoreVersionsInto('wR', 'recovery', (r) => applied.push(r.versions.length)) // App: replace 직후 부름(아직 옛 작품으로 그려짐)
    view.rerender(<Probe versions={[]} original={work('wR')} paused={false} warn={() => undefined} />)
    await act(async () => { reads[0]!({ status: 'none', broken: 0 }); await p })
    expect(applied).toEqual([1])
  })

  it('2-P2 훅이 여럿: 하나를 내려도 다른 훅의 "바꾸기 직전 지금 버전 먼저 쓰기"는 남음', () => {
    const v1 = mkVersion(), v2 = mkVersion()
    const a = render(<Probe versions={[v1]} original={work('w1')} paused={false} warn={() => undefined} />)
    render(<Probe versions={[v2]} original={work('w2')} paused={false} warn={() => undefined} />)
    act(() => { vi.advanceTimersByTime(900) })
    a.unmount()
    set(v2, 0.29); act(() => { vi.advanceTimersByTime(100) })
    keepPreviousVersionsAll()
    expect(amountOf(localStorage.getItem(PREVIOUS_VERSIONS_KEY))).toBe(0.29)
  })

  it('2-P2 디스크가 답을 영영 안 주면: 복원은 시간 제한 뒤 이 컴퓨터 저장소 것으로 · 쓰기는 시간 제한 뒤 알림', async () => {
    setBridge({ autosaveDisk: () => new Promise(() => undefined) })
    const v = mkVersion(), applied: number[] = [], warn = vi.fn()
    localStorage.setItem(VERSIONS_KEY, versionsText('wT', [toSaved(v)], 100))
    render(<Probe versions={[]} original={work('wT')} paused={false} warn={warn} />)
    const p = restoreVersionsInto('wT', 'recovery', (r) => applied.push(r.versions.length))
    await act(async () => { vi.advanceTimersByTime(5000); await p })
    expect(applied).toEqual([1])
    act(() => { vi.advanceTimersByTime(900) }) // 자동 저장 한 번(디스크 쓰기는 답이 없음)
    await act(async () => { vi.advanceTimersByTime(15000); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/버전 자동 저장 파일을 쓰지 못했어요\(답 없음/))
  })
})
