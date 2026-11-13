import type { Project } from '../model/types.ts'
import { createPortal } from 'react-dom'
import { Sparkline } from './sparkline.tsx'
import { FragmentBench } from './fragment-bench.tsx'
import type { AssemblyChoice, FragmentEdits } from '../loop/cut.ts'
import { FEATURES, inverseCandidates, type Candidate, type InverseResult } from '../loop/inverse.ts'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { captureFidelity } from '../loop/fidelity.ts'
import type { DocumentStore } from '../model/history.ts'
import { isShape, listPlugs, type PlugTarget } from '../loop/fragment.ts'
import { transaction } from './editing.ts'
import { MAX_ITEMS, MAX_NAME, MAX_TAG, MAX_TAGS, exportLibrary, folders, importLibrary, removeItem, renameItem, searchExternals, searchItems, setFolder, setTags, type LibraryItem } from '../loop/library.ts'
import { bareObject, bindKey, externalClosure, EXTERNAL_SOURCE_NAME, fragmentFidelity, isOwnChain, lightOnly, motionOnly, PLUGGABLE_SOURCE, type ExternalItem, type PlugBind, type Validity } from '../loop/external-fragment.ts'
import { structureStores } from '../loop/td-structure.ts'
import type { useLibrary } from './library-hooks.ts'
import type { TrajectoryRecorder } from '../loop/trajectory.ts'
import { ContextMenu, type MenuEntry } from './context-menu.tsx'
import { modsOf, nextSelection, selectAll } from './list-selection.ts'

export function Toast({ text, action, onAction, onDone, leaving = false }: { text: string; action?: string; onAction?: () => void; onDone: () => void; leaving?: boolean }) {
  // TOAST-STUCK(real-app 2026-11-07): onDone은 부모가 그릴 때마다 새 함수라, 그것을 기다림 조건에 넣으면 TD 그림·구조가 올 때마다
  // 시계가 처음부터 다시 돌아 알림이 영영 안 닫혔다. 최신 onDone은 ref로 보고, 시계는 글·단추가 바뀔 때만 다시 건다.
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })
  useEffect(() => { const t = setTimeout(() => done.current(), action ? 6000 : 2600); return () => clearTimeout(t) }, [text, action])
  // NOTICE-ONE-STATUS(2026-11-11): 새 알림에 자리를 내주고 사라지는 중(약 0.2초)인 알림은 더 이상 "지금 알림"이 아니다 — role=status는 늘 하나(예전 그대로).
  // NOTICE-INLINE(사용자 결정 2026-11-13 "기존 코드 수정으로"): 알림은 화면 위에 떠서 조작 칸을 덮지 않고, 아래 설명 줄 안의 자기 자리에 들어간다(좁은 창에서 조각 작업대의 고르기 칸을 가리던 것).
  // 설명 줄이 없거나 숨겨져 있을 때(시작 화면 · 결과만 보는 중)는 예전처럼 아래 가운데에 뜬다 — 그때는 가릴 조작이 없다.
  const slot = useNoticeSlot()
  const node = <div className={`loop-toast${slot ? ' in-line' : ''}`} role={leaving ? undefined : 'status'} aria-hidden={leaving || undefined} title={slot ? text : undefined}>{text}{action && <button tabIndex={leaving ? -1 : undefined} onClick={() => { onAction?.(); onDone() }}>{action}</button>}</div>
  return slot ? createPortal(node, slot) : node
}
/** 아래 설명 줄의 알림 자리 — 그 줄이 보일 때만(결과 화면에서 도구가 숨으면 null) */
function useNoticeSlot(): HTMLElement | null {
  const find = () => { const s = document.querySelector<HTMLElement>('[data-notice-slot]'), w = s?.closest('.workstation'); return s && w && w.getAttribute('data-chrome') !== 'off' ? s : null }
  const [slot, setSlot] = useState<HTMLElement | null>(find)
  useEffect(() => {
    const w = document.querySelector('.workstation'); if (!w) return
    const o = new MutationObserver(() => setSlot(find())); o.observe(w, { attributes: true, attributeFilter: ['data-chrome', 'data-started', 'data-view'] })
    return () => o.disconnect()
  }, [])
  return slot
}

interface Editing { id: string; field: 'name' | 'tags' | 'folder'; value: string }

export const LIBRARY_DRAG_TYPE = 'application/x-cw-library-item'

const validityText = (v: Validity, yes: string) => (v.ok === true ? yes : v.ok === 'unverified' ? `확인 안 됨 — ${v.reasons[0] ?? ''}` : `못 함 — ${v.reasons.join(' · ')}`)

