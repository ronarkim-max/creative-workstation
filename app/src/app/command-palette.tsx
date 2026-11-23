/**
 * PD-11 명령 검색(⌘K·Ctrl+K·F3) — `cmdk`(MIT)의 목록·걸러내기·화살표 이동만 쓰고, 창·움직임·모양은 우리 것.
 * 차용: Apple Spotlight(가운데 위 한 줄 입력 · 결과 묶음 · Enter 실행), Blender F3 검색(모든 명령을 이름으로).
 * 원칙: 이 앱에 실제로 있는 명령만(App이 넘겨 줌). 못 하는 상태면 흐리게 + 이유(가짜로 되는 척 안 함).
 */
import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'

export interface PaletteCommand {
  id: string
  group: string
  label: string
  hint?: string
  keywords?: string[]
  icon?: ReactNode
  /** 지금 못 하는 이유(있으면 흐리게, 고를 수 없음) */
  disabledWhy?: string
  run: () => void
}

export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: PaletteCommand[] }) {
  const back = useRef<HTMLElement | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const id = requestAnimationFrame(() => input.current?.focus())
    return () => { cancelAnimationFrame(id); back.current?.focus?.({ preventScroll: true }) }
  }, [open])
  const groups = [...new Set(commands.map((c) => c.group))]
  const run = (c: PaletteCommand) => { if (c.disabledWhy) return; onClose(); c.run() }
  return <AnimatePresence>{open && <motion.div key="palette" className="palette-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.16 }}>
    <motion.div className="palette" role="dialog" aria-modal="true" aria-label="명령 검색"
      initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.99, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.7 }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}>
      <Command label="명령 검색" loop>
        <div className="palette-input"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <Command.Input ref={input} placeholder="명령 찾기 — 보기·실행 취소·저장·노드 추가·작품 시작·도구…" aria-label="명령 찾기" />
          <kbd>Esc</kbd></div>
        <Command.List className="palette-list">
          <Command.Empty className="palette-empty">맞는 명령이 없어요. 이 검색은 앱에 실제로 있는 명령만 보여 줘요.</Command.Empty>
          {groups.map((g) => <Command.Group key={g} heading={g}>
            {commands.filter((c) => c.group === g).map((c) => <Command.Item key={c.id} value={`${c.group} ${c.label}`} keywords={c.keywords} disabled={!!c.disabledWhy} onSelect={() => run(c)} title={c.disabledWhy}>
              <span className="palette-icon" aria-hidden="true">{c.icon}</span>
              <span className="palette-label">{c.label}{c.disabledWhy && <small> · {c.disabledWhy}</small>}</span>
              {c.hint && <kbd>{c.hint}</kbd>}
            </Command.Item>)}
          </Command.Group>)}
        </Command.List>
        <footer className="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 고르기</span><span><kbd>Enter</kbd> 실행</span><span><kbd>Ctrl</kbd><kbd>K</kbd> · <kbd>F3</kbd> 열기</span></footer>
      </Command>
    </motion.div>
  </motion.div>}</AnimatePresence>
}
