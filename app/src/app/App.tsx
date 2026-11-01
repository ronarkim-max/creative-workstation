import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore, createWorkspaceStore } from '../model/history.ts'
import { ResultView } from './result.tsx'
import { StructureView } from './structure.tsx'
import { Inspector } from './inspector.tsx'
import { transaction } from './editing.ts'
import { WorkPanels, type AIContextRequest } from './panels.tsx'
import type { AIGroupId } from './ai-groups.ts'
import { ExternalPanel } from './external-panel.tsx'
import { readViewPreferences, writeViewPreferences, shortcutView, type View } from './view-preferences.ts'
import { parseProject, serializeProject, type Experiment } from '../model/session.ts'
import { NodeTools } from './node-tools.tsx'
import { FreePanel } from './free-panel.tsx'
import './workspace.css'
import { DockWorkspace } from './dock-workspace.tsx'
import { PanelIcon } from './panel-icon.tsx'
import { useFit } from './fit-workspace.tsx'
export function App() { return <DockWorkspace><WorkspaceApp /></DockWorkspace> }
function WorkspaceApp() {
  const [manualOpen, setManualOpen] = useState(false)
  const [initialView] = useState(() => {
    try { return readViewPreferences(window.localStorage) }
    catch { return { version: 1 as const, view: 'result' as const, splitRatio: 50 } }
  })
  const [original, setOriginal] = useState(() => createDocumentStore(createSeedProject()))
  const [experiment, setExperiment] = useState<Experiment | null>(null)
  const [mode, setMode] = useState<'a' | 'b'>('a'), [generation, setGeneration] = useState(0)
  const store = mode === 'b' && experiment ? experiment.store : original
  const loadRequest = useRef(0), activeStore = useRef(store)
  activeStore.current = store
  const [aiRequest, setAIRequest] = useState<(AIContextRequest & { documentKey: string }) | null>(null)
  const aiSequence = useRef(0)
  const requestAI = (groupId: AIGroupId) => setAIRequest({ id: ++aiSequence.current, groupId, documentKey: `${mode}/${generation}` })
  const [workspace] = useState(() => createWorkspaceStore())
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const ws = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot)
  const [view, setView] = useState<View>(initialView.view), [paused, setPaused] = useState(false), [error, setError] = useState('')
  const fit = useFit()
  const splitRatio = Math.round(100 * fit.value.center[0]! / (fit.value.center[0]! + fit.value.center[1]!))
  const setSplitRatio = (value: number) => fit.finish({ ...fit.value, center: [value, 100 - value] })
  useEffect(() => {
    try { writeViewPreferences(window.localStorage, { version: 1, view, splitRatio }) }
    catch { /* A blocked preference store never blocks editing the current work. */ }
  }, [view, splitRatio])
  const selected = ws.selection.nodeIds[0] ?? null
  const select = (id: string) => workspace.setSelection([id])
  const undo = () => { const r = store.undo(); if (!r.ok) setError(r.error.message) }
  const redo = () => { const r = store.redo(); if (!r.ok) setError(r.error.message) }
  const save = () => {
    try {
      const data = serializeProject(store.getCommittedState().document), url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
      const link = document.createElement('a'); link.href = url; link.download = `creative-workstation-${mode}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) { setError(e instanceof Error ? e.message : '저장할 수 없습니다.') }
  }
  const load = async (file: File | undefined) => {
    if (!file) return
    const request = ++loadRequest.current, revision = store.getCommittedState().revision
    const isCurrent = () => request === loadRequest.current && activeStore.current === store
    if (store.getSnapshot().gesture) { setError('조절을 끝내거나 취소한 뒤 파일을 여세요.'); return }
    try {
      if (file.size > 2 * 1024 * 1024) { setError('파일은 2MB 이하여야 합니다.'); return }
      const text = await file.text()
      if (!isCurrent()) return
      if (store.getSnapshot().gesture || store.getCommittedState().revision !== revision) {
        setError('파일을 읽는 동안 작품이 변경됐습니다. 변경을 보존했습니다. 필요하면 파일을 다시 여세요.'); return
      }
      const result = parseProject(text); if (!result.ok) { setError(result.error.message); return }
      const replacement = createDocumentStore(result.document)
      if (mode === 'b' && experiment) setExperiment({ ...experiment, store: replacement })
      else { setOriginal(replacement); setExperiment(null); setMode('a') }
      workspace.setSelection([]); setGeneration(g => g + 1); setError('')
    } catch (e) { if (isCurrent()) setError(e instanceof Error ? e.message : '파일을 열 수 없습니다.') }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      const nextView = shortcutView(e, view, e.target)
      if (nextView) { e.preventDefault(); setView(nextView); return }
      if (e.key === 'Escape' && store.getSnapshot().gesture) { store.cancelGesture(); return }
      if (e.target instanceof HTMLElement && (e.target.matches('input,textarea,select') || e.target.isContentEditable)) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); const r = e.shiftKey ? store.redo() : store.undo(); if (!r.ok) setError(r.error.message) }
      if (e.key === 'Delete' && selected) { const r = store.dispatch(transaction([{ type: 'node.remove', args: { nodeId: selected } }], '노드 삭제')); if (!r.ok) setError(r.error.message); else workspace.setSelection([]) }
    }
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler)
  }, [store, workspace, selected, view])
  return <main className="workstation"><header className="workspace-toolbar"><div><h1>Creative Workstation</h1><span className="muted">다매체 창작 · 첫 작업 공간</span></div>
    <span role="status" className="mock-badge">MOCK 미리보기 · {window.creativeConnections ? '로컬 AI·외부 연결 사용 가능' : '브라우저 조작 시험'}</span><div className="toolbar-actions"><button disabled={!snapshot.canUndo || !!snapshot.gesture} onClick={undo} title={snapshot.undoLabels[0]}>실행 취소</button><button disabled={!snapshot.canRedo || !!snapshot.gesture} onClick={redo}>다시 실행</button><button onClick={() => setPaused(!paused)}>{paused ? '미리보기 재생' : '미리보기 정지'}</button><button onClick={save} disabled={!!snapshot.gesture}>저장</button><label className="file-control">열기<input type="file" accept=".json,application/json" aria-label="작품 파일 열기" onChange={e => { void load(e.target.files?.[0]); e.target.value = '' }} /></label></div></header>
    <div className="workspace-viewbar"><nav aria-label="보기 방식">{([['result', '결과'], ['structure', '구조'], ['split', '나란히']] as const).map(([value, label]) => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}</nav><button aria-label="패널 배치 초기화" title="패널 배치 초기화" onClick={() => window.dispatchEvent(new Event('cw-reset-panels'))}><PanelIcon kind="reset" /></button><span className="muted">Alt+1/2/3 보기 · 보기 영역에서 Tab 전환 · Undo는 작품만 복원</span></div>
    {error && <div role="alert" className="workspace-error">{error}<button aria-label="오류 닫기" onClick={() => setError('')}>닫기</button></div>}
    <div className="branch-tabs" aria-label="원본과 실험"><button disabled={!!snapshot.gesture} aria-pressed={mode === 'a'} onClick={() => setMode('a')}>A 원본</button><button disabled={!experiment || !!snapshot.gesture} aria-pressed={mode === 'b'} onClick={() => setMode('b')}>B 실험</button><span className="muted">파일을 열면 해당 문서의 Undo가 초기화됩니다.</span></div>
    <NodeTools store={store} selectedId={selected} onSelect={id => { workspace.setSelection(id ? [id] : []); if (id) setView('structure') }} onError={setError} />
    <div className="workspace-body"><FreePanel id="outline" title="작품 목록"><aside className="node-outline" aria-label="작품 구성"><h2>작품 구성</h2>{snapshot.document.composition.nodeOrder.map(id => <button key={id} aria-pressed={id === selected} onClick={() => select(id)}>{snapshot.document.composition.nodes[id]?.label}</button>)}</aside></FreePanel>
      <div className={`workspace-canvas ${view}`} tabIndex={0} role="region" aria-label="작품 보기 영역" data-view-canvas="true"><div hidden={view === 'structure'} className="result-container"><ResultView project={snapshot.document} selectedId={selected} onSelect={select} onAI={requestAI} paused={paused} /></div><div hidden={view === 'result'} className="structure-container"><FreePanel id="structure" title="구조 편집"><StructureView project={snapshot.document} store={store} selectedId={selected} onSelect={select} onError={setError} /></FreePanel></div></div>
      <FreePanel id="inspector" title="속성"><Inspector project={snapshot.document} store={store} selectedId={selected} onError={setError} /></FreePanel></div>
    {view === 'split' && <label className="split-control">결과 화면 비율 <input aria-label="결과 화면 비율" type="range" min={25} max={75} step={1} value={splitRatio} onChange={e => setSplitRatio(Number(e.target.value))} /><output>{splitRatio}%</output></label>}
    <div className="workspace-bottom"><WorkPanels key={`${mode}/${generation}`} aiRequest={aiRequest?.documentKey === `${mode}/${generation}` ? aiRequest : null} onCloseAI={() => setAIRequest(null)} store={store} original={original} experiment={experiment} selectedId={selected} onExperiment={value => { setExperiment(value); setMode('b') }} onError={setError} />
    <FreePanel id="external" title="외부 연결"><ExternalPanel key={`external/${mode}/${generation}`} store={store} /></FreePanel>
    </div><footer className="workspace-footer"><button aria-expanded={manualOpen} onClick={() => setManualOpen(!manualOpen)}>ⓘ 사용 안내</button><span>{snapshot.document.name}</span><span>수정 {snapshot.committedRevision} · {snapshot.gesture ? '조절 중 · Esc 취소' : '직접 편집 가능'}</span></footer>{manualOpen && <aside className="manual-placeholder" aria-label="사용 안내"><strong>사용 안내</strong><p>상세 매뉴얼 작성 후, 선택한 버튼과 패널의 설명을 이곳에 연결합니다.</p><button onClick={() => setManualOpen(false)}>닫기</button></aside>}
  </main>
}
