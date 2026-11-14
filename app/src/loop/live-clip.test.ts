/** PD-08A A2: 작품 실제 출력 → Live MIDI 노트(대응 규칙 ASSUMPTION). 등급: unit(실제 계산). Live 쪽은 desktop/bridges.test.cjs·real-app. */
import { describe, expect, it } from 'vitest'
import { firstArtworkProject } from './artwork.ts'
import { emptyMidiSlots, notesFrom, sampleWork } from './live-clip.ts'

describe('작품 → Live 클립 노트', () => {
  it('4마디 = 16분음표 64칸을 작품 결과 바퀴로 읽고, 노트는 클립 안(0..16박)·음계 안·이어지는 같은 음은 하나로', () => {
    const v = sampleWork(firstArtworkProject(), 'form', 4, 120)!
    expect(v).toHaveLength(64)
    expect(new Set(v.map((x) => x.toFixed(3))).size).toBeGreaterThan(8) // 실제로 움직이는 출력
    const notes = notesFrom(v)
    expect(notes.length).toBeGreaterThan(4)
    for (const n of notes) { expect(n.start).toBeGreaterThanOrEqual(0); expect(n.start + n.duration).toBeLessThanOrEqual(16 + 1e-9); expect([0, 3, 5, 7, 10]).toContain((n.pitch - 48) % 12); expect(n.velocity).toBeGreaterThanOrEqual(60) }
    expect(notes.reduce((s, n) => s + n.duration, 0)).toBeCloseTo(16, 9)
  })
  it('출력마다 다른 클립 · 없는 출력은 null', () => {
    const p = firstArtworkProject()
    expect(notesFrom(sampleWork(p, 'osc', 4, 120)!)).not.toEqual(notesFrom(sampleWork(p, 'form', 4, 120)!))
    const bare = firstArtworkProject(); for (const id of Object.keys(bare.composition.nodes)) if (id === 'node-osc-beat') delete bare.composition.nodes[id]
    bare.composition.nodeOrder = bare.composition.nodeOrder.filter((id) => id !== 'node-osc-beat')
    expect(sampleWork(bare, 'osc', 1, 120)).toBeNull()
  })
  it('빈 칸 찾기: MIDI 트랙만, 클립이 있는 칸은 건너뜀', () => {
    const ops = [{ path: '/live/t0', type: 'midi', family: 'TRACK', name: 'Bass' }, { path: '/live/t0/c0', type: 'clip', family: 'CLIP', name: 'Riff' }, { path: '/live/t1', type: 'audio', family: 'TRACK', name: 'Drums' }]
    expect(emptyMidiSlots(ops)).toEqual([{ track: '/live/t0', name: 'Bass', slot: '/live/t0/c1' }])
  })
})
