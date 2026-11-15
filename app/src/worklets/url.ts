/** 처리기 파일 주소: vite 플러그인(vite.config cwWorklets)이 빌드·개발 서버에서 내보내는 앱 자신의 파일(문서 옆 assets/ — 배포본 file://·preview 모두 'self', 아래 WORKLET-FILE-BASE) */
export type WorkletName = 'cw-tap' | 'cw-expr-voice' | 'cw-sched-fm' | 'cw-music'
export function workletUrl(name: WorkletName): string {
  // WORKLET-FILE-BASE(real-app 2026-11-12, 실행본 a7cd4a8): 기본 빌드의 BASE_URL은 '/'라 file://로 여는 배포본에서
  // file:///assets/…(드라이브 뿌리)를 가리켜 처리기가 안 올라갔다(소리 고르기 "기록된 소리가 없어요" · 식 소리 못 켬). 묶음 스크립트는 index.html·CSS의
  // /assets/만 상대 경로로 바꾸고 JS 안의 이 주소는 못 바꾼다 → '/'면 문서 기준 상대 경로로(앱은 늘 자기 문서 옆 assets/에 있다 — 개발 서버·preview도 같음).
  return `${workletBase((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL)}assets/${name}-worklet.js`
}
export function workletBase(base: string | undefined): string {
  return !base || base === '/' ? './' : base
}