/** Q-10 · CUT-01: 조각에 담긴 것·안 담긴 것 + Closure(바깥에 요구하는 것 → 지금 무엇으로 채우나, 원본 계보, 편집/실행/재현). 평소 접힘. */
function FragmentFidelityNote({ item, bind = {}, onBind }: { item: ExternalItem; bind?: PlugBind; onBind?: (b: PlugBind) => void }) {
  const f = fragmentFidelity(item)
  const live = useSyncExternalStore(structureStores[item.source].subscribe, structureStores[item.source].get)
  const c = externalClosure(item, live?.structure ?? null, bind)
  // BIND-EDIT-01: TD 바깥 입력은 사람이 무엇으로 채울지 고른다(지금 결과·원래 자리·비워 두기·지금 구조의 같은 종류 단계)
  const choices = (family?: string) => (live?.structure.ops ?? []).filter((o) => o.family === family && !isOwnChain(o.path) && !item.ops.some((x) => x.path === o.path)).slice(0, 60)
  const filled = new Map(c.bindings.map((b) => [b.need, b]))
  return <details className="library-fidelity">
    <summary>담긴 것 · 안 담긴 것 · 꽂을 수 있나</summary>
    <p><strong>담긴 것</strong> {f.captured.join(' · ')}</p>
    <p><strong>안 담긴 것</strong> {f.missing.join(' · ')}</p>
    {f.outside.length > 0 && <p><strong>밖에 기대는 곳</strong> {f.outside.join(' · ')}</p>}
    <p data-testid="closure-validity"><strong>편집</strong> 가능 · <strong>꽂기(실행)</strong> {validityText(c.runnable, '지금 구조에 꽂을 수 있음')} · <strong>재현</strong> {validityText(c.reproducible, '같음')}</p>
    {c.interface.length > 0 && <ul className="closure-needs" aria-label="이 조각이 바깥에 요구하는 것">
      {c.interface.map((n, i) => <li key={i}>{n.detail}{n.guessed ? ' (종류 이름으로 짐작)' : ''}{filled.get(n) ? ` → ${filled.get(n)!.filledBy}` : ''}
        {n.what === 'input' && item.source === 'td' && onBind && <select className="closure-bind" aria-label={`${n.detail} 채우기`} value={bind[bindKey(n)] ?? ''} onChange={(e) => { const next = { ...bind }; if (e.target.value) next[bindKey(n)] = e.target.value; else delete next[bindKey(n)]; onBind(next) }}>
          <option value="">처음 정한 대로</option>
          <option value="result">지금 결과</option>
          {n.from && <option value={n.from}>원래 자리 {n.from}</option>}
          <option value="none">비워 두기</option>
          {choices(item.ops.find((o) => o.path === n.at)?.family).filter((o) => o.path !== n.from).map((o) => <option key={o.path} value={o.path}>{o.name} ({o.path})</option>)}
        </select>}
      </li>)}
    </ul>}
    <p><strong>원본</strong> {c.lineage.note}</p>
  </details>
}

