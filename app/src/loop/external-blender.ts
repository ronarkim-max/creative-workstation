/**
 * BLEND-ALL-01(사용자 2026-11-18 22:07): "그럼 앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자."
 * 따로 설치한 Blender(바깥 Blender 다리 — 그림 7422·값 다리·뒤에서 켜기)는 **기본 꺼짐**. 켜져 있을 때만 앱이 그 다리를 듣고(이미 켜진 Blender에
 * 붙는 것 포함) '뒤에서 켜기' 단추를 보인다. 3D는 앱에 든 Blender(내장 사이드카)로 한다.
 * 켜기·끄기는 사람이 '외부 프로그램 연결' 칸의 한 줄에서만(이 컴퓨터의 설정 — 작품 파일과 무관, 실행 취소 대상 아님).
 */
const KEY = 'cw.externalBlender.v1'
const listeners = new Set<() => void>()
const read = (): boolean => { try { return globalThis.localStorage?.getItem(KEY) === 'on' } catch { return false } }
let on = read()

export const externalBlender = {
  get: (): boolean => on,
  set(next: boolean) {
    if (next === on) return
    on = next
    try { if (next) globalThis.localStorage?.setItem(KEY, 'on'); else globalThis.localStorage?.removeItem(KEY) } catch { /* 저장 못 해도 이번 실행은 그대로 */ }
    listeners.forEach((f) => f())
  },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  /** 시험용: 저장된 값을 다시 읽음 */
  reload() { on = read(); listeners.forEach((f) => f()) },
}

export const EXTERNAL_BLENDER_OFF_TEXT = '3D는 앱에 든 Blender로 해요 — 따로 설치한 Blender는 켜지 않고 붙지도 않아요(사용자 결정 11-18)'
/** BLEND-ALL-01(사용자 11-18 22:07): 따로 설치한 Blender는 기본 꺼짐 — 이 예제의 Blender 부분은 아직 내장 Blender로 옮기지 못함(정직하게 알림) */
export const BLENDER_OUTSIDE_MISSING = 'Blender 구조를 못 받았어요 — 따로 설치한 Blender는 기본으로 꺼져 있어요(외부 연결의 "따로 설치한 Blender도 쓰기"를 켜면 이 Blender 부분이 붙어요 · 이 부분은 아직 앱에 든 Blender로 옮기지 못했어요)'
