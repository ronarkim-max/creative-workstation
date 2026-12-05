/**
 * SOAK-01(장시간 구동 짧은 판에서 찾음): 재생기가 처리기 보고의 '음 번호 → 음 글'을 2만 개까지 쌓았다가 통째로 비웠다 →
 * ① 한 시간 넘게 힙이 계속 오름 ② 비운 바로 그 보고의 적용 음이 글 대신 번호로 보임. 고침: 오래된 것부터 버려 NOTE_TEXT_MAX 근처로 유지.
 * 등급: unit(진짜 MusicTransport 보고 처리 · 보고 글은 시험이 만듦).
 */
import { describe, expect, it, vi } from 'vitest'

vi.mock('./cardinal-wasm-load.ts', () => ({ loadCardinal: () => Promise.resolve(null), cardinalBytes: () => new Uint8Array() }))
vi.mock('./pd-wasm-load.ts', () => ({ loadPd: () => Promise.resolve(null), pdBytes: () => new Uint8Array() }))

describe('SOAK-01 음 번호 → 글 기억', () => {
  it('보고가 오래 와도 상한 근처에서 멈춤 · 예전 비우기 자리(2만 번째)를 넘은 적용 음도 글이 남음', async () => {
    const { MusicTransport, NOTE_TEXT_MAX } = await import('./music-transport.ts')
    const t = new MusicTransport(() => { throw new Error('장치 안 씀') })
    const feed = (d: Record<string, unknown>) => (t as unknown as { onMessage(d: Record<string, unknown>, e: number): void }).onMessage(d, t.epoch)
    let id = 0
    const sizes: number[] = []
    for (let r = 0; r < 300; r++) { // 보고 300번 × 계획 100개 = 3만 음
      const sent = Array.from({ length: 100 }, () => ({ id: id, note: `음-${id++}`, frame: id * 10, kind: 'on' }))
      const last = id - 1
      feed({ kind: 'report', frame: 0, missed: 0, late: 0, overflow: 0, clipped: 0, voices: 0, queued: 0, meters: [], applied: [last, last * 10, last * 10], missedLog: [], sent })
      sizes.push((t as unknown as { noteText: Map<number, string> }).noteText.size)
    }
    expect(Math.max(...sizes)).toBeLessThanOrEqual(NOTE_TEXT_MAX + 356)
    expect(sizes.at(-1)).toBeGreaterThanOrEqual(NOTE_TEXT_MAX)
    // 적용 음은 모두 글(번호 글이 아님) — 예전 코드는 2만 번째 음이 든 보고에서 "19999"처럼 번호만
    expect(t.applied.every((a) => a.note.startsWith('음-'))).toBe(true)
    expect(t.applied.at(-1)!.note).toBe(`음-${id - 1}`)
  })
})