/** CW-508: 잡은 것의 실제 빠르기 곡선에서 다른 원리 후보(실제로 돌려 봄) */
function inventFor(item: LibraryItem): InverseResult {
  const t = item.record.t, dt = t.length > 1 ? Math.max(1 / 120, (t[t.length - 1]! - t[0]!) / (t.length - 1)) : 1 / 30
  return inverseCandidates(item.record.speed.slice(0, 1800), dt)
}
export function LibraryDrawer({ library, onClose, onNotice, onPlug, onPreview, onRestart, onPlugExternal, onPasteRule, onPasteScene, onPasteFragment, onAssembleFragment, project, onInvent, targets = [], recorder }: { library: ReturnType<typeof useLibrary>; /** PK-10-mount: 지금 작품 결과 화면의 궤적 기록기(이식 미리 보기가 B의 실제 바퀴·바깥 입력으로) */ recorder?: TrajectoryRecorder | null; onPasteFragment?: (item: LibraryItem, edits: FragmentEdits) => void; project?: Project; onAssembleFragment?: (item: LibraryItem, edits: FragmentEdits, choice: AssemblyChoice) => void; onInvent?: (c: Candidate, item: LibraryItem) => void; onClose: () => void; onNotice: (text: string, undo?: () => void) => void; onPlug: (item: LibraryItem, targetId?: string) => void; onPasteRule?: (item: LibraryItem) => void; onPasteScene?: (item: LibraryItem) => void; targets?: readonly PlugTarget[]; onPreview: (item: LibraryItem) => void; onRestart: (item: LibraryItem) => void; onPlugExternal?: (item: ExternalItem, target?: string, bind?: PlugBind) => void }) {
  const { state, commit, warning, where } = library
  const [invent, setInvent] = useState<{ item: LibraryItem; result: InverseResult } | null>(null)
  const [bench, setBench] = useState<LibraryItem | null>(null)
  // PK-19: L로 열 때 초점이 있던 곳(고른 물체 패널)이 라이브러리에 가려 사라지면 초점이 body로 떨어졌다 → 그때만 라이브러리 첫 칸으로
  const drawerRef = useRef<HTMLElement>(null)
  useEffect(() => { const a = document.activeElement; if (!a || a === document.body) drawerRef.current?.querySelector<HTMLElement>('.library-item, input[type=search], button')?.focus({ preventScroll: true }) }, [])
  const [query, setQuery] = useState(''), [folder, setFolderFilter] = useState<string | null>(null)
  const [hover, setHover] = useState<{ item: LibraryItem; x: number; y: number } | null>(null)
  const [menu, setMenu] = useState<{ item: LibraryItem; x: number; y: number } | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const list = searchItems(state, query, folder), externals = searchExternals(state, query, folder), allFolders = folders(state)
  const [extMenu, setExtMenu] = useState<{ item: ExternalItem; x: number; y: number } | null>(null)
  // Blender 꽂기: 어느 물체에 꽂을지(지금 장면의 물체에서 고름). 고르기 전 기본 = 조각이 원래 붙어 있던 물체.
  const blenderScene = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const sceneObjects = blenderScene ? blenderScene.structure.ops.filter((o) => o.family === 'OBJ').map((o) => ({ path: o.path, name: o.name })) : []
  const [plugFor, setPlugFor] = useState<{ id: string; target: string } | null>(null)
  const [binds, setBinds] = useState<Record<string, PlugBind>>({})
  const canPlug = (item: ExternalItem) => !!onPlugExternal && PLUGGABLE_SOURCE(item.source) && (item.source === 'td' ? !!window.creativeConnections?.tdPlug : !!window.creativeConnections?.blenderPlug && sceneObjects.length > 0 && !bareObject(item))
  const startPlug = (item: ExternalItem) => {
    if (item.source === 'td') { onPlugExternal?.(item, undefined, binds[item.id]); return }
    const own = item.ops.find((o) => o.family === 'OBJ')?.name ?? sceneObjects.find((o) => item.sockets.some((k) => k.from === o.path))?.name
    setPlugFor({ id: item.id, target: own && sceneObjects.some((o) => o.name === own) ? own : sceneObjects[0]?.name ?? '' })
  }
  const startEdit = (item: LibraryItem | ExternalItem, field: Editing['field']) => setEditing({ id: item.id, field, value: field === 'name' ? item.name : field === 'tags' ? item.tags.join(', ') : item.folder })
  const finishEdit = () => {
    if (!editing) return
    const { id, field, value } = editing
    commit(field === 'name' ? renameItem(state, id, value) : field === 'tags' ? setTags(state, id, value.split(',')) : setFolder(state, id, value))
    if (field === 'tags') {
      // 상한(LIMITS.md) 때문에 줄인 것은 말없이 버리지 않고 알린다
      const tags = [...new Set(value.split(',').map((t) => t.trim()).filter(Boolean))]
      if (tags.length > MAX_TAGS || tags.some((t) => t.length > MAX_TAG)) onNotice(`태그는 ${MAX_TAGS}개, 하나에 ${MAX_TAG}자까지라 넘는 것은 줄였어요`)
    }
    setEditing(null)
  }
  // UX-MULTISELECT(라이브러리): 클릭 = 하나 · Shift = 범위 · Ctrl = 더하기/빼기 · Ctrl+A = 보이는 것 전부(공통 규칙 list-selection.ts).
  // 여럿 고르면 함께 지우기·폴더 정하기(되돌리기 한 번). 꽂기·이름 바꾸기 같은 한 개짜리 동작은 그대로.
  const order = [...list.map((i) => i.id), ...externals.map((i) => i.id)]
  const [pickedRaw, setPicked] = useState<string[]>([])
  const picked = pickedRaw.filter((id) => order.includes(id))
  const anchor = useRef<string | null>(null)
  const [groupFolder, setGroupFolder] = useState<string | null>(null)
  const pickItem = (id: string, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    const next = nextSelection(order, { selection: picked, anchor: anchor.current }, id, modsOf(e))
    anchor.current = next.anchor; setPicked(next.selection)
  }
  const pickAll = () => { const all = selectAll(order); anchor.current = all.anchor; setPicked(all.selection) }
  const remove = (item: LibraryItem | ExternalItem) => {
    const before = state
    if (picked.length > 1 && picked.includes(item.id)) return removePicked()
    commit(removeItem(state, item.id))
    onNotice(`지웠어요: ${item.name}`, () => commit(before))
  }
  const removePicked = () => {
    const before = state
    commit(picked.reduce((s, id) => removeItem(s, id), state))
    onNotice(`${picked.length}개 지웠어요`, () => commit(before))
    setPicked([])
  }
  const folderPicked = (name: string) => {
    const before = state
    commit(picked.reduce((s, id) => setFolder(s, id, name), state))
    onNotice(name.trim() ? `${picked.length}개를 📁 ${name.trim()}에 넣었어요` : `${picked.length}개를 폴더에서 뺐어요`, () => commit(before))
    setGroupFolder(null)
  }
  // Q-05/Q-29: 이 컴퓨터 밖으로 백업·다른 컴퓨터로 옮기기
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([exportLibrary(state)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = 'creative-workstation-library.json'; a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    onNotice(`라이브러리 ${state.items.length + state.externals.length}개를 파일로 내보냈어요`)
  }
  const importFile = (file: File | undefined) => {
    if (!file) return
    void file.text().then((text) => {
      const r = importLibrary(state, text)
      if ('error' in r) { onNotice(`가져오지 못했어요: ${r.error}`); return }
      const before = state
      if (r.added) commit(r.state)
      const extra = [r.duplicates && `이미 있는 것 ${r.duplicates}개 건너뜀`, r.conflicts && `이름이 같은데 내용이 다른 것 ${r.conflicts}개는 지금 것을 그대로 둠`, r.dropped && `읽지 못한 것 ${r.dropped}개`, r.over && `상한 ${MAX_ITEMS}개를 넘어 ${r.over}개 못 넣음`].filter(Boolean).join(' · ')
      onNotice(`라이브러리에 ${r.added}개 가져왔어요${extra ? ` · ${extra}` : ''}`, r.added ? () => commit(before) : undefined)
    }, () => onNotice('파일을 읽지 못했어요'))
  }
  const menuEntries = (item: LibraryItem): MenuEntry[] => [
    { id: 'plug', label: '3D 물체에 꽂기 · 움직이는 방식', onSelect: () => onPlug(item) },
    ...targets.filter((t) => t.kind === 'shape').slice(1).map((t, i): MenuEntry => ({ id: `plug-${t.id}`, label: `${i + 2}번째 3D 물체에 꽂기`, onSelect: () => onPlug(item, t.id) })),
    ...targets.filter((t) => t.kind !== 'shape').map((t): MenuEntry => ({ id: `plug-${t.id}`, label: t.kind === 'particles' ? `입자에 꽂기 · ${t.label}의 빠르기` : `소리에 꽂기 · ${t.label}의 FM 세기`, onSelect: () => onPlug(item, t.id) })),
    { id: 'many', label: '여러 방식 미리 보고 고르기', onSelect: () => onPreview(item) },
    { id: 'restart', label: '여기서부터 다시 (새 버전)', onSelect: () => onRestart(item) },
    ...(item.object ? [{ id: 'bench', label: '조각 펼쳐서 고치기 · 법칙·입력·상태를 바꿔 다시 돌려 보기', onSelect: () => setBench(item) } as MenuEntry] : []),
    ...(item.object && onPasteRule ? [{ id: 'paste-rule', label: '만드는 규칙 붙이기 · 지금 작품 구조에 새 노드로', onSelect: () => onPasteRule(item) } as MenuEntry] : []),
    ...(onPasteScene ? [{ id: 'scene', label: '장면 그대로 붙이기 · 잡은 순간 작품 전체를 새 노드로', onSelect: () => onPasteScene(item) } as MenuEntry] : []),
    ...(onInvent ? [{ id: 'invent', label: '다른 원리로 다시 만들기 · 후보 찾기', onSelect: () => setInvent({ item, result: inventFor(item) }) } as MenuEntry] : []),
    { separator: true, id: 's0' },
    { id: 'rename', label: '이름 바꾸기', hint: 'F2', onSelect: () => startEdit(item, 'name') },
    { id: 'tags', label: '태그 붙이기', onSelect: () => startEdit(item, 'tags') },
    { id: 'folder', label: '폴더 정하기', onSelect: () => startEdit(item, 'folder') },
    { separator: true, id: 's' },
    { id: 'delete', label: '지우기', hint: 'Del', danger: true, onSelect: () => remove(item) },
  ]
  const extMenuEntries = (item: ExternalItem): MenuEntry[] => [
    { id: 'plug-ext', label: `${EXTERNAL_SOURCE_NAME[item.source]}에 꽂기`, disabled: !canPlug(item), hint: canPlug(item) ? undefined : !PLUGGABLE_SOURCE(item.source) ? '아직 없음 — 보관·비교만' : item.source === 'td' ? 'TD 연결 필요' : bareObject(item) ? '물체만 뜯은 조각 — 모디파이어 없음' : 'Blender 장면을 받으면', onSelect: () => startPlug(item) },
    { separator: true, id: 'e0' },
    { id: 'rename', label: '이름 바꾸기', hint: 'F2', onSelect: () => startEdit(item, 'name') },
    { id: 'tags', label: '태그 붙이기', onSelect: () => startEdit(item, 'tags') },
    { id: 'folder', label: '폴더 정하기', onSelect: () => startEdit(item, 'folder') },
    { separator: true, id: 'e1' },
    { id: 'delete', label: '지우기', hint: 'Del', danger: true, onSelect: () => remove(item) },
  ]
  const editor = useRef<HTMLInputElement>(null)
  const importInput = useRef<HTMLInputElement>(null)
  useEffect(() => { editor.current?.focus(); editor.current?.select() }, [editing?.id, editing?.field])
  return <aside ref={drawerRef} className="library-drawer" aria-label="라이브러리" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}>
    <header><strong>라이브러리</strong><span className="muted">{state.items.length + state.externals.length}개</span><button aria-label="라이브러리 닫기" title="닫기 (L)" onClick={onClose}>×</button></header>
    <div className="library-file">
      <button onClick={exportFile} disabled={!state.items.length && !state.externals.length} title="이 컴퓨터 밖에 백업하거나 다른 컴퓨터로 옮기기">파일로 내보내기</button>
      <button onClick={() => importInput.current?.click()} title="내보낸 라이브러리 파일의 항목을 더하기(지금 것은 그대로)">파일에서 가져오기</button>
      <input ref={importInput} type="file" accept="application/json,.json" aria-label="라이브러리 파일에서 가져오기" hidden onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = '' }} />
    </div>
    <div className="library-filters">
      <input type="search" placeholder="이름·태그 검색" aria-label="라이브러리 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
      {allFolders.length > 0 && <select aria-label="폴더" value={folder ?? ''} onChange={(e) => setFolderFilter(e.target.value || null)}><option value="">모든 폴더</option>{allFolders.map((f) => <option key={f} value={f}>{f}</option>)}</select>}
    </div>
    {where && <small className="muted library-where" data-testid="library-where" title="LIB-STORE: 데스크톱은 이 폴더의 파일 — 직접 백업·옮기기 가능">저장: {where}</small>}
    {warning && <p className="library-warning" role="alert">{warning}</p>}
    {picked.length > 1 && <div className="library-group" role="group" aria-label="고른 항목 함께">
      <span>{picked.length}개 고름</span>
      <button onClick={removePicked}>함께 지우기</button>
      {groupFolder === null ? <button onClick={() => setGroupFolder('')}>폴더 정하기</button>
        : <input autoFocus aria-label="고른 항목의 폴더" placeholder="폴더 이름(비우면 빼기)" maxLength={MAX_TAG} value={groupFolder} onChange={(e) => setGroupFolder(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') folderPicked(groupFolder); if (e.key === 'Escape') setGroupFolder(null) }} />}
      <button onClick={() => setPicked([])} aria-label="고르기 풀기">×</button>
    </div>}
    {state.items.length === 0 && state.externals.length > 0 ? null : state.items.length === 0 ? <p className="library-empty">아직 뜯은 게 없어요. 결과에서 마음에 드는 물체를 클릭하거나 끌어서 고른 뒤 <kbd>C</kbd> 또는 “뜯기”를 눌러 보세요.</p> :
      list.length === 0 ? <p className="library-empty">검색에 맞는 항목이 없어요.</p> :
      <ul className="library-list">{list.map((item) => {
        const isEditing = editing?.id === item.id
        return <li key={item.id}>
          <div className="library-item" tabIndex={0} role="button" aria-pressed={picked.includes(item.id)} onClick={(e) => pickItem(item.id, e)} draggable onDragStart={(e) => { setHover(null); e.dataTransfer.setData(LIBRARY_DRAG_TYPE, item.id); e.dataTransfer.effectAllowed = 'copy' }} aria-label={`${item.name} · ${item.traits.hesitations > 0 ? `멈칫 ${item.traits.hesitations}회` : '흐름'}`}
            onMouseEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover({ item, x: r.left, y: r.top }) }} onMouseLeave={() => setHover(null)}
            onDoubleClick={() => startEdit(item, 'name')}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setHover(null); setMenu({ item, x: e.clientX, y: e.clientY }) }}
            onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickItem(item.id, e) } /* PK-19: role=button은 Enter·Space로도 눌림 */ else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); pickAll() } else if (e.key === 'F2') { e.preventDefault(); startEdit(item, 'name') } else if (e.key === 'Delete') { e.preventDefault(); remove(item) } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ item, x: r.left + 20, y: r.bottom }) } }}>
            <Sparkline values={item.preview} />
            <div className="library-item-text">
              {isEditing && editing.field === 'name' ? <input ref={editor} aria-label="이름" maxLength={MAX_NAME} value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={finishEdit} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(); if (e.key === 'Escape') setEditing(null) }} />
                : <span className="library-name">{item.name}{!item.nameEdited && <small className="muted" title="규칙 기반 자동 이름 (실제 AI 아님). 더블클릭으로 고칠 수 있어요."> · 자동 이름</small>}</span>}
              {isEditing && editing.field !== 'name' ? <input ref={editor} aria-label={editing.field === 'tags' ? '태그 (쉼표로 구분)' : '폴더'} maxLength={editing.field === 'tags' ? undefined : MAX_TAG} placeholder={editing.field === 'tags' ? '쉼표로 구분' : '폴더 이름'} value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={finishEdit} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(); if (e.key === 'Escape') setEditing(null) }} />
                : <span className="library-meta muted">{[item.folder && `📁 ${item.folder}`, ...item.tags.map((t) => `#${t}`)].filter(Boolean).join(' ')}</span>}
            </div>
          </div>
        </li>
      })}</ul>}
    {externals.length > 0 && <section className="library-externals" aria-label="외부 조각">
      <h3>외부 조각 · 실제 구조</h3>
      <ul className="library-list">{externals.map((item) => {
        const isEditing = editing?.id === item.id
        return <li key={item.id}>
          <div className="library-item library-external" data-source={item.source} tabIndex={0} role="button" aria-pressed={picked.includes(item.id)} onClick={(e) => pickItem(item.id, e)} aria-label={`${item.name} · ${item.source === 'td' ? 'TouchDesigner' : 'Blender'} 조각 · 단계 ${item.ops.length}개`}
            onDoubleClick={() => startEdit(item, 'name')}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setExtMenu({ item, x: e.clientX, y: e.clientY }) }}
            onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickItem(item.id, e) } /* PK-19: role=button은 Enter·Space로도 눌림 */ else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); pickAll() } else if (e.key === 'F2') { e.preventDefault(); startEdit(item, 'name') } else if (e.key === 'Delete') { e.preventDefault(); remove(item) } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setExtMenu({ item, x: r.left + 20, y: r.bottom }) } }}>
            {item.thumb ? <img className="library-ext-thumb" src={item.thumb} alt="" /> : <span className="library-ext-thumb" />}
            <div className="library-item-text">
              {isEditing && editing.field === 'name' ? <input ref={editor} aria-label="이름" maxLength={MAX_NAME} value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={finishEdit} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(); if (e.key === 'Escape') setEditing(null) }} />
                : <span className="library-name">{item.name}</span>}
              {isEditing && editing.field !== 'name' ? <input ref={editor} aria-label={editing.field === 'tags' ? '태그 (쉼표로 구분)' : '폴더'} maxLength={editing.field === 'tags' ? undefined : MAX_TAG} value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={finishEdit} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(); if (e.key === 'Escape') setEditing(null) }} />
                : <span className="library-meta muted">단계 {item.ops.length}개 · 바깥 연결 {item.sockets.length}곳 {[item.folder && `📁 ${item.folder}`, ...item.tags.map((t) => `#${t}`)].filter(Boolean).join(' ')}</span>}
            </div>
          </div>
          <FragmentFidelityNote item={item} bind={binds[item.id]} onBind={(b) => setBinds((all) => ({ ...all, [item.id]: b }))} />
          {bareObject(item) && <small className="muted library-ext-noplug" data-testid="library-ext-noplug" title="꽂기는 조각의 모디파이어 줄을 다른 물체 모양에 새 물체로 얹는 일이에요. 이 조각은 물체만 담겨 얹을 것이 없어요 — 결과에서 모디파이어 줄(이 모양을 만든 것)을 뜯으면 꽂을 수 있어요">물체만 · 꽂을 모디파이어 없음</small>}
          {!PLUGGABLE_SOURCE(item.source) && <small className="muted library-ext-noplug" data-testid="library-ext-keep" title="Max 상자·Live 장치 단계는 종류·인자·지금 값을 그대로 보관해요(계보·지문 포함). 다시 만드는 다리가 없어 꽂기는 아직 못 해요">{EXTERNAL_SOURCE_NAME[item.source]} 조각 · 보관·비교만 — 꽂기는 아직</small>}
          {lightOnly(item) && <small className="muted library-ext-noplug" data-testid="library-ext-light" title="빛 자체(종류·세기·색)만 담긴 조각이에요. 꽂으면 고른 물체가 선 자리에 우리 새 빛을 만들어요 — 원래 빛은 그대로">빛만 · 자리는 함께 오지 않음 — 놓을 자리의 물체를 골라요</small>}
          {motionOnly(item) && !lightOnly(item) && <small className="muted library-ext-noplug" data-testid="library-ext-motion" title="움직임만 담긴 조각이에요. 꽂으면 고른 물체의 모양을 같이 쓰는 새 물체에 표본마다 키를 넣어요(위치·회전·크기 곡선만 — 그 밖의 곡선은 다시 만들지 못하고 몇 개인지 알려요). 원래 물체는 그대로">움직임만 · 물체는 함께 오지 않음 — 꽂을 물체를 골라요</small>}
          {canPlug(item) && plugFor?.id !== item.id && <button className="library-ext-plug" title={item.source === 'td' ? 'TouchDesigner 결과 앞에 끼우기(우리 /cw_plugged 안에만 만들어요, 실행 취소로 빼기)' : 'Blender 물체를 골라 그 모양에 이 모디파이어 줄을 새 물체로 꽂기(우리 CW_Plugged 컬렉션에만, 원래 물체는 그대로, 실행 취소로 빼기)'} aria-label={`${item.name} ${item.source === 'td' ? 'TouchDesigner' : 'Blender'}에 꽂기`} onClick={() => startPlug(item)}>꽂기</button>}
          {plugFor?.id === item.id && <div className="library-plug-target" role="group" aria-label={`${item.name} 꽂을 물체`}>
            <select aria-label="꽂을 물체" value={plugFor.target} onChange={(e) => setPlugFor({ id: item.id, target: e.target.value })}>{sceneObjects.map((o) => <option key={o.path} value={o.name}>{o.name}</option>)}</select>
            <button onClick={() => { onPlugExternal?.(item, plugFor.target); setPlugFor(null) }}>이 물체에 꽂기</button>
            <button onClick={() => setPlugFor(null)}>취소</button>
            <small className="muted">{lightOnly(item) ? '이 물체가 선 자리에 새 빛을 만들어요 · 원래 물체·빛은 그대로' : motionOnly(item) ? '이 물체 모양의 새 물체에 움직임을 키로 넣어요 · 원래 물체는 그대로' : '새 물체로 만들어요 · 원래 물체는 그대로'}</small>
          </div>}
        </li>
      })}</ul>
    </section>}
    {extMenu && <ContextMenu x={extMenu.x} y={extMenu.y} label={`${extMenu.item.name} 메뉴`} entries={extMenuEntries(extMenu.item)} onClose={() => setExtMenu(null)} />}
    {hover && !menu && <div className="library-hover" role="tooltip" style={{ left: Math.max(8, hover.x - 268), top: Math.max(8, Math.min(hover.y, window.innerHeight - 170)) }}>
      <strong>{hover.item.name}</strong>
      <Sparkline values={hover.item.preview} width={240} height={64} label="잡은 구간의 움직임 속도" />
      <dl><dt>길이</dt><dd>{hover.item.seconds.toFixed(1)}초{hover.item.record.truncated ? ' (기록이 짧아 일부만)' : ''}</dd><dt>멈칫</dt><dd>{hover.item.traits.hesitations}회</dd><dt>불규칙성</dt><dd>{hover.item.traits.irregularity.toFixed(2)}</dd><dt>매체</dt><dd>{hover.item.media.join(', ')}</dd>{hover.item.record.gaps.length > 0 && <><dt>기록 손실</dt><dd>{hover.item.record.gaps.length}곳</dd></>}</dl>
      <ul className="fidelity-lines" aria-label="이 기록이 얼마나 정확한지">{captureFidelity(hover.item.record).lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <small className="muted">그때 구조 포함 · MOCK 기록</small>
    </div>}
    {bench && bench.object && <FragmentBench key={bench.id} item={bench} onClose={() => setBench(null)} {...(onPasteFragment ? { onPaste: (e: FragmentEdits) => onPasteFragment(bench, e) } : {})} {...(project ? { project } : {})} recorder={recorder ?? null} {...(onAssembleFragment ? { onAssemble: (e: FragmentEdits, c: AssemblyChoice) => onAssembleFragment(bench, e, c) } : {})} />}
    {invent && <section className="library-invent" aria-label="다른 원리 후보" data-testid="invent-panel">
      <header><strong>다른 원리 후보 · {invent.item.name}</strong><button aria-label="후보 닫기" onClick={() => setInvent(null)}>×</button></header>
      <p className="muted">{invent.result.note}</p>
      <ul>{invent.result.candidates.map((c) => <li key={c.id} data-principle={c.principle}><span>{c.label}</span><span className="muted"> · 거리 {c.distance.toFixed(3)}{c.kind === 'baseline' ? ' · 기준선(원리 아님)' : ' · 재구성 후보'}</span>
        {c.kind === 'reconstruction' && <button onClick={() => { onInvent!(c, invent.item); setInvent(null) }} title="이 원리의 실제 노드를 지금 작품에 새로 넣어요(연결은 직접) — 실행 취소 한 칸">구조에 넣기</button>}</li>)}</ul>
      <small className="muted">비교한 성질: {invent.result.keep.map((k) => FEATURES[k]).join(' · ')} — 관찰만으로 원래 원리를 알 수는 없어요</small>
    </section>}
    {menu && <ContextMenu x={menu.x} y={menu.y} label={`${menu.item.name} 메뉴`} entries={menuEntries(menu.item)} onClose={() => setMenu(null)} />}
  </aside>
}

