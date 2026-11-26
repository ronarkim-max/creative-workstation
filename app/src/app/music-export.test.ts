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
})
