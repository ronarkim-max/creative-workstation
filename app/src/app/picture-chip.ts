/**
 * 11-19 PC 실측(사용자 22:15 "짧은 표현, 짧은 단어 위주"): 결과 화면 오른쪽 위 TD 상태가 여러 줄 긴 글이었음 → 짧은 칩 한 개.
 * 자세한 글(이유·단계·포트)은 칩을 누르면 펼쳐 보임(지우지 않음 — 정직한 이유는 그대로 남김).
 */
import { OLD_TD_TEXT } from './td-paste-line.ts'

export type PictureStatus = 'unavailable' | 'waiting' | 'starting' | 'showing' | 'failed'

export function pictureChip(short: string, status: PictureStatus, note: string | null): string {
  if (note === OLD_TD_TEXT) return `${short} ✗ 다리 옛것`
  if (note) return `${short} ! 알림`
  if (status === 'failed') return `${short} ✗ 못 받음`
  if (status === 'waiting') return `${short} … 기다림`
  if (status === 'starting') return `${short} … 준비`
  if (status === 'unavailable') return `${short} — 앱에서만`
  return short
}
