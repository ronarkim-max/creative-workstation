/**
 * D3 P3 메모(12-03, 코드로): 다시 연결(restoreSamples)이 데스크톱 읽기를 기다리는 동안 사람이 그 소리를 지우면(dropSample),
 * 읽기가 끝난 뒤에도 소리를 되살리지 않는다(예전: await 전에만 지운 표를 봐서 지운 소리가 세션에 다시 들어갔다).
 */
import { afterEach, expect, test } from 'vitest'
import { dropSample, isDroppedSample, restoreSamples, sessionSamples } from './music-sample-store.ts'
import { stereoWav } from '../loop/music-wav.ts'
import type { MusicSection } from '../model/music.ts'

const g = globalThis as unknown as { creativeConnections?: unknown }
afterEach(() => { delete g.creativeConnections; globalThis.localStorage?.clear(); sessionSamples.clear() })

test('D3-RACE 읽는 동안 지우면 읽기가 끝나도 되살리지 않음(지운 녹음으로 남음)', async () => {
  const sha = 'a'.repeat(64)
  const { bytes } = stereoWav(new Float32Array(8), new Float32Array(8), 48000)
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  g.creativeConnections = {
    sample: async (a: { action: string }) => {
      if (a.action === 'load') { await gate; return { status: 'ok', from: 'copy', bytes } }
      return { status: 'dropped', removed: 1 }
    },
  }
  const music = { assets: [{ id: 's1', kind: 'file', file: { name: 'kick.wav', sha256: sha, size: bytes.length } }] } as unknown as MusicSection
  const restoring = restoreSamples(music)
  await Promise.resolve()
  expect((await dropSample(sha)).ok).toBe(true)
  release()
  const r = await restoring
  expect(r.restored).toEqual([])
  expect(r.missing.map((m) => m.name)).toEqual(['kick.wav'])
  expect(sessionSamples.has(sha)).toBe(false)
  expect(isDroppedSample(sha)).toBe(true)
})
