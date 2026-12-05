/**
 * UX-R5-02 "더 보기" 칸(사용자 11-20 15:29 "버튼이 너무 많아 … 화면에 다 띄우지 말고 뭔가 선택해서 누를 수 있게 하던가 우클릭에다가 기능을 넣던가"):
 * 자주 안 쓰는 조작을 ⋯ 단추(또는 그 줄 우클릭) 아래 작은 판에 둔다. 안의 조작은 늘 붙어 있어(값·상태 그대로) 닫혀 있을 때만 숨김.
 * 닫기: Esc · 판 밖을 누름 · ⋯ 다시 누름. 판 안을 눌러도 닫히지 않음(값을 여러 개 고칠 수 있게).
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'

export function MoreMenu({ label, open, setOpen, children, align = 'end' }: { label: string; open: boolean; setOpen: (o: boolean) => void; children: ReactNode; align?: 'start' | 'end' }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (box.current && e.target instanceof Node && !box.current.contains(e.target)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector<HTMLButtonElement>('.more-trigger')?.focus() } }
    document.addEventListener('pointerdown', down, true); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key) }
  }, [open, setOpen])
  return <div className="more-menu" ref={box} data-align={align}>
    <button type="button" className="more-trigger" aria-label={label} aria-expanded={open} aria-haspopup="true" title={`${label} · 우클릭으로도 열려요`} onClick={() => setOpen(!open)}>
      <MoreHorizontal aria-hidden="true" size={15} strokeWidth={1.7} />
    </button>
    <div className="more-panel" role="group" aria-label={label} hidden={!open}>{children}</div>
  </div>
}
