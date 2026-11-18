import { MUSIC_PPQ } from '../model/music.ts'
import type { PlayMusic } from './music-player.ts'
import { beatStrength, gateAtBeat, type ControlSource } from './blend-link.ts'

type BeatSource = Extract<ControlSource, { kind: 'step-envelope' }>

/** Bake one pass of the project's beat envelope, before its 3D range mapping. */
export function beatAnimation(music: PlayMusic, linkId: string, source: BeatSource) {
  const beats = music.bars * 4
  const subdivisions = 32
  const intervals = beats * subdivisions
  const radii: number[] = []
  const times: number[] = []
  const tempo = music.tempoMap ?? []
  let change = 0
  let bpm = tempo[0]?.bpm ?? music.bpm
  let segmentTick = 0
  let segmentSeconds = 0
  for (let i = 0; i <= intervals; i++) {
    const globalTick = i / subdivisions * MUSIC_PPQ
    while (change < tempo.length && tempo[change]!.tick <= globalTick) {
      const point = tempo[change++]!
      segmentSeconds += (point.tick - segmentTick) / MUSIC_PPQ * 60 / bpm
      segmentTick = point.tick
      bpm = point.bpm
    }
    times.push(segmentSeconds + (globalTick - segmentTick) / MUSIC_PPQ * 60 / bpm)
    const tick = globalTick * (source.rate ?? 1)
    const gate = gateAtBeat(music.seed, linkId, source, Math.floor(tick / MUSIC_PPQ))
    radii.push(Number((8 + 52 * beatStrength(music, source, tick, gate)).toFixed(5)))
  }
  const duration = times[intervals]!
  const summary = `작품의 ${beats}박을 작품 템포에 맞춰 한 번 재생합니다. 박 위치, 속도 ${source.rate ?? 1}배, 강도와 확률 결과를 1/32박마다 원의 반지름으로 저장합니다. 편집점 ${radii.length}개의 반지름 범위는 ${Math.min(...radii)}~${Math.max(...radii)}입니다. 사이의 변화와 3D 입력 단위는 생략하며, 파일 안에서 확률을 다시 뽑거나 3D 모양과 소리를 복원할 수 없습니다.`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <title>박에 따른 크기 변화</title>
  <desc>${summary}</desc>
  <circle cx="64" cy="64" r="${radii[0]}" fill="#4067a1">
    <animate attributeName="r" calcMode="discrete" dur="${duration}s" fill="freeze" keyTimes="${times.map(t => t / duration).join(';')}" values="${radii.join(';')}"/>
  </circle>
</svg>`
  return { svg, summary }
}
