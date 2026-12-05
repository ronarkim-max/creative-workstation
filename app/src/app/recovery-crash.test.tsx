/**
 * CRASH-REC-01: (1) 계속 바뀌는 동안에도 자동 저장이 쓰이는지 — 전에는 바뀔 때마다 800 ms 기다림을 새로 시작해, 외부 값 잇기처럼
 * 1초에 여러 번 작품을 고치는 동안에는 한 번도 쓰지 않았다(그 사이 화면이 죽으면 잇기 시작 뒤의 사람 편집까지 모두 잃음).
 * (2) 화면이 죽어 main이 다시 띄웠으면 기존 복구 알림에 까닭과 무엇을 잃었을 수 있는지 · 어느 작품인지 · 작품 파일은 안 바꾼다는 것을 보이는지.
 * 등급: 단위(진짜 훅 · 진짜 문서 저장소 · jsdom localStorage · 가짜 시계 · 데스크톱 다리는 가짜 함수).
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { transaction, systemTransaction } from './editing.ts'
import { AUTOSAVE_KEY, autosaveDelay, writeAutosave } from './recovery.ts'
import { useProjectSafety } from './recovery-ui.tsx'

const PARAM = { nodeId: 'node-mapper', paramId: 'amount' }
type Bridge = { crashNote?: () => Promise<unknown>; flushAutosave?: () => Promise<unknown> }
const setBridge = (b: Bridge | undefined) => { (window as unknown as { creativeConnections?: Bridge }).creativeConnections = b }
const saved = () => { const t = localStorage.getItem(AUTOSAVE_KEY); return t ? JSON.parse(t) as { at: number; dirty: boolean; project: string } : null }

function Probe({ store, onReplace }: { store: DocumentStore; onReplace: (p: Project) => void }) {
  const s = useProjectSafety(store, onReplace, () => true)
  return <div>{s.prompt}{s.dialog}{s.warning && <p role="status">{s.warning}</p>}</div>
}

describe('CRASH-REC-01 자동 저장·화면 죽음 복구', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }) })
  afterEach(() => { vi.useRealTimers(); setBridge(undefined) })

  it('autosaveDelay: 처음 바뀐 뒤 2초를 넘기지 않는다', () => {
    expect(autosaveDelay(0, 0)).toBe(800)
    expect(autosaveDelay(0, 1500)).toBe(500)
    expect(autosaveDelay(0, 2500)).toBe(0)
  })

  it('외부 값이 0.3초마다 작품을 고치는 동안에도 2초 안에 자동 저장 — 그 사이 사람 편집도 들어감 · 쓴 직후 디스크로 내려 달라고 함', () => {
    const flush = vi.fn(() => Promise.resolve({ flushed: true }))
    setBridge({ flushAutosave: flush })
    const store = createDocumentStore(createSeedProject())
    render(<Probe store={store} onReplace={() => undefined} />)
    act(() => { store.dispatch(transaction([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.123 } }], '사람 편집')) })
    for (let i = 0; i < 8; i++) {
      act(() => { vi.advanceTimersByTime(300); const rr = store.dispatch(systemTransaction([{ type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: store.getSnapshot().document.composition.nodes['node-audio-fm']!.params[0]!.id, base: 100 + i } }], 'X에서 받음'), { coalesceKey: 'ext-link-in-X' }); expect(rr.ok).toBe(true) })
    }
    // 2.4초 동안 0.3초마다 바뀜 — 예전(바뀔 때마다 800 ms 새로 기다림)에는 여기서 기록이 없었다
    const r = saved()
    expect(r?.dirty).toBe(true)
    expect(r?.project).toContain('0.123')
    expect(flush).toHaveBeenCalled()
  })

  it('바뀜이 멈추면 예전처럼 0.8초 뒤 한 번 쓴다(마지막 값까지)', () => {
    const store = createDocumentStore(createSeedProject())
    render(<Probe store={store} onReplace={() => undefined} />)
    act(() => { store.dispatch(transaction([{ type: 'param.set', args: { ...PARAM, base: 0.41 } }], 'a')) })
    act(() => { vi.advanceTimersByTime(700) })
    expect(saved()).toBeNull()
    act(() => { vi.advanceTimersByTime(150) })
    expect(saved()?.project).toContain('0.41')
  })

  it('화면이 죽어 다시 띄웠고 남은 작업이 있으면: 알림 줄에 까닭 · 복구 알림에 작품 이름 · "작품 파일은 바꾸지 않음" · 이어서 하기는 화면만 바꿈', async () => {
    const left = createSeedProject(); left.name = '조수정 시험'; left.composition.nodes['node-mapper']!.params[0]!.base = 0.77
    writeAutosave(localStorage, left, true, Date.now())
    setBridge({ crashNote: () => Promise.resolve({ reason: 'oom', exitCode: null, at: 1, times: 1 }) })
    const replaced: Project[] = []
    render(<Probe store={createDocumentStore(createSeedProject())} onReplace={(p) => replaced.push(p)} />)
    await act(async () => { await Promise.resolve() })
    const dlg = screen.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' })
    expect(screen.getByRole('status').textContent).toBe('앱 화면이 갑자기 꺼져(메모리 부족) 다시 띄웠어요 · 저장하지 않은 작업은 이 컴퓨터에 자동 저장돼 있어요("이어서 하기"로 되찾기) — 꺼지기 직전 1~2초의 편집은 빠졌을 수 있어요')
    expect(dlg.textContent).toContain('「조수정 시험」')
    expect(dlg.textContent).toContain('작품 파일은 바꾸지 않음')
    fireEvent.click(screen.getByRole('button', { name: '이어서 하기' }))
    expect(replaced).toHaveLength(1)
    expect(replaced[0]!.composition.nodes['node-mapper']!.params[0]!.base).toBe(0.77)
    expect(screen.queryByRole('status')).toBeNull() // 정하면 알림 줄도 지움
  })

  it('화면이 죽어 다시 띄웠는데 남은 작업이 없으면: 알림 줄에 정직하게 한 줄(복구 알림은 없음) · 데스크톱이 아니면 아무 말 없음', async () => {
    setBridge({ crashNote: () => Promise.resolve({ reason: 'crashed', exitCode: 5, at: 1, times: 2 }) })
    const v = render(<Probe store={createDocumentStore(createSeedProject())} onReplace={() => undefined} />)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('앱 화면이 갑자기 꺼져(오류로 멈춤 · 1분 안에 2번째) 다시 띄웠어요 · 이 컴퓨터에 남은 저장하지 않은 작업은 없어요 — 꺼지기 직전 1~2초의 편집은 빠졌을 수 있어요')
    v.unmount()
    setBridge(undefined)
    render(<Probe store={createDocumentStore(createSeedProject())} onReplace={() => undefined} />)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('지금 화면에 저장 안 한 변경이 있는데 "이어서 하기"를 누르면 먼저 묻는다(지금 작업을 말없이 덮지 않음)', () => {
    const left = createSeedProject(); left.name = '남은 것'
    writeAutosave(localStorage, left, true, Date.now())
    const store = createDocumentStore(createSeedProject()), replaced: Project[] = []
    render(<Probe store={store} onReplace={(p) => replaced.push(p)} />)
    act(() => { store.dispatch(transaction([{ type: 'param.set', args: { ...PARAM, base: 0.5 } }], '지금 편집')) })
    fireEvent.click(screen.getByRole('button', { name: '이어서 하기' }))
    expect(replaced).toHaveLength(0)
    expect(screen.getByRole('alertdialog', { name: '저장하지 않은 변경' }).textContent).toContain('이어서 하기 전에')
  })
})
