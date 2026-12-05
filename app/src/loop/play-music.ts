/**
 * 작품의 재생용 음악(실시간 재생기·WAV 내보내기·음악 편집 화면·월드 시계가 같은 식으로 — 예전에는 app 두 곳에 같은 식이 따로 있었음).
 * 되풀이 구간 = 작품의 하나뿐인 구간(STIME-01 worldLoop). 시간축이 있으면 그 템포 지도(CW-302 S2) + ART-TIDEWELL-01 고리 5: Pd [r 이름]을 겨눈 월드 타임라인 레인(재생기가 블록마다 보냄).
 */
import type { Project } from '../model/types.ts'
import { musicOrEmpty, musicTempoMap } from '../model/timeline.ts'
import { pdLanesOf } from '../model/world-lanes.ts'
import { worldLoop } from '../model/world-loop.ts'
import type { PlayMusic } from './music-player.ts'

export function playMusicOf(p: Pick<Project, 'music' | 'timeline'>): PlayMusic {
  const m0 = musicOrEmpty({ music: p.music, timeline: p.timeline })
  // STIME-01: 되풀이 구간은 작품에 하나(model/world-loop.ts) — 타임라인 구간도 재생기가 샘플 단위로 넘김(예전: 화면 바퀴가 재생기를 다시 켬)
  const loop = worldLoop(p), { loop: _l, ...rest } = m0, m = loop ? (m0.loop && m0.loop.from === loop.from && m0.loop.to === loop.to ? m0 : { ...rest, loop }) : (m0.loop ? rest : m0)
  if (!p.timeline) return m
  const pdLanes = pdLanesOf(p.timeline)
  return { ...m, tempoMap: musicTempoMap({ timeline: p.timeline }), ...(pdLanes.length ? { pdLanes } : {}) }
}
