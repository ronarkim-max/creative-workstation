/**
 * PD-11 알림: 앱의 기존 notify(글 + 선택 "되돌리기")를 `sonner`(MIT)의 쌓임·자리·나타남/사라짐 움직임 위에 띄운다.
 * 안의 내용은 예전 Toast 그대로(role=status · 같은 글 · 같은 닫힘 시간 2.6초/단추 있으면 6초) — 시험·사람이 읽는 것이 같다.
 * 한 번에 하나(새 알림이 앞 알림을 바꿈) = 예전 동작. 바꾼 것: 오른쪽 아래 재질 카드, 움직임 줄이기 설정이면 움직임 없음.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { Notice } from './notice-queue.ts'
import { Toaster, toast as sonner } from 'sonner'
import { Toast } from './loop-ui.tsx'

const NOTICE_ID = 'cw-app-notice'
export type { Notice } from './notice-queue.ts'

/**
 * NOTICE-ONE-STATUS(2026-11-11, 재현으로 확인): 알림마다 제 칸을 쓰게 된 뒤(아래 R0-NOTICE-SWALLOW-01) 새 알림이 오면 앞 알림의 칸이
 * 사라지는 움직임(약 0.2초 — 잰 값 218ms) 동안 화면 구조에 남아 role=status가 **둘**이 됐다(서로 다른 정상 알림 둘 — 중복 발생 아님).
 * 예전에는 늘 하나였다(화면 읽기 프로그램·시험이 "지금 알림"을 하나로 읽음). 지금 알림의 id를 여기 두고, 제 id가 아닌 칸은
 * 같은 모양으로 사라지기만 하고 status가 아니다. 제 id가 아니게 되는 경우는 둘: (1) 새 알림이 와서 자리를 넘겨줌,
 * (2) 새 알림 없이 그냥 닫힘(setCurrentSid(null) — 지금 알림이 없음). 칸을 따로 쓰는 것(삼킴 고침)은 그대로.
 */
let currentSid: string | null = null
const sidListeners = new Set<() => void>()
const setCurrentSid = (sid: string | null) => { if (sid === currentSid) return; currentSid = sid; for (const l of sidListeners) l() }
const subscribeSid = (l: () => void) => { sidListeners.add(l); return () => { sidListeners.delete(l) } }
function NoticeBody({ sid, text, undo, onDone }: { sid: string; text: string; undo?: () => void; onDone: () => void }) {
  const current = useSyncExternalStore(subscribeSid, () => currentSid)
  return <Toast text={text} action={undo ? '되돌리기' : undefined} onAction={undo} onDone={onDone} leaving={current !== sid} />
}

/**
 * R0-NOTICE-SWALLOW-01(2026-11-11, 재현으로 확인): 전에는 모든 알림이 같은 sonner id 하나를 썼다. 앞 알림이 닫히기 시작한 뒤 약 240ms
 * (닫힘이 화면에 전해지는 두 프레임 + 사라지는 움직임 200ms) 안에 새 알림이 오면, sonner 화면 쪽이 새 알림을 **지워지는 중인 옛 칸**에
 * 합쳐 넣어(delete 표시가 그대로 남음) 새 알림이 0~0.2초 만에 같이 사라졌다 — 사람은 못 보고, 앱 상태에는 그 알림이 남는다.
 * 이제 알림마다 제 id를 쓴다: 새 알림은 늘 새 칸으로 들어가고 앞 알림은 따로 닫힌다(한 번에 하나는 그대로 — visibleToasts 1).
 * 닫힘 시계도 **제 알림만** 닫는다(onDone에 id) — 바뀌어 나가는 옛 알림의 시계가 새 알림을 지우지 않게.
 */
export function NoticeHost({ notice, onDone }: { notice: Notice | null; onDone: (id: number) => void }) {
  const shown = useRef<string | null>(null)
  useEffect(() => {
    const prev = shown.current
    if (!notice) { if (prev) sonner.dismiss(prev); shown.current = null; setCurrentSid(null); return }
    const sid = `${NOTICE_ID}-${notice.id}`, nid = notice.id
    if (prev && prev !== sid) sonner.dismiss(prev)
    shown.current = sid
    setCurrentSid(sid) // 앞 알림은 이 순간부터 status가 아님(사라지는 움직임만)
    sonner.custom(() => <NoticeBody key={nid} sid={sid} text={notice.text} undo={notice.undo} onDone={() => onDone(nid)} />,
      { id: sid, duration: Infinity, unstyled: true, className: 'cw-sonner' })
  }, [notice, onDone])
  return <Toaster position="bottom-right" offset={{ bottom: 44, right: 56 }} gap={8} visibleToasts={1} toastOptions={{ unstyled: true }} />
}
