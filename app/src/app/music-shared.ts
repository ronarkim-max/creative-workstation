/** 음악 편집 화면들이 함께 쓰는 것(MUSIC-V1): 재생기 하나 · 새 ID · 편집 손잡이 형식. 화면 파일끼리 서로 가져오지 않게 여기에 둔다 */
import { appAudio } from './shared-audio.ts'
import type { ArrLoop, MusicSection } from '../model/music.ts'
import { renderMusic } from '../loop/music-render.ts'
import { MusicTransport, sessionSamples } from './music-transport.ts'
import { exportMusic } from './music-export.ts'
import './pd-island-auto-run.ts' // RUE P3 자동 섬 나누기(사용자 12-03 21:52) — 작품 저장소에 붙음 · 자동 허용이 없으면 아무것도 안 함

export const musicTransport = new MusicTransport(undefined, appAudio) // RUE P1.5: 그래프 소리와 같은 AudioContext 하나
// 시험·검증 손잡이(읽기 위주): 실제 적용 기록·보낸 계획·같은 엔진으로 그리기
;(globalThis as unknown as { __cwMusic?: unknown }).__cwMusic = { transport: musicTransport, audio: appAudio /* RUE P1.5 공용 장치 */, render: renderMusic, sessionSamples, exportMusic /* FX-06 시험: 일꾼 스레드 결과 = render 결과 */ }

export { newMusicId } from './music-id.ts'

export interface MusicApi {
  music: MusicSection
  /** 새 음악 칸을 만들어 넣음(실행 취소 한 칸). 실패하면 이유를 알림 */
  apply: (f: (m: MusicSection) => MusicSection, label: string) => boolean
  notify: (text: string) => void
  busy: boolean
  /** STIME-01: 작품의 되풀이 구간 하나(model/world-loop.ts — 타임라인과 같은 것)와 그것을 고치는 길(없으면 music.loop만 — 시험·옛 부르는 쪽) */
  loop?: { now: ArrLoop | null; set: (l: ArrLoop | null, label: string) => boolean }
  /** FX-10: 작품 박자(마디당 박 — 월드 타임라인과 같은 것). 없으면 4/4 */
  beatsPerBar?: number
}
