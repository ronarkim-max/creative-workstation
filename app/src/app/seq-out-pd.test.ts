/** FX-11: 시퀀서 출력 → 앱 안 Pd([r cw_seq_<이름>]) — 모든 Pd 트랙에 · note는 세기 먼저 · Pd 트랙이 없으면 정직하게 */
import { describe, expect, it, vi } from 'vitest'
import { musicTransport } from './music-shared.ts'
import { pdSeqAdapter } from './seq-out-pd.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'

describe('FX-11 시퀀서 → 앱 안 Pd', () => {
  it('note: [r cw_seq_n_vel] 다음 [r cw_seq_n] · gate: 수 하나 · Pd 트랙마다', async () => {
    const m = { ...emptyMusic(), tracks: [{ id: 'p1', pd: { patch: 'obj 0 0 r cw_seq_n;\n' } }, { id: 'k' }, { id: 'p2', pd: { patch: 'x' } }] } as unknown as MusicSection
    vi.spyOn(musicTransport, 'current', 'get').mockReturnValue(m)
    const got: [string, string, number][] = []
    vi.spyOn(musicTransport, 'pdSend').mockImplementation((t, n, v) => { got.push([t, n, v]) })
    const r = await pdSeqAdapter([{ app: 'pd', out: 'o', address: '/cw/seq/n', args: [60, 100], tick: 0 }, { app: 'pd', out: 'g', address: '/cw/seq/g', args: [1], tick: 0 }])
    expect(r.status).toBe('ok')
    expect(got).toEqual([['p1', 'cw_seq_n_vel', 100], ['p1', 'cw_seq_n', 60], ['p2', 'cw_seq_n_vel', 100], ['p2', 'cw_seq_n', 60], ['p1', 'cw_seq_g', 1], ['p2', 'cw_seq_g', 1]])
    vi.restoreAllMocks()
  })
  it('앱 안 Pd 트랙이 없으면 보내지 않고 까닭', async () => {
    vi.spyOn(musicTransport, 'current', 'get').mockReturnValue(emptyMusic())
    const send = vi.spyOn(musicTransport, 'pdSend')
    expect((await pdSeqAdapter([{ app: 'pd', out: 'g', address: '/cw/seq/g', args: [1], tick: 0 }])).status).toBe('no-pd-track')
    expect(send).not.toHaveBeenCalled(); vi.restoreAllMocks()
  })
})
