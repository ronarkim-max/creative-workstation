/** AI-XBUILD-01: App이 만든 신호 보내기(MotionStreamer) 하나를 AI 짓기 실행기가 켤 수 있게 — App.tsx를 키우지 않으려고 따로 */
import type { MotionStreamer } from '../loop/stream.ts'
let current: MotionStreamer | null = null
export const streamHub = { set(s: MotionStreamer | null) { current = s }, get: () => current }
