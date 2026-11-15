/**
 * APP-RUN-01 화면 쪽: 외부 앱 **편집 탭**을 연 것(사람이 '세부 수정'을 누른 것)만 기억한다.
 * 사용자 원문(2026-11-16 07:41): "평소에는 결과만 보여주고, 해당 요소에서 '세부 수정'을 눌렀을 때만 관련 편집 탭을 열어. 탭을 닫아도 실행과 연결은 유지해."
 *  - 탭을 열고 닫는 것은 이 목록만 바꾼다 — 외부 앱 실행·연결(데스크톱 app-runner, 그림·다리 서버)은 부르지 않는다(시험: edit-tabs.test.ts).
 *  - 작품 문서가 아니라 화면 상태(저장·Undo 대상 아님) — 다시 켜면 닫힌 채로 시작(평소엔 결과만).
 */
export type EditTab = 'td' | 'blender' | 'ableton' | 'max' | 'combined'

let opened: ReadonlySet<EditTab> = new Set()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())

export const editTabs = {
  get: (): ReadonlySet<EditTab> => opened,
  has: (t: EditTab) => opened.has(t),
  /** '세부 수정' — 그 앱의 편집 탭을 연다(이미 열려 있으면 그대로) */
  open(t: EditTab) { if (opened.has(t)) return; opened = new Set([...opened, t]); emit() },
  /** 탭만 닫는다(앱·연결은 그대로) */
  close(t: EditTab) { if (!opened.has(t)) return; const n = new Set(opened); n.delete(t); opened = n; emit() },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  /** 시험용 */
  reset() { opened = new Set(); emit() },
}
