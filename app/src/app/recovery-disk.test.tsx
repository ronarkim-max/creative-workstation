/**
 * AUTOSAVE-DISK-01(요청표 97 · 사용자 11-25 "자동 저장을 디스크 파일로도"): 데스크톱에서 자동 저장·직전 작업이 앱 데이터 폴더 파일에도 남고,
 * 다시 켰을 때 이 컴퓨터 저장소(localStorage)와 디스크 중 **더 새 것**을 복구 후보로 묻는지 · 저장소가 비거나 가득 차도 디스크로 이어지는지.
 * 등급: 단위(진짜 훅 · 진짜 문서 저장소 · jsdom localStorage · 디스크 다리는 메모리 가짜 — 진짜 파일 쓰기는 desktop/autosave-disk.test.cjs).
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { transaction } from './editing.ts'
import { AUTOSAVE_KEY, autosaveText, newerRecord, parseAutosave, writeAutosave } from './recovery.ts'
import { useProjectSafety } from './recovery-ui.tsx'

const PARAM = { nodeId: 'node-mapper', paramId: 'amount' }
type Slot = 'autosave' | 'previous'
type Disk = { files: Record<Slot, string[]>; writes: { slot: Slot; text: string }[]; broken: number }
const setBridge = (b: unknown) => { (window as unknown as { creativeConnections?: unknown }).creativeConnections = b }
function fakeDisk(init: Partial<Record<Slot, string[]>> = {}, opts: { fail?: boolean } = {}): Disk {
  const disk: Disk = { files: { autosave: [...(init.autosave ?? [])], previous: [...(init.previous ?? [])] }, writes: [], broken: 0 }
  setBridge({
    autosaveDisk: (a: { action: 'read' | 'write'; slot: Slot; text?: string }) => {
      if (a.action === 'write') { if (opts.fail) return Promise.resolve({ status: 'error', detail: 'EACCES' }); disk.writes.push({ slot: a.slot, text: a.text! }); disk.files[a.slot].push(a.text!); return Promise.resolve({ status: 'written', file: 'x.json' }) }
      const last = disk.files[a.slot].at(-1)
      return Promise.resolve(last ? { status: 'ok', text: last, file: 'x.json', broken: disk.broken } : { status: 'none', broken: disk.broken })
    },
  })
  return disk
}
const work = (name: string, v: number) => { const p = createSeedProject(); p.name = name; p.composition.nodes['node-mapper']!.params[0]!.base = v; return p }
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })

function Probe({ store, onReplace }: { store: DocumentStore; onReplace: (p: Project) => void }) {
  const s = useProjectSafety(store, onReplace, () => true)
  return <div>{s.prompt}{s.dialog}{s.warning && <p role="status">{s.warning}</p>}<button onClick={s.restorePrevious}>직전 작업</button><span data-testid="prev">{String(s.hasPrevious)}</span></div>
}

describe('AUTOSAVE-DISK-01 자동 저장을 디스크 파일로도', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }) })
  afterEach(() => { vi.useRealTimers(); setBridge(undefined) })

  it('newerRecord: 더 새 것 · 디스크만 있으면 디스크 · 저장소 기록이 깨졌으면 그것을 먼저(덮지 않음)', () => {
    const a = parseAutosave(autosaveText(work('a', 0.1), true, 100)), b = parseAutosave(autosaveText(work('b', 0.2), true, 200))
    expect(newerRecord(a, b)).toBe(b); expect(newerRecord(b, a)).toBe(b); expect(newerRecord(null, a)).toBe(a); expect(newerRecord(a, null)).toBe(a)
    const bad = { ok: false as const, reason: '깨짐' }
    expect(newerRecord(bad, b)).toBe(bad)
  })

  it('이 컴퓨터 저장소가 비어도(지워짐·다른 출처) 디스크 파일에서 복구를 묻고 이어서 하기로 그 값', async () => {
    fakeDisk({ autosave: [autosaveText(work('디스크에만', 0.66), true, Date.now() - 1000)] })
    const replaced: Project[] = []
    render(<Probe store={createDocumentStore(createSeedProject())} onReplace={(p) => replaced.push(p)} />)
    expect(screen.queryByRole('alertdialog')).toBeNull() // 디스크 답 전
    await settle()
    expect(screen.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' }).textContent).toContain('「디스크에만」')
    fireEvent.click(screen.getByRole('button', { name: '이어서 하기' }))
    expect(replaced[0]!.composition.nodes['node-mapper']!.params[0]!.base).toBe(0.66)
  })

  it('둘 다 있으면 더 새 것: 디스크가 새로우면 디스크 · 저장소가 새로우면 저장소(오래된 디스크로 덮지 않음)', async () => {
    const t = Date.now()
    writeAutosave(localStorage, work('저장소', 0.11), true, t - 5000)
    fakeDisk({ autosave: [autosaveText(work('디스크', 0.22), true, t - 1000)] })
    const v = render(<Probe store={createDocumentStore(createSeedProject())} onReplace={() => undefined} />)
    await settle()
    expect(screen.getByRole('alertdialog').textContent).toContain('「디스크」')
    v.unmount(); localStorage.clear()
    writeAutosave(localStorage, work('저장소', 0.11), true, t)
    fakeDisk({ autosave: [autosaveText(work('디스크', 0.22), true, t - 1000)] })
    render(<Probe store={createDocumentStore(createSeedProject())} onReplace={() => undefined} />)
    await settle()
    expect(screen.getByRole('alertdialog').textContent).toContain('「저장소」')
  })

  it('저장한 뒤(깨끗한) 저장소 기록이 더 새로우면 디스크의 오래된 dirty 기록으로 묻지 않음', async () => {
    const t = Date.now()
    writeAutosave(localStorage, work('저장함', 0.3), false, t)
    fakeDisk({ autosave: [autosaveText(work('옛', 0.4), true, t - 1000)] })
    render(<Probe store={createDocumentStore(createSeedProject())} onReplace={() => undefined} />)
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('편집하면 저장소와 디스크 파일에 같은 기록 · 저장소가 가득 차도 디스크에는 남기고 그렇다고 알림', async () => {
    const disk = fakeDisk()
    const store = createDocumentStore(createSeedProject())
    render(<Probe store={store} onReplace={() => undefined} />)
    await settle()
    act(() => { store.dispatch(transaction([{ type: 'param.set', args: { ...PARAM, base: 0.123 } }], '편집')) })
    act(() => { vi.advanceTimersByTime(900) })
    await settle()
    expect(disk.writes.at(-1)!.slot).toBe('autosave')
    expect(disk.writes.at(-1)!.text).toBe(localStorage.getItem(AUTOSAVE_KEY))
    expect(JSON.parse(disk.writes.at(-1)!.text).project).toContain('0.123')
    // 저장소 가득(QuotaExceededError)
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    act(() => { store.dispatch(transaction([{ type: 'param.set', args: { ...PARAM, base: 0.456 } }], '편집2')) })
    act(() => { vi.advanceTimersByTime(900) })
    await settle()
    spy.mockRestore()
    expect(JSON.parse(disk.writes.at(-1)!.text).project).toContain('0.456')
    expect(screen.getByRole('status').textContent).toContain('앱 데이터 폴더(autosave)의 파일에는 남겼어요')
  })

  it('디스크 쓰기가 실패하면 숨기지 않고 알림(저장소에는 남음)', async () => {
    fakeDisk({}, { fail: true })
    const store = createDocumentStore(createSeedProject())
    render(<Probe store={store} onReplace={() => undefined} />)
    await settle()
    act(() => { store.dispatch(transaction([{ type: 'param.set', args: { ...PARAM, base: 0.2 } }], '편집')) })
    act(() => { vi.advanceTimersByTime(900) })
    await settle()
    expect(screen.getByRole('status').textContent).toBe('자동 저장 파일을 쓰지 못했어요(EACCES) · 이 컴퓨터 저장소에는 남아 있어요')
  })

  it('"지금은 안 함" = 디스크에도 직전 작업으로 남기고 자동 저장 칸은 깨끗한 기록 — 다음에 켜도 다시 묻지 않음 · 직전 작업은 디스크에서 되찾음', async () => {
    const disk = fakeDisk({ autosave: [autosaveText(work('남은', 0.9), true, Date.now() - 1000)] })
    const v = render(<Probe store={createDocumentStore(createSeedProject())} onReplace={() => undefined} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: '지금은 안 함(직전 작업으로 남김)' }))
    await settle()
    expect(disk.writes.map((w) => w.slot).sort()).toEqual(['autosave', 'previous'])
    expect(JSON.parse(disk.files.autosave.at(-1)!).dirty).toBe(false)
    v.unmount(); localStorage.clear() // 저장소가 비어도
    const replaced: Project[] = []
    render(<Probe store={createDocumentStore(createSeedProject())} onReplace={(p) => replaced.push(p)} />)
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByTestId('prev').textContent).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '직전 작업' }))
    expect(replaced[0]?.name).toBe('남은')
  })

  it('깨진 디스크 파일 수를 알림 줄에(지우지 않았다고)', async () => {
    const disk = fakeDisk(); disk.broken = 2
    render(<Probe store={createDocumentStore(createSeedProject())} onReplace={() => undefined} />)
    await settle()
    expect(screen.getByRole('status').textContent).toContain('4개가 깨져')
  })

  it('FX-02 6차: 작품을 바꾸지 못하면(replace가 null — 조절 중) 복구를 끝난 것으로 치지 않음 · 안내를 닫지 않고 알림 · 다시 누를 수 있음', async () => {
    fakeDisk({ autosave: [autosaveText(work('남은 작업', 0.66), true, Date.now() - 1000)] })
    let ok = false
    const replaced: Project[] = []
    function P2({ store }: { store: DocumentStore }) {
      const s = useProjectSafety(store, (p) => { if (!ok) return null; replaced.push(p); return createDocumentStore(p) }, () => true)
      return <div>{s.prompt}{s.dialog}{s.warning && <p role="status">{s.warning}</p>}</div>
    }
    render(<P2 store={createDocumentStore(createSeedProject())} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: '이어서 하기' }))
    expect(screen.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' })).toBeTruthy() // 안내 그대로
    expect(screen.getByRole('status').textContent).toMatch(/바꾸지 못해 복구하지 않았어요/)
    ok = true
    fireEvent.click(screen.getByRole('button', { name: '이어서 하기' }))
    expect(replaced).toHaveLength(1)
    expect(screen.queryByRole('alertdialog', { name: '저장하지 않은 작업 복구' })).toBeNull()
  })
})
