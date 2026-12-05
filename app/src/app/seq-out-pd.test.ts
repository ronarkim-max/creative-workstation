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
    vi.spyOn(musicTransport, 'pdSend').mockImplementation((t, n, v) => { got.push([t, n, v]); return true })
    const r = await pdSeqAdapter([{ app: 'pd', out: 'o', address: '/cw/seq/n', args: [60, 100], tick: 0 }, { app: 'pd', out: 'g', address: '/cw/seq/g', args: [1], tick: 0 }])
    expect(r.status).toBe('ok'); expect(r.sent).toBe(2)
    expect(got).toEqual([['p1', 'cw_seq_n_vel', 100], ['p1', 'cw_seq_n', 60], ['p2', 'cw_seq_n_vel', 100], ['p2', 'cw_seq_n', 60], ['p1', 'cw_seq_g', 1], ['p2', 'cw_seq_g', 1]])
    vi.restoreAllMocks()
  })
  it('앱 안 Pd 트랙이 없으면 보내지 않고 까닭', async () => {
    vi.spyOn(musicTransport, 'current', 'get').mockReturnValue(emptyMusic())
    const send = vi.spyOn(musicTransport, 'pdSend')
    expect((await pdSeqAdapter([{ app: 'pd', out: 'g', address: '/cw/seq/g', args: [1], tick: 0 }])).status).toBe('no-pd-track')
    expect(send).not.toHaveBeenCalled(); vi.restoreAllMocks()
  })
  it('Pd 트랙은 있는데 처리기가 없으면(재생 전·장치 닫힘) 진짜 pdSend가 안 보냄 → 보낸 수 0 · ok 아님', async () => {
    const m = { ...emptyMusic(), tracks: [{ id: 'p1', pd: { patch: 'x' } }] } as unknown as MusicSection
    vi.spyOn(musicTransport, 'current', 'get').mockReturnValue(m) // 처리기(node)는 없음 — pdSend는 진짜
    const r = await pdSeqAdapter([{ app: 'pd', out: 'g', address: '/cw/seq/g', args: [1], tick: 0 }])
    expect(r).toMatchObject({ status: 'no-processor', sent: 0 }); vi.restoreAllMocks()
  })
  it('args 뜻: 실제 SeqOutPlayer가 만든 음 켬 = [음, 세기 0..127] · 끔 = [음, 0] → Pd에는 세기 먼저, 음 나중', async () => {
    const { addTrack } = await import('../model/music-edit.ts')
    const { addNotes, addOut, setSeqKind } = await import('../model/music-edit-seq.ts')
    const { SeqOutPlayer } = await import('../loop/seq-out.ts')
    let k = 0; const id = (p: string) => `${p}${++k}`
    const r0 = addTrack(emptyMusic(), 'bass', id)
    let mm = setSeqKind(r0.music, r0.trackId, 'clip')
    mm = addNotes(mm, r0.trackId, [{ tick: 0, dur: 960, pitch: 62, vel: 64 }], id).music
    mm = addOut(mm, { track: r0.trackId, what: 'note', app: 'pd', name: 'n', min: 0, max: 1, on: true }, id).music
    const p = new SeqOutPlayer(), msgs = [...p.advance(mm, 0), ...p.advance(mm, 1000)]
    const pdTracks = { ...mm, tracks: [...mm.tracks, { id: 'pd1', pd: { patch: 'x' } }] } as unknown as MusicSection
    vi.spyOn(musicTransport, 'current', 'get').mockReturnValue(pdTracks)
    const got: [string, number][] = []
    vi.spyOn(musicTransport, 'pdSend').mockImplementation((_t, n, v) => { got.push([n, v]); return true })
    expect(msgs.map((x) => x.args)).toEqual([[62, 64], [62, 0]]) // 세기 0.5 → 64 · 끔은 세기 0
    expect((await pdSeqAdapter(msgs)).sent).toBe(2)
    expect(got).toEqual([['cw_seq_n_vel', 64], ['cw_seq_n', 62], ['cw_seq_n_vel', 0], ['cw_seq_n', 62]])
    vi.restoreAllMocks()
  })
})
