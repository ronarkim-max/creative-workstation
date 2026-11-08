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
  return <Toaster position="bottom-right" offset={{ bottom: 44, right: 56 }} gap={8} visibleToasts={1} toastOptions={{ unstyled: true }} />
}
