/**
 * FX-02 버전 자동 저장 — 늦은·겹친 디스크 읽기와 복원 수명(Codex 6·7차 검토 시험). version-autosave.test.tsx가 파일 크기 상한(40000바이트)을 넘어 나눔(시험 내용 그대로).
 * 등급: 단위(진짜 훅 · 진짜 문서 저장소 · jsdom localStorage · 가짜 시계 · 데스크톱 다리는 가짜 함수).
 */
import { act, render } from '@testing-library/react'
import { Activity, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Version } from '../loop/branch.ts'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { transaction } from './editing.ts'
import { VERSIONS_KEY, versionsText, type VersionsRead } from './recovery.ts'
import { DISK_READ_MS, DISK_RETRY_MS, keepPreviousVersionsAll, requestVersionRestore, useVersionAutosave, type Warn } from './version-autosave.ts'
import { fromSaved, toSaved } from './version-save.ts'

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
const work = (id: string) => createDocumentStore({ ...createSeedProject(), id: id as never })
const applyRef: { current: (r: VersionsRead) => void } = { current: () => undefined }
const holderVersions: { current: Version[] } = { current: [] }
const setVsRef: { current: (f: (v: Version[]) => Version[]) => void } = { current: () => undefined }
const reader = () => { const reads: ((x: unknown) => void)[] = [], writes: W[] = []; setBridge({ autosaveDisk: (a: W & { action: string }) => { if (a.action === 'read') return new Promise((r) => { reads.push(r) }); writes.push({ slot: a.slot, at: a.at, text: a.text }); return Promise.resolve({ status: 'written', file: 'x' }) } }); return { reads, writes } }
const rec1 = (id: string, at: number, amount = 0.2) => { const v = mkVersion(); act(() => { v.experiment.store.dispatch(transaction([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: amount } }], 'a')) }); return versionsText(id, [toSaved(v)], at) }
function Holder3({ original, warn = () => undefined, paused = false }: { original: DocumentStore; warn?: Warn; paused?: boolean }) {
  const [vs, setVs] = useState<Version[]>([])
  applyRef.current = (r) => setVs(r.versions.map(fromSaved))
  setVsRef.current = setVs
  holderVersions.current = vs
  useVersionAutosave(vs, original, paused, warn)
  return null
}
const askFor = (workId: string, target?: DocumentStore, got: number[] = []) => { requestVersionRestore(workId, 'recovery', (r) => { got.push(r.versions.length); applyRef.current(r) }, target); return got }
const flushP = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }

