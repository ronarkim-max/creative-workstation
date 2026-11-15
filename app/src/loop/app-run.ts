/**
 * APP-RUN-01 화면 쪽 보관소: 데스크톱 app-runner가 알려 주는 외부 앱 실행·연결 상태(TD·Blender·Max).
 * 편집 탭(edit-tabs.ts)과 따로 — 탭을 닫아도 이 상태는 그대로 이어진다.
 */
export type RunApp = 'touchdesigner' | 'blender' | 'max'
export type RunState = 'off' | 'checking' | 'launching' | 'connected' | 'reconnecting' | 'failed'
export type AppRunStatus = { app: RunApp; label: string; state: RunState; since: number | null; tries: number; lastOk: number | null; detail: string; ownLaunch: boolean; background: string }

let list: AppRunStatus[] = []
const listeners = new Set<() => void>()
export const appRunStore = {
  get: () => list,
  of: (app: RunApp) => list.find((s) => s.app === app),
  set(next: AppRunStatus[]) { list = next; listeners.forEach((f) => f()) },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
}
/** 사람에게 보일 짧은 상태 글 */
export const RUN_STATE_TEXT: Record<AppRunStatus['state'], string> = { off: '안 지킴', checking: '확인 중', launching: '뒤에서 켜는 중', connected: '연결 유지', reconnecting: '다시 잇는 중', failed: '안 됨' }
