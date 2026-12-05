/**
 * FX-06 검토 11-26 회귀: 내보내기는 다시 연 작품의 샘플 복원(restoreSamples)이 끝난 뒤 PCM을 모은다 · 취소 뒤에는 결과를 내지 않는다.
 * 등급: unit(화면 줄 길 — node에는 Worker 없음 · 진짜 renderMusic). 복원은 가짜(늦게 끝나는 약속)로 '복원 중에 누름'을 만든다.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Pcm } from '../loop/music-samples.ts'

const store = vi.hoisted(() => ({ sessionSamples: new Map<string, unknown>(), release: null as null | (() => void) }))
vi.mock('./music-sample-store.ts', () => ({
  sessionSamples: store.sessionSamples,
  restoreSamples: () => new Promise<void>((resolve) => { store.release = resolve }),
}))

import { exportMusic, ExportCancelled } from './music-export.ts'
import { renderMusic } from '../loop/music-render.ts'
import { addFileAsset, addTrack, paintSteps, setModuleFields } from '../model/music-edit.ts'
import { emptyMusic } from '../model/music.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const SHA = 'b'.repeat(64)
function sampled() {
  let m = addTrack(emptyMusic(), 'kick', id).music
  const t = m.tracks[0]!.id
  m = paintSteps(m, t, [0], 'on')
  const r = addFileAsset(m, { name: 's.wav', bytes: 1, sha256: SHA }, id); m = r.music
  const s = m.tracks[0]!.chain.find((c) => c.type === 'sampler')!
  return setModuleFields(m, t, s.id, { sample: r.assetId })
}
const pcm: Pcm = { rate: 48000, ch: [new Float32Array(4800).fill(0.3), new Float32Array(4800).fill(0.3)] }

describe('FX-06 내보내기 ↔ 샘플 복원', () => {
  it('복원 중에 누르면 복원이 끝난 뒤의 샘플로 그림(예전: 샘플 없는 WAV)', async () => {
    store.sessionSamples.clear()
    const run = exportMusic(sampled() as never, { sampleRate: 48000 }, { mix: true })
    expect(run.where).toBe('main')
    await new Promise((r) => setTimeout(r, 10))
    store.sessionSamples.set(SHA, pcm); store.release!() // 복원이 이제 끝남
    const [mix] = (await run.promise).renders
    expect(mix!.missingSamples).toEqual([])
    expect(mix!.peak).toBeGreaterThan(0.01)
  })
  it('취소하면 ExportCancelled — 결과 없음', async () => {
    store.sessionSamples.clear()
    const run = exportMusic(sampled() as never, { sampleRate: 48000 }, { mix: true })
    run.cancel(); store.release!()
    await expect(run.promise).rejects.toBeInstanceOf(ExportCancelled)
  })
  it('화면 줄 길 결과 = 동기 renderMusic(PCM 비트 같음 · 샘플 포함) — peak가 아니라 모든 표본', async () => {
    store.sessionSamples.clear()
    const m = sampled()
    const run = exportMusic(m as never, { sampleRate: 48000 }, { mix: true })
    store.sessionSamples.set(SHA, pcm); store.release!()
    const [a] = (await run.promise).renders, b = renderMusic(m as never, { sampleRate: 48000, files: () => pcm })
    expect(a!.L.length).toBe(b.L.length); expect(a!.L.every((v, i) => Object.is(v, b.L[i]))).toBe(true); expect(a!.R.every((v, i) => Object.is(v, b.R[i]))).toBe(true)
  })
  it('화면 줄 길: 샘플 복원(로딩) 중 취소하면 그 자리에서 끝(렌더를 시작하지 않음 · 진행 알림 없음)', async () => {
    store.sessionSamples.clear()
    const prog: unknown[] = []
    const run = exportMusic(sampled() as never, { sampleRate: 48000 }, { mix: true, onProgress: (p) => prog.push(p) })
    run.cancel()
    await expect(run.promise).rejects.toBeInstanceOf(ExportCancelled) // 복원이 끝나기 전에(release 없이) 끝남
    expect(prog).toEqual([])
  })
})

describe('FX-06 일꾼 스레드 수명(가짜 Worker)', () => {
  it('스레드 오류로 끝난 뒤 준비가 끝나도 그 스레드에 다시 보내지 않음', async () => {
    const made: { posted: unknown[]; terminated: number; onerror: ((e: unknown) => void) | null }[] = []
    class FakeWorker { posted: unknown[] = []; terminated = 0; onerror: ((e: unknown) => void) | null = null; onmessage: unknown = null
      constructor() { made.push(this) } postMessage(m: unknown) { if (this.terminated) throw new Error('종료한 스레드에 보냄'); this.posted.push(m) } terminate() { this.terminated++ } }
    vi.stubGlobal('Worker', FakeWorker)
    try {
      store.sessionSamples.clear()
      const run = exportMusic(sampled() as never, { sampleRate: 48000 }, { mix: true })
      expect(run.where).toBe('worker')
      made[0]!.onerror!({ preventDefault() {}, message: '스레드가 죽음' })
      await expect(run.promise).rejects.toThrow('스레드가 죽음')
      store.release!(); await new Promise((r) => setTimeout(r, 10))
      expect(made[0]!.posted).toEqual([]); expect(made[0]!.terminated).toBe(1)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('FX-06 검토 3차: 단계 신호', () => {
  it("화면 줄 길: 그리기가 끝나면 파일을 쓰기 전에 phase 'write'를 진행으로 보냄(화면이 '파일 쓰는 중'을 받음)", async () => {
    store.sessionSamples.clear()
    const prog: { phase?: string; done: number; total: number }[] = []
    const run = exportMusic(sampled() as never, { sampleRate: 48000 }, { mix: true, encode: { format: { bits: 16, dither: true }, name: 'x', stemNames: {} }, onProgress: (p) => prog.push(p) })
    store.sessionSamples.set(SHA, pcm); store.release!()
    await run.promise
    const w = prog.findIndex((p) => p.phase === 'write')
    expect(w).toBeGreaterThan(0); expect(w).toBe(prog.length - 1) // 마지막 신호 = 파일 쓰기
  })
})
