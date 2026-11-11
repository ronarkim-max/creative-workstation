/**
 * PD-11 알림: 앱의 기존 notify(글 + 선택 "되돌리기")를 `sonner`(MIT)의 쌓임·자리·나타남/사라짐 움직임 위에 띄운다.
 * 안의 내용은 예전 Toast 그대로(role=status · 같은 글 · 같은 닫힘 시간 2.6초/단추 있으면 6초) — 시험·사람이 읽는 것이 같다.
 * 한 번에 하나(새 알림이 앞 알림을 바꿈) = 예전 동작. 바꾼 것: 오른쪽 아래 재질 카드, 움직임 줄이기 설정이면 움직임 없음.
 */
import { useEffect, useRef } from 'react'
import { Toaster, toast as sonner } from 'sonner'
import { Toast } from './loop-ui.tsx'

const NOTICE_ID = 'cw-app-notice'
export interface Notice { text: string; undo?: () => void; id: number }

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
    if (!notice) { if (prev) sonner.dismiss(prev); shown.current = null; return }
    const sid = `${NOTICE_ID}-${notice.id}`, nid = notice.id
    if (prev && prev !== sid) sonner.dismiss(prev)
    shown.current = sid
    sonner.custom(() => <Toast key={nid} text={notice.text} action={notice.undo ? '되돌리기' : undefined} onAction={notice.undo} onDone={() => onDone(nid)} />,
      { id: sid, duration: Infinity, unstyled: true, className: 'cw-sonner' })
  }, [notice, onDone])
  return <Toaster position="bottom-right" offset={{ bottom: 44, right: 56 }} gap={8} visibleToasts={1} toastOptions={{ unstyled: true }} />
}
