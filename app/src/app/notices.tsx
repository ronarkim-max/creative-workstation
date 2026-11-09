/**
 * PD-11 알림: 앱의 기존 notify(글 + 선택 "되돌리기")를 `sonner`(MIT)의 쌓임·자리·나타남/사라짐 움직임 위에 띄운다.
 * 안의 내용은 예전 Toast 그대로(role=status · 같은 글 · 같은 닫힘 시간 2.6초/단추 있으면 6초) — 시험·사람이 읽는 것이 같다.
 * 한 번에 하나(새 알림이 앞 알림을 바꿈) = 예전 동작. 바꾼 것: 오른쪽 아래 재질 카드, 움직임 줄이기 설정이면 움직임 없음.
 */
import { useEffect } from 'react'
import { Toaster, toast as sonner } from 'sonner'
import { Toast } from './loop-ui.tsx'

const NOTICE_ID = 'cw-app-notice'
export interface Notice { text: string; undo?: () => void; id: number }

export function NoticeHost({ notice, onDone }: { notice: Notice | null; onDone: () => void }) {
  useEffect(() => {
    if (!notice) { sonner.dismiss(NOTICE_ID); return }
    sonner.custom(() => <Toast key={notice.id} text={notice.text} action={notice.undo ? '되돌리기' : undefined} onAction={notice.undo} onDone={onDone} />,
      { id: NOTICE_ID, duration: Infinity, unstyled: true, className: 'cw-sonner' })
  }, [notice, onDone])
  // PK-19 키보드 갇힘: sonner 목록은 초점이 들어올 때 "직전 칸"을 기억하고, 초점이 나가면 그 칸으로 되돌린다(단축키로 알림에 갔다 오는 용도).
  // 그래서 Tab으로 마지막 칸 → 알림 → (다음 Tab) → 다시 마지막 칸 … 끝없이 돌았다(실측: 알림이 떠 있는 동안 앞으로 가는 Tab이 갇힘).
  // 알림 안으로 들어오는 focusin만 sonner에 닿지 않게 막는다(창 capture 단계 — React 뿌리보다 먼저). 알림 글·되돌리기 단추는 그대로 Tab으로 닿음.
  useEffect(() => {
    const stop = (e: FocusEvent) => { if (e.target instanceof Element && e.target.closest('[data-sonner-toaster]')) e.stopPropagation() }
    window.addEventListener('focusin', stop, true)
    return () => window.removeEventListener('focusin', stop, true)
  }, [])
  return <Toaster position="bottom-right" offset={{ bottom: 44, right: 56 }} gap={8} visibleToasts={1} toastOptions={{ unstyled: true }} />
}
