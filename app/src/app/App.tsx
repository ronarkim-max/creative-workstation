import { useEffect, useState, useSyncExternalStore } from 'react'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore, createWorkspaceStore } from '../model/history.ts'
import { ResultView } from './result.tsx'
import { StructureView } from './structure.tsx'
import { Inspector } from './inspector.tsx'
import { transaction } from './editing.ts'
import './workspace.css'
type View = 'result' | 'structure' | 'split'
export function App() {
  const [store] = useState(() => createDocumentStore(createSeedProject()))
  const [workspace] = useState(() => createWorkspaceStore())
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const ws = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot)
  const [view, setView] = useState<View>('result'), [paused, setPaused] = useState(false), [error, setError] = useState('')
  const selected = ws.selection.nodeIds[0] ?? null
  const select = (id: string) => workspace.setSelection([id])
  const undo = () => { const r = store.undo(); if (!r.ok) setError(r.error.message) }
  const redo = () => { const r = store.redo(); if (!r.ok) setError(r.error.message) }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && store.getSnapshot().gesture) { store.cancelGesture(); return }
      if (e.target instanceof HTMLElement && (e.target.matches('input,textarea,select') || e.target.isContentEditable)) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); const r = e.shiftKey ? store.redo() : store.undo(); if (!r.ok) setError(r.error.message) }
      if (e.key === 'Delete' && selected) { const r = store.dispatch(transaction([{ type: 'node.remove', args: { nodeId: selected } }], '노드 삭제')); if (!r.ok) setError(r.error.message); else workspace.setSelection([]) }
    }
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler)
  }, [store, workspace, selected])
  return <main className="workstation"><header className="workspace-toolbar"><div><h1>Creative Workstation</h1><span className="muted">다매체 창작 · 첫 작업 공간</span></div>
    <span role="status" className="mock-badge">MOCK · 엔진·AI 미연결</span><div className="toolbar-actions"><button disabled={!snapshot.canUndo || !!snapshot.gesture} onClick={undo} title={snapshot.undoLabels[0]}>실행 취소</button><button disabled={!snapshot.canRedo || !!snapshot.gesture} onClick={redo}>다시 실행</button><button onClick={() => setPaused(!paused)}>{paused ? '미리보기 재생' : '미리보기 정지'}</button></div></header>
    <div className="workspace-viewbar"><nav aria-label="보기 방식">{([['result', '결과'], ['structure', '구조'], ['split', '나란히']] as const).map(([value, label]) => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}</nav><span className="muted">Undo는 작품 문서만 복원합니다.</span></div>
    {error && <div role="alert" className="workspace-error">{error}<button aria-label="오류 닫기" onClick={() => setError('')}>닫기</button></div>}
    <div className="workspace-body"><aside className="node-outline" aria-label="작품 구성"><h2>작품 구성</h2>{snapshot.document.composition.nodeOrder.map(id => <button key={id} aria-pressed={id === selected} onClick={() => select(id)}>{snapshot.document.composition.nodes[id]?.label}</button>)}</aside>
      <div className={`workspace-canvas ${view}`}><div hidden={view === 'structure'} className="result-container"><ResultView project={snapshot.document} selectedId={selected} onSelect={select} paused={paused} /></div><div hidden={view === 'result'} className="structure-container"><StructureView project={snapshot.document} store={store} selectedId={selected} onSelect={select} onError={setError} /></div></div>
      <Inspector project={snapshot.document} store={store} selectedId={selected} onError={setError} /></div>
    <footer className="workspace-footer"><span>{snapshot.document.name}</span><span>수정 {snapshot.committedRevision} · {snapshot.gesture ? '조절 중 · Esc 취소' : '직접 편집 가능'}</span></footer>
  </main>
}
