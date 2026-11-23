import { act, render } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { transaction } from './editing.ts'
import { useExternalLink } from './use-external-link.ts'

const PARAM = { nodeId: 'node-mapper', paramId: 'amount' }
const amountOf = (store: DocumentStore) => store.getSnapshot().document.composition.nodes['node-mapper']!.params.find((p) => p.id === 'amount')!.base
function setup() {
  const store = createDocumentStore(createSeedProject())
  const sent: number[] = []
  let push: ((v: number) => void) | undefined
  const holder: { link?: ReturnType<typeof useExternalLink> } = {}
  const Probe = ({ tick }: { tick: number }) => {
    const link = useExternalLink({
      store, param: PARAM, value: amountOf(store), name: 'X',
      start: () => Promise.resolve({ status: 'listening', port: 1 }), stop: () => Promise.resolve({ status: 'stopped' }),
      subscribe: (cb) => { push = cb; return () => { push = undefined } },
      // 일부러 렌더마다 새 함수(실제 화면과 같은 조건)
      sendOut: (v) => { sent.push(v); return Promise.resolve({ confirmed: false }) },
    })
    useEffect(() => { holder.link = link })
    return <span data-tick={tick} />
  }
  const view = render(<Probe tick={0} />)
  const rerender = (tick: number) => view.rerender(<Probe tick={tick} />)
  const setLocal = (v: number) => act(() => { store.dispatch(transaction([{ type: 'param.set', args: { ...PARAM, base: v } }], 'local')); rerender(Math.random()) })
  return { store, sent, rerender, setLocal, start: () => act(async () => { await holder.link!.toggle() }), receive: (v: number) => act(() => { push!(v); rerender(Math.random()) }) }
}

describe('useExternalLink — sends only real changes, never echoes, never loses the last value', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }) })
  afterEach(() => { vi.useRealTimers() })

  it('an unrelated re-render does not re-send the same value', async () => {
    const t = setup(); await t.start()
    expect(t.sent).toEqual([0.6]) // 켜는 순간 지금 값 한 번
    for (let i = 1; i < 6; i++) { act(() => { vi.advanceTimersByTime(100); t.rerender(i) }) }
    expect(t.sent).toEqual([0.6])
  })
  it('a received value is applied and not sent back, even after later re-renders', async () => {
    const t = setup(); await t.start()
    act(() => { vi.advanceTimersByTime(100) })
    t.receive(0.25)
    expect(amountOf(t.store)).toBe(0.25)
    for (let i = 1; i < 4; i++) { act(() => { vi.advanceTimersByTime(100); t.rerender(i) }) }
    expect(t.sent).toEqual([0.6])
  })
  it('receiving the value we already have does not swallow the next real change', async () => {
    const t = setup(); await t.start()
    act(() => { vi.advanceTimersByTime(100) })
    t.receive(0.6) // 지금 값과 같음
    act(() => { vi.advanceTimersByTime(100) })
    t.setLocal(0.7)
    expect(t.sent).toEqual([0.6, 0.7])
  })
  it('the last value of a fast drag is sent shortly after, not dropped by the rate limit', async () => {
    const t = setup(); await t.start()
    t.setLocal(0.61); t.setLocal(0.62); t.setLocal(0.63) // 같은 순간(초당 제한 안)
    expect(t.sent.at(-1)).not.toBe(0.63)
    act(() => { vi.advanceTimersByTime(200) })
    expect(t.sent.at(-1)).toBe(0.63)
    expect(t.sent.filter((v) => v === 0.63)).toHaveLength(1)
  })
})