describe('FX-02 version-autosave — 늦은·겹친 읽기', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }) })
  afterEach(() => { vi.useRealTimers(); setBridge(undefined) })

  // ---- Codex 6차 검토(11-26) ----
  for (const how of ['3초 시간 초과', '읽기 실패'] as const) {
    it(`6-P1 첫 복원을 거절(${how})한 뒤 편집 없이 늦게 온 더 새 디스크 답도 넣지 않음 — 사람 편집 유지 · 디스크 덮지 않음`, async () => {
      localStorage.setItem(VERSIONS_KEY, rec1('wJ', 100, 0.2))
      const { reads, writes } = reader(), warn = vi.fn()
      const v = render(<Holder3 original={work('wJ')} warn={warn} />)
      act(() => { setVsRef.current(() => [mkVersion()]) })
      const got = askFor('wJ')
      set(holderVersions.current[0]!, 0.55) // 답을 기다리는 동안 사람 편집
      if (how === '3초 시간 초과') act(() => { vi.advanceTimersByTime(3100) })
      else { await act(async () => { reads[0]!({ status: 'error', detail: 'EIO' }); await flushP() }); act(() => { vi.advanceTimersByTime(DISK_RETRY_MS + 100) }) }
      expect(got).toEqual([]) // 거절
      // 그 뒤 편집 없음 → 늦게 더 새 답
      await act(async () => { reads.at(-1)!({ status: 'ok', text: rec1('wJ', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
      expect(got).toEqual([])
      expect(amountOf(JSON.stringify({ versions: [{ current: JSON.stringify(holderVersions.current[0]!.experiment.store.getSnapshot().document) }] }))).toBe(0.55)
      expect(warn).toHaveBeenLastCalledWith(expect.stringMatching(/넣지 않았어요/))
      act(() => { vi.advanceTimersByTime(2100) })
      expect(amountOf(localStorage.getItem(VERSIONS_KEY))).toBe(0.55)
      expect(writes.filter((w) => w.slot === 'versions')).toHaveLength(0) // 더 새 디스크 기록은 덮지 않음
      v.unmount()
    })
  }

  it('6-P2 다시 읽기도 답이 계속 없으면 15초마다 또 읽음', () => {
    const { reads } = reader()
    askFor('wY')
    render(<Holder3 original={work('wY')} />)
    act(() => { vi.advanceTimersByTime(DISK_READ_MS + 100) })
    for (let i = 0; i < 4; i++) act(() => { vi.advanceTimersByTime(DISK_RETRY_MS) })
    expect(reads.length).toBeGreaterThanOrEqual(5)
  })

  it('6-P2 다른 작품 기록처럼 보이는 중간 형태(workId·at·versions 형식 틀림)는 읽기 실패 — 디스크 칸 보호 유지', async () => {
    for (const text of ['{"v":1,"versions":[]}', '{"v":1,"versions":[],"workId":"wOther"}', '{"v":1,"versions":[],"workId":5,"at":1}', '{"v":1,"versions":[],"workId":"","at":1}', '{"v":1,"versions":"x","workId":"wOther","at":1}', '{"v":1,"versions":[],"workId":"wOther","at":"1"}', 'null']) {
      localStorage.setItem(VERSIONS_KEY, rec1('wN', 100, 0.2))
      const { reads, writes } = reader()
      askFor('wN')
      const v = render(<Holder3 original={work('wN')} />)
      await act(async () => { reads[0]!({ status: 'ok', text, file: 'x', broken: 0 }); await flushP() })
      set(holderVersions.current[0]!, 0.33); act(() => { vi.advanceTimersByTime(2100) })
      expect(writes.filter((w) => w.slot === 'versions'), text).toHaveLength(0)
      v.unmount()
    }
  })

  // ---- Codex 7차 검토(11-26) — 겹친 읽기 · 거절 뒤 문구 · 같은 수명 재설치 ----
  const newerDoc = () => amountOf(JSON.stringify({ versions: [{ current: JSON.stringify(holderVersions.current[0]!.experiment.store.getSnapshot().document) }] }))
  for (const [name, stale] of [['기록 없음', () => ({ status: 'none' })], ['오래된 기록', () => ({ status: 'ok', text: rec1('wO', 50, 0.1), file: 'x', broken: 0 })]] as const) {
    it(`7-P1a 첫 시도의 늦은 답(${name})이 두 번째 시도의 새 답보다 먼저 와도 보호를 풀지 않고, 새 답을 넣음`, async () => {
      localStorage.setItem(VERSIONS_KEY, rec1('wO', 100, 0.2))
      const { reads, writes } = reader()
      const got = askFor('wO')
      render(<Holder3 original={work('wO')} />)
      act(() => { vi.advanceTimersByTime(DISK_READ_MS + 100) }) // 저장소 것 먼저
      expect(got).toEqual([1])
      act(() => { vi.advanceTimersByTime(DISK_RETRY_MS) })
      expect(reads).toHaveLength(2)
      await act(async () => { reads[0]!(stale()); await flushP() }) // 옛 시도의 답
      act(() => { vi.advanceTimersByTime(2100) }); keepPreviousVersionsAll()
      expect(writes.filter((w) => w.slot === 'versions' || w.slot === 'previous-versions')).toHaveLength(0) // 아직 보호(최신 시도의 답 전)
      await act(async () => { reads[1]!({ status: 'ok', text: rec1('wO', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
      expect(got).toEqual([1, 1]); expect(newerDoc()).toBe(0.9)
      act(() => { vi.advanceTimersByTime(2100) })
      expect(amountOf(writes.filter((w) => w.slot === 'versions').at(-1)?.text ?? null)).toBe(0.9)
    })
    it(`7-P1b 두 번째 시도의 새 답이 먼저 오고 첫 시도의 답(${name})이 뒤에 와도 새 답을 버리지 않음`, async () => {
      localStorage.setItem(VERSIONS_KEY, rec1('wO', 100, 0.2))
      const { reads } = reader()
      const got = askFor('wO')
      render(<Holder3 original={work('wO')} />)
      act(() => { vi.advanceTimersByTime(DISK_READ_MS + 100 + DISK_RETRY_MS) })
      await act(async () => { reads[1]!({ status: 'ok', text: rec1('wO', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
      expect(got).toEqual([1, 1])
      await act(async () => { reads[0]!(stale()); await flushP() })
      expect(got).toEqual([1, 1]); expect(newerDoc()).toBe(0.9)
    })
  }

  it('7-P1c 옛 시도의 답이 더 새 기록이면 반영하되(편집 없음), 최신 시도의 답이 올 때까지 디스크 보호는 유지', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wO', 100, 0.2))
    const { reads, writes } = reader()
    const got = askFor('wO')
    render(<Holder3 original={work('wO')} />)
    act(() => { vi.advanceTimersByTime(DISK_READ_MS + 100 + DISK_RETRY_MS) })
    await act(async () => { reads[0]!({ status: 'ok', text: rec1('wO', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
    expect(got).toEqual([1, 1]); expect(newerDoc()).toBe(0.9)
    act(() => { vi.advanceTimersByTime(2100) }); keepPreviousVersionsAll()
    expect(writes.filter((w) => w.slot === 'versions' || w.slot === 'previous-versions')).toHaveLength(0)
    await act(async () => { reads[1]!({ status: 'ok', text: rec1('wO', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
    keepPreviousVersionsAll()
    expect(writes.filter((w) => w.slot === 'previous-versions').length).toBeGreaterThan(0) // 최신 시도가 답한 뒤에야 풂
  })

  it('7-P2 거절한 뒤 다시 읽기도 실패하면 "저장소의 기록으로 열었어요"라고 하지 않음(실제로 넣은 것 없음)', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wX2', 100, 0.2))
    const { reads } = reader(), warn = vi.fn()
    render(<Holder3 original={work('wX2')} warn={warn} />)
    act(() => { setVsRef.current(() => [mkVersion()]) })
    askFor('wX2')
    set(holderVersions.current[0]!, 0.55)
    await act(async () => { reads[0]!({ status: 'error', detail: 'EIO' }); await flushP() })
    act(() => { vi.advanceTimersByTime(DISK_RETRY_MS + 100) })
    await act(async () => { reads[1]!({ status: 'error', detail: 'EIO' }); await flushP() })
    expect(warn.mock.calls.flat().some((m) => typeof m === 'string' && /열었어요/.test(m))).toBe(false)
    expect(warn).toHaveBeenLastCalledWith(expect.stringMatching(/읽지 못했어요.*지금 편집을 그대로/))
  })

  it('7-③ 같은 수명에서 effect가 다시 깔려도(Activity 숨김→보임) 거절한 요청을 다시 시작하지 않고, 늦은 새 답도 넣지 않음', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wH', 100, 0.2))
    const { reads, writes } = reader(), warn = vi.fn()
    const el = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Holder3 original={A} warn={warn} /></Activity>
    const A = work('wH'), v = render(el('visible'))
    act(() => { setVsRef.current(() => [mkVersion()]) })
    const got = askFor('wH')
    set(holderVersions.current[0]!, 0.55)
    act(() => { vi.advanceTimersByTime(DISK_READ_MS + 100) }) // 거절
    expect(got).toEqual([])
    v.rerender(el('hidden')); v.rerender(el('visible')) // 같은 수명 · effect 재설치
    act(() => { vi.advanceTimersByTime(DISK_READ_MS + 100) })
    await act(async () => { for (const r of reads) r({ status: 'ok', text: rec1('wH', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
    expect(got).toEqual([]); expect(newerDoc()).toBe(0.55)
    act(() => { vi.advanceTimersByTime(2100) })
    expect(writes.filter((w) => w.slot === 'versions')).toHaveLength(0)
  })

  it('7-③b 같은 수명 재설치(Activity) 전에 아직 답이 없던 요청은 이어 가서 넣음', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wH2', 100, 0.2))
    const { reads } = reader()
    const A = work('wH2'), el = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Holder3 original={A} /></Activity>
    const got = askFor('wH2'), v = render(el('visible'))
    v.rerender(el('hidden')); v.rerender(el('visible'))
    await act(async () => { reads.at(-1)!({ status: 'ok', text: rec1('wH2', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
    expect(got).toEqual([1]); expect(newerDoc()).toBe(0.9)
  })

  // ---- Codex 9차 검토(11-26) — 훅이 상태기계를 우회하지 않음 ----
  for (const late of [{ status: 'ok', text: '' }, { status: 'error', detail: 'EIO' }] as const) {
    it(`9-P2 진짜 내린 작품(A)의 늦은 답(${late.status})이 보호 묶음에 다시 들어가 다른 작품(B)의 previous 칸 쓰기를 막지 않음`, async () => {
      localStorage.setItem(VERSIONS_KEY, rec1('wA9', 100, 0.2))
      const { reads, writes } = reader()
      askFor('wA9')
      const a = render(<Holder3 original={work('wA9')} />)
      a.unmount()
      render(<Holder3 original={work('wB9')} />)
      await act(async () => { reads[0]!(late.status === 'ok' ? { status: 'ok', text: rec1('wA9', 200, 0.9), file: 'x', broken: 0 } : late); await flushP() })
      keepPreviousVersionsAll()
      expect(writes.filter((w) => w.slot === 'previous-versions').length).toBeGreaterThan(0)
    })
  }

  it('9 숨긴 동안(Activity hidden) 온 답은 받지 않고, 다시 보이면 새로 읽어 그 답으로 넣음', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wHd', 100, 0.2))
    const { reads } = reader()
    const A = work('wHd'), el = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Holder3 original={A} /></Activity>
    const got = askFor('wHd'), v = render(el('visible'))
    v.rerender(el('hidden'))
    await act(async () => { reads[0]!({ status: 'ok', text: rec1('wHd', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
    expect(got).toEqual([])
    v.rerender(el('visible'))
    expect(reads.length).toBe(2)
    await act(async () => { reads[1]!({ status: 'ok', text: rec1('wHd', 300, 0.7), file: 'x', broken: 0 }); await flushP() })
    expect(got).toEqual([1]); expect(newerDoc()).toBe(0.7)
  })

  it('9 숨긴 동안 온 새 요청은 다시 보일 때 이어 가기보다 먼저 시작', async () => {
    localStorage.setItem(VERSIONS_KEY, rec1('wHn', 100, 0.2))
    const { reads } = reader()
    const A = work('wHn'), el = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Holder3 original={A} /></Activity>
    const g1 = askFor('wHn'), v = render(el('visible'))
    v.rerender(el('hidden'))
    const g2 = askFor('wHn')
    v.rerender(el('visible'))
    await act(async () => { for (const r of reads) r({ status: 'ok', text: rec1('wHn', 200, 0.9), file: 'x', broken: 0 }); await flushP() })
    expect(g1).toEqual([]); expect(g2).toEqual([1])
  })
})
