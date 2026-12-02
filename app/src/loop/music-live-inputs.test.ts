/** FX-12: 실시간에만 소리를 바꾸는 연결 찾기(내보내기 알림의 근거) */
import { describe, expect, it } from 'vitest'
import { liveMusicInputs } from './music-live-inputs.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'

const comp = (nodes: Record<string, unknown> = {}) => ({ nodeOrder: Object.keys(nodes), nodes } as never)
describe('liveMusicInputs', () => {
  it('없으면 빈 목록', () => expect(liveMusicInputs({ composition: comp(), music: emptyMusic() })).toEqual([]))
  it('3D → 소리 · TD → Pd · 시퀀서 → Pd', () => {
    const music = { ...emptyMusic(), tracks: [{ id: 'p', pd: { patch: 'obj 0 0 r cw_td_area;\n' } }], outs: [{ id: 'o', track: 'p', what: 'gate', app: 'pd', name: 'g', min: 0, max: 1, on: true }] } as unknown as MusicSection
    expect(liveMusicInputs({ composition: comp({ b: { blend: { links: { inputs: [], outputs: [{ id: 'x', target: { trackId: 'p', moduleId: 'm', param: 'cw_area' } }] } } } }), music })).toEqual(['3D 잰 값 → 소리', 'TD → Pd', '시퀀서 → Pd'])
    expect(liveMusicInputs({ composition: comp(), music: { ...music, outs: [] } })).toEqual(['TD → Pd'])
  })
  it('검토 11-26: Blender 출력이 음악 트랙을 안 겨누면 아님 · 손·AI로 보낸 Pd 값(그 Pd 트랙에 보냈을 때만)', () => {
    const music = { ...emptyMusic(), tracks: [{ id: 'p', pd: { patch: 'obj 0 0 osc~;\n' } }] } as unknown as MusicSection
    const stray = comp({ b: { blend: { links: { inputs: [], outputs: [{ id: 'x', target: { trackId: 'gone', moduleId: 'm', param: 'q' } }] } } } })
    expect(liveMusicInputs({ composition: stray, music })).toEqual([])
    expect(liveMusicInputs({ composition: comp(), music }, { handPd: new Set(['p']) })).toEqual(['손·AI로 보낸 Pd 값'])
    expect(liveMusicInputs({ composition: comp(), music }, { handPd: new Set(['other']) })).toEqual([])
  })
  it('RUE P1.5 검토 N3: 앱 그래프 소리 → Pd [adc~](@app)는 재현 불가 입력 — 내보내기 순간 알림 목록에(다른 트랙 원천은 아님)', () => {
    const mk = (ins: { track: string; ch: number }[]) => ({ ...emptyMusic(), tracks: [{ id: 'p', pd: { patch: 'obj 0 0 adc~;\n', ins } }, { id: 'q' }] } as unknown as MusicSection)
    expect(liveMusicInputs({ composition: comp(), music: mk([{ track: '@app', ch: 0 }]) })).toEqual(['앱 그래프 소리 → Pd(WAV에선 조용)'])
    expect(liveMusicInputs({ composition: comp(), music: mk([{ track: 'q', ch: 0 }]) })).toEqual([])
  })
})
