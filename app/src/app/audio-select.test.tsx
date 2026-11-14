/**
 * PK-08 "소리 고르기" 화면(jsdom, E1) — 진짜 Web Audio 없이 탭 저장에 합성 PCM을 넣고, 단추 → 잡기 → 샘플·Hz 칸으로 고르기 →
 * 후보 · 규칙 열기 · 뜯기가 이어지는지. 캔버스 끌기·실제 소리는 e2e(Chromium)·real-app에서.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AudioSelect } from './audio-select.tsx'
import type { FmVoice } from './audio-engine.ts'
import type { TapListener } from '../loop/audio-selection.ts'
import { AudioTapStore, TAP_HEARD } from '../loop/audio-selection.ts'
import { createSeedProject } from '../model/seed.ts'

const SR = 48000
function fakeVoice(state: 'on' | 'off' = 'on') {
  let taps: TapListener | null = null
  const v = {
    state, solo: null as string | null,
    subscribe: () => () => {}, getState: () => v.state,
    getTaps: () => taps, setTaps: (l: TapListener | null) => { taps = l },
    setSolo: vi.fn((id: string) => { v.solo = v.solo === id ? null : id }),
  }
  return v
}
const sine = (hz: number, n: number, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR))

describe('소리 고르기 화면', () => {
  it('단추를 열면 잡아 둔 소리 · 샘플·Hz로 고르면 후보(관찰 몫) · 규칙 열기 · 이것만 듣기 · 뜯기', () => {
    const voice = fakeVoice(), project = createSeedProject()
    const onShowNode = vi.fn(), onTorn = vi.fn()
    render(<AudioSelect voice={voice as unknown as FmVoice} project={project} revision={3} onShowNode={onShowNode} onTorn={onTorn} />)
    const store = voice.getTaps() as AudioTapStore
    expect(store).toBeInstanceOf(AudioTapStore) // 붙이자마자 기록 시작(열기 전 소리도 소급해 고름)
    store.context('app-audio:9', SR); store.device('running')
    const fm = sine(440, 48000), other = sine(2000, 48000)
    store.chunk('node-audio-fm', 0, fm, fm.length, {}); store.chunk('other-voice', 0, other, other.length, {})
    const heard = new Float32Array(48000); for (let i = 0; i < heard.length; i++) heard[i] = 0.2 * (fm[i]! + other[i]!)
    store.chunk(TAP_HEARD, 0, heard, heard.length, {})
    store.control({ frame: 0, resultT: 1, fm: new Map([['node-audio-fm', { active: true, carrier: 440, modFreq: 440, index: 1, depth: 440 }]]), expr: new Map(), audible: ['node-audio-fm', 'other-voice'], volume: 0.2 })

    fireEvent.click(screen.getByRole('button', { name: '소리 고르기' }))
    expect(screen.getByRole('dialog', { name: '소리 고르기' })).toHaveTextContent(/잡아 둔 1\.0초 · 들린 소리\(리미터 뒤\) · 시계 app-audio:9/)
    fireEvent.change(screen.getByLabelText('시작 샘플'), { target: { value: '12000' } })
    fireEvent.change(screen.getByLabelText('끝 샘플'), { target: { value: '36000' } })
    fireEvent.change(screen.getByLabelText('아래 Hz'), { target: { value: '400' } })
    fireEvent.change(screen.getByLabelText('위 Hz'), { target: { value: '480' } })
    fireEvent.click(screen.getByRole('button', { name: '이 구간 고르기' }))
    const cands = screen.getAllByTestId('audio-select-candidate')
    expect(cands[0]!.dataset.node).toBe('node-audio-fm')
    expect(cands[0]).toHaveTextContent(/100%.*\[관찰\]/)
    expect(cands[0]).toHaveTextContent(/FM, 비선형/)
    expect(screen.getByTestId('audio-select-answer')).toHaveTextContent('샘플 12000–36000(500.0ms @48000Hz) · 400~480Hz')
    fireEvent.click(screen.getAllByRole('button', { name: '규칙 열기' })[0]!)
    expect(onShowNode).toHaveBeenCalledWith('node-audio-fm')
    fireEvent.click(screen.getAllByRole('button', { name: '이것만 듣기' })[0]!)
    expect(voice.setSolo).toHaveBeenCalledWith('node-audio-fm')
    fireEvent.click(screen.getAllByRole('button', { name: '뜯기' })[0]!)
    expect(onTorn).toHaveBeenCalledTimes(1)
    const [item] = onTorn.mock.calls[0]!
    expect(item.object.ruleNodeIds).toContain('node-mapper')
    expect(item.media.join(' ')).toMatch(/샘플 12000–36000/)
    // 지금 작품에 없는 목소리(other-voice): 규칙 열기·뜯기 막힘(그때 소리는 기록이라 후보로는 남음)
    fireEvent.change(screen.getByLabelText('아래 Hz'), { target: { value: '1900' } })
    fireEvent.change(screen.getByLabelText('위 Hz'), { target: { value: '2100' } })
    fireEvent.click(screen.getByRole('button', { name: '이 구간 고르기' }))
    const gone = screen.getAllByTestId('audio-select-candidate')[0]!
    expect(gone.dataset.node).toBe('other-voice'); expect(gone).toHaveTextContent(/지금 작품에는 없음/)
    expect(gone.querySelector('button')).toBeDisabled()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('TAP-HONEST: 기록기(탭)가 못 켜졌으면 "소리 노드가 이어져 있나요?"가 아니라 그 이유를 말함', () => {
    const voice = Object.assign(fakeVoice('on'), { tapEngine: '소리 고르기 탭을 못 켬: Failed to load worklet module script' })
    render(<AudioSelect voice={voice as unknown as FmVoice} project={createSeedProject()} revision={0} />)
    fireEvent.click(screen.getByRole('button', { name: '소리 고르기' }))
    expect(screen.getByRole('status')).toHaveTextContent(/소리를 기록하지 못하고 있어요 — 소리 고르기 탭을 못 켬: Failed to load worklet module script/)
    expect(screen.getByRole('status')).not.toHaveTextContent(/이어져 있나요/)
  })
  it('기록이 없으면 이유를 말함(가짜 결과를 그리지 않음) · 장치가 멈춘 뒤 구간은 모름', () => {
    const voice = fakeVoice('on')
    render(<AudioSelect voice={voice as unknown as FmVoice} project={createSeedProject()} revision={0} />)
    fireEvent.click(screen.getByRole('button', { name: '소리 고르기' }))
    expect(screen.getByRole('status')).toHaveTextContent(/아직 기록된 소리가 없어요/)
    const store = voice.getTaps() as AudioTapStore
    store.context('app-audio:1', SR); store.device('suspended')
    store.chunk('node-audio-fm', 0, sine(440, 4800), 4800, {})
    fireEvent.click(screen.getByRole('button', { name: '지금으로' }))
    fireEvent.change(screen.getByLabelText('시작 샘플'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('끝 샘플'), { target: { value: '4800' } })
    fireEvent.click(screen.getByRole('button', { name: '이 구간 고르기' }))
    expect(screen.getByTestId('audio-select-answer')).toHaveTextContent(/suspended/)
  })
})
