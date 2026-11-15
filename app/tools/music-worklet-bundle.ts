/**
 * 음악 처리기 묶기(MUSIC-PRO 3): src/worklets/cw-music.ts(입구)와 가져오는 모든 것(재생기·계획기·작품 모델·엔진·랙)을 rolldown으로 IIFE 글 하나로.
 * AudioWorklet은 모듈 가져오기를 앱 파일 하나로 받는 편이 배포본(file://·CSP 'self')에서 안전하다 — 예전처럼 함수 글(toString)을 이어 붙이면
 * 여러 모듈을 가져오는 계획기를 실을 수 없었다. vite.config(cwWorklets)·단위 시험(tools/music-worklet.test.ts)이 같은 함수를 쓴다 → 시험한 글 = 나가는 글.
 */
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

export const MUSIC_WORKLET_ENTRY = fileURLToPath(new URL('../src/worklets/cw-music.ts', import.meta.url))

export async function buildMusicWorklet(): Promise<string> {
  const b = await rolldown({ input: MUSIC_WORKLET_ENTRY, platform: 'neutral', logLevel: 'warn' })
  try {
    const { output } = await b.generate({ format: 'iife' })
    const chunk = output.find((o) => o.type === 'chunk')
    if (!chunk || chunk.type !== 'chunk') throw new Error('음악 처리기 묶음이 비었어요')
    return chunk.code
  } finally { await b.close() }
}
