/** 처리기 파일 주소: vite 플러그인(vite.config cwWorklets)이 빌드·개발 서버에서 내보내는 앱 자신의 파일(base 기준 — 배포본 file://·preview 모두 'self') */
export type WorkletName = 'cw-tap' | 'cw-expr-voice'
export function workletUrl(name: WorkletName): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './'
  return `${base}assets/${name}-worklet.js`
}
