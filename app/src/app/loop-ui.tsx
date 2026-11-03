import { useEffect, useMemo, useRef, useState } from 'react'
import { folders, removeItem, renameItem, searchItems, setFolder, setTags, type LibraryItem } from '../loop/library.ts'
import type { useLibrary } from './library-hooks.ts'
import { ContextMenu, type MenuEntry } from './context-menu.tsx'

export function Sparkline({ values, width = 120, height = 28, label }: { values: readonly number[]; width?: number; height?: number; label?: string }) {
  const d = useMemo(() => {
    if (values.length < 2) return ''
    const max = Math.max(...values, 1e-6)
    return values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`).join(' ')
  }, [values, width, height])
  return <svg className="sparkline" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
}

export function Toast({ text, action, onAction, onDone }: { text: string; action?: string; onAction?: () => void; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, action ? 6000 : 2600); return () => clearTimeout(t) }, [text, action, onDone])
  return <div className="loop-toast" role="status">{text}{action && <button onClick={() => { onAction?.(); onDone() }}>{action}</button>}</div>
}

interface Editing { id: string; field: 'name' | 'tags' | 'folder'; value: string }

export function LibraryDrawer({ library, onClose, onNotice }: { library: ReturnType<typeof useLibrary>; onClose: () => void; onNotice: (text: string, undo?: () => void) => void }) {
  const { state, commit, warning } = library
  const [query, setQuery] = useState(''), [folder, setFolderFilter] = useState<string | null>(null)
  const [hover, setHover] = useState<{ item: LibraryItem; x: number; y: number } | null>(null)
  const [menu, setMenu] = useState<{ item: LibraryItem; x: number; y: number } | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const list = searchItems(state, query, folder), allFolders = folders(state)
  const startEdit = (item: LibraryItem, field: Editing['field']) => setEditing({ id: item.id, field, value: field === 'name' ? item.name : field === 'tags' ? item.tags.join(', ') : item.folder })
  const finishEdit = () => {
    if (!editing) return
    const { id, field, value } = editing
    commit(field === 'name' ? renameItem(state, id, value) : field === 'tags' ? setTags(state, id, value.split(',')) : setFolder(state, id, value))
    setEditing(null)
  }
  const remove = (item: LibraryItem) => {
    const before = state
    commit(removeItem(state, item.id))
    onNotice(`지웠어요: ${item.name}`, () => commit(before))
  }
  const menuEntries = (item: LibraryItem): MenuEntry[] => [
    { id: 'rename', label: '이름 바꾸기', hint: 'F2', onSelect: () => startEdit(item, 'name') },
    { id: 'tags', label: '태그 붙이기', onSelect: () => startEdit(item, 'tags') },
    { id: 'folder', label: '폴더 정하기', onSelect: () => startEdit(item, 'folder') },
    { separator: true, id: 's' },
    { id: 'delete', label: '지우기', hint: 'Del', danger: true, onSelect: () => remove(item) },
  ]
  const editor = useRef<HTMLInputElement>(null)
  useEffect(() => { editor.current?.focus(); editor.current?.select() }, [editing?.id, editing?.field])
  return <aside className="library-drawer" aria-label="라이브러리" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}>
    <header><strong>라이브러리</strong><span className="muted">{state.items.length}개</span><button aria-label="라이브러리 닫기" title="닫기 (L)" onClick={onClose}>×</button></header>
    <div className="library-filters">
      <input type="search" placeholder="이름·태그 검색" aria-label="라이브러리 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
      {allFolders.length > 0 && <select aria-label="폴더" value={folder ?? ''} onChange={(e) => setFolderFilter(e.target.value || null)}><option value="">모든 폴더</option>{allFolders.map((f) => <option key={f} value={f}>{f}</option>)}</select>}
    </div>
    {warning && <p className="library-warning" role="alert">{warning}</p>}
    {state.items.length === 0 ? <p className="library-empty">아직 잡은 게 없어요. 결과를 보다가 <kbd>C</kbd>를 누르거나 결과 화면을 우클릭해서 잡아 보세요.</p> :
      list.length === 0 ? <p className="library-empty">검색에 맞는 항목이 없어요.</p> :
      <ul className="library-list">{list.map((item) => {
        const isEditing = editing?.id === item.id
        return <li key={item.id}>
          <div className="library-item" tabIndex={0} role="button" aria-label={`${item.name} · ${item.traits.hesitations > 0 ? `멈칫 ${item.traits.hesitations}회` : '흐름'}`}
            onMouseEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover({ item, x: r.left, y: r.top }) }} onMouseLeave={() => setHover(null)}
            onDoubleClick={() => startEdit(item, 'name')}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setHover(null); setMenu({ item, x: e.clientX, y: e.clientY }) }}
            onKeyDown={(e) => { if (e.key === 'F2') { e.preventDefault(); startEdit(item, 'name') } else if (e.key === 'Delete') { e.preventDefault(); remove(item) } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ item, x: r.left + 20, y: r.bottom }) } }}>
            <Sparkline values={item.preview} />
            <div className="library-item-text">
              {isEditing && editing.field === 'name' ? <input ref={editor} aria-label="이름" value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={finishEdit} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(); if (e.key === 'Escape') setEditing(null) }} />
                : <span className="library-name">{item.name}{!item.nameEdited && <small className="muted" title="규칙 기반 자동 이름 (실제 AI 아님). 더블클릭으로 고칠 수 있어요."> · 자동 이름</small>}</span>}
              {isEditing && editing.field !== 'name' ? <input ref={editor} aria-label={editing.field === 'tags' ? '태그 (쉼표로 구분)' : '폴더'} placeholder={editing.field === 'tags' ? '쉼표로 구분' : '폴더 이름'} value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={finishEdit} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(); if (e.key === 'Escape') setEditing(null) }} />
                : <span className="library-meta muted">{[item.folder && `📁 ${item.folder}`, ...item.tags.map((t) => `#${t}`)].filter(Boolean).join(' ')}</span>}
            </div>
          </div>
        </li>
      })}</ul>}
    {hover && !menu && <div className="library-hover" role="tooltip" style={{ left: Math.max(8, hover.x - 268), top: Math.max(8, Math.min(hover.y, window.innerHeight - 170)) }}>
      <strong>{hover.item.name}</strong>
      <Sparkline values={hover.item.preview} width={240} height={64} label="잡은 구간의 움직임 속도" />
      <dl><dt>길이</dt><dd>{hover.item.seconds.toFixed(1)}초{hover.item.record.truncated ? ' (기록이 짧아 일부만)' : ''}</dd><dt>멈칫</dt><dd>{hover.item.traits.hesitations}회</dd><dt>불규칙성</dt><dd>{hover.item.traits.irregularity.toFixed(2)}</dd><dt>매체</dt><dd>{hover.item.media.join(', ')}</dd>{hover.item.record.gaps.length > 0 && <><dt>기록 손실</dt><dd>{hover.item.record.gaps.length}곳</dd></>}</dl>
      <small className="muted">그때 구조 포함 · MOCK 기록</small>
    </div>}
    {menu && <ContextMenu x={menu.x} y={menu.y} label={`${menu.item.name} 메뉴`} entries={menuEntries(menu.item)} onClose={() => setMenu(null)} />}
  </aside>
}
