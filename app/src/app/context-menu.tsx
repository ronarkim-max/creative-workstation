import { useEffect, useRef } from 'react'

export interface MenuItem {
  id: string
  label: string
  hint?: string
  checked?: boolean
  disabled?: boolean
  danger?: boolean
  onSelect: () => void
}
export type MenuEntry = MenuItem | { separator: true; id: string } | { heading: string; id: string }

/** 우클릭 메뉴. 바깥 클릭·Esc로 닫히고 화살표·Enter로 조작한다. */
export function ContextMenu({ x, y, entries, label, onClose }: { x: number; y: number; entries: MenuEntry[]; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    el?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    const down = (e: PointerEvent) => { if (el && !el.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const items = [...(el?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
      const i = items.indexOf(document.activeElement as HTMLButtonElement)
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
    window.addEventListener('pointerdown', down, true); window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key, true) }
  }, [onClose])
  const left = Math.max(4, Math.min(x, window.innerWidth - 248)), top = Math.max(4, Math.min(y, window.innerHeight - 24 - entries.length * 30))
  return <div ref={ref} className="context-menu" role="menu" aria-label={label} style={{ left, top }}>
    {entries.map((e) => 'separator' in e ? <hr key={e.id} /> : 'heading' in e ? <div key={e.id} className="context-menu-heading">{e.heading}</div> :
      <button key={e.id} role={e.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={e.checked} disabled={e.disabled} className={e.danger ? 'danger' : undefined} onClick={() => { e.onSelect(); onClose() }}>
        <span className="context-menu-check" aria-hidden="true">{e.checked ? '●' : ''}</span><span>{e.label}</span>{e.hint && <kbd>{e.hint}</kbd>}
      </button>)}
  </div>
}
