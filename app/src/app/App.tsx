import { AppToTdRelay } from './app-to-td.ts'
import { AudioSelect } from './audio-select.tsx'
import { tapStoreFor, tapStoreOf } from '../loop/audio-selection.ts'
import { TrajectoryRecorder, tearTrajectory } from '../loop/trajectory.ts'
import { replyForPick, type ThroughFrame } from '../loop/result-selection.ts'
import { FourPanel } from './four-panel.tsx'
import { MeshPanel, MeshRestoreNotice } from './mesh-panel.tsx'
import { treeChoice, treeOps } from '../loop/tree-work.ts'
import { useMeshRunner } from './mesh-runner.ts'
import { meshChoice, meshOps, type MeshChoice } from '../loop/mesh.ts'
import { chooseFour, fourProgramOps, type FourChoice } from '../loop/four-program.ts'
import { causeProbe } from './cause-probe.ts'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { Columns2, Eye, FolderOpen, LayoutGrid, Library, LoaderCircle, Network, PanelRight, Play, Plus, Redo2, RotateCcw, Save, Search, SlidersHorizontal, Sparkles, Undo2 } from 'lucide-react'
import { CommandPalette, type PaletteCommand } from './command-palette.tsx'
import { NoticeHost } from './notices.tsx'
import { Hint } from './hint.tsx'
import { knobStyle, KNOB_STYLE_LABEL } from './knob-style.ts'
import { CATALOG } from '../loop/templates.ts'
import { buildNodeAdd, type CatalogKind } from './node-tools.tsx'
import { PANEL_TITLES } from './dock-workspace.tsx'
import { IDS } from './dock-model.ts'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore, createWorkspaceStore } from '../model/history.ts'
import { StructureView } from './structure.tsx'
import { Inspector } from './inspector.tsx'
import { transaction } from './editing.ts'
import { DEFAULT_HISTORY_LIMIT } from '../model/history.ts'
import { ScenePlayer } from '../loop/scene.ts'
import { SceneBar, sceneMorph } from './scene-bar.tsx'
import type { Project } from '../model/types.ts'
import { previewProject, previewQuality } from './preview-quality.ts'
import { WorkPanels, type AIContextRequest } from './panels.tsx'
import type { AIGroupId } from './ai-groups.ts'
import { ContextAIActions } from './context-ai-actions.tsx'
import { MicBadge } from './mic-badge.tsx'
import { captureMedia } from './ai-groups.ts'
import { ExternalPanel } from './external-panel.tsx'
import { modsOf, nextSelection, selectAll, type Mods } from './list-selection.ts'
import { APP_NOTICE_EVENT } from './app-notice.ts'
import { ExternalPictureLayer } from './external-picture.tsx'
import { PICTURE_NAMES, type PictureKey } from './picture-names.ts'
import { StructureArea } from './td-structure-view.tsx'
import { TdFilmstrip } from './td-filmstrip.tsx'
import { useAutoHide, useKeepChrome } from './auto-hide.ts'
import { activeDocument } from './links-doc.ts'
import { linksOf } from '../model/links.ts'
import { useRouteRunner } from './route-runner.ts'
import { layerStyles, mainPicture, type PictureMix } from '../loop/picture-mix.ts'
import { externalHistory, makeUnifiedUndo, plugExternal } from './external-edits.ts'
import { structureStores, structureTabRequest, tdVersionsStore, tdViewStore } from '../loop/td-structure.ts'
import { readViewPreferences, writeViewPreferences, shortcutView, type View } from './view-preferences.ts'
import { applyProposal, parseProject, serializeProject, type Experiment } from '../model/session.ts'
import { NodeTools } from './node-tools.tsx'
import { FreePanel } from './free-panel.tsx'
import './workspace.css'
import './design.css'
import './theme-v2.css'
import './theme-crisp.css'
import { DockWorkspace } from './dock-workspace.tsx'
import { PanelIcon } from './panel-icon.tsx'
import { ResultStage } from './result-stage.tsx'
import { ManualPanel } from './manual-panel.tsx'
import { ResultTools, FloatingTools, ToolTarget, OPEN_TOOL_EVENT } from './result-tools.tsx'
import type { PanelId } from './dock-model.ts'
import { TraceRecorder } from '../loop/trace.ts'
import { CAPTURE_LENGTHS, autoName, downsample, measureTraits, recordFrames, recordFromWindow, type CaptureLength } from '../loop/capture.ts'
import { addPrinciple, type LibraryItem } from '../loop/library.ts'
import type { ExternalItem } from '../loop/external-fragment.ts'
import { tearStepToLibrary } from './pick-tear.ts'
import { LIBRARY_DRAG_TYPE, LibraryDrawer, PlugPanel, StartCard } from './loop-ui.tsx'
import { PARTS, TOPOLOGY_LABEL, randomProject, recommend, topologyOf, type Part } from '../loop/start.ts'
import { simExampleProject } from '../loop/particles.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { useAIName } from './ai-name.ts'
import { buildAssembly, buildFragmentPaste, cutFragment, type AssemblyChoice, type CutChoice, type FragmentEdits } from '../loop/cut.ts'
import { createFragmentStateHistory } from './fragment-state-history.ts'
import { createFragmentStateFeedback, pendingStateNote } from './fragment-state-feedback.ts'
import { resultFormIds } from '../loop/form3d.ts'
import { resultSimIds as realSimIds } from '../loop/particles.ts'
import { createSeedProject as exampleProject } from '../model/seed.ts'
import { buildMotionPlug, listPlugs, plugTargets, type PlugSettings } from '../loop/fragment.ts'
import { buildRulePaste, buildScenePaste } from '../loop/paste.ts'
import type { PreviewVariant } from '../loop/preview.ts'
import { PreviewPicker } from './preview-ui.tsx'
import { HesitationDetector, MotionStreamer } from '../loop/stream.ts'
import { useBridges, useLiveInputSync } from './bridges.ts'
import { liveInputs } from '../loop/live-input.ts'
import { FmVoice } from './audio-engine.ts'
import { SoundToggle } from './sound-ui.tsx'
import { MotionStreamControl } from './stream-ui.tsx'
import { proposalFromPicks, versionFromCapture, type PickedItem, type Version } from '../loop/branch.ts'
import type { BringResult } from './object-ui.tsx'
import { VersionTree } from './version-tree.tsx'
import { WorkTimeline } from './work-timeline.tsx'
import { useProjectSafety } from './recovery-ui.tsx'
import { PREVIOUS_VERSIONS_KEY, VERSIONS_KEY, readVersions, writeVersions } from './recovery.ts'
import { fromSaved, keptVersions, toSaved } from './version-save.ts'
import { MergePanel } from './merge-ui.tsx'
import { readCaptureLength, useLibrary, writeCaptureLength } from './library-hooks.ts'
import { ContextMenu } from './context-menu.tsx'
import { SimLive } from '../loop/sim-live.ts'
import { StateShelf, stateFingerprints } from '../loop/adopt-state.ts'
import { candidateOps } from '../loop/invent.ts'
import { lawVariants } from '../loop/law-variants.ts'
import type { Op } from '../model/commands.ts'
import { MAX_CONTROLS, controlValue, rebind, type GestureControl } from '../loop/gesture-control.ts'
import { ControlBar } from './control-bar.tsx'
import { SkillTools } from './skill-tools.tsx'
import { describeSelection, emptySelection, extractRule, mergeSelection, objectMotion, parseSpokenSelection, rulesFor, selectionSize, type ObjectSelection } from '../loop/object.ts'
import { deriveMock, upstream } from './view.ts'
import { BlenderPickPanel, ObjectPanel, SpeakPick, TdPickPanel } from './object-ui.tsx'
import { blenderPickAt, blenderPickResult, blenderPickUnknown, type BlenderPickResult } from '../loop/blender-pick.ts'
import { replyFromTdPick, tdPickCommand, type TdSelection } from '../loop/td-pick.ts'
import { midiInputs } from '../loop/midi-input.ts'
import { installFakeMidi } from './midi-device.ts'
import { installFakeMic } from './mic-device.ts'
import { EXPR_COMPILED } from '../model/expr.ts'
import { micInputs } from '../loop/mic-input.ts'
import { aiEvidence } from './ai-evidence.ts'

