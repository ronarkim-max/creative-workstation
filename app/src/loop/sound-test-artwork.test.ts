// SOUND-TEST-01: 소리 시험 작품(integrations/artworks/sound-test) — 앱 소리·앱 안 Pd가 실시간과 같은 엔진(renderMusic)에서 실제로 신호를 내는지,
// Max로 가는 시퀀서 출력·결과 소리 노드·4마디 되풀이가 작품에 들어 있는지. (Max가 소리를 내는지는 PC Max에서만 — 여기는 구조만)
import { beforeAll, describe, expect, it } from 'vitest'
import { buildSoundTestProject, MAX_PING, soundTestMusic } from '../../../integrations/artworks/sound-test/project/build_project.ts'
import { loadPd } from '../app/pd-wasm-load.ts'
import { renderMusic } from './music-render.ts'
import type { MusicSection } from '../model/music.ts'

const only = (m: MusicSection, name: RegExp): MusicSection => ({ ...m, tracks: m.tracks.filter((t) => name.test(t.name)), outs: [] })
const dbfs = (x: number) => 20 * Math.log10(Math.max(x, 1e-9))

describe('SOUND-TEST-01 소리 시험 작품', () => {
  beforeAll(async () => { expect(await loadPd()).not.toBeNull() })

  it('앱 소리 트랙(핑)만 그려도 들릴 만큼 소리가 난다', () => {
    const r = renderMusic(only(soundTestMusic(), /^핑/), { bars: 1 })
    expect(r.stats.applied).toBeGreaterThanOrEqual(8)
    expect(dbfs(r.rms)).toBeGreaterThan(-40)
  })

  it('앱 안 Pd 트랙만 그려도 들릴 만큼 소리가 난다(Pd wasm이 기본 패치로 실제 dac~ 출력)', () => {
    const r = renderMusic(only(soundTestMusic(), /^Pd/), { bars: 1 })
    expect(dbfs(r.peak)).toBeGreaterThan(-30)
    expect(dbfs(r.rms)).toBeGreaterThan(-45)
  })

  it('작품: 핑 음 → Max(/cw/seq/st_ping) · FM → 결과 소리 입력 · 월드 타임라인 4마디 되풀이 · 검사 통과', () => {
    const { project } = buildSoundTestProject()
    const m = project.music!
    const ping = m.tracks.find((t) => t.name.startsWith('핑'))!
    expect(m.outs).toEqual([expect.objectContaining({ track: ping.id, what: 'note', app: 'max', name: MAX_PING, on: true })])
    const edges = Object.values(project.composition.edges)
    const result = Object.values(project.composition.nodes).find((n) => n.kind === 'output')!
    expect(edges.some((e) => e.target.nodeId === result.id && e.target.portId === 'audio' && project.composition.nodes[e.source.nodeId]?.kind === 'audio')).toBe(true)
    expect(project.timeline?.loop).toEqual({ startBeat: 0, lengthBeats: 16 })
    // 편곡 클립 없이 패턴만 — 곡 끝을 지나 빈 곳을 재생하지 않음
    expect(m.tracks.every((t) => !t.arr?.length)).toBe(true)
  })
})
