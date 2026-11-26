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
import { VERSIONS_KEY, versionsText } from './recovery.ts'
import { keepPreviousVersionsAll, restoreVersions, useVersionAutosave } from './version-autosave.ts'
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
})
