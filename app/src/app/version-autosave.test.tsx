/**
 * FX-02: 버전(실험 갈래) 자동 저장 — (1) 계속 바뀌어도 2초 안에 한 번 (2) 데스크톱이면 디스크 칸 'versions'에도 같은 글 ·
 * 이 컴퓨터 저장소에 못 써도 디스크에는 남기고 그렇다고 알림 (3) 되살릴 때 더 새 기록 · (4) 직전 작업 칸으로 옮기기.
 * 등급: 단위(진짜 훅 · 진짜 문서 저장소 · jsdom localStorage · 가짜 시계 · 데스크톱 다리는 가짜 함수).
 */
import { act, render } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Version } from '../loop/branch.ts'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { transaction } from './editing.ts'
import { PREVIOUS_VERSIONS_KEY, VERSIONS_KEY, parseVersions, versionsText, type VersionsRead } from './recovery.ts'
import { keepPreviousVersionsAll, requestVersionRestore, restoreVersions, useVersionAutosave } from './version-autosave.ts'
import { fromSaved, restoredState, toSaved } from './version-save.ts'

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

  // ---- Codex 3차 검토(11-26) — 복원을 그 작품을 그리는 훅 안으로(설계 다시 짬) ----
  /** 진짜 App처럼: 복원 답을 버전 상태에 넣고 그 상태를 자동 저장 */
  function Holder({ original, warn = () => undefined }: { original: DocumentStore; warn?: (m: string) => void }) {
    const [vs, setVs] = useState<Version[]>([])
    applyRef.current = (r) => setVs(r.versions.map(fromSaved))
    holderVersions.current = vs
    useVersionAutosave(vs, original, false, warn)
    return null
  }
  const applyRef: { current: (r: VersionsRead) => void } = { current: () => undefined }
  const holderVersions: { current: Version[] } = { current: [] }
  const ask = (workId: string, got: number[] = []) => { requestVersionRestore(workId, 'recovery', (r) => { got.push(r.versions.length); applyRef.current(r) }); return got }
  const reader = () => { const reads: ((x: unknown) => void)[] = [], writes: W[] = []; setBridge({ autosaveDisk: (a: W & { action: string }) => { if (a.action === 'read') return new Promise((r) => { reads.push(r) }); writes.push({ slot: a.slot, at: a.at, text: a.text }); return Promise.resolve({ status: 'written', file: 'x' }) } }); return { reads, writes } }
  const rec1 = (id: string, at: number, amount = 0.2) => { const v = mkVersion(); act(() => { v.experiment.store.dispatch(transaction([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: amount } }], 'a')) }); return versionsText(id, [toSaved(v)], at) }

  it('3-P1a 빠른 답(디스크 없음 — 바로 옴)도 그 작품을 그린 뒤 넣음', () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wR', 100))
    const view = render(<Holder original={work('wStart')} />)
    const got = ask('wR') // App: 작품을 바꾼 직후(아직 옛 작품으로 그려짐)
    view.rerender(<Holder original={work('wR')} />)
    expect(got).toEqual([1]); expect(holderVersions.current).toHaveLength(1)
  })

  it('3 복원 답을 기다리는 동안 남은 기록을 덮지 않음 · 다른 작품으로 바뀌면(A→B, A→B→A, 내림) 늦은 답은 버림', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wA', 100))
    const { reads } = reader()
    const view = render(<Holder original={work('wStart')} />)
    const got = ask('wA')
    view.rerender(<Holder original={work('wA')} />)
    act(() => { vi.advanceTimersByTime(1500) })
    expect(JSON.parse(localStorage.getItem(VERSIONS_KEY)!).versions).toHaveLength(1) // 빈 목록으로 덮지 않음
    view.rerender(<Holder original={work('wB')} />)
    view.rerender(<Holder original={work('wA')} />) // A→B→A(새로 연 A)
    await act(async () => { reads[0]!({ status: 'ok', text: rec1('wA', 200), file: 'x', broken: 0 }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(got).toEqual([])
    const got2 = ask('wA')
    view.rerender(<Holder original={work('wA')} />)
    view.unmount() // 내림
    await act(async () => { reads[1]!({ status: 'ok', text: rec1('wA', 300), file: 'x', broken: 0 }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(got2).toEqual([])
  })

  it('3 옛 작품 복원 읽기가 영영 안 와도 지금 작품(B)은 2초 안에 저장', () => {
    const { writes } = reader()
    const view = render(<Holder original={work('wStart')} />)
    ask('wA'); view.rerender(<Holder original={work('wA')} />)
    view.rerender(<Probe versions={[mkVersion()]} original={work('wB')} paused={false} warn={() => undefined} />)
    act(() => { vi.advanceTimersByTime(2000) })
    expect(JSON.parse(localStorage.getItem(VERSIONS_KEY) ?? '{}').workId).toBe('wB')
    expect(writes.some((w) => w.slot === 'versions' && JSON.parse(w.text).workId === 'wB')).toBe(true)
  })

  it('3-P1b 디스크 읽기가 3초 넘게 늦으면: 저장소 것을 먼저 넣고 저장은 하되 디스크 칸은 안 씀 → 더 새 늦은 답(편집 없음)으로 바꾸고 그것을 자동 저장', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wR', 100, 0.2))
    const { reads, writes } = reader()
    const view = render(<Holder original={work('wStart')} />)
    const got = ask('wR'); view.rerender(<Holder original={work('wR')} />)
    act(() => { vi.advanceTimersByTime(3100) })
    expect(got).toEqual([1]) // 저장소 것 먼저
    act(() => { vi.advanceTimersByTime(3000) }) // 자동 저장 돎
    expect(writes.filter((w) => w.slot === 'versions')).toHaveLength(0) // 더 새 디스크 기록을 덮지 않음
    await act(async () => { reads[0]!({ status: 'ok', text: rec1('wR', 200, 0.9), file: 'x', broken: 0 }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(got).toEqual([1, 1])
    expect(amountOf(JSON.stringify({ versions: [{ current: JSON.stringify(holderVersions.current[0]!.experiment.store.getSnapshot().document) }] }))).toBe(0.9)
    act(() => { vi.advanceTimersByTime(2100) })
    expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBe(0.9)
    expect(amountOf(writes.filter((w) => w.slot === 'versions').at(-1)?.text ?? null)).toBe(0.9) // 이제 디스크에도
  })

  it('3-P1b 늦은 더 새 답이 왔는데 그사이 사람이 고쳤으면: 넣지 않고 알림 · 디스크 칸은 계속 안 씀(그 기록 보존) · 편집은 저장소에', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wR', 100, 0.2))
    const { reads, writes } = reader(), warn = vi.fn()
    const view = render(<Holder original={work('wStart')} warn={warn} />)
    const got = ask('wR'); view.rerender(<Holder original={work('wR')} warn={warn} />)
    act(() => { vi.advanceTimersByTime(3100) })
    set(holderVersions.current[0]!, 0.44) // 사람 편집
    await act(async () => { reads[0]!({ status: 'ok', text: rec1('wR', 200, 0.9), file: 'x', broken: 0 }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(got).toEqual([1])
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/그사이 편집이 있어 넣지 않았어요.*덮지 않고 둬요/))
    act(() => { vi.advanceTimersByTime(2100) })
    expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBe(0.44)
    expect(writes.filter((w) => w.slot === 'versions')).toHaveLength(0)
  })

  it('3-P2 디스크 쓰기가 10초 안에 답이 없으면 "확인하지 못했어요"(실패라 하지 않음) · 늦게 되면 알림을 지움', async () => {
    let late: (x: unknown) => void = () => undefined
    setBridge({ autosaveDisk: () => new Promise((r) => { late = r }) })
    const warn = vi.fn(), v = mkVersion()
    render(<Probe versions={[v]} original={work('wW')} paused={false} warn={warn} />)
    set(v, 0.5); act(() => { vi.advanceTimersByTime(900) })
    act(() => { vi.advanceTimersByTime(10_000) })
    expect(warn).toHaveBeenLastCalledWith(expect.stringMatching(/10초 동안 확인하지 못했어요/))
    expect(warn).not.toHaveBeenCalledWith(expect.stringMatching(/쓰지 못했어요/))
    await act(async () => { late({ status: 'written', file: 'x' }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(warn).toHaveBeenLastCalledWith('')
  })

  // ---- Codex 4차 검토(11-26) ----
  const setVsRef: { current: (f: (v: Version[]) => Version[]) => void } = { current: () => undefined }
  function Holder2({ original, warn = () => undefined }: { original: DocumentStore; warn?: (m: string) => void }) {
    const [vs, setVs] = useState<Version[]>([])
    applyRef.current = (r) => setVs(r.versions.map(fromSaved))
    setVsRef.current = setVs
    holderVersions.current = vs
    useVersionAutosave(vs, original, false, warn)
    return null
  }

  it('4-① 늦은 더 새 답 전에 사람이 버전 목록을 바꿨으면(버전 더함) 넣지 않음', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wR', 100, 0.2))
    const { reads } = reader(), warn = vi.fn()
    const view = render(<Holder2 original={work('wStart')} warn={warn} />)
    const got = ask('wR'); view.rerender(<Holder2 original={work('wR')} warn={warn} />)
    act(() => { vi.advanceTimersByTime(3100) })
    act(() => { setVsRef.current((l) => [...l, { ...mkVersion(), id: 'ver-new' }]) }) // 사람이 버전 하나 더함
    await act(async () => { reads[0]!({ status: 'ok', text: rec1('wR', 200, 0.9), file: 'x', broken: 0 }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(got).toEqual([1]); expect(holderVersions.current.map((v) => v.id)).toContain('ver-new')
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/그사이 편집이 있어 넣지 않았어요/))
  })

  it('4-② 앱 상태로: 더 새 기록이 빈 목록이면 버전을 비움(되살린 옛 버전을 남기지 않음)', () => {
    const st = restoredState({ versions: [], dropped: 0, at: 200 })
    expect(st).toEqual({ versions: [], versionId: null, experiment: null })
    const one = restoredState(parseVersions(rec1('wX', 100), 'wX'))
    expect(one.versions).toHaveLength(1); expect(one.versionId).toBe(one.versions[0]!.id)
  })

  it('4-③ StrictMode(effect가 두 번 돎)에서도 맡긴 복원을 잃지 않고, 답을 기다리는 동안 덮지 않음', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wS', 100, 0.2))
    const { reads } = reader()
    const view = render(<StrictMode><Holder2 original={work('wStart')} /></StrictMode>)
    const got = ask('wS'); view.rerender(<StrictMode><Holder2 original={work('wS')} /></StrictMode>)
    act(() => { vi.advanceTimersByTime(1500) })
    expect(JSON.parse(localStorage.getItem(VERSIONS_KEY)!).versions).toHaveLength(1)
    await act(async () => { reads.at(-1)!({ status: 'ok', text: rec1('wS', 200, 0.9), file: 'x', broken: 0 }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(got).toEqual([1]); expect(holderVersions.current).toHaveLength(1)
  })

  it('4-③b StrictMode 첫 마운트(맡긴 뒤 처음 그림 — effect 설치·정리·재설치)에서도 잃지 않음', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wM', 100, 0.2))
    const { reads, writes } = reader()
    const got = ask('wM')
    render(<StrictMode><Holder2 original={work('wM')} /></StrictMode>)
    act(() => { vi.advanceTimersByTime(1500) })
    expect(JSON.parse(localStorage.getItem(VERSIONS_KEY)!).versions).toHaveLength(1) // 빈 목록으로 덮지 않음
    expect(writes.filter((w) => w.slot === 'versions')).toHaveLength(0)
    await act(async () => { reads.at(-1)!({ status: 'ok', text: rec1('wM', 200, 0.9), file: 'x', broken: 0 }); for (let i = 0; i < 5; i++) await Promise.resolve() })
    expect(got).toEqual([1]); expect(holderVersions.current).toHaveLength(1)
  })

  it('4-④ 디스크 읽기 실패(error·거절)는 "디스크 기록 없음"이 아님 — 디스크 칸을 덮지 않고 알림', async () => {
    for (const fail of [() => Promise.resolve({ status: 'error', detail: 'EIO' }), () => Promise.reject(new Error('ipc'))]) {
      localStorage.setItem(VERSIONS_KEY, rec1('wE', 100, 0.2))
      const writes: W[] = [], warn = vi.fn()
      setBridge({ autosaveDisk: (a: W & { action: string }) => { if (a.action === 'read') return fail(); writes.push({ slot: a.slot, at: a.at, text: a.text }); return Promise.resolve({ status: 'written', file: 'x' }) } })
      const view = render(<Holder2 original={work('wStart')} warn={warn} />)
      ask('wE'); view.rerender(<Holder2 original={work('wE')} warn={warn} />)
      await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })
      set(holderVersions.current[0]!, 0.31); act(() => { vi.advanceTimersByTime(2100) })
      expect(writes.filter((w) => w.slot === 'versions')).toHaveLength(0)
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/디스크의 버전 기록을 읽지 못해.*덮지 않아요/))
      expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBe(0.31)
      view.unmount()
    }
  })

  it('4-⑤ 디스크 보호 중 다른 작품으로 바꾸기 직전 쓰기도 디스크 previous-versions 칸은 안 씀', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wP', 100, 0.2))
    const { writes } = reader() // 읽기 답이 영영 없음
    const view = render(<Holder2 original={work('wStart')} />)
    ask('wP'); view.rerender(<Holder2 original={work('wP')} />)
    act(() => { vi.advanceTimersByTime(3100) })
    keepPreviousVersionsAll()
    expect(writes.filter((w) => w.slot === 'previous-versions' || w.slot === 'versions')).toHaveLength(0)
  })

  it('4-P2 디스크 읽기 답이 3초 넘게 없으면 디스크 쓰기를 멈춘다고 알림', () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wF', 100))
    reader(); const warn = vi.fn()
    const view = render(<Holder2 original={work('wStart')} warn={warn} />)
    ask('wF'); view.rerender(<Holder2 original={work('wF')} warn={warn} />)
    act(() => { vi.advanceTimersByTime(3100) })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/디스크 버전 기록 읽기 답이 늦어요.*덮지 않아요/))
  })

  it('4-P2 같은 작품·같은 store에서 다시 맡겨도 복원함', () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wQ', 100))
    const A = work('wQ')
    render(<Holder2 original={A} />)
    const got = ask('wQ') // 다시 그리지 않음
    expect(got).toEqual([1])
  })

  it('4-P2 늦은 성공은 제 알림만 지움(그 뒤 다른 알림이 있으면 그대로)', async () => {
    const lates: ((x: unknown) => void)[] = []
    setBridge({ autosaveDisk: () => new Promise((r) => { lates.push(r) }) })
    const warn = vi.fn(), v = mkVersion()
    render(<Probe versions={[v]} original={work('wL')} paused={false} warn={warn} />)
    set(v, 0.5); act(() => { vi.advanceTimersByTime(900) })
    act(() => { vi.advanceTimersByTime(10_000) }) // A 확인 못 함
    set(v, 0.6); act(() => { vi.advanceTimersByTime(900) })
    await act(async () => { lates[1]!({ status: 'error', detail: 'EIO' }); for (let i = 0; i < 5; i++) await Promise.resolve() }) // B 실패 알림
    await act(async () => { lates[0]!({ status: 'written', file: 'x' }); for (let i = 0; i < 5; i++) await Promise.resolve() }) // A 늦게 됨
    expect(warn).not.toHaveBeenLastCalledWith('')
    expect(warn).toHaveBeenLastCalledWith(expect.stringMatching(/EIO/))
  })

  it('4-P2 restoreVersions를 바로 불러도 디스크 답이 없으면 시간 제한 뒤 저장소 것', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wD', 100))
    setBridge({ autosaveDisk: () => new Promise(() => undefined) })
    const p = restoreVersions('wD', 'recovery')
    await act(async () => { vi.advanceTimersByTime(3100) })
    expect((await p).versions).toHaveLength(1)
  })
})