installFakeMidi() // PD-12 GAP-025: ?fakeMidi=1에서만 시험용 가짜 MIDI 장치
installFakeMic() // MIC-INPUT-01: ?fakeMic=1에서만 시험용 가짜 마이크
// EXPR-CLOSURE-01: ?exprInterp=1이면 식을 예전 해석기로 돌린다(두 길을 실제 소리 스레드에서 견줄 때 · 묶인 앱 주소에는 질의를 붙일 수 없어 개발·시험에서만)
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('exprInterp') === '1') EXPR_COMPILED.on = false
export function App() { return <DockWorkspace><WorkspaceApp /></DockWorkspace> }
function WorkspaceApp() {

  const [initialView] = useState(() => {
    try { return readViewPreferences(window.localStorage) }
    catch { return { version: 1 as const, view: 'result' as const, splitRatio: 50 } }
  })
  // ?start=sim: 시험 A 예제(바람 → 실제 입자 → 소리, CW-306)로 바로 시작
  // ?start=work1: PD-00 첫 작품(바람 → 입자 → 3D 표면 → 발진기 → 소리, 하나의 작품)
  const [original, setOriginal] = useState(() => { const s = (() => { try { return new URLSearchParams(window.location.search).get('start') } catch { return null } })(); return createDocumentStore(s === 'sim' ? simExampleProject() : s === 'work1' ? firstArtworkProject() : createSeedProject()) })
  const [experiment, setExperiment] = useState<Experiment | null>(null)
  const [mode, setMode] = useState<'a' | 'b'>('a'), [generation, setGeneration] = useState(0)
  const store = mode === 'b' && experiment ? experiment.store : original
  // 잡은 것이 이번 실행에서 어느 버전에서 잡혔는지(버전 나무의 부모). 이전 실행에서 잡은 것은 모름.
  const captureOrigin = useRef(new Map<string, string | null>())
  const loadRequest = useRef(0), activeStore = useRef(store)
  useLayoutEffect(() => { activeStore.current = store }, [store]) // 렌더 중에 ref를 쓰지 않음(늦게 끝난 파일 열기가 다른 작품에 들어가지 않게 비교하는 값)
  const [aiRequest, setAIRequest] = useState<(AIContextRequest & { documentKey: string }) | null>(null)
  const aiSequence = useRef(0)
  const requestAI = (groupId: AIGroupId) => setAIRequest({ id: ++aiSequence.current, groupId, documentKey: `${mode}/${generation}` })
  const [workspace] = useState(() => createWorkspaceStore())
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const ws = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot)
  const [view, setView] = useState<View>(initialView.view), [error, setError] = useState('')
  const aiNameNow = useAIName()
  const splitRatio = 50
  const [editTab, setEditTab] = useState<PanelId>('ai')
  const [recorder] = useState(() => new TraceRecorder())
  /** 꽂은 움직임을 TouchDesigner로 실시간 내보내기. 독립 실행 프로그램(연결 다리 있음)에서만 켤 수 있다. */
  const [streamer] = useState(() => { const b = window.creativeConnections; return new MotionStreamer(b?.streamMotion ? { streamMotion: (x) => b.streamMotion!(x), ...(b.streamSignals ? { streamSignals: (x: Parameters<NonNullable<typeof b.streamSignals>>[0]) => b.streamSignals!(x) } : {}) } : undefined) })
  useEffect(() => () => streamer.stop(), [streamer])
  // FOUR-01: 앱 결과 그림 → TD from_app(켰을 때만). 켜면 TD 화면이 앞일 때도 그 위에서 앱 부분을 고를 수 있다
  const [relay] = useState(() => { const b = window.creativeConnections; return new AppToTdRelay(b?.appToTd ? (x) => b.appToTd!(x) : undefined) })
  const [appInTd, setAppInTd] = useState(false)
  // 실제 소리(C7): 처음엔 꺼짐, 사람이 켤 때만
  const [voice] = useState(() => { const v = new FmVoice(); v.exprInterp = !EXPR_COMPILED.on; return v })
  // PK-08(요청 PK-08-mount 승인): 앱이 켜질 때부터 목소리별 탭을 기록(소급 고르기 — CAP-01 "잡은 것 안에서 좁히기"). 탭은 소리를 바꾸지 않음
  useEffect(() => { tapStoreFor(voice) }, [voice])
  // PK-12 요청(requests/PK-12-ai-evidence.md): AI 요청이 최근 실제 소리(탭 PCM)를 근거로 — 사람이 증거 미리 보기에서 끌 수 있음
  useEffect(() => { aiEvidence.setAudioHost(voice); return () => aiEvidence.setAudioHost(null) }, [voice])
  useBridges() // Ableton·Max 연결 포트 열기(2026-11-07)
  useEffect(() => () => { void voice.stop() }, [voice])
  // FOUR-01: Max 규칙 자리의 입력 숫자 상자(있으면 입자 정렬을 5번/초 넣어 Max가 직접 계산 — Max 소리 · 앱 쪽은 옮긴 같은 식)
  const fourMaxIn = useRef<{ path: string; last: number } | null>(null)
  const [offerSignals] = useState(() => { const hes = new HesitationDetector(); return (t: number, x: { motion: number | null; wind: number; particles: number | null; fm: number | null; sound: number | null; swarm: number | null; surface: number | null }) => {
    streamer.offerSignals({ ...x, hesitate: hes.push(t, x.wind) })
    const m = fourMaxIn.current, b = window.creativeConnections, now = performance.now()
    if (m && x.swarm !== null && Number.isFinite(x.swarm) && b?.maxSet && now - m.last > 200) { m.last = now; void b.maxSet({ path: m.path, par: 'value', value: Math.round(Math.min(1, Math.max(0, x.swarm)) * 1000) / 1000 }).catch(() => undefined) }
  } })
  const plugCount = listPlugs(snapshot.document).length
  // 꽂힌 것이 모두 빠지면 보이지 않는 채로 계속 보내지 않게 멈춘다(패널이 사라지면 끌 곳도 없어진다).
  // STREAM-PICKER-REACH(real-app 1.10): 소리 변조 지수 등 꽂기와 상관없는 신호는 꽂힌 것이 없어도 고르고 보낼 수 있다 →
  // "3D 물체 움직임"만 보내는 중일 때만 멈춘다(끌 곳은 아래 "TouchDesigner로 보내기" 칸에 늘 있음).
  useEffect(() => { if (plugCount === 0 && streamer.on && (!streamer.multi || streamer.getChannels().every((c) => c === 'motion'))) streamer.stop() }, [plugCount, streamer])
  const library = useLibrary()
  const [captureLength, setCaptureLength] = useState<CaptureLength>(readCaptureLength)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [stageMenu, setStageMenu] = useState<{ x: number; y: number } | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false) // PD-11 명령 검색
  const [toast, setToast] = useState<{ text: string; undo?: () => void; id: number } | null>(null)
  const notify = (text: string, undo?: () => void) => setToast({ text, undo, id: Date.now() })
  // COPY-DELETE: 지운 복사본은 목록에서 사라져(마지막이면 버전 나무 칸도) 그 자리의 글이 함께 사라진다 → 결과는 앱 알림으로.
  useEffect(() => { const on = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (typeof t === 'string' && t) setToast({ text: t, id: Date.now() }) }; window.addEventListener(APP_NOTICE_EVENT, on); return () => window.removeEventListener(APP_NOTICE_EVENT, on) }, [])
  const chooseLength = (v: CaptureLength) => { setCaptureLength(v); writeCaptureLength(v) }
  /** 처음 켜면 아무것도 돌지 않는다. 시작을 고르거나 파일을 열면 시작된다(사용자 요청 2026-11-03). */
  // ?start=example: 예제로 바로 시작(시험·바로가기용). 기본은 아무것도 돌지 않는 빈 시작.
  const [startExample] = useState(() => { try { return ['example', 'sim', 'work1'].includes(new URLSearchParams(window.location.search).get('start') ?? '') } catch { return false } })
  const [started, setStarted] = useState(startExample)
  const [objSel, setObjSel] = useState<ObjectSelection>(emptySelection)
  // CW-805 끌기 조작기: 켜져 있으면 결과 화면 끌기 = 묶은 값 바꾸기(gesture → 실행 취소 한 칸)
  const [control, setControl] = useState<GestureControl | null>(null)
  const controlStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const [stateShelf] = useState(() => new StateShelf()) // STATE-SWITCH-01: 보기(원래/버전)마다 결과 화면 상태를 적어 둠
  const carryState = useRef<Set<string>>(new Set()), [carried, setCarried] = useState<string[]>([]) // "상태 가져가기"로 고른 노드(다음에 원래로 갈 때)
  const [simLive] = useState(() => { const sl = new SimLive(); sl.recorder = new TrajectoryRecorder(); return sl }) // P5: 결과 화면의 실제 입자 장부 — 고른 물체 패널이 같은 것에 상태 조작을 건다 · PK-09(요청 mount 승인): 바퀴가 이미 한 계산을 기록(다시 계산 안 함)
  const [fragmentStates] = useState(() => createFragmentStateHistory(simLive)) // R0-STATE-REDO-01: 조각 붙이기의 출발 상태 ↔ 그 붙이기의 실행 취소 기록 칸(다시 실행하면 같은 상태에서)
  // PD-08A A3: Live 값 입력 노드 — 결과 바퀴가 지금 받은 값을 읽음(작품이 바뀌어도 같은 장부)
  const inputDoc = useRef(snapshot.document)
  useEffect(() => { inputDoc.current = snapshot.document; simLive.externalInput = (id) => liveInputs.valueFor(inputDoc.current, id) ?? midiInputs.valueFor(inputDoc.current, id) ?? micInputs.valueFor(inputDoc.current, id) }, [snapshot.document, simLive])
  useLiveInputSync(snapshot.document)
  const pick = (next: ObjectSelection, additive: boolean) => setObjSel(s => mergeSelection(s, next, additive))
  // PK-05: TD 합성 그림 위 고르기의 그 장 — 빈 테두리·오래된 장이면 고르지 않고 이유를 알림(지어내지 않음)
  const [through, setThrough] = useState<ThroughFrame | null>(null)
  // PK-07 (요청 승인, 총괄 통합): TD 그림 위 누름마다 TD에 한 번 묻는다(읽기만) — 새 누름이 이김
  const [tdPick, setTdPick] = useState<TdSelection | null>(null)
  const pickSeq = useRef(0)
  const onThrough = (t: ThroughFrame) => {
    setThrough(t)
    const r = replyForPick(snapshot.document, emptySelection(), t)
    aiEvidence.setPick(r) // 오래된 장·빈 테두리 거절(unknown)도 그대로 — AI에게 전제 경고로
    const seq = ++pickSeq.current
    if (r.unknown && !/물체가 없어요/.test(r.unknown)) { notify(`고를 수 없어요 · ${r.unknown}`); setTdPick(null); return }
    const cmd = tdPickCommand(t, tdViewStore.get())
    const ask = window.creativeConnections?.tdPick
    if ('unknown' in cmd) { setTdPick(replyFromTdPick(r.query, { status: 'unknown', detail: cmd.unknown })); return }
    if (!ask) { setTdPick(replyFromTdPick(r.query, { status: 'unknown', detail: '이 실행본은 TD 고르기를 아직 몰라요' })); return }
    const sent = performance.now()
    void ask(cmd).then((res) => {
      if (seq !== pickSeq.current) return // 더 새 누름이 있음
      const td = replyFromTdPick(r.query, res, { structure: structureStores.td.get()?.structure ?? null, ageMs: cmd.ageMs, roundTripMs: performance.now() - sent })
      setTdPick(td); aiEvidence.setPick(td)
    }, (e: unknown) => { if (seq === pickSeq.current) setTdPick(replyFromTdPick(r.query, { status: 'unknown', detail: e instanceof Error ? e.message : String(e) })) })
  }
  // PK-06 (요청 승인, 총괄 통합): Blender 그림 위 누름 → 그 장의 그 자리 실제 Blender 물체(읽기만)
  const [blenderPick, setBlenderPick] = useState<BlenderPickResult | null>(null)
  const blenderSeq = useRef(0)
  const askBlender = (at: ReturnType<typeof blenderPickAt>) => {
    const seq = ++blenderSeq.current
    const ask = window.creativeConnections?.blenderPick
    if (!at.request) { setBlenderPick(blenderPickUnknown(at.query, at.unknown ?? '고를 수 없어요')); return }
    if (!ask) { setBlenderPick(blenderPickUnknown(at.query, '이 실행본은 Blender 고르기를 아직 몰라요')); return }
    void ask(at.request).then((ans) => { if (seq === blenderSeq.current) { const b = blenderPickResult(at.query, ans, snapshot.document); setBlenderPick(b); aiEvidence.setPick(b.reply) } },
      (e: unknown) => { if (seq === blenderSeq.current) setBlenderPick(blenderPickUnknown(at.query, `묻지 못했어요 · ${e instanceof Error ? e.message : '알 수 없는 오류'}`)) })
  }
  /** TD 답이 "그 점은 Blender 그림(from_blender)에서 옴"이면 그 u,v를 지금 Blender 그림 장에 묻는다 */
  const followBlender = (u: number, v: number) => {
    const bl = document.querySelector<HTMLCanvasElement>('canvas[data-testid="blender-picture"]')
    const fs = bl?.dataset.frameSize?.split('x').map(Number)
    if (!bl || !fs || fs.length !== 2) { setBlenderPick(blenderPickUnknown({ kind: 'pixel', frame: { source: 'blender', frameId: 0, width: 0, height: 0, view: { x: 0, y: 0, w: 0, h: 0 }, receivedAt: 0 }, x: 0, y: 0 }, 'Blender 그림이 지금 앱에 오지 않아 이어 고를 수 없어요')); return }
    const { frameView: _drop, ...data } = bl.dataset as Record<string, string | undefined>
    askBlender(blenderPickAt(data, fs[0]!, fs[1]!, Math.min(fs[0]! - 1e-6, u * fs[0]!), Math.min(fs[1]! - 1e-6, v * fs[1]!)))
  }
  const makeControl = (nodeId: string) => {
    const n = store.getCommittedState().document.composition.nodes[nodeId]
    if (!n) return
    const has = (k: string) => n.params.some((q) => q.id === k)
    const c: GestureControl = { id: `ctl-${crypto.randomUUID()}`, name: `${n.label} 끌기`, nodeKind: n.kind, nodeId, x: has('coupling') ? 'coupling' : n.params[0]?.id ?? null, y: has('noise') ? 'noise' : n.params[1]?.id ?? null, gain: 1 }
    const list = library.state.controls ?? []
    if (list.length >= MAX_CONTROLS) { setError(`끌기 조작기는 ${MAX_CONTROLS}개까지예요`); return }
    library.commit({ ...library.state, controls: [c, ...list] })
    setControl(c); setObjSel(emptySelection())
    notify(`끌기 조작기를 켰어요 — 결과 화면을 끌면 가로 ${c.x ?? '없음'} · 세로 ${c.y ?? '없음'}이 바뀌어요(끌기 한 번 = 실행 취소 한 칸)`)
  }
  const updateControl = (c: GestureControl) => { setControl(c); library.commit({ ...library.state, controls: (library.state.controls ?? []).map((x) => x.id === c.id ? c : x) }) }
  const controlDrag = control ? {
    begin: () => {
      const b = rebind(store.getCommittedState().document, control)
      if (!b.ok) { setError(b.why); return }
      if (b.control.nodeId !== control.nodeId) updateControl(b.control)
      const n = store.getCommittedState().document.composition.nodes[b.control.nodeId]!
      controlStart.current = { x: n.params.find((q) => q.id === b.control.x)?.base ?? 0, y: n.params.find((q) => q.id === b.control.y)?.base ?? 0 }
      const r = store.beginGesture(`control-${control.id}`, `끌기 조작기 · ${control.name}`); if (!r.ok) setError(r.error.message)
    },
    move: (dx: number, dy: number) => {
      if (!store.getSnapshot().gesture) return
      const doc = store.getCommittedState().document, ops: Op[] = []
      for (const [axis, d] of [['x', dx], ['y', dy]] as const) { const id = axis === 'x' ? control.x : control.y, v = controlValue(doc, control, axis, controlStart.current[axis], d); if (id && v !== null) ops.push({ type: 'param.set', args: { nodeId: control.nodeId, paramId: id, base: v } }) }
      if (ops.length) store.updateGesture(transaction(ops, `끌기 조작기 · ${control.name}`))
    },
    end: () => { if (store.getSnapshot().gesture) { const r = store.commitGesture(); if (!r.ok) setError(r.error.message) } },
  } : undefined
  // VISUAL-01: TouchDesigner 실제 화면이 보이는 동안은 MOCK 위에서 고른 것이 의미가 없으므로 비운다.
  // 외부 프로그램(TD·Blender)의 실제 화면이 오는지, 둘 다 오면 어느 것을 앞에 둘지.
  const [livePictures, setLivePictures] = useState<Record<PictureKey, boolean>>({ td: false, blender: false })
  // 둘 다 오면: 하나만 앞에 또는 겹치기(섞는 방식·투명도) — 이 컴퓨터에 기억(ASSUMPTION, 작품 안 합성 노드는 트랙 C)
  const links = linksOf(snapshot.document) // COMBINE-01: 합성·잇기·Blender → TD는 작품 안(저장·실행 취소)
  // BACKGROUND-BUILD-01(사용자 2026-11-08 19:16 "결과 창에는 … TD·Blender·겹치기 등등 있는 게 아니라 그냥 하나의 완성된 결과물만"):
  // 결과 화면은 늘 하나 — TD(외부 프로그램들을 합친 최종)가 오면 그것, 아니면 오는 하나. 작품의 옛 합성 설정(links.mix)은 파일에 그대로 둠.
  const mix: PictureMix = { ...links.mix, mode: 'front', front: 'td' }
  const [onPictureShowing] = useState(() => (key: PictureKey, showing: boolean) => { setLivePictures(l => ({ ...l, [key]: showing })); if (showing) setObjSel(emptySelection()) })
  const tdStructure = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const blenderStructure = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const pictureLayers = layerStyles(mix, livePictures)
  const mixing = pictureLayers.td.visible && pictureLayers.blender.visible
  const frontPicture: PictureKey | null = mainPicture(mix, livePictures)
  const tdShowing = frontPicture !== null
  // FOUR-01: 앱 그림이 TD 안에서 합쳐져 앞에 보이면, 그 TD 화면 위에서도 앱 부분(3D 표면·입자)을 고른다
  const throughTdPick = appInTd && frontPicture === 'td' && !mixing
  // PICTURE-BADGE-WRONG(real-app 2026-11-06): TD 결과 안에 Blender 화면이 합쳐져 있는데 제목 줄은 "TouchDesigner 실제 화면"만.
  // TD 구조에 from_blender가 있고 Blender 그림이 오며 "Blender 화면을 TD 안으로"가 켜져 있으면 그렇다고 말한다.
  const tdHasBlender = frontPicture === 'td' && !mixing && links.blenderToTd && livePictures.blender && !!tdStructure?.structure.ops.some((o) => o.name === 'from_blender')
  const speak = (text: string) => {
    const doc = store.getSnapshot().document, sel = parseSpokenSelection(text, deriveMock(doc).count, doc)
    if (!sel || !selectionSize(sel)) return false
    setObjSel(sel); notify(`골랐어요 · ${describeSelection(sel)} (규칙 기반 · 실제 AI 아님)`); return true
  }
  /**
   * 고른 물체를 뜯어 라이브러리에 넣는다(사용자 정정 2026-11-03, CAP-01 정정).
   * 실제로 움직인 모습(방금 10초) + 만드는 규칙(실제 구조) + 사람이 고른 같이 움직이는 것.
   */
  const tear = (includedIds: string[] = [], choice: CutChoice = { cutOut: [], carry: [] }) => {
    if (!selectionSize(objSel)) { notify('먼저 결과에서 마음에 드는 물체를 클릭하거나 끌어서 고르세요.'); return }
    const win = recorder.window(10)
    if (win.frames.length < 2) { notify('아직 기록이 없어요. 결과가 움직이는 동안 뜯어 주세요.'); return }
    const committed = store.getCommittedState(), doc = committed.document
    const base = recordFromWindow(win, serializeProject(doc), committed.revision)
    const motion = objectMotion(win.frames, objSel, doc)
    const record = { ...base, speed: motion.speed.length === base.t.length ? motion.speed : base.speed }
    const rules = rulesFor(doc, objSel), included = includedIds.filter(id => rules.connected.some(c => c.nodeId === id))
    // PD-04: 자른 것은 조각에서 빼고(소켓), 고른 상태는 지금 장부에서 담는다
    const frag = cutFragment(doc, rules.producers, rules.ruleNodes, included, choice, committed.revision, simLive)
    // PK-09: 경계 궤적(소켓 원래 입력·상태 슬롯·원래 출력·시계) — Closure 밖 독립 기록, Closure 소켓에는 참조(해시)만
    const traj = tearTrajectory(simLive, doc, frag, { seconds: 10, revision: committed.revision, store: tapStoreOf(voice) })
    const ruleJson = frag.ruleJson
    const frames = recordFrames(record), traits = measureTraits(frames), seconds = frames[frames.length - 1]!.t - frames[0]!.t
    const media = [describeSelection(objSel), ...included.map(id => doc.composition.nodes[id]?.label ?? id)]
    const at = new Date()
    const item: LibraryItem = { id: `obj-${at.getTime()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'capture', name: autoName(traits, seconds, media, at), nameEdited: false, folder: '', tags: [], createdAt: at.getTime(), seconds, media, traits, preview: downsample(record.speed, 48), record,
      object: { particles: objSel.particles.slice(0, 2000), shapes: objSel.shapes, path: motion.path, ruleNodeIds: frag.nodes.filter((id) => !included.includes(id)), includedIds: included, ruleJson,
        closure: traj?.closure ?? frag.closure, ...(traj ? { trajectory: traj.trajectory } : {}), ...(choice.cutOut.length ? { cutOut: [...choice.cutOut] } : {}), ...(frag.state.length ? { state: frag.state } : {}),
        ...(objSel.sim?.length ? { sim: { picks: objSel.sim, stateEvents: simLive.eventsBetween(win.frames[0]!.t, win.frames[win.frames.length - 1]!.t) } } : {}) } }
    const error = library.add(item)
    notify(error ?? `뜯었어요 · ${item.name}`)
  }
  /**
   * 소리에서 움직임 뜯기(매체 동등성): 그 소리 노드가 방금 10초 동안 밝아지고 어두워진 움직임(실시간 변조 지수)을
   * 움직임 재료로, 만드는 규칙(그 소리 노드를 거슬러 찾은 실제 구조)과 함께 라이브러리로. 바람은 같은 시각의 기록에서.
   */
  const tearSound = (nodeId: string) => {
    const h = voice.historyOf(nodeId, 10)
    if (h.t.length < 2) { notify('아직 이 소리의 기록이 없어요. 결과가 흐르는 동안 뜯어 주세요.'); return }
    const committed = store.getCommittedState(), doc = committed.document, frames = recorder.window(12).frames
    const windAt = (t: number) => { let best = frames[0]; for (const f of frames) if (Math.abs(f.t - t) < Math.abs((best?.t ?? Infinity) - t)) best = f; return best?.wind ?? 1 }
    const r4 = (v: number) => Math.round(v * 10000) / 10000
    const startRev = frames.find((f) => f.t >= h.t[0]!)?.revision
    const record = { t: h.t.map(r4), wind: h.t.map((t) => r4(windAt(t))), speed: h.index.map(r4), gaps: [], truncated: false, projectJson: serializeProject(doc), revision: committed.revision, ...(startRev !== undefined ? { firstRevision: startRev } : {}) }
    const recFrames = recordFrames(record), traits = measureTraits(recFrames), seconds = recFrames[recFrames.length - 1]!.t - recFrames[0]!.t
    const label = doc.composition.nodes[nodeId]?.label ?? nodeId, rule = upstream(doc, nodeId).nodeIds
    const at = new Date()
    const item: LibraryItem = { id: `snd-${at.getTime()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'capture', name: autoName(traits, seconds, [`소리 ${label}`], at), nameEdited: false, folder: '', tags: ['소리'], createdAt: at.getTime(), seconds, media: [`소리 ${label}`], traits, preview: downsample(record.speed, 48), record,
      object: { particles: [], shapes: [], path: [], ruleNodeIds: rule, includedIds: [], ruleJson: extractRule(doc, rule) } }
    const error = library.add(item)
    notify(error ?? `소리에서 뜯었어요 · ${item.name} · 다른 물체·입자에 꽂으면 이 소리가 밝아지고 어두워진 대로 움직여요`)
  }
  /** 보조: 방금 지나간 captureLength초를 통째로 잡는다(우클릭 메뉴에서만). */
  const capture = () => {
    const win = recorder.window(captureLength)
    if (win.frames.length < 2) { notify('아직 잡을 기록이 없어요. 결과가 흐르는 동안 잡아 주세요.'); return }
    const committed = store.getCommittedState()
    const record = recordFromWindow(win, serializeProject(committed.document), committed.revision)
    const frames = recordFrames(record), traits = measureTraits(frames)
    const seconds = frames[frames.length - 1]!.t - frames[0]!.t
    const media = captureMedia(committed.document) // MEDIA-ANY(R3): 노드 이름이 아니라 이 작품에 실제로 있는 것으로
    const at = new Date()
    const item: LibraryItem = { id: `cap-${at.getTime()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'capture', name: autoName(traits, seconds, media, at), nameEdited: false, folder: '', tags: [], createdAt: at.getTime(), seconds, media, traits, preview: downsample(record.speed, 48), record }
    const error = library.add(item)
    notify(error ?? `잡았어요 · ${item.name}${win.truncated ? ' (기록이 짧아 있는 만큼만)' : ''}`)
  }
  useEffect(() => {
    try { writeViewPreferences(window.localStorage, { version: 1, view, splitRatio }) }
    catch { /* A blocked preference store never blocks editing the current work. */ }
  }, [view, splitRatio])
  const selected = ws.selection.nodeIds[0] ?? null
  const selectedIds = ws.selection.nodeIds
  const select = (id: string) => workspace.setSelection([id])
  // UX-MULTISELECT: 작품 목록에서 Shift·Ctrl+클릭, Ctrl+A(공통 규칙 list-selection.ts). 고른 것 중 첫 번째가 Inspector에.
  const anchor = useRef<string | null>(null)
  const pickInList = (id: string, mods: Mods) => {
    const order = snapshot.document.composition.nodeOrder
    const next = nextSelection(order, { selection: [...selectedIds], anchor: anchor.current }, id, mods)
    anchor.current = next.anchor
    workspace.setSelection(mods.ctrl && next.selection.includes(id) ? [id, ...next.selection.filter((x) => x !== id)] : next.selection)
  }
  // 실행 취소/다시 실행: 작품 기록과 외부 프로그램 값 바꾸기(TD-WRITE)를 시간 순서로 함께
  const [unified] = useState(() => makeUnifiedUndo((m) => setError(m), (m) => setToast({ text: m, id: Date.now() })))
  useSyncExternalStore(externalHistory.subscribe, externalHistory.getVersion)
  // EXT-UNDO-01: 외부 프로그램의 답을 기다리는 동안 실행 취소·다시 실행을 잠근다(앞지르지 않음)
  const undoBusy = useSyncExternalStore(unified.subscribe, unified.busy)
  const canUndoAny = !undoBusy && (snapshot.canUndo || externalHistory.lastPastAt() !== undefined)
  const canRedoAny = !undoBusy && (snapshot.canRedo || externalHistory.lastUndoneAt() !== undefined)
  const undo = () => unified.undo(store)
  const redo = () => unified.redo(store)
  const save = (): boolean => {
    try {
      const data = serializeProject(store.getCommittedState().document), url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
      const link = document.createElement('a'); link.href = url; link.download = `creative-workstation-${mode}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
      return true
    } catch (e) { setError(e instanceof Error ? e.message : '저장할 수 없습니다.'); return false }
  }
  const load = (file: File | undefined) => {
    if (!file) return
    if (mode === 'b' && experiment) { void loadNow(file); return } // 실험 쪽 열기는 원래 작품을 바꾸지 않음
    safety.guard('파일 열기', () => { void loadNow(file) })
  }
  const loadNow = async (file: File) => {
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
      workspace.setSelection([]); setGeneration(g => g + 1); causeProbe.clear(); setError(''); setObjSel(emptySelection()); setStarted(true)
    } catch (e) { if (isCurrent()) setError(e instanceof Error ? e.message : '파일을 열 수 없습니다.') }
  }
  const [dropping, setDropping] = useState(false)
  const [startOpen, setStartOpen] = useState(!startExample)
  const [candidate, setCandidate] = useState<{ title: string; why: string } | null>(null)
  // ?seed=N: 처음 한 번의 "구조부터 랜덤"·추천이 이 seed로(같은 랜덤 구조를 다시 보기·시험용). 그 뒤는 무작위
  const urlSeed = useRef<number | null>((() => { try { const v = Number(new URLSearchParams(window.location.search).get('seed')); return Number.isInteger(v) && v > 0 ? v : null } catch { return null } })())
  const newSeed = () => { const s = urlSeed.current; if (s !== null) { urlSeed.current = null; return s } return Math.floor(Math.random() * 1e9) }
  /** 시작 카드에서 만든 작품으로 바꾼다. 결과는 바로 새 구조로 흐른다. */
  const replaceWork = (project: Parameters<typeof createDocumentStore>[0]) => {
    if (store.getSnapshot().gesture) { setError('조절을 끝낸 뒤 바꿔 주세요.'); return null }
    const next = createDocumentStore(project)
    setOriginal(next); setExperiment(null); setVersions([]); setMerging(null); captureOrigin.current.clear(); setVersionId(null); setSideBySide(false); setMode('a'); workspace.setSelection([]); setGeneration(g => g + 1); causeProbe.clear() // 새 작품: 잠깐 꺼 본 것은 남기지 않음
    setObjSel(emptySelection()); setStarted(true); setFourReport(null); setMeshMissing(null); setAppInTd(false); fourMaxIn.current = null // FOUR-01: 다른 작품이면 네 프로그램 판·앱 그림 보내기를 끔(beginFour가 다시 켬)
    return next
  }
  const startRandom = () => safety.guard('랜덤으로 새로 시작', () => {
    const made = randomProject(newSeed()), shape = topologyOf(made)
    if (replaceWork(made)) setCandidate({ title: '구조부터 랜덤 생성', why: `변환 단계·지연·쓰는 매체까지 무작위로 바꿨어요(구조 모양: ${TOPOLOGY_LABEL[shape]}${shape === 'chain' ? '' : ' — 실제 소리가 이 연결대로'}). 취향으로 거르지 않아요.${made.name.includes('안 도는 고리') ? ' Delay 없는 고리도 지우지 않고 그대로 두었어요 — 그 연결만 계산하지 않아요(구조 화면에 이유와 "Delay 넣어 풀기").' : ''}` })
  })
  const startRecommend = () => safety.guard('추천으로 새로 시작', () => {
    const rec = recommend(newSeed(), undefined, library.state.items.map(i => i.id))
    const next = replaceWork(rec.project); if (!next) return
    const item = rec.plugItemId ? library.state.items.find(i => i.id === rec.plugItemId) : undefined
    if (item) { const plan = buildMotionPlug(next.getSnapshot().document, item, { fragment: `frag-${crypto.randomUUID()}`, shape: `shape-${crypto.randomUUID()}`, edge: `edge-${crypto.randomUUID()}` }); next.dispatch(transaction(plan.ops, '추천: 움직임 꽂기')) }
    setCandidate({ title: rec.title, why: rec.why })
  })
  const reroll = (parts: string[]) => safety.guard('다시 굴리기', () => { if (replaceWork(randomProject(newSeed(), original.getSnapshot().document, new Set(parts as Part[])))) setCandidate(c => c ?? { title: '다시 굴림', why: '' }) })
  const beginExample = () => safety.guard('예제로 시작', () => { if (replaceWork(exampleProject())) setCandidate(null) })
  const beginFirstArtwork = () => safety.guard('작품 1로 시작', () => { if (replaceWork(firstArtworkProject())) setCandidate(null) })
  // 오늘 프로토타입(사용자 2026-11-08 "실질적으로 결과물을 만들 수 있는 상태"): 빈 작품 → AI가 처음부터 짓기
  const [autoPlan, setAutoPlan] = useState<{ id: number; text: string } | null>(null)
  // FOUR-01: 지금 이어진 네 프로그램의 실제 구조로 한 작품(빈 작품 + 한 거래 = 실행 취소 한 번)
  const [fourReport, setFourReport] = useState<FourChoice['report'] | null>(null)
  const beginFour = () => safety.guard('네 프로그램 작품으로 시작', () => {
    const b = window.creativeConnections, got = (k: 'td' | 'blender' | 'ableton' | 'max') => structureStores[k].get()?.structure ?? null
    const choice = chooseFour({ td: got('td'), blender: got('blender'), ableton: got('ableton'), max: got('max') })
    void (async () => {
      let range: { lo: number; hi: number } | null = null
      if (choice.live && b?.abletonWatch) {
        const list = [{ path: choice.live.path, par: choice.live.par }], rev = liveInputs.setOrder(list)
        const r = await b.abletonWatch({ targets: list, rev }).catch((e: unknown) => ({ status: 'failed', detail: e instanceof Error ? e.message : String(e), ranges: undefined }))
        const got0 = r.ranges?.[0]
        if (r.status === 'applied' && got0) range = { lo: got0.lo ?? 0, hi: got0.hi ?? 1 }
        else { choice.report.live = { used: false, text: `Live가 그 값을 안 보내요: ${r.detail ?? r.status}` }; choice.live = null }
      }
      const next = replaceWork(aiCanvasProject('네 프로그램 작품')); if (!next) return
      setCandidate(null); setStartOpen(false)
      const { ops } = fourProgramOps(next.getCommittedState().document, choice, range, `route-four-${Date.now().toString(36)}`)
      const res = next.dispatch({ id: `four-${Date.now()}`, label: '네 프로그램 작품 짓기', origin: 'user', ops })
      if (!res.ok) { setError(`네 프로그램 작품을 못 지었어요: ${res.error.message}`); return }
      setFourReport(choice.report); setAppInTd(true); fourMaxIn.current = choice.max?.inputPath ? { path: choice.max.inputPath, last: 0 } : null
      if (streamer.available) { streamer.setChannels([...new Set([...streamer.getChannels(), 'swarm', 'surface'] as const)]); if (!streamer.on) streamer.start() }
      const used = (Object.entries(choice.report) as [string, { used: boolean }][]).filter(([, r]) => r.used).length
      notify(`네 프로그램 작품을 지었어요 — ${used}/4개 프로그램 사용 · 실행 취소 한 번으로 되돌려요`)
    })()
  })
  // MESH-01(사용자 2026-11-08 16:36): 앱 입자 없이 네 프로그램끼리 서로 움직이는 그물 — 받은 실제 구조로, 한 거래(실행 취소 한 번)
  const [meshMissing, setMeshMissing] = useState<MeshChoice['missing'] | null>(null)
  const beginMesh = () => safety.guard('네 프로그램 그물로 시작', () => {
    const b = window.creativeConnections, got = (k: 'td' | 'blender' | 'ableton' | 'max') => structureStores[k].get()?.structure ?? null
    const first = meshChoice({ td: got('td'), blender: got('blender'), ableton: got('ableton'), max: got('max') })
    void (async () => {
      let range: { lo: number; hi: number } | undefined
      const knob = first.reads.live?.b
      if (knob && knob.program === 'ableton' && b?.abletonWatch) {
        const list = [{ path: knob.path, par: knob.par }], rev = liveInputs.setOrder(list)
        const r = await b.abletonWatch({ targets: list, rev }).catch(() => null)
        const g = r?.ranges?.[0]; if (r?.status === 'applied' && g) range = { lo: g.lo ?? 0, hi: g.hi ?? 1 }
      }
      const choice = meshChoice({ td: got('td'), blender: got('blender'), ableton: got('ableton'), max: got('max') }, range)
      const next = replaceWork(aiCanvasProject('네 프로그램 그물')); if (!next) return
      setCandidate(null); setStartOpen(false)
      const { ops, links } = meshOps(next.getCommittedState().document, choice, Date.now().toString(36))
      if (!links.length) { setError(`이을 수 있는 두 프로그램이 아직 없어요: ${Object.values(choice.missing).join(' · ')}`); return }
      const res = next.dispatch({ id: `mesh-${Date.now()}`, label: '네 프로그램 그물 짓기', origin: 'user', ops })
      if (!res.ok) { setError(`그물을 못 지었어요: ${res.error.message}`); return }
      setMeshTitle('네 프로그램 그물 · 서로 움직임'); setMeshMissing(choice.missing); relay.clear(); if (streamer.on) streamer.stop() // 앱은 신호를 만들지 않음(TD motion을 OSC가 덮지 않게)
      notify(`네 프로그램 그물을 지었어요 — 잇기 ${links.length}개 · 실행 취소 한 번으로 되돌려요`)
    })()
  })
  // TREE-01(사용자 2026-11-08 17:44·17:54): Blender 세계수 · TD 움직임·이펙트 · Max 소리 — 받은 실제 구조로 잇기만(앱은 그리지 않음)
  const [meshTitle, setMeshTitle] = useState('네 프로그램 그물 · 서로 움직임')
  const beginTree = () => safety.guard('세계수로 시작', () => {
    const got = (k: 'td' | 'blender' | 'max') => structureStores[k].get()?.structure ?? null
    const choice = treeChoice({ td: got('td'), blender: got('blender'), max: got('max') })
    const next = replaceWork(aiCanvasProject('세계수 — Blender · TouchDesigner · Max')); if (!next) return
    setCandidate(null); setStartOpen(false)
    const { ops, links } = treeOps(next.getCommittedState().document, choice, Date.now().toString(36))
    if (!links.length) { setError(`세계수를 이을 프로그램이 아직 없어요: ${Object.values(choice.missing).join(' · ')}`); return }
    const res = next.dispatch({ id: `tree-${Date.now()}`, label: '세계수 잇기 짓기', origin: 'user', ops })
    if (!res.ok) { setError(`세계수를 못 지었어요: ${res.error.message}`); return }
    setMeshTitle('세계수 · Blender · TouchDesigner · Max'); setMeshMissing(choice.missing); relay.clear(); if (streamer.on) streamer.stop()
    notify(`세계수 잇기를 지었어요 — ${links.map(([a, b]) => `${a}→${b}`).join(' · ')} · 실행 취소 한 번으로 되돌려요`)
  })
  const beginAINew = (request: string) => safety.guard('AI 새 작품으로 시작', () => {
    if (!replaceWork(aiCanvasProject())) return
    setCandidate(null); setStartOpen(false)
    setAutoPlan({ id: Date.now(), text: `빈 작품이에요(Result 노드만 있음). 노드 목록에서 골라 실제 소리와 그림(3D 형태·입자)이 나오는 작품을 처음부터 지어 주세요 — 노드를 더하고, 이어서 node-result의 audio·image에 닿게 하고, 필요하면 식으로 법칙을 쓰세요. 요청: ${request}` })
  })
  const beginSimExample = () => safety.guard('입자 → 소리 예제로 시작', () => { if (replaceWork(simExampleProject())) setCandidate(null) })
  const [versions, setVersions] = useState<Version[]>([])
  const [versionId, setVersionId] = useState<string | null>(null)
  // R0-STATE-REDO-01: 붙이기가 고른 출발 상태는 그 붙이기의 기록 칸과 함께 — 화면에 있는 작품의 다시 실행만 장부에 넣고, 버린 작품(다른 파일·새 작품)의 것은 버림
  useLayoutEffect(() => { fragmentStates.setActive(store) }, [fragmentStates, store])
  useLayoutEffect(() => { fragmentStates.keep([original, ...(experiment ? [experiment.store] : []), ...versions.map(v => v.experiment.store)]) }, [fragmentStates, original, experiment, versions])
  useEffect(() => () => fragmentStates.dispose(), [fragmentStates])
  // R0-STATE-FEEDBACK-01: 결과 바퀴가 담은 상태를 실제로 넣어 보다 못 넣으면 기존 알림으로(어느 노드가 처음부터 시작했는지) — 화면에 있는 작품의 것만, 작품이 바뀌면 남은 결과는 버림
  useLayoutEffect(() => { const f = createFragmentStateFeedback(simLive, { labelOf: (id) => store.getSnapshot().document.composition.nodes[id]?.label, notify: (text) => setToast({ text, id: Date.now() }) }); return () => f.dispose() }, [simLive, store])
  const [treeOpen, setTreeOpen] = useState(false)
  // PD-12 GAP-023 장면(SCENE-01): 버전 = 장면. 연주 값만 섞고 작품 기록은 그대로
  const [scenePlayer] = useState(() => new ScenePlayer())
  const [sceneOpen, setSceneOpen] = useState(false)
  const [merging, setMerging] = useState<Version | null>(null)
  const extCopies = useSyncExternalStore(tdVersionsStore.subscribe, tdVersionsStore.get)
  const [sideBySide, setSideBySide] = useState(false)
  const activeVersion = versions.find(v => v.id === versionId) ?? null
  const sceneMorphFn = useMemo(() => sceneMorph(scenePlayer, versions), [scenePlayer, versions])
  // PD-12 GAP-024 가벼운 미리보기: 결과 화면 문서에만 상한(작품·내보내기는 원래 품질)
  const preview = useSyncExternalStore(previewQuality.subscribe, previewQuality.get)
  const sceneActive = sceneOpen && mode === 'a' && !sideBySide
  const mainMorph = useMemo(() => {
    const light = preview.d3 === 'light' || preview.particles === 'light'
    if (!sceneActive && !light) return undefined
    return (p: Project, t: number) => previewProject(sceneActive ? sceneMorphFn(p, t) : p, preview)
  }, [sceneActive, sceneMorphFn, preview])
  // PROJECT-RECOVERY-01: 원래 작품 보호(자동 저장·바꾸기 전 확인·복구)
  const safety = useProjectSafety(original, (p) => { replaceWork(p) }, save, (doc, from) => {
    setStartOpen(false) // real-app 2026-11-07: 이어서 하기를 눌러도 "무엇으로 시작할까요?" 카드가 남아 그림 고르기 단추를 가렸다
    // 같은 작품에서 갈라진 버전(실험 갈래)도 되살린다(버전 안의 실행 취소 기록은 없음)
    let s: Storage | null = null; try { s = window.localStorage } catch { /* 저장소 막힘 */ }
    if (!s) return
    const r = readVersions(s, doc.id, from === 'recovery' ? VERSIONS_KEY : PREVIOUS_VERSIONS_KEY)
    if (r.versions.length) { const vs = r.versions.map(fromSaved), last = vs[vs.length - 1]!; setVersions(vs); setVersionId(last.id); setExperiment(last.experiment) } // 원래 작품을 보는 채로, 버전 막대·나무에서 고를 수 있게
    if (r.versions.length || r.dropped) notify(`버전 ${r.versions.length}개도 되살렸어요${r.dropped ? ` · 읽지 못한 버전 ${r.dropped}개는 뺐어요` : ''} (버전 안의 실행 취소 기록은 없어요)`)
  })
  // Q-03 확장: 버전도 이 컴퓨터에 자동 저장(복구 질문에 답하기 전에는 남은 기록을 덮지 않음)
  useEffect(() => {
    if (safety.recoveryPending) return
    let timer = 0
    const write = () => { window.clearTimeout(timer); timer = window.setTimeout(() => {
      let s: Storage | null = null; try { s = window.localStorage } catch { /* 저장소 막힘 */ }
      if (!s) return
      const w = writeVersions(s, original.getSnapshot().document.id, keptVersions(versions).map(toSaved), Date.now()) // KEEP-STARRED-01: 후보는 별표 한 것만
      if (w) setError(w)
    }, 800) }
    write()
    const offs = versions.map(v => v.experiment.store.subscribe(write))
    return () => { window.clearTimeout(timer); offs.forEach(off => off()) }
  }, [versions, original, safety.recoveryPending])
  // ASSUMPTION: 브라우저 내려받기는 실제로 디스크에 썼는지 알려 주지 않는다 → 내려받기를 시작하면 "저장함"으로 본다(원래 작품일 때만)
  const saveFile = () => { if (save() && store === original) safety.markSaved() }
  // 새로 라이브러리에 들어온 잡은 것은 지금 보던 버전에서 잡힌 것(처음 열 때 이미 있던 것은 모름)
  const [seenItems] = useState(() => new Set(library.state.items.map(i => i.id)))
  const originNow = mode === 'b' && activeVersion ? activeVersion.id : null
  useEffect(() => {
    for (const i of library.state.items) if (!seenItems.has(i.id)) { seenItems.add(i.id); captureOrigin.current.set(i.id, originNow) }
  }, [library.state.items, seenItems, originNow])
  /**
   * STATE-SWITCH-01(사용자 2026-11-09 14:3x "떠날 때 상태", 요청 PK-11-state): 결과 화면 상태 장부는 하나라, 보기를 바꿀 때 떠나는 보기의 상태를 적어 두고
   * 돌아오는 보기의 상태를 되살린다 — 원래로 돌아오면 원래는 떠나던 순간 상태에서 이어감. "상태 가져가기"로 고른 노드만 버전 상태를 원래로(되돌리기 = 알림 단추).
   * 버전에 처음 들어가면 적어 둔 것이 없어 지금 상태 그대로(같은 순간에서 다른 법칙 — 들어갈 때 동작은 그대로).
   */
  const switchState = (toId: string, toDoc: Project) => {
    const fromId = mode === 'b' && activeVersion ? activeVersion.id : 'original'
    if (fromId === toId) return
    const fromDoc = store.getSnapshot().document
    stateShelf.leave(fromId, simLive, fromDoc)
    const left = stateFingerprints(simLive, fromDoc)
    const carry = toId === 'original' ? carryState.current : new Set<string>()
    carryState.current = new Set(); setCarried([])
    const r = stateShelf.arrive(toId, simLive, toDoc, carry)
    // 확인용(읽기만): 떠날 때·돌아온 직후 상태 지문 — 화면 시험이 "돌아온 상태 = 떠날 때 상태"를 반올림 없이 본다(장부는 다음 바퀴부터 다시 흐름)
    const trail = { from: fromId, to: toId, carried: [...carry], left, arrived: stateFingerprints(simLive, toDoc) }
    document.documentElement.dataset.stateSwitch = JSON.stringify(trail)
    const off = r.filter(x => x.result === 'partial' || (x.from === 'fresh' && x.why !== '식 상태는 다시 넣지 않음(첫 바퀴에 생김)'))
    const took = r.filter(x => x.from === 'carried')
    if (took.length) {
      const names = took.map(x => toDoc.composition.nodes[x.nodeId]?.label ?? x.nodeId).join(', ')
      notify(`원래로 돌아왔어요 · 버전의 상태를 가져옴: ${names}${off.length ? ` · 일부는 그대로 되살리지 못함: ${off.map(x => x.why).join(' · ')}` : ''}`.slice(0, 240), () => {
        if (activeStore.current !== original) { setError('원래 작품을 볼 때만 상태 가져오기를 되돌릴 수 있어요.'); return }
        const u = stateShelf.undoCarry('original', simLive)
        if (u) document.documentElement.dataset.stateSwitch = JSON.stringify({ ...trail, undone: stateFingerprints(simLive, original.getSnapshot().document) })
        // 알림 단추는 누른 뒤 그 알림을 닫으므로(onAction → onDone) 결과 알림은 다음 차례에 띄움
        const said = u ? `가져오기 전 상태로 되돌렸어요 · ${u.length}개${u.some(x => x.result !== 'restored') ? ` · 일부만: ${u.filter(x => x.result !== 'restored').map(x => x.why).join(' · ')}` : ''}`.slice(0, 240) : '되돌릴 상태 가져오기가 없어요(그 뒤 보기를 바꿨어요)'
        window.setTimeout(() => notify(said), 0)
      })
    } else if (off.length) notify((off.every(x => x.from === 'copied') ? `버전은 원래의 지금 상태에서 시작해요 · 일부만 맞춤: ${off.map(x => x.why).join(' · ')}` : `돌아온 보기의 상태 일부를 그대로 되살리지 못했어요: ${off.map(x => x.why).join(' · ')}`).slice(0, 200))
  }
  const chooseVersion = (v: Version | null) => {
    if (store.getSnapshot().gesture) { setError('조절을 끝낸 뒤 버전을 바꿔 주세요.'); return }
    switchState(v ? v.id : 'original', v ? v.experiment.store.getSnapshot().document : original.getSnapshot().document)
    if (!v) { setMode('a'); setSideBySide(false); return }
    setVersionId(v.id); setExperiment(v.experiment); setMode('b'); setObjSel(emptySelection())
  }
  /** 잡은 순간의 구조에서 새 버전을 시작한다. 이전 버전은 지우지 않고 목록에 남긴다(BRANCH-01). */
  const restartFrom = (item: LibraryItem) => {
    const made = versionFromCapture(item, `ver-${crypto.randomUUID()}`)
    if ('error' in made) { setError(made.error); return }
    const origin = captureOrigin.current.get(item.id)
    const v: Version = { ...made, parentId: origin === undefined ? 'unknown' : versions.some(x => x.id === origin) || origin === null ? origin : 'unknown' }
    switchState(v.id, v.experiment.store.getSnapshot().document)
    setVersions(list => [...list, v]); setVersionId(v.id); setExperiment(v.experiment); setMode('b'); setSideBySide(true); setLibraryOpen(false)
    notify(`새 버전을 잡은 순간부터 돌려요 · ${v.fidelity?.short ?? '근사 재생'}${v.fidelity?.level === 'approximate' ? '(잡은 모습과 다를 수 있어요)' : ''} · 외부 프로그램·실제 소리 상태는 복원 안 함 · 원래 작품은 그대로예요`)
  }
  /** 결과에서 고른 물체만: 지금 버전에서 바꾼 그 물체의 값만 원래 작품으로(원래 작품 실행 취소 1번). 원래에서도 그새 바뀐 값이면 확인. */
  const bring = (picks: PickedItem[], confirm: boolean): BringResult => {
    if (!activeVersion) return { status: 'error', message: '버전을 보고 있을 때만 가져올 수 있어요.' }
    if (original.getSnapshot().gesture) return { status: 'error', message: '원래 작품에서 조절을 끝낸 뒤 가져와 주세요.' }
    const names = picks.map(c => c.kind === 'param' ? c.label.split(' · ').at(-1) : c.label).join(', ')
    const made = proposalFromPicks(activeVersion, picks, `이것만 가져오기: ${names.length > 80 ? `${names.slice(0, 80)}…` : names}`, original.getCommittedState()) // PK-11 mount: 지금 원래 위에서 3-way
    if (!made.ok) return { status: 'error', message: made.error.message }
    const nowNodes = original.getCommittedState().document.composition.nodes
    const moved = picks.flatMap(c => { if (c.kind !== 'param') return []; const p = nowNodes[c.change.nodeId]?.params.find(x => x.id === c.change.paramId); return p && !Object.is(p.base, c.change.before) ? [c] : [] })
    const r = applyProposal(original, made.proposal, confirm ? { confirmRevision: original.getCommittedState().revision } : {})
    if (r.status === 'applied') return { status: 'applied', message: `원래 작품으로 가져왔어요 · ${picks.length}개 · "원래"로 가서 실행 취소하면 되돌려요` }
    if (r.status === 'needs-confirmation') return { status: 'confirm', message: moved.length ? `원래 작품에서도 그새 바뀐 값이 있어요: ${moved.map(c => c.label).join(', ')}. 덮어쓸까요?` : '원래 작품이 그새 바뀌었어요. 그래도 가져올까요?' }
    return { status: 'error', message: r.status === 'failed' ? r.error.message : r.message }
  }
  /** 라이브러리 항목의 움직이는 방식을 3D 물체에 꽂는다 (없으면 만든다). 한 번 = Undo 1단계. */
  const plug = (item: LibraryItem, settings?: Partial<PlugSettings>, how = '', targetId?: string) => {
    try {
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 꽂아 주세요.')
      const plan = buildMotionPlug(store.getSnapshot().document, item, { fragment: `frag-${crypto.randomUUID()}`, shape: `shape-${crypto.randomUUID()}`, edge: `edge-${crypto.randomUUID()}` }, targetId, settings)
      const target = targetId ? plugTargets(store.getSnapshot().document).find(t => t.id === targetId) : undefined
      const r = store.dispatch(transaction(plan.ops, target ? `움직임 꽂기 → ${target.label}` : '움직임 꽂기'))
      if (!r.ok) throw Error(r.error.message)
      notify(`꽂았어요${how} · ${target?.kind === 'particles' ? `입자 빠르기가` : target?.kind === 'sound' ? '소리 FM 세기가("소리 켜기"로 실제로 들어 볼 수 있어요)' : '3D 물체가'} "${item.name}"처럼 움직여요 (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '꽂을 수 없습니다.') }
  }
  /** 뜯은 규칙 붙이기: 그 물체를 만들던 실제 그래프 부분을 지금 작품에 새 노드·연결로(한 번 = 실행 취소 1번). 결과에 잇는 건 사람이. */
  const pasteRule = (item: LibraryItem) => {
    try {
      if (!item.object) throw Error('이 항목에는 뜯은 규칙이 없어요(시간 통째로 잡은 것).')
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 붙여 주세요.')
      const plan = buildRulePaste(store.getSnapshot().document, item.object.ruleJson, crypto.randomUUID().slice(0, 8))
      const r = store.dispatch(transaction(plan.ops, `규칙 붙이기: ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`붙일 수 없어요: ${r.error.message}`)
      workspace.setSelection(plan.ids.slice(0, 1))
      notify(`규칙을 붙였어요 · 노드 ${plan.ids.length}개 · 결과에 이으려면 구조에서 연결하세요 (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '붙일 수 없어요.') }
  }
  /** PD-04/05: 작업대에서 고친 조각을 지금 작품에 붙이기(실행 취소 한 번) + 담은 상태는 붙인 노드가 돌기 시작하면 넣음 */
  const pasteFragment = (item: LibraryItem, edits: FragmentEdits) => {
    try {
      if (!item.object) throw Error('이 항목에는 뜯은 조각이 없어요.')
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 붙여 주세요.')
      const plan = buildFragmentPaste(store.getSnapshot().document, item.object.ruleJson, edits, crypto.randomUUID().slice(0, 8), item.object.state ?? [])
      const r = store.dispatch(transaction(plan.ops, `조각 붙이기(고친 대로): ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`붙일 수 없어요: ${r.error.message}`)
      fragmentStates.insert(store, r.entry, plan.stateFor)
      workspace.setSelection(plan.ids.slice(0, 1))
      notify(`고친 조각을 붙였어요 · 노드 ${plan.ids.length}개${plan.stateFor.size ? ` · ${pendingStateNote(plan.stateFor.size)}` : ''} · 결과·다른 매체에 이으려면 구조에서 연결하세요 (Ctrl+Z로 되돌리기)`)
      setView('split')
    } catch (e) { setError(e instanceof Error ? e.message : '붙일 수 없어요.') }
  }
  /** PD-05: 고친 조각을 붙이고 지금 작품의 다른 대상·매체에 바로 잇기(실행 취소 한 번) */
  const assembleFragment = (item: LibraryItem, edits: FragmentEdits, choice: AssemblyChoice) => {
    try {
      if (!item.object) throw Error('이 항목에는 뜯은 조각이 없어요.')
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 이어 주세요.')
      const a = buildAssembly(store.getSnapshot().document, item.object.ruleJson, edits, item.object.closure ?? { sockets: [] }, choice, crypto.randomUUID().slice(0, 8), item.object.state ?? [])
      const r = store.dispatch(transaction(a.ops, `조각 다시 잇기: ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`이을 수 없어요: ${r.error.message}`)
      fragmentStates.insert(store, r.entry, a.stateFor)
      workspace.setSelection(a.ids.slice(0, 1))
      notify(`조각을 붙이고 이었어요 · 노드 ${a.ids.length}개 · 연결 ${Object.keys(choice.sockets ?? {}).length + Object.keys(choice.outlets ?? {}).length}개${a.stateFor.size ? ` · ${pendingStateNote(a.stateFor.size)}` : ''} (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '이을 수 없어요.') }
  }
  /** 장면 그대로 붙이기: 잡은 순간 작품 전체(결과 출력 노드 빼고)를 자리·연결 그대로 새 노드로(실행 취소 1번). 결과에 잇는 건 사람이. */
  const pasteScene = (item: LibraryItem) => {
    try {
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 붙여 주세요.')
      const plan = buildScenePaste(store.getSnapshot().document, item.record.projectJson, crypto.randomUUID().slice(0, 8))
      const r = store.dispatch(transaction(plan.ops, `장면 붙이기: ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`붙일 수 없어요: ${r.error.message}`)
      workspace.setSelection(plan.ids.slice(0, 1))
      notify(`잡은 순간의 장면을 붙였어요 · 노드 ${plan.ids.length}개(결과 출력은 지금 작품 것 하나) · 결과에 이으려면 구조에서 연결하세요 (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '붙일 수 없어요.') }
  }
  /**
   * Q-18: 외부 조각을 꽂으면 그 안의 식이 TD에서 실행된다(Python 식). 라이브러리는 이 컴퓨터 저장소에서 읽은 것이라
   * 식이 들어 있으면 먼저 그 식을 보여 주고 사람이 확인한 뒤에만 보낸다(데스크톱도 위험한 모양은 따로 거절).
   */
  const [plugAsk, setPlugAsk] = useState<{ item: ExternalItem; target?: string; bind?: Record<string, string>; exprs: string[] } | null>(null)
  const askPlugExternal = (item: ExternalItem, target?: string, bind?: Record<string, string>) => {
    const exprs = item.source === 'td' ? item.ops.flatMap((o) => o.pars.filter((p) => p.mode === 'expression' && p.expr).map((p) => `${o.name}.${p.name} = ${p.expr}`)) : []
    if (!exprs.length) { void plugExternal(item, target, bind).then((m) => notify(m)); return }
    setPlugAsk({ item, target, bind, exprs })
  }
  /** 여러 방식 미리보기: 고르기 전에는 작품을 바꾸지 않는다. */
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null)
  const plugVariant = (item: LibraryItem, v: PreviewVariant) => { setPreviewItem(null); plug(item, v, ` (${v.label})`) }
  const captureRef = useRef(tear)
  useEffect(() => { captureRef.current = tear })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      // PD-11 명령 검색: Ctrl/⌘+K(Spotlight·Linear 관례) · F3(Blender 관례)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && !e.isComposing) { e.preventDefault(); setPaletteOpen(o => !o); return }
      if (e.key === 'F3' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); setPaletteOpen(true); return }
      const nextView = shortcutView(e, view, e.target)
      if (nextView) { e.preventDefault(); setView(nextView); return }
      if (e.key === 'Escape' && store.getSnapshot().gesture) { store.cancelGesture(); return }
      // LIBRARY-ESC(real-app 2026-11-07): Esc로 라이브러리가 닫히지 않았다(L·× 버튼만). 맨 위에 열린 서랍을 먼저 닫는다 — 글 입력 중이면 입력 쪽이 먼저.
      const typing = e.target instanceof HTMLElement && (e.target.matches('input,textarea,select') || e.target.isContentEditable)
      if (e.key === 'Escape' && merging && !typing) { setMerging(null); return } // 합치기 창: 닫기 = 아무것도 바꾸지 않음
      if (e.key === 'Escape' && libraryOpen && !typing) { setLibraryOpen(false); return }
      if (e.key === 'Escape' && treeOpen && !typing) { setTreeOpen(false); return } // 나무(버전 나무)도 같은 규칙
      if (e.key === 'Escape' && view !== 'structure') { setObjSel(s => selectionSize(s) ? emptySelection() : s); setTdPick(null); setBlenderPick(null); aiEvidence.setPick(null) }
      if (e.target instanceof HTMLElement && (e.target.matches('input,textarea,select') || e.target.isContentEditable)) return
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !e.isComposing && view !== 'structure') {
        if (e.key === 'c' || e.key === 'C') { e.preventDefault(); if (started) captureRef.current(); return }
        if (e.key === 'l' || e.key === 'L') { e.preventDefault(); setLibraryOpen(o => !o); return }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) unified.redo(store); else unified.undo(store) }
      if (e.key === 'Delete' && selectedIds.length) {
        // 여러 개를 골랐으면 한 거래로 지운다(실행 취소 한 번)
        const ids = selectedIds.filter((id) => Object.hasOwn(store.getSnapshot().document.composition.nodes, id))
        const r = store.dispatch(transaction(ids.map((nodeId) => ({ type: 'node.remove' as const, args: { nodeId } })), ids.length > 1 ? `노드 ${ids.length}개 삭제` : '노드 삭제'))
        if (!r.ok) setError(r.error.message); else workspace.setSelection([])
      }
    }
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler)
  }, [store, workspace, selected, selectedIds, view, started, unified, libraryOpen, treeOpen, merging])
  const shownView: View = started ? view : 'result'
  const [keepChrome, setKeepChrome] = useKeepChrome()
  useRouteRunner() // COMBINE-01 ②: TD 값 → Blender 중계
  useMeshRunner() // MESH-01: 네 프로그램 그물(받기 → 법칙 → 보내기)
  // COMBINE-01: 기억한 'Blender 화면을 TD 안으로' 설정을 데스크톱에 알림(패널이 닫혀 있어도, 앱을 켤 때·바꿀 때마다)
  useEffect(() => { activeDocument.set(store) }, [store])
  useEffect(() => { void window.creativeConnections?.blenderToTd?.({ on: links.blenderToTd }).catch(() => undefined) }, [links.blenderToTd])
  /** PD-01: 결과 그림이 앱 안 실제 계산(3D 형태·입자 시뮬레이션)인가 — 머리 표시·외부 화면 상태 글이 MOCK이라고 거짓말하지 않게 */
  const ownPicture = resultFormIds(snapshot.document).length ? '앱 안 실제 3D·입자 계산 그림' : realSimIds(snapshot.document).length ? '앱 안 실제 입자 계산 그림' : '임시 MOCK'
  const chromeShown = useAutoHide(shownView === 'result' && !keepChrome, libraryOpen || !!stageMenu || selectionSize(objSel) > 0 || !!previewItem || startOpen || !started || sideBySide || !!error)
  // PD-11 명령 검색: 앱에 실제로 있는 명령만(각 명령은 같은 동작을 하는 기존 단추·단축키와 같은 함수를 부름)
  const clearToast = useCallback((id: number) => setToast(t => (t && t.id === id ? null : t)), []) // R0-NOTICE-SWALLOW-01: 제 알림만 닫음(옛 알림의 시계가 새 알림을 지우지 않게)
  const knobNow = useSyncExternalStore(knobStyle.subscribe, knobStyle.get)
  const fileInput = useRef<HTMLInputElement>(null)
  const notStarted = started ? undefined : '먼저 작품을 시작하세요'
  const gestureWhy = snapshot.gesture ? '조절을 끝낸 뒤에' : undefined
  const addNode = (kind: CatalogKind) => {
    try {
      if (store.getSnapshot().gesture) throw Error('조절을 마친 뒤 구조를 변경하세요.')
      const id = crypto.randomUUID(), r = store.dispatch(transaction([buildNodeAdd(store.getSnapshot().document, kind, id)], '노드 추가'))
      if (!r.ok) throw Error(r.error.message)
      workspace.setSelection([id]); if (view === 'result') setView('structure')
    } catch (e) { setError(e instanceof Error ? e.message : '구조를 변경할 수 없습니다.') }
  }
  const openTool = (id: PanelId) => {
    if (shownView === 'split' && id !== 'structure') { setEditTab(id); return }
    if (shownView === 'result') { if (id === 'structure') setView('structure'); else window.dispatchEvent(new CustomEvent(OPEN_TOOL_EVENT, { detail: id })); return }
    const el = document.querySelector<HTMLElement>(`[data-panel-id="${id}"] .free-panel-move`); el?.scrollIntoView({ block: 'nearest' }); el?.focus()
  }
  const icon = (I: typeof Search) => <I size={15} strokeWidth={1.5} aria-hidden="true" />
  const commands: PaletteCommand[] = [
    ...([['result', '결과', 'Alt+1', Eye], ['structure', '구조', 'Alt+2', Network], ['split', '나란히', 'Alt+3', Columns2]] as const).map(([v, l, k, I]) => ({ id: `view-${v}`, group: '보기', label: `${l} 보기`, hint: k, icon: icon(I), keywords: ['보기', 'view'], disabledWhy: notStarted, run: () => setView(v) })),
    { id: 'undo', group: '편집', label: '실행 취소', hint: 'Ctrl+Z', icon: icon(Undo2), keywords: ['undo', '되돌리기'], disabledWhy: notStarted ?? gestureWhy ?? (undoBusy ? '외부 프로그램의 답을 기다리는 중' : canUndoAny ? undefined : '되돌릴 것이 없어요'), run: undo },
    { id: 'redo', group: '편집', label: '다시 실행', hint: 'Ctrl+Shift+Z', icon: icon(Redo2), keywords: ['redo'], disabledWhy: notStarted ?? gestureWhy ?? (undoBusy ? '외부 프로그램의 답을 기다리는 중' : canRedoAny ? undefined : '다시 할 것이 없어요'), run: redo },
    { id: 'save', group: '파일', label: '저장 · 작품 파일 내려받기', icon: icon(Save), keywords: ['save'], disabledWhy: notStarted ?? gestureWhy, run: saveFile },
    { id: 'open', group: '파일', label: '작품 파일 열기', icon: icon(FolderOpen), keywords: ['open', 'json'], run: () => fileInput.current?.click() },
    ...(safety.hasPrevious ? [{ id: 'previous', group: '파일', label: '직전 작업 다시 열기', icon: icon(RotateCcw), run: safety.restorePrevious }] : []),
    ...CATALOG.map(([kind, label]) => ({ id: `add-${kind}`, group: '노드 추가', label, icon: icon(Plus), keywords: ['노드', '추가', 'add', kind], disabledWhy: notStarted ?? gestureWhy, run: () => addNode(kind) })),
    { id: 'start-example', group: '작품 시작', label: '예제로 시작', icon: icon(Play), run: beginExample },
    { id: 'start-work1', group: '작품 시작', label: '작품 1로 시작', icon: icon(Play), run: beginFirstArtwork },
    { id: 'start-sim', group: '작품 시작', label: '입자 → 소리 예제로 시작', icon: icon(Play), run: beginSimExample },
    { id: 'start-random', group: '작품 시작', label: '구조부터 랜덤 생성', icon: icon(Sparkles), run: startRandom },
    { id: 'start-recommend', group: '작품 시작', label: '추천 받기(규칙 기반 · 실제 AI 아님)', icon: icon(Sparkles), run: startRecommend },
    ...(started ? [{ id: 'start-card', group: '작품 시작', label: '시작 카드 열기', icon: icon(LayoutGrid), run: () => { setView('result'); setStartOpen(true) } }] : []),
    { id: 'library', group: '도구', label: libraryOpen ? '라이브러리 닫기' : '라이브러리 열기', hint: 'L', icon: icon(Library), disabledWhy: notStarted, run: () => { if (shownView === 'structure') setView('result'); setLibraryOpen(o => !o) } },
    ...IDS.map((id) => ({ id: `tool-${id}`, group: '도구', label: `${PANEL_TITLES[id]} 열기`, icon: icon(PanelRight), keywords: ['도구', '패널', id], disabledWhy: notStarted, run: () => openTool(id) })),
    { id: 'reset-panels', group: '도구', label: '패널 배치 초기화', icon: icon(RotateCcw), disabledWhy: notStarted, run: () => window.dispatchEvent(new Event('cw-reset-panels')) },
    { id: 'keep-tools', group: '도구', label: keepChrome ? '결과 화면 도구 계속 보이기 끄기' : '결과 화면 도구 계속 보이기', icon: icon(Eye), run: () => setKeepChrome(!keepChrome) },
    { id: 'preview-3d', group: '설정', label: `3D ${preview.d3 === 'light' ? '원래 품질로 보기' : '가볍게 보기'}(결과 화면만 · 작품·내보내기는 원래)`, icon: icon(SlidersHorizontal), keywords: ['미리보기', '품질', 'preview', '가볍게', '3D'], run: () => previewQuality.set({ ...preview, d3: preview.d3 === 'light' ? 'full' : 'light' }) },
    { id: 'preview-particles', group: '설정', label: `입자 ${preview.particles === 'light' ? '원래 품질로 보기' : '가볍게 보기'}(결과 화면만 · 작품·내보내기는 원래)`, icon: icon(SlidersHorizontal), keywords: ['미리보기', '품질', 'preview', '가볍게', '입자'], run: () => previewQuality.set({ ...preview, particles: preview.particles === 'light' ? 'full' : 'light' }) },
    ...(['ring', 'bar'] as const).map((k) => ({ id: `knob-${k}`, group: '설정', label: `숫자 조절 모양 · ${KNOB_STYLE_LABEL[k]}${knobNow === k ? ' (지금)' : ''}`, icon: icon(SlidersHorizontal), keywords: ['노브', 'knob', '슬라이더', '막대'], run: () => knobStyle.set(k) })),
  ]
  const viewHint = 'Alt+1/2/3 보기 · 보기 영역에서 Tab 전환 · Undo는 작품만 복원'
  return <MotionConfig reducedMotion="user"><main className="workstation" data-view={shownView} data-started={started ? 'true' : 'false'} data-chrome={chromeShown ? 'on' : 'off'}><MicBadge /><header className="workspace-toolbar">
    <div className="toolbar-left"><div className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><div className="brand-text"><h1>Creative Workstation</h1><span className="muted">다매체 창작 · 첫 작업 공간</span></div></div>
    <div className="toolbar-status">{shownView === 'result' && started && <button className="keep-tools" aria-pressed={keepChrome} onClick={() => setKeepChrome(!keepChrome)} title="결과 화면에서 가만히 있으면 도구가 사라져요. 켜면 계속 보여요.">도구 계속 보이기</button>}
    <span role="status" className="mock-badge" data-external={tdShowing ? 'true' : undefined}>{mixing ? `${PICTURE_NAMES[mix.top === 'td' ? 'blender' : 'td']} + ${PICTURE_NAMES[mix.top]} 겹친 실제 화면` : frontPicture ? `${PICTURE_NAMES[frontPicture]} 실제 화면${tdHasBlender ? '(Blender 화면이 TD 안에서 합쳐짐)' : ''}` : ownPicture === '임시 MOCK' ? 'MOCK 미리보기' : ownPicture} · {window.creativeConnections ? '로컬 AI·외부 연결 사용 가능' : '브라우저 조작 시험'}</span></div></div>
    {started && <div className="workspace-viewbar"><nav aria-label="보기 방식" className="segmented" title={viewHint}>{([['result', '결과', 'Alt+1'], ['structure', '구조', 'Alt+2'], ['split', '나란히', 'Alt+3']] as const).map(([value, label, key]) => <button key={value} aria-pressed={view === value} onClick={() => setView(value)} title={`${label} 보기 · ${key}`}>{view === value && <motion.span className="segmented-thumb" layoutId="view-thumb" transition={{ type: 'spring', stiffness: 600, damping: 42, mass: 0.6 }} aria-hidden="true" />}<span className="segmented-label">{label}</span></button>)}</nav><button className="icon-button" aria-label="패널 배치 초기화" title="패널 배치 초기화" onClick={() => window.dispatchEvent(new Event('cw-reset-panels'))}><PanelIcon kind="reset" /></button></div>}
    <div className="toolbar-right"><div className="toolbar-actions">{started && <><div className="button-group"><button className="icon-button" aria-label="실행 취소" aria-keyshortcuts="Control+Z" disabled={!canUndoAny || !!snapshot.gesture} onClick={undo} title={undoBusy ? '외부 프로그램의 답을 기다리는 중' : `${unified.undoLabel(store)}${store.getHistory().past.length >= DEFAULT_HISTORY_LIMIT ? ` · 실행 취소는 최근 ${DEFAULT_HISTORY_LIMIT}번까지 남아요(더 오래된 것부터 빠짐 — 작품 저장은 그대로)` : ''}`} aria-busy={undoBusy || undefined}>{undoBusy ? <LoaderCircle className="spin" aria-hidden="true" size={15} strokeWidth={1.6} /> : <Undo2 aria-hidden="true" size={15} strokeWidth={1.6} />}</button><button className="icon-button" aria-label="다시 실행" aria-keyshortcuts="Control+Shift+Z" title="다시 실행 · Ctrl+Shift+Z" disabled={!canRedoAny || !!snapshot.gesture} onClick={redo}><Redo2 aria-hidden="true" size={15} strokeWidth={1.6} /></button></div>
      <button className="save-button" onClick={saveFile} disabled={!!snapshot.gesture} title={safety.dirty ? '저장하지 않은 변경이 있어요' : '작품 파일로 내려받기'} data-dirty={safety.dirty || undefined}>{safety.dirty ? '저장 •' : '저장'}</button></>}
      {safety.hasPrevious && <button onClick={safety.restorePrevious} title="다른 작품으로 바꾸기 직전의 작업(이 컴퓨터에 남겨 둔 것)을 다시 열어요">직전 작업</button>}
      <label className="file-control" title="작품 파일(.json) 열기"><FolderOpen aria-hidden="true" size={14} strokeWidth={1.6} /><span>열기</span><input ref={fileInput} type="file" accept=".json,application/json" aria-label="작품 파일 열기" onChange={e => { void load(e.target.files?.[0]); e.target.value = '' }} /></label>
    </div>
    <Hint text={`명령 검색 · Ctrl+K · F3 — ${viewHint}`}><button className="command-button" aria-label="명령 검색" aria-keyshortcuts="Control+K F3" onClick={() => setPaletteOpen(true)}><Search aria-hidden="true" size={14} strokeWidth={1.6} /><span className="command-button-text">검색</span><kbd>Ctrl K</kbd></button></Hint></div>
  </header>
    {safety.dialog}{safety.prompt}
    {plugAsk && <div className="safety-dialog" role="alertdialog" aria-label="TD에서 실행될 식 확인">
      <p><strong>{plugAsk.item.name} 꽂기 전에</strong> · 이 조각에는 TouchDesigner에서 <strong>실행되는 식 {plugAsk.exprs.length}개</strong>가 있어요. 이 컴퓨터 라이브러리에서 읽은 것이니 내용을 확인해 주세요. (실행·파일·프로세스에 닿는 모양은 데스크톱이 따로 거절해요.)</p>
      <ul className="expr-list">{plugAsk.exprs.slice(0, 20).map((e) => <li key={e}><code>{e}</code></li>)}{plugAsk.exprs.length > 20 && <li>…외 {plugAsk.exprs.length - 20}개</li>}</ul>
      <div className="safety-actions">
        <button className="primary" onClick={() => { const a = plugAsk; setPlugAsk(null); void plugExternal(a.item, a.target, a.bind).then((m) => notify(m)) }}>확인했어요 · 꽂기</button>
        <button onClick={() => setPlugAsk(null)}>꽂지 않기</button>
      </div>
    </div>}
    {safety.warning && <div role="status" className="workspace-error safety-warning">{safety.warning}</div>}
    <MeshRestoreNotice />
    {error && <div role="alert" className="workspace-error">{error}<button aria-label="오류 닫기" onClick={() => setError('')}>닫기</button></div>}
    <div className={`mode-content mode-${shownView}`} ><div className="result-stage-container" hidden={shownView === 'structure'}>{started && previewQuality.light() && <p className="preview-note" role="note" title="가볍게 보는 동안 결과 값(입자 정렬도·표면 출렁임)도 조금 달라질 수 있어요 · 그 사이 잡은 것은 가벼운 값이에요">{previewQuality.label()}</p>}<ResultStage morph={mainMorph} key={sideBySide && activeVersion ? `a-${activeVersion.id}` : mode === 'b' && activeVersion ? `b-${activeVersion.id}` : 'live'} startTime={(sideBySide || mode === 'b') && activeVersion ? activeVersion.startT : 0} label={sideBySide ? '원래 작품' : '결과 전용 화면'} project={sideBySide ? original.getSnapshot().document : snapshot.document} active={shownView !== 'structure'} blank={!started} external={tdShowing && !sideBySide} pickThrough={throughTdPick && !sideBySide} relay={appInTd && !sideBySide ? relay : null} selection={sideBySide ? undefined : objSel} onPick={sideBySide || (tdShowing && !throughTdPick) ? undefined : pick} onThrough={tdShowing && !sideBySide && frontPicture === 'td' && !mixing ? onThrough : undefined} onBlenderPick={frontPicture === 'blender' && !mixing && !sideBySide ? askBlender : undefined} revision={snapshot.committedRevision} recorder={recorder} onSignals={sideBySide ? undefined : offerSignals} voice={sideBySide ? undefined : voice} simLive={sideBySide ? undefined : simLive} {...(controlDrag && !sideBySide ? { controlDrag } : {})} onContextMenu={e => { e.preventDefault(); if (started) setStageMenu({ x: e.clientX, y: e.clientY }) }}
        onDragOver={e => { if (e.dataTransfer.types.includes(LIBRARY_DRAG_TYPE)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDropping(true) } }}
        onDragLeave={e => { if (e.currentTarget === e.target) setDropping(false) }}
        onDrop={(e, target) => { const id = e.dataTransfer.getData(LIBRARY_DRAG_TYPE); setDropping(false); if (!id) return; e.preventDefault(); const item = library.state.items.find(i => i.id === id); if (item) plug(item, undefined, '', target ?? undefined) }}>
        {!sideBySide && <ExternalPictureLayer which="td" layer={pictureLayers.td} onShowing={onPictureShowing} own={ownPicture} />}
        {!sideBySide && <ExternalPictureLayer which="blender" layer={pictureLayers.blender} onShowing={onPictureShowing} own={ownPicture} />}
        {!sideBySide && frontPicture === 'td' && <TdFilmstrip />}
        {control && !sideBySide && <ControlBar control={control} project={snapshot.document} onChange={updateControl} onOff={() => setControl(null)} />}
        {dropping && <div className="drop-zone" aria-hidden="true"><strong>여기에 놓으면 3D 물체에 꽂혀요</strong><span>움직이는 방식이 옮겨갑니다 · 물체가 없으면 새로 만들어요</span></div>}
        {!started && <StartCard blank candidate={null} parts={PARTS} onRandom={startRandom} onRecommend={startRecommend} onReroll={reroll} onExample={beginExample} onSimExample={beginSimExample} onFirstArtwork={beginFirstArtwork} onAINew={window.creativeConnections?.askLocalAIPlan ? beginAINew : undefined} aiName={aiNameNow} onFour={window.creativeConnections ? beginMesh : undefined} onTree={window.creativeConnections ? beginTree : undefined} onClose={() => undefined} />}
        {started && (plugCount > 0
          ? <PlugPanel store={store} onError={setError}><MotionStreamControl streamer={streamer} /></PlugPanel>
          : streamer.multi && <aside className="plug-panel stream-only" aria-label="TouchDesigner로 보내기" onContextMenu={(e) => e.stopPropagation()}><header><strong>TouchDesigner로 보내기</strong><span className="muted">꽂힌 것 없이도</span></header><MotionStreamControl streamer={streamer} /></aside>)}
        {started && selectionSize(objSel) > 0 && !sideBySide && !libraryOpen && <ObjectPanel key={`${mode}/${generation}`} project={snapshot.document} selection={objSel} through={tdShowing && throughTdPick ? through : null} tdPick={tdShowing && throughTdPick ? tdPick : null} simLive={simLive} onMakeControl={makeControl} recorder={recorder} onTear={tear} onClear={() => setObjSel(emptySelection())} onShowNode={id => { workspace.setSelection([id]); setView('split') }} version={mode === 'b' && activeVersion ? activeVersion : undefined} onBring={bring} {...(mode === 'b' && activeVersion ? { original: original.getSnapshot().document, onCarryState: (ids: string[]) => { carryState.current = new Set(ids); setCarried(ids) }, carried } : {})} />}
        {started && !sideBySide && !libraryOpen && !selectionSize(objSel) && tdPick && frontPicture === 'td' && <TdPickPanel result={tdPick} onClear={() => { setTdPick(null); aiEvidence.setPick(null) }} onShowStructure={() => { structureTabRequest.open('td'); setView('structure') }} onFollowBlender={followBlender} onShowPath={(path) => { structureTabRequest.open('td', path); setView('structure') }} structurePaths={new Set(tdStructure?.structure.ops.map((o) => o.path) ?? [])} onTearPath={(path) => tearStepToLibrary(tdStructure?.structure, 'td', path, library.addExternal)} />}
        {started && !sideBySide && !libraryOpen && blenderPick && <BlenderPickPanel result={blenderPick} onClear={() => { setBlenderPick(null); aiEvidence.setPick(null) }} onShowPath={(path) => { structureTabRequest.open('blender', path); setView('structure') }} structurePaths={new Set(blenderStructure?.structure.ops.map((o) => o.path) ?? [])} onTearPath={(path) => tearStepToLibrary(blenderStructure?.structure, 'blender', path, library.addExternal)} />}
        {started && startOpen && view === 'result' && !libraryOpen && !selectionSize(objSel) && <StartCard candidate={candidate} workName={snapshot.document.name} parts={PARTS} onRandom={startRandom} onRecommend={startRecommend} onReroll={reroll} onExample={beginExample} onSimExample={beginSimExample} onFirstArtwork={beginFirstArtwork} onAINew={window.creativeConnections?.askLocalAIPlan ? beginAINew : undefined} aiName={aiNameNow} onFour={window.creativeConnections ? beginMesh : undefined} onTree={window.creativeConnections ? beginTree : undefined} onClose={() => setStartOpen(false)} />}
        {started && (experiment || extCopies.length > 0) && <nav className="version-bar" aria-label="버전 비교" data-side={sideBySide || undefined}><button aria-pressed={mode === 'a' && !sideBySide} onClick={() => chooseVersion(null)}>원래</button><button aria-pressed={mode === 'b' && !sideBySide} onClick={() => { setSideBySide(false); chooseVersion(activeVersion ?? versions[versions.length - 1] ?? null) }} disabled={!versions.length}>다시</button><button aria-pressed={sideBySide} onClick={() => { if (!activeVersion && versions.length) chooseVersion(versions[versions.length - 1]!); setSideBySide(s => !s) }} disabled={!versions.length}>나란히</button><button aria-pressed={treeOpen} aria-expanded={treeOpen} onClick={() => { setTreeOpen(o => !o); setLibraryOpen(false) }} disabled={!versions.length && !extCopies.length}>나무</button><button aria-pressed={sceneOpen} aria-expanded={sceneOpen} title="버전을 장면처럼 넘기기 — 즉시·서서히·다음 박·노브로 섞기" onClick={() => { setSceneOpen(o => { if (o) scenePlayer.stop(); return !o }); chooseVersion(null) }} disabled={!versions.length}>장면</button>{activeVersion && <span className="muted" title={activeVersion.name}>{activeVersion.name}</span>}</nav>}
        {started && sceneOpen && versions.length > 0 && mode === 'a' && !sideBySide && <SceneBar player={scenePlayer} original={original.getSnapshot().document} versions={versions}
          onTiming={(timing) => { const r = original.dispatch(transaction([{ type: 'timing.set', args: { timing } }], timing.on ? `박자: ${timing.bpm} BPM · ${timing.beatsPerBar}박` : '박자 끄기')); if (!r.ok) setError(r.error.message) }}
          onKeep={(ops, label) => { const r = original.dispatch(transaction(ops, label)); if (!r.ok) setError(r.error.message) }} onNote={setError} />}
        {started && treeOpen && (versions.length > 0 || extCopies.length > 0) && <VersionTree side={sideBySide} original={original.getCommittedState().document} versions={versions} currentId={mode === 'b' ? versionId : null} onChoose={v => { setSideBySide(false); chooseVersion(v) }} onClose={() => setTreeOpen(false)} onMerge={v => { setMerging(v); setTreeOpen(false) }} onStar={v => setVersions(list => list.map(x => x.id === v.id ? { ...x, starred: !x.starred } : x))} />}
        {started && merging && versions.includes(merging) && <MergePanel key={merging.id} version={merging} original={original} onClose={() => setMerging(null)} onDone={m => { setMerging(null); notify(m) }} onAIVersion={(doc, name, note) => { const c = original.getCommittedState(), base = Object.freeze({ document: structuredClone(c.document), revision: c.revision }), v: Version = { id: `ver-${crypto.randomUUID()}`, name, experiment: Object.freeze({ base, store: createDocumentStore(doc) }), startT: 0, sourceId: null, parentId: null, createdAt: Date.now() }; setVersions(list => [...list, v]); notify(`AI 보정안을 새 버전으로 · ${note.slice(0, 160)}`) }} />}
        {started && <div className="stage-actions"><SpeakPick onSpeak={speak} /><button aria-pressed={libraryOpen} onClick={() => setLibraryOpen(o => !o)} title="라이브러리 (L)">라이브러리</button><SoundToggle voice={voice} project={snapshot.document} onTear={tearSound} />{!sideBySide && <AudioSelect voice={voice} project={snapshot.document} revision={snapshot.committedRevision} onShowNode={id => { workspace.setSelection([id]); setView('split') }} onTorn={(item) => { const error = library.add(item); notify(error ?? `소리 구간에서 뜯었어요 · ${item.name}`) }} />}{!selectionSize(objSel) && !sideBySide && <span className="pick-hint">{frontPicture ? (frontPicture === 'td' ? 'TD 화면을 눌러 그 점을 만든 실제 TD 단계 보기(읽기만) · 단계 띠에서 크게 보기 · 뜯기·값 바꾸기·여기서부터 다시는 실제 구조에서' : frontPicture === 'blender' ? 'Blender 화면을 눌러 실제 물체·그 모양을 만든 것 보기(읽기만) · 값 바꾸기·뜯기는 실제 구조에서' : `${PICTURE_NAMES[frontPicture]} 화면은 그림 위를 눌러 고를 수 없어요(어느 물체인지 정확히 알 수 없어서) · 고르기·뜯기·바꾸기는 실제 구조에서`) : '마음에 드는 물체를 클릭하거나 끌어서 고르기 · Shift로 더하기'}</span>}{frontPicture && !sideBySide && (frontPicture === 'td' ? tdStructure : blenderStructure) && <button onClick={() => { structureTabRequest.open(frontPicture); setView('structure') }}>이 화면을 만드는 실제 구조 보기</button>}</div>}
        {libraryOpen && <LibraryDrawer library={library} onInvent={(c, item) => { const ops = candidateOps(store.getCommittedState().document, c); if (!ops) return; const r = store.dispatch(transaction(ops, `다른 원리 후보 넣기 · ${item.name}`)); if (r.ok) { notify(`넣었어요 · ${c.label} — 재구성 후보예요(원래 원리 아님). 구조에서 이어 보세요`); setView('split') } else setError(r.error.message) }} onClose={() => setLibraryOpen(false)} onNotice={notify} onPlug={(item, targetId) => plug(item, undefined, '', targetId)} onPasteRule={pasteRule} onPasteScene={pasteScene} onPasteFragment={pasteFragment} onAssembleFragment={assembleFragment} project={snapshot.document} recorder={simLive.recorder instanceof TrajectoryRecorder ? simLive.recorder : null} targets={plugTargets(snapshot.document)} onPreview={(item) => { setPreviewItem(item); setLibraryOpen(false) }} onRestart={restartFrom} onPlugExternal={window.creativeConnections?.tdPlug || window.creativeConnections?.blenderPlug ? askPlugExternal : undefined} />}
        {started && meshMissing && view === 'result' && !libraryOpen && !sideBySide && !startOpen && <MeshPanel title={meshTitle} project={snapshot.document} missing={meshMissing} onRebuild={meshTitle.startsWith('세계수') ? beginTree : beginMesh} onClose={() => setMeshMissing(null)}
          onOpen={(pr) => { setView('structure'); if (pr !== 'app') structureTabRequest.open(pr === 'live' ? 'ableton' : pr) }} />}
        {started && fourReport && !!snapshot.document.composition.nodes['node-four-swarm'] && view === 'result' && !libraryOpen && !selectionSize(objSel) && !sideBySide && !startOpen && <FourPanel report={fourReport} relay={relay} appInTd={appInTd} onAppInTd={setAppInTd} onRebuild={beginFour} onClose={() => setFourReport(null)}
          onOpen={(pr) => { setView('structure'); if (pr !== 'app') structureTabRequest.open(pr === 'live' ? 'ableton' : pr) }} />}
        {previewItem && !sideBySide && <PreviewPicker key={previewItem.id} item={previewItem} onPick={(v) => plugVariant(previewItem, v)} onClose={() => setPreviewItem(null)} />}
      </ResultStage>{sideBySide && activeVersion && <ResultStage publishClock={false} morph={preview.d3 === 'light' || preview.particles === 'light' ? (p: Project) => previewProject(p, preview) : undefined} key={`b-${activeVersion.id}`} label="다시 돌린 버전" project={activeVersion.experiment.store.getSnapshot().document} active={view !== 'structure'} startTime={activeVersion.startT}><span className="side-label">다시 · 잡은 순간부터</span></ResultStage>}{started && view === 'result' && <ResultTools />}{started && shownView !== 'structure' && !sideBySide && <WorkTimeline />}</div><div className="editor-workspace" hidden={shownView === 'result'}><div className="editor-toolbar"><div className="branch-tabs" aria-label="원본과 실험"><button disabled={!!snapshot.gesture} aria-pressed={mode === 'a'} onClick={() => { switchState('original', original.getSnapshot().document); setMode('a') }}>A 원본</button><button disabled={!experiment || !!snapshot.gesture} aria-pressed={mode === 'b'} onClick={() => { if (activeVersion) switchState(activeVersion.id, activeVersion.experiment.store.getSnapshot().document); setMode('b') }}>B 실험</button><span className="muted">파일을 열면 해당 문서의 Undo가 초기화됩니다.</span></div>
    <NodeTools store={store} selectedId={selected} onSelect={id => { workspace.setSelection(id ? [id] : []); if (id && view === 'result') setView('structure') }} onError={setError} /><SkillTools store={store} library={library} selectedId={selected} onError={setError} onNotice={notify} onPendingState={(m, entry) => fragmentStates.insert(store, entry, m)} /></div>
    <div className="workspace-body"><FreePanel id="outline" title="작품 목록"><aside className="node-outline" aria-label="작품 구성" title="클릭 · Shift+클릭 범위 · Ctrl+클릭 더하기/빼기 · Ctrl+A 전부" onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); const all = selectAll(snapshot.document.composition.nodeOrder); anchor.current = all.anchor; workspace.setSelection(all.selection) } }}><h2>작품 구성</h2>{snapshot.document.composition.nodeOrder.map(id => <button key={id} aria-pressed={selectedIds.includes(id)} onClick={e => pickInList(id, modsOf(e))}>{snapshot.document.composition.nodes[id]?.label}</button>)}{selectedIds.length > 1 && <small className="muted">{selectedIds.length}개 고름 · Delete로 함께 지우기</small>}</aside></FreePanel>
      <div className="workspace-canvas structure-only" tabIndex={0} role="region" aria-label="작품 보기 영역" data-view-canvas="true"><div className="structure-container"><FreePanel id="structure" title="구조 편집"><StructureArea project={snapshot.document} store={store} onPrinciple={(rec) => library.commit(addPrinciple(library.state, rec))} onTear={(item) => { const e = library.addExternal(item); if (!e) notify(`뜯었어요 · ${item.name} (라이브러리)`); return e }} ours={<StructureView project={snapshot.document} store={store} selectedId={selected} selectedIds={selectedIds} onSelect={select} onError={setError} viewKey={shownView} />} /></FreePanel></div></div>
      <FreePanel id="inspector" title="속성"><Inspector project={snapshot.document} store={store} selectedId={selected} onError={setError} /></FreePanel></div>
    <ContextAIActions project={snapshot.document} selectedId={selected} onRequest={requestAI} />
    {view === 'split' && <nav className="editor-tool-tabs" aria-label="편집 도구 선택">{[['outline','작품 목록'],['inspector','속성'],['ai','AI 요청'],['experiment','실험 비교'],['review','변경 검토'],['external','외부 연결']].map(([id,label]) => <button key={id} aria-pressed={editTab===id} onClick={()=>setEditTab(id as PanelId)}>{label}</button>)}</nav>}
    <div className="workspace-bottom" data-edit-tab={editTab}>{view === 'split' && <div className="compact-tool-target"><ToolTarget key={editTab} id={editTab}/></div>}<WorkPanels key={`${mode}/${generation}`} aiRequest={aiRequest?.documentKey === `${mode}/${generation}` ? aiRequest : null} autoPlan={autoPlan} onAutoPlanTaken={() => setAutoPlan(null)} onCloseAI={() => setAIRequest(null)} store={store} original={original} experiment={experiment} selectedId={selected} onExperiment={value => { const v: Version = { id: `ver-${crypto.randomUUID()}`, name: '실험', experiment: value, startT: 0, sourceId: null, parentId: null, createdAt: Date.now() }; switchState(v.id, value.store.getSnapshot().document); setVersions(list => [...list, v]); setVersionId(v.id); setExperiment(value); setMode('b') }} onLawVariants={() => {
      const doc = original.getCommittedState(), vs = lawVariants(doc.document, Date.now() % 997)
      const made: Version[] = vs.filter((x) => x.ok).map((x) => { const base = Object.freeze({ document: structuredClone(doc.document), revision: doc.revision }); return { id: `ver-${crypto.randomUUID()}`, name: `${x.kind === 'law' ? '법칙' : '값만'} · ${x.name}`, experiment: Object.freeze({ base, store: createDocumentStore(x.document!) }), startT: 0, sourceId: null, parentId: null, createdAt: Date.now(), candidate: true } })
      if (made.length) { switchState(made[0]!.id, made[0]!.experiment.store.getSnapshot().document); setVersions(list => [...list, ...made]); setVersionId(made[0]!.id); setExperiment(made[0]!.experiment); setMode('b') }
      const failed = vs.filter((x) => !x.ok)
      notify(`후보 ${made.length}개를 버전으로 만들었어요(원래 작품 그대로)${failed.length ? ` · 안 된 후보 ${failed.length}개: ${failed.map((x) => `${x.name} — ${x.problem}`).join(' / ')}` : ''}`)
    }} onError={setError} />
    <FreePanel id="external" title="외부 연결"><ExternalPanel key={`external/${mode}/${generation}`} store={store} /></FreePanel>
    </div></div></div>{started && <><FloatingTools /><ManualPanel /></>}
    {stageMenu && <ContextMenu x={stageMenu.x} y={stageMenu.y} label="결과 화면 메뉴" onClose={() => setStageMenu(null)} entries={[
      ...(selectionSize(objSel) ? [{ id: 'tear', label: `고른 것 뜯기 · ${describeSelection(objSel)}`, hint: 'C', onSelect: () => tear() }, { id: 'clear', label: '고르기 지우기', hint: 'Esc', onSelect: () => setObjSel(emptySelection()) }, { separator: true as const, id: 's-obj' }] : []),
      { heading: '보조: 시간으로 통째 잡기', id: 'h' },
      { id: 'capture', label: `방금 ${captureLength}초 통째로 잡기`, onSelect: capture },
      ...CAPTURE_LENGTHS.map(v => ({ id: `len-${v}`, label: `${v}초`, checked: v === captureLength, onSelect: () => chooseLength(v) })),
      { separator: true, id: 's' },
      { id: 'library', label: libraryOpen ? '라이브러리 닫기' : '라이브러리 열기', hint: 'L', onSelect: () => setLibraryOpen(o => !o) },
      ...(versions.length ? [{ separator: true as const, id: 's2' }, { heading: '버전', id: 'hv' }, { id: 'v-orig', label: '원래 작품', checked: mode === 'a', onSelect: () => chooseVersion(null) },
        ...versions.map(v => ({ id: v.id, label: v.name, checked: mode === 'b' && v.id === versionId, onSelect: () => chooseVersion(v) })),
        { id: 'side', label: sideBySide ? '나란히 비교 끄기' : '나란히 비교', onSelect: () => setSideBySide(s => !s) }] : []),
    ]} />}
    <NoticeHost notice={toast} onDone={clearToast} />
    <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
  </main></MotionConfig>
}