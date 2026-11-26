/** FX-12: 실시간에만 소리를 바꾸는 연결 찾기(내보내기 알림의 근거) */
import { describe, expect, it } from 'vitest'
import { liveMusicInputs } from './music-live-inputs.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'

const comp = (nodes: Record<string, unknown> = {}) => ({ nodeOrder: Object.keys(nodes), nodes } as never)
describe('liveMusicInputs', () => {
  it('없으면 빈 목록', () => expect(liveMusicInputs({ composition: comp(), music: emptyMusic() })).toEqual([]))
  it('3D → 소리 · TD → Pd · 시퀀서 → Pd', () => {
    const music = { ...emptyMusic(), tracks: [{ id: 'p', pd: { patch: 'obj 0 0 r cw_td_area;\n' } }], outs: [{ id: 'o', track: 'p', what: 'gate', app: 'pd', name: 'g', min: 0, max: 1, on: true }] } as unknown as MusicSection
    expect(liveMusicInputs({ composition: comp({ b: { blend: { links: { inputs: [], outputs: [{ id: 'x' }] } } } }), music })).toEqual(['3D 잰 값 → 소리', 'TD → Pd', '시퀀서 → Pd'])
    expect(liveMusicInputs({ composition: comp(), music: { ...music, outs: [] } })).toEqual(['TD → Pd'])
  })
})