/** 꽂힌 움직임들(연결 위의 Mapping). 세기·똑같이↔새롭게·끄기·빼기. 모든 변경은 작품 Undo 대상. */
export function PlugPanel({ store, onError, children }: { store: DocumentStore; onError: (message: string) => void; children?: ReactNode }) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const doc = snapshot.document, plugs = listPlugs(doc), shapes = doc.composition.nodeOrder.filter((id) => isShape(doc.composition.nodes[id]))
  if (plugs.length === 0) return null
  const set = (nodeId: string, paramId: string, label: string) => ({
    begin: () => { const r = store.beginGesture(`plug-${nodeId}-${paramId}`, label); if (!r.ok) onError(r.error.message) },
    change: (v: number) => {
      const tx = transaction([{ type: 'param.set', args: { nodeId, paramId, base: v } }], label)
      const r = store.getSnapshot().gesture ? store.updateGesture(tx) : store.dispatch(tx, { coalesceKey: `${nodeId}/${paramId}` })
      if (!r.ok) onError(r.error.message)
    },
    end: () => { if (store.getSnapshot().gesture?.key === `plug-${nodeId}-${paramId}`) store.commitGesture() },
  })
  const remove = (fragmentId: string) => { const r = store.dispatch(transaction([{ type: 'node.remove', args: { nodeId: fragmentId } }], '꽂은 움직임 빼기')); if (!r.ok) onError(r.error.message) }
  return <aside className="plug-panel" aria-label="꽂힌 것" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>꽂힌 것</strong><span className="muted">{plugs.length}개 · Ctrl+Z로 되돌리기</span></header>
    {children}
    {plugs.map((p) => {
      const strength = set(p.fragmentId, 'strength', '세기 변경'), novelty = set(p.fragmentId, 'novelty', '똑같이↔새롭게 변경')
      const tn = doc.composition.nodes[p.targetId], shapeNo = shapes.indexOf(p.targetId)
      const to = !tn ? '?' : isShape(tn) ? `3D 물체${shapes.length > 1 ? ` ${shapeNo + 1}` : ''}` : tn.kind === 'audio' ? '소리 FM 세기' : '입자 빠르기'
      return <section key={p.fragmentId} className={p.on ? 'plug' : 'plug off'} aria-label={`움직임: ${p.name} → ${to}`} data-target={p.targetId}
        onWheel={(e) => { const v = Math.min(2, Math.max(0, Math.round((p.strength - Math.sign(e.deltaY) * 0.05) * 100) / 100)); strength.change(v) }}>
        <div className="plug-title"><span title="관찰 기반 · 잡은 결과에서 뜯은 움직임">움직임: {p.name}</span><span aria-hidden="true">→ {to}</span></div>
        <label>세기 <input type="range" min={0} max={2} step={0.01} value={p.strength} aria-label="세기" onPointerDown={strength.begin} onPointerUp={strength.end} onKeyUp={strength.end} onChange={(e) => strength.change(Number(e.target.value))} /><output>{p.strength.toFixed(2)}</output></label>
        <label>똑같이 ↔ 새롭게 <input type="range" min={0} max={1} step={0.01} value={p.novelty} aria-label="똑같이 ↔ 새롭게" onPointerDown={novelty.begin} onPointerUp={novelty.end} onKeyUp={novelty.end} onChange={(e) => novelty.change(Number(e.target.value))} /><output>{p.novelty.toFixed(2)}</output></label>
        <div className="plug-actions">
          <button aria-pressed={!p.on} onClick={() => set(p.fragmentId, 'on', p.on ? '잠깐 끄기' : '다시 켜기').change(p.on ? 0 : 1)}>{p.on ? '잠깐 끄기' : '다시 켜기'}</button>
          <button onClick={() => remove(p.fragmentId)}>빼기</button>
        </div>
      </section>
    })}
  </aside>
}

