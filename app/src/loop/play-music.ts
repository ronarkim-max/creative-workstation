/**
 * 작품의 재생용 음악(실시간 재생기·WAV 내보내기·음악 편집 화면·월드 시계가 같은 식으로 — 예전에는 app 두 곳에 같은 식이 따로 있었음).
 * 시간축이 있으면 그 템포 지도(CW-302 S2) + ART-TIDEWELL-01 고리 5: Pd [r 이름]을 겨눈 월드 타임라인 레인(재생기가 블록마다 보냄).
 */
import type { Project } from '../model/types.ts'
import { musicOrEmpty, musicTempoMap } from '../model/timeline.ts'
import { pdLanesOf } from '../model/world-lanes.ts'
import type { PlayMusic } from './music-player.ts'

export function playMusicOf(p: Pick<Project, 'music' | 'timeline'>): PlayMusic {
  const m = musicOrEmpty({ music: p.music, timeline: p.timeline })
  if (!p.timeline) return m
  const pdLanes = pdLanesOf(p.timeline)
  return { ...m, tempoMap: musicTempoMap({ timeline: p.timeline }), ...(pdLanes.length ? { pdLanes } : {}) }
}
