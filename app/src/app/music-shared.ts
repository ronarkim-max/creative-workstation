/** 음악 편집 화면들이 함께 쓰는 것(MUSIC-V1): 재생기 하나 · 새 ID · 편집 손잡이 형식. 화면 파일끼리 서로 가져오지 않게 여기에 둔다 */
import type { MusicSection } from '../model/music.ts'
import { renderMusic } from '../loop/music-render.ts'
import { MusicTransport, sessionSamples } from './music-transport.ts'

export const musicTransport = new MusicTransport()
// 시험·검증 손잡이(읽기 위주): 실제 적용 기록·보낸 계획·같은 엔진으로 그리기
;(globalThis as unknown as { __cwMusic?: unknown }).__cwMusic = { transport: musicTransport, render: renderMusic, sessionSamples }

export const newMusicId = (p: string): string => `${p}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`

export interface MusicApi {
  music: MusicSection
  /** 새 음악 칸을 만들어 넣음(실행 취소 한 칸). 실패하면 이유를 알림 */
  apply: (f: (m: MusicSection) => MusicSection, label: string) => boolean
  notify: (text: string) => void
  busy: boolean
}