/** 처음 켜면 보이는 시작 카드: 구조부터 랜덤 생성 / 추천(규칙 기반, 실제 AI 아님) / 다시 굴리기 / 일부만 다시. */
export function StartCard({ blank = false, candidate, workName, parts, onRandom, onRecommend, onReroll, onExample, onSimExample, onFirstArtwork, onAINew, aiName, onFour, onTree, onClose }: {
  /** 아직 아무것도 시작하지 않음: 가운데에 요청만 띄우고 닫을 수 없다. */
  blank?: boolean
  candidate: { title: string; why: string } | null
  /** 지금 작품 이름(후보가 없을 때 — real-app 2026-11-07: '작품 1'로 시작해도 '예제 작품'이라고 했음) */
  workName?: string
  parts: readonly { id: string; label: string }[]
  onRandom: () => void
  onRecommend: () => void
  onReroll: (parts: string[]) => void
  onExample: () => void
  /** CW-306 바람 → 실제 입자 → 소리 예제 */
  onSimExample?: () => void
  /** PD-00 첫 작품: 바람 → 입자 → 3D 표면 → 발진기 → 소리가 한 작품 */
  onFirstArtwork?: () => void
  /** 빈 작품에서 AI가 처음부터 짓기(구조 제안 → 돌려 봄 → 사람이 적용). 연결된 AI가 없으면 없음 */
  onAINew?: (request: string) => void
  aiName?: string
  /** FOUR-01: 지금 이어진 Live·Max·TD·Blender의 실제 구조로 한 작품(연결 다리가 있을 때만) */
  onFour?: () => void
  onTree?: () => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [ask, setAsk] = useState('')
  const aiNew = onAINew && <form className="start-ai" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) onAINew(ask.trim()) }}>
    <label>{aiName ?? 'AI'}에게 새 작품 만들게 하기<textarea aria-label="AI에게 만들게 할 작품" rows={2} value={ask} placeholder="예: 바람에 흩날리는 입자들이 모일수록 3D 표면이 떨리고 소리가 낮아지는 작품" onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (ask.trim()) onAINew(ask.trim()) } }} /></label>
    <button type="submit" className="primary" disabled={!ask.trim()}>만들게 하기</button>
    <p className="muted">빈 작품에서 {aiName ?? 'AI'}가 노드·연결·식을 직접 지어요 — 앱이 먼저 돌려 보고, 보여 준 뒤 적용(실행 취소 가능). 모든 결과는 그 구조에서 나와요.</p>
  </form>
  const four = onFour && <div className="start-four"><button className="primary" onClick={onFour} title="앱은 그리지 않아요 — Live가 TD를, TD가 Max를, Max가 Blender를, Blender가 다시 Live와 TD를 움직이는 고리">네 프로그램 그물 · 서로 움직임</button><span className="muted">Live · Max · TouchDesigner · Blender가 서로의 값을 바꿔요(실제 구조로) — 없는 프로그램은 빼고 이유를 말해요</span>{onTree && <button onClick={onTree} title="Blender 세계수 3D가 TD 움직임으로 자라고, TD가 이펙트를 입히고, Max가 그 움직임으로 소리를 만들어요">세계수 · Blender·TD·Max</button>}</div>
  if (blank) return <section className="start-card blank" aria-label="시작" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>무엇으로 시작할까요?</strong></header>
    <div className="start-actions">
      <button className="primary" onClick={onRandom}>구조부터 랜덤 생성</button>
      <button onClick={onRecommend} title="규칙 기반 추천 · 실제 AI 아님">추천 받기</button>
      <button onClick={onExample}>예제로</button>{onSimExample && <button onClick={onSimExample} title="바람이 실제 입자 시뮬레이션을 움직이고, 입자들의 정렬도가 소리를 조절해요">입자 → 소리 예제</button>}{onFirstArtwork && <button onClick={onFirstArtwork} title="바람이 입자 무리를 밀고, 무리가 3D 표면을 누르고, 표면 출렁임이 발진기를 맞추고, 무리의 정렬이 소리가 되는 하나의 작품">작품 1</button>}
    </div>
    <p className="muted">추천은 규칙 기반이에요 (실제 AI 아님).</p>
    {four}
    {aiNew}
  </section>
  return <section className="start-card" aria-label="시작" onContextMenu={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
    <header><strong>무엇으로 시작할까요?</strong><button aria-label="시작 카드 닫기" title="닫기 (Esc)" onClick={onClose}>×</button></header>
    {candidate ? <p className="start-why"><b>{candidate.title}</b><br /><span className="muted">{candidate.why}</span></p> : <p className="muted">{workName ? `지금 결과: ${workName}` : '지금 결과는 예제 작품이에요.'}</p>}
    <div className="start-actions">
      <button onClick={onRandom}>구조부터 랜덤 생성</button>
      <button onClick={onRecommend} title="규칙 기반 추천 · 실제 AI 아님">추천 받기</button>
    </div>
    {candidate && <>
      <div className="start-actions"><button onClick={() => onReroll(parts.map((p) => p.id))}>다시 굴리기</button></div>
      <fieldset className="start-parts"><legend>일부만 다시</legend>
        {parts.map((p) => <label key={p.id}><input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} />{p.label}</label>)}
        <button disabled={!picked.length} onClick={() => onReroll(picked)}>고른 것만 다시</button>
      </fieldset>
    </>}
    <div className="start-actions end"><button onClick={onExample}>예제로</button><button className="primary" onClick={onClose}>이걸로 시작</button></div>
    {four}
    {aiNew}
  </section>
}
