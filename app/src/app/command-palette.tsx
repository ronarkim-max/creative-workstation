/**
 * PD-11 명령 검색(DESIGN_SYSTEM_V2_PD11.md §4): Ctrl+K·⌘K·F3으로 열고 글자를 치면 바로 걸러지는 Spotlight식 상자.
 * 출처 차용: Blender F3 명령 검색, Apple Spotlight, `cmdk`(MIT) 목록 동작. **실제로 있는 명령만** 넣는다(가짜 명령 없음) —
 * 목록은 App이 지금 쓸 수 있는 동작으로 만들어 넘기고, 못 쓰는 것(예: 실행 취소할 것이 없음)은 흐리게 보이며 실행되지 않는다.
 */
import { useEffect, useRef, useState } from 'react'
import { Command } from 'cmdk'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Search } from 'lucide-react'

export interface PaletteCommand {
  id: string
  group: string
  label: string
  /** 단축키·뜻 힌트(오른쪽에 작게) */
  hint?: string
  /** 이름에 없는 다른 말로도 찾게 */
  keywords?: string[]
  disabled?: boolean
  run: () => void
}

export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: PaletteCommand[] }) {
  const reduce = useReducedMotion()
  const [query, setQuery] = useState('')
  const returnTo = useRef<Element | null>(null)
  useEffect(() => {
    if (open) { returnTo.current = document.activeElement; setQuery('') }
    else if (returnTo.current instanceof HTMLElement && document.contains(returnTo.current)) { returnTo.current.focus(); returnTo.current = null }
  }, [open])
  const groups = [...new Set(commands.map((c) => c.group))]
  const t = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.8 }
  return <AnimatePresence>
    {open && <motion.div key="cmdk" className="cmdk-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.12 }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div className="cmdk-panel" role="dialog" aria-modal="true" aria-label="명령 검색" initial={{ opacity: 0, scale: 0.97, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98, y: -4 }} transition={t}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}>
        <Command label="명령 검색" loop>
          <div className="cmdk-input-row"><Search size={16} strokeWidth={1.5} aria-hidden="true" />
            <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder="명령 검색 — 예: 구조, 저장, 예제, 라이브러리" aria-label="명령 이름" /></div>
          <Command.List aria-label="명령 목록">
            <Command.Empty>맞는 명령이 없어요</Command.Empty>
            {groups.map((g) => <Command.Group key={g} heading={g}>
              {commands.filter((c) => c.group === g).map((c) => <Command.Item key={c.id} value={`${g} ${c.label}`} keywords={c.keywords} disabled={c.disabled} onSelect={() => { onClose(); window.setTimeout(c.run, 0) }}>
                <span>{c.label}</span>{c.hint && <kbd>{c.hint}</kbd>}
              </Command.Item>)}
            </Command.Group>)}
          </Command.List>
        </Command>
      </motion.div>
    </motion.div>}
  </AnimatePresence>
}
