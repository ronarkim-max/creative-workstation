/**
 * VIEW3D-01(사용자 2026-11-21 15:26 "그 공간을 내가 자유자재로 이동하면서 … 진짜 그 공간에서 내가 직접 수정하고 왔다 갔다 할 수 있게 블렌더 방식으로"):
 * 내장 Blender 장면의 실시간 뷰포트 한 칸(큰 화면·작은 칸 공용). 그리기 = blend-gl.ts(WebGL2) · 계산 = blend-orbit.ts.
 *  - 둘러보기(Blender 방식): 끌기 = 돌기(가운데 단추·Alt+왼쪽도) · Shift+끌기 = 밀기 · 휠 = 다가가기 · 숫자판 1/3/7(앞·오른쪽·위) · 0(장면 카메라) · Home/. = 전체(고른 것) 보기.
 *  - 고르기: 눌렀다 떼면(끌지 않고) 그 점의 가장 앞 물체 — 주황 테두리.
 *  - 고치기: G(옮기기)·R(돌리기)·S(크기) → X/Y/Z로 축 묶기 → 마우스 → Enter/왼쪽 = 확정 · Esc/오른쪽 = 취소. 마우스만으로는 고른 물체의 세 화살(끌기 = 그 축으로 옮기기).
 *    확정 = 작품 명령 blend.edit 한 칸(set-transform — 되돌리는 값은 지금 값) → 사이드카가 실제 장면을 고치고 다시 평가. 실행 취소 한 번에 돌아옴.
 *  - VIEW3D-04(사용자 11-21 19:09 "아직 안된것 일단 구현하고"): 손잡이 고르기(옮기기 화살 · 돌리기 고리 · 크기 상자·흰 고리 · 모두) — 끌면 미리보기, 놓으면 확정(실행 취소 한 칸).
 *    여러 물체: Shift+누르기 = 더 고르기/빼기 · A = 모두 · Alt+A = 없음 → G·R·S와 손잡이가 고른 것 모두에(중심 = 원점들의 평균) · 한 명령.
 *  - 장면 카메라 시점(cam)에서는 그 카메라로 그리기·고르기만(끌면 그 자리에서 자유 시점으로 나옴 — Blender처럼).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLatest } from './latest-state.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId } from '../model/types.ts'
import type { BlendCamera, EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { blendSync, dispatchBlendEdits } from './blend-client.ts'
import { insertKeys, keyFrameNow } from './blend-keyframe.ts'
import { worldClock } from '../loop/world-clock.ts'
import { BlendGizmo, GizmoTools } from './blend-gizmo.tsx'
import { commitAbout, gizmoShape, localAxes, pivotOf, previewsAbout, transformRoots, ringVia, transformAbout, type GizmoTool, type Sel, type Via } from './blend-multi.ts'
import { createRenderer, type GlRenderer } from './blend-gl.ts'
import { precise, typedKey } from './blend-precise.ts'
import { boxPick, freeTris } from './blend-box.ts'
import { createRemoteRenderer } from './blend-gl-remote.ts'
import type { RtScene } from './blend-rt-scene.ts'
import { useRtStats } from './blend-rt-view.ts'
import { useRtTimeLayer } from './blend-rt-clock.ts'
import { cameraFrameRect, pickTri, projectCamera } from './blend-view.ts'
import { MeshCage, MeshEditBar, useMeshEdit } from './blend-mesh-edit-view.tsx'
import { MeshOpPanel } from './blend-mesh-op-panel.tsx'
import type { MeshTableKind } from '../model/blend-mesh-ops.ts'
import { previewPoints } from './blend-mesh-edit.ts'
import { bevelKey, bevelPreview, bevelSegments, bevelStart, bevelText, bevelWheel, bevelWidth, type BevelModal } from './blend-mesh-bevel.ts'
import { AXIS, add, axes, cameraMatrices, fitOfObjects, frameView, numpadView, orbit, pan, pickRay, projMatrix, rayAt, transformText, viewFromCamera, viewMatrix, zoom,

  type Axis, type ObjXform, type OrbitView, type TransformKind, type TransformNow, type ViewFit } from './blend-orbit.ts'

/** PERF-LINK-01: 일꾼에 넘긴 캔버스 → 그 손잡이(같은 캔버스의 다시 붙기에 씀) */
const remotes = new WeakMap<HTMLCanvasElement, { r: GlRenderer; timer: ReturnType<typeof setTimeout> | undefined }>()

export interface ViewportProps {
  nodeId: NodeId; store?: DocumentStore | null; meshes: readonly EvaluatedMesh[]; evalSeq: number; fit: ViewFit | null
  W: number; H: number; big: boolean
  view: OrbitView; onView: (v: OrbitView) => void
  cam?: BlendCamera | undefined; onLeaveCamera: (v: OrbitView) => void; onCameraKey: () => void
  chosen: string | null; onPick: (object: string | null, source: string | null) => void
  /** VIEW3D-04: 함께 고른 다른 물체들(chosen = 마지막에 고른 것) */
  also?: readonly string[]; onAlso?: (names: string[]) => void
  /** 띠에 보일 한 줄(고치는 중 숫자 · 알림) */
  onStatus: (text: string | null) => void
  /** 사람이 시점을 움직이는 중인가(움직이는 동안 큰 그림을 덮지 않게) */
  onMoving?: (moving: boolean) => void
  /** RT-VIEW-01(RT2): 장면 빛 묶음(있으면 장면 빛 실시간 렌더 — blend-rt-*.ts) · 장면 시간(초 — RT3가 월드 시계로) */
  rt?: RtScene | null; time?: number
}
/** VIEW3D-05: typed = 숫자 입력(있으면 마우스 값 대신) · snap = Ctrl을 누른 동안 눈금 맞춤 */
interface Modal { kind: TransformKind; axis: Axis | null; start: { x: number; y: number }; now: { x: number; y: number }; gizmo: boolean; via?: Via | null; typed?: string; snap?: boolean; /** D8-C: E(밀어내기) — 옮기기만, 확정 = mesh-op */ extrude?: boolean }
const AX_COLOR: Record<Axis, string> = { x: '#f0606c', y: '#8fd45a', z: '#5b9cf5' }
const NONE: readonly string[] = []
const NO_POINTS = new Map<number, [number, number, number]>()
const xformOf = (meshes: readonly EvaluatedMesh[], object: string | null): ObjXform | null => {
  const x = object ? meshes.find((m) => m.object === object)?.xform : null
  return x && x.matrix?.length === 16 && x.location?.length === 3 ? x : null
}

export function BlendViewport3D(p: ViewportProps) {
  const { meshes, W, H, view, cam, chosen } = p
  const canvas = useRef<HTMLCanvasElement>(null), gl = useRef<GlRenderer | null>(null)
  const [glKind, setGlKind] = useState<'webgl2' | 'none' | ''>('')
  const [glThread, setGlThread] = useState<'main' | 'worker'>('main')
  // GIZMO-COMMIT-01: 처리기는 live.current(넣은 즉시의 값)를 읽음 — 바쁠 때 '이동 → 바로 Enter'가 마지막 **이동 입력값**으로 확정(그려진 값이 아님)
  const [modal, live, setModal] = useLatest<Modal | null>(null)
  /** 확정한 뒤 새 평가가 올 때까지 미리보기 유지(제자리로 튀지 않게) */
  const [held, setHeld] = useState<{ ms: Map<string, Float32Array>; seq: number } | null>(null)
  const [tool, setTool] = useState<GizmoTool>('move')
  /** VIEW3D-05 ③: B = 상자 고르기 준비 → 끌면 상자(from·to) · Shift로 시작하면 빼기 */
  const [boxSel, boxLive, setBoxSel] = useLatest<{ from?: { x: number; y: number }; to?: { x: number; y: number }; sub?: boolean } | null>(null)
  const also = p.also ?? NONE
  const mouse = useRef({ x: W / 2, y: H / 2 })
  const drag = useRef<{ x: number; y: number; button: number; shift: boolean; moved: boolean; id: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  // 시점을 끄는 중 · 고치는 중 · 확정한 값의 새 평가를 기다리는 중에는 큰 그림(내장 Blender 렌더)을 덮지 않음 — 실시간 화면이 보여야 함
  // D8-B·C: 편집 모드(Tab) — 실제 Blender 메시의 점·변·면(blend-mesh-edit-view.tsx)
  const me = useMeshEdit({ nodeId: p.nodeId, store: p.store, evalSeq: p.evalSeq, onStatus: p.onStatus })
  const editing = !!me.st
  /** D8-BEVEL: Ctrl+B 깎는 중(끌어서 폭 · 휠 분할) — 끄는 동안 사이드카를 부르지 않음 */
  const [bev, bevLive, setBev] = useLatest<BevelModal | null>(null)
  /** D8-OPS: 연산 칸(표의 연산 — 매개변수·미리 보기·확정·취소) */
  const [opKind, setOpKind] = useState<MeshTableKind | null>(null)
  useEffect(() => { if (!editing) { if (bevLive.current) setBev(null); setOpKind(null) } }, [editing]) // eslint-disable-line react-hooks/exhaustive-deps
  const busyNow = dragging || !!modal || !!held || editing
  useEffect(() => { p.onMoving?.(busyNow) }, [busyNow]) // eslint-disable-line react-hooks/exhaustive-deps
  // 고른 것 모두(변환 값을 아는 것만 고칠 수 있음) — chosen이 맨 앞
  const names = useMemo(() => (chosen ? [chosen, ...also.filter((n) => n !== chosen)] : []), [chosen, also])
  const sel = useMemo(() => names.map((object) => ({ object, x: xformOf(meshes, object) })).filter((s): s is Sel => !!s.x), [names, meshes])
  const pivot = useMemo(() => pivotOf(sel), [sel])
  /** 실제로 고쳐지는 것(고른 조상이 있는 자식은 빠짐 — Blender) */
  const roots = useMemo(() => transformRoots(sel), [sel])
  const camM = useMemo(() => (cam ? cameraMatrices(cam, W, H, p.fit) : null), [cam, W, H, p.fit])
  const pv = editing ? me.pivot : pivot
  const nowOf = (m: Modal): TransformNow | null => (pv && !cam ? precise(transformAbout(m.kind, m.axis, view, pv, m.start, m.now, W, H, m.via), m.typed, m.snap) : null)
  const tnow = modal ? nowOf(modal) : null
  const bevW = bev && me.st?.cage && me.pivot ? bevelWidth(me.st.cage, bev, view, me.pivot, W, H) : 0
  const bevLines = bev && me.st?.cage ? bevelPreview(me.st.cage, me.st.sel, bev.affect, bevW) : undefined
  useEffect(() => { if (bev) p.onStatus(bevelText(bev, bevW)) }, [bev ? `${bevelText(bev, bevW)}` : '']) // eslint-disable-line react-hooks/exhaustive-deps
  const bevDone = (m: BevelModal) => {
    setBev(null); p.onStatus(null)
    const c = me.st?.cage, pv = me.pivot; if (!c || !pv) return
    void me.bevel(m.affect, bevelWidth(c, m, view, pv, W, H), bevelSegments(m))
  }

  // PERF-LINK-01: 그리기는 일꾼 스레드에서(되면) — GPU 쪽이 밀려도 화면 스레드가 메시 올리기에서 기다리지 않게. 안 되는 곳은 예전처럼 여기서.
  // 넘긴 캔버스는 되돌릴 수 없어 같은 캔버스의 다시 붙기(React 개발 모드의 두 번 붙기)에는 같은 손잡이를 씀(떼기는 한 틱 미룸)
  useEffect(() => {
    const c = canvas.current; if (!c) return
    const kept = remotes.get(c)
    let r: GlRenderer | null
    if (kept) { clearTimeout(kept.timer); r = kept.r; setGlKind('webgl2') }
    else {
      r = createRemoteRenderer(c, (ok) => setGlKind(ok ? 'webgl2' : 'none'))
      if (r) remotes.set(c, { r, timer: undefined })
      else { r = createRenderer(c); setGlKind(r ? 'webgl2' : 'none') }
    }
    gl.current = r; setGlThread(r?.thread ?? 'main')
    return () => {
      const k = remotes.get(c)
      if (k && k.r === r) k.timer = setTimeout(() => { remotes.delete(c); r?.dispose() }, 0)
      else r?.dispose()
      gl.current = null
    }
  }, [])
  // RT-VIEW-01 · RT3: 월드 시간을 매 화면 틱마다(트랙 표본 행렬 · 지오메트리 프레임 메시 · 빛·재질 값) — 바뀐 것만 다시 그림(React 다시 그리기 없음)
  const paint = useRef<() => void>(() => undefined)
  const rt = useRtTimeLayer({ nodeId: p.nodeId, store: p.store, base: meshes, apply: (l, changed) => { if (changed) gl.current?.setMeshes(l.meshes); paint.current() } })
  useEffect(() => { gl.current?.setMeshes(rt.current.meshes) }, [glKind]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { gl.current?.setScene?.(p.rt ?? null) }, [p.rt, glKind])
  const rtAttrs = useRtStats(gl, !!p.rt, p.nodeId)
  useEffect(() => { if (held && p.evalSeq !== held.seq) setHeld(null) }, [p.evalSeq, held])
  const paintNow = () => {
    const c = canvas.current, r = gl.current; if (!c || !r) return
    const dpr = Math.min(2, window.devicePixelRatio || 1), pw = Math.max(1, Math.round(W * dpr)), ph = Math.max(1, Math.round(H * dpr))
    if (r.resize) r.resize(pw, ph)
    else if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph }
    // 시간 미리보기(트랙) 위에 사람이 고치는 중인 미리보기가 이김
    const preview = new Map<string, Float32Array>(rt.current.preview)
    if (held) for (const [o, m] of held.ms) preview.set(o, m)
    if (tnow && pivot && !editing) for (const [o, m] of previewsAbout(sel, tnow)) preview.set(o, m)
    const track = rt.current.sample
    // 장면 카메라 시점이면 카메라도 그 프레임의 트랙(행렬·frame)으로 — 장면 카메라의 키프레임 이동을 따라감
    const cmT = cam && track?.matrices.get(cam.name), cfT = cam && track?.other.get(`${cam.name}|frame`)
    const cm = cam && (cmT || cfT) ? cameraMatrices({ ...cam, matrix: cmT ?? cam.matrix, frame: cfT && cfT.length === 12 ? [cfT.slice(0, 3), cfT.slice(3, 6), cfT.slice(6, 9), cfT.slice(9, 12)] : cam.frame }, W, H, p.fit) : camM
    r.draw(cm ? { ...cm, selected: chosen, also, preview, grid: true, track } : { view: viewMatrix(view), proj: projMatrix(view, W / Math.max(1, H), p.fit?.r ?? 0), selected: chosen, also, preview, grid: true, track })
  }
  useEffect(() => { paint.current = paintNow }) // 그 렌더의 값으로 그리는 함수(시간 고리가 틱마다 부름)
  useEffect(() => { paintNow()
  // PERF-LINK-01: 그림에 쓰는 것이 바뀔 때만 다시 그림(예전엔 화면이 다시 그려질 때마다 — 재생 중 타임라인·잇기 숫자가 바뀔 때마다 장면 전체를 다시 그려
  // GPU(이 VM은 소프트웨어 GL)가 밀리고, 메시 올리기(bufferData)가 그 뒤에서 화면 스레드를 몇 초씩 붙잡았음) · 메시·시간은 위 고리가 넣음
  }, [glKind, W, H, view, camM, chosen, also, held, modal, sel, pivot, p.fit, p.rt]) // eslint-disable-line react-hooks/exhaustive-deps
  // 고치는 중에만 숫자 줄을 씀(끝난 뒤에는 건드리지 않음 — 확정이 남긴 알림 '못 고쳤어요…'를 지우지 않게)
  useEffect(() => { if (tnow) p.onStatus(`${transformText(tnow)}${modal?.typed ? ` · 입력 ${modal.typed}` : modal?.snap ? ' · 눈금' : ''}${editing ? ` · 점 ${me.st?.sel.size ?? 0}개${modal?.extrude ? ' 밀어내기' : ''}` : sel.length > 1 ? ` · ${sel.length}개 함께` : ''} · Enter 확정 · Esc 취소 · X/Y/Z 축 · 숫자 입력 · Ctrl 눈금`) }, [tnow ? `${transformText(tnow)}|${modal?.typed ?? ''}|${modal?.snap ? 1 : 0}` : '']) // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / Math.max(1, r.width), y: (e.clientY - r.top) * H / Math.max(1, r.height) } }
  const pickAt = (x: number, y: number, more: boolean) => {
    let o: string | null, src: string | null
    if (cam) { const t = pickTri(projectCamera(meshes, cam, W, H), x, y); o = t?.object ?? null; src = t?.source ?? null }
    else { const ray = rayAt(view, x, y, W, H), hit = pickRay(meshes, ray.o, ray.d); o = hit?.object ?? null; src = hit?.source ?? null }
    if (!more || !p.onAlso) { p.onPick(o, src); p.onAlso?.([]); return }
    if (!o) return // Shift+빈 곳 = 그대로(Blender)
    if (names.includes(o)) { const rest = names.filter((n) => n !== o); p.onPick(rest[0] ?? null, null); p.onAlso(rest.slice(1)) } // 이미 고른 것 = 빼기
    else { p.onPick(o, src); p.onAlso(names) } // 더 고르기(새로 고른 것이 앞)
  }
  const confirm = (m: Modal) => {
    setModal(null); p.onStatus(null)
    if (editing) { const t = nowOf(m); if (!t) return; if (m.extrude) void me.op('extrude', t.kind === 'move' ? t.delta : [0, 0, 0]); else me.commit(t); return }
    const t = nowOf(m); if (!t || !pivot || !sel.length) return
    const c = commitAbout(sel, t)
    if ('why' in c) { p.onStatus(c.why); return }
    if (!c.edits.length) return
    if (!p.store) { p.onStatus('여기서는 장면을 고칠 수 없어요(읽기만)'); return }
    const name = m.kind === 'move' ? '옮기기' : m.kind === 'rotate' ? '돌리기' : '크기'
    // 고른 물체 모두의 값이 작품 명령 하나(실행 취소 한 번) — 되돌리는 값은 지금 값
    const r = dispatchBlendEdits(p.store, p.nodeId, c.edits.map((e) => ({ edit: { op: 'set-transform', object: e.object, what: e.what, value: e.value }, inverse: { op: 'set-transform', object: e.object, what: e.what, value: e.before } })), `3D에서 ${name} · ${sel.length > 1 ? `물체 ${sel.length}개` : sel[0]!.object}`)
    if (!r.ok) { p.onStatus(`못 고쳤어요: ${r.error.message}`); return }
    setHeld({ ms: previewsAbout(sel, t), seq: p.evalSeq })
    p.onStatus(sel.some((s) => s.x.animated) ? `${name} 넣음 — 키프레임이 있는 물체는 재생 때 값이 덮일 수 있어요` : null)
  }
  /** D8-BEVEL: Ctrl+B — 고른 것으로 시작(아니면 이유) */
  const startBevel = () => {
    if (cam) { p.onStatus('장면 카메라 시점에서는 고르기만 — 끌어서 자유 시점으로 나온 뒤 고쳐요'); return }
    const c = me.st?.cage; if (!c) { p.onStatus('메시를 읽는 중이에요'); return }
    const b = bevelStart(c, me.st!.sel, mouse.current)
    if ('why' in b) { p.onStatus(b.why); return }
    setBev(b)
  }
  const startModal = (kind: TransformKind, axis: Axis | null, gizmo: boolean, from = mouse.current, via: Via | null = null, extrude = false) => {
    if (cam) { p.onStatus('장면 카메라 시점에서는 고르기만 — 끌어서 자유 시점으로 나온 뒤 고쳐요'); return }
    if (editing) { if (!me.st?.cage) { p.onStatus('메시를 읽는 중이에요'); return } if (!me.pivot) { p.onStatus('먼저 점·변·면을 골라요'); return } setModal({ kind, axis, start: { ...from }, now: { ...from }, gizmo, via, ...(extrude ? { extrude: true } : {}) }); return }
    if (!sel.length) { p.onStatus(chosen ? '이 물체의 변환 값을 사이드카가 주지 않았어요' : '먼저 물체를 눌러 고르세요'); return }
    setModal({ kind, axis, start: { ...from }, now: { ...from }, gizmo, via })
  }
  /** VIEW3D-05 ④: I = 고른 물체의 지금 위치·회전·크기를 월드 타임라인 지금 시각의 장면 프레임에 키프레임(실행 취소 한 칸) */
  const keyNow = async () => {
    const store = p.store
    if (!store) { p.onStatus('여기서는 장면을 고칠 수 없어요(읽기만)'); return }
    if (!sel.length) { p.onStatus(chosen ? '이 물체의 변환 값을 사이드카가 주지 않았어요' : '먼저 물체를 눌러 고르세요'); return }
    const sec = worldClock.get().positionSeconds
    let range = blendSync.range(p.nodeId); if (!range) { await blendSync.frame(p.nodeId, sec); range = blendSync.range(p.nodeId) } // blend-anim-view와 같은 길
    const frame = keyFrameNow(sec, range)
    if (frame === null) { p.onStatus('장면 프레임 범위를 아직 몰라요 — 장면을 다 읽은 뒤 다시 눌러요'); return }
    p.onStatus(`키프레임 넣는 중 · 프레임 ${frame}…`)
    const r = await insertKeys({ nodeId: p.nodeId, sel, frame, invert: (n, e, partial) => blendSync.invertEach(n as NodeId, e, partial),
      dispatch: (pairs, label) => { const d = dispatchBlendEdits(store, p.nodeId, pairs, label); return d.ok ? { ok: true } : { ok: false, error: d.error } } })
    p.onStatus(r.ok ? `키프레임 넣음 · 프레임 ${r.frame} · 물체 ${sel.length}개(위치·회전·크기) — 실행 취소 한 번으로 되돌려요` : `키프레임을 못 넣었어요: ${r.why}`)
  }
  const leaveCamera = (): OrbitView => {
    if (!cam) return view
    const d = p.fit ? Math.max(p.fit.r * 2, Math.hypot(cam.matrix[3]! - p.fit.c[0]!, cam.matrix[7]! - p.fit.c[1]!, cam.matrix[11]! - p.fit.c[2]!)) : view.dist
    const v = viewFromCamera(cam.matrix, d) ?? view
    p.onLeaveCamera(v); return v
  }

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.focus({ preventScroll: true })
    const q = at(e); mouse.current = q
    const m0 = live.current
    const b0 = bevLive.current
    if (b0) { e.preventDefault(); if (e.button === 0) bevDone({ ...b0, now: q }); else { setBev(null); p.onStatus(null) } return }
    if (boxLive.current && !m0 && e.button === 0) { e.preventDefault(); setBoxSel({ from: q, to: q, sub: e.shiftKey }); try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* 시험 환경 */ } return }
    if (m0 && !m0.gizmo) { e.preventDefault(); if (e.button === 0) confirm({ ...m0, now: q, snap: e.ctrlKey }); else { setModal(null); p.onStatus(null) } return }
    drag.current = { ...q, button: e.button, shift: e.shiftKey, moved: false, id: e.pointerId }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* 시험 환경 */ }
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const q = at(e); mouse.current = q
    // Blender처럼 마우스가 올라와 있으면 글쇠가 이 화면으로(다른 칸에 글을 쓰는 중이 아닐 때만)
    // (글 칸·고르기 칸·대화상자 안에 초점이 있으면 뺏지 않음 — 단추에 남은 초점은 가져옴: Esc 뒤 앱이 초점을 다른 단추로 옮겨도 R·S가 다시 먹게)
    const act = typeof document !== 'undefined' ? document.activeElement as HTMLElement | null : null
    if (act !== e.currentTarget && !(act && (/^(INPUT|TEXTAREA|SELECT)$/.test(act.tagName) || act.isContentEditable || act.closest('[role=dialog],[aria-modal=true]')))) e.currentTarget.focus({ preventScroll: true })
    const m0 = live.current
    const b0 = bevLive.current; if (b0) { setBev({ ...b0, now: q }); return }
    if (m0 && !m0.gizmo) { setModal({ ...m0, now: q, snap: e.ctrlKey }); return }
    const bx = boxLive.current; if (bx?.from) { setBoxSel({ ...bx, to: q }); return }
    const d = drag.current; if (!d) return
    const dx = q.x - d.x, dy = q.y - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    if (d.button !== 0 && d.button !== 1) return
    const base = cam ? leaveCamera() : view
    if (!d.moved) setDragging(true)
    d.moved = true; d.x = q.x; d.y = q.y
    p.onView(d.shift || e.shiftKey ? pan(base, dx, dy, H) : orbit(base, dx, dy))
  }
  const boxDone = (r: { x0: number; y0: number; x1: number; y1: number }, sub: boolean) => {
    if (editing) { me.box(view, W, H, r, sub); return }
    const hit = boxPick(cam ? projectCamera(meshes, cam, W, H) : freeTris(meshes, view, W, H), r)
    if (!p.onAlso) { if (!sub && hit[0]) p.onPick(hit[0], null); return }
    if (sub) { const rest = names.filter((n) => !hit.includes(n)); if (chosen && !rest.includes(chosen)) p.onPick(rest[0] ?? null, null); p.onAlso(rest.filter((n) => n !== (chosen && rest.includes(chosen) ? chosen : rest[0]))); return }
    const added = hit.filter((n) => !names.includes(n)); if (!added.length) return
    if (!chosen) { p.onPick(added[0]!, null); p.onAlso(added.slice(1)) } else p.onAlso([...also.filter((n) => n !== chosen), ...added]) // 앞(활성) 물체는 그대로 — Blender
  }
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const bx = boxLive.current
    if (bx?.from) { const q = at(e); setBoxSel(null); p.onStatus(null); try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* 이미 놓임 */ } boxDone({ x0: bx.from.x, y0: bx.from.y, x1: q.x, y1: q.y }, !!bx.sub); return }
    const d = drag.current; drag.current = null
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* 이미 놓임 */ }
    if (!d) return
    if (d.moved) { setDragging(false); return }
    if (d.button === 0) { const q = at(e); if (editing) me.pick(view, W, H, q.x, q.y, d.shift || e.shiftKey); else pickAt(q.x, q.y, d.shift || e.shiftKey) }
  }
  useEffect(() => {
    const c = canvas.current; if (!c) return
    const wheel = (e: WheelEvent) => { e.preventDefault(); e.stopPropagation(); const b0 = bevLive.current; if (b0) { setBev(bevelWheel(b0, e.deltaY)); return } const base = cam ? leaveCamera() : view; p.onView(zoom(base, e.deltaY)) }
    c.addEventListener('wheel', wheel, { passive: false }); return () => c.removeEventListener('wheel', wheel)
  })
  const key = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const modal = live.current, k = e.key.toLowerCase(), used = () => { e.preventDefault(); e.stopPropagation() }
    if (boxLive.current && k === 'escape') { used(); setBoxSel(null); p.onStatus(null); return }
    const b0 = bevLive.current
    if (b0) { const r = bevelKey(b0, e.key); if (r === null) { if (!e.ctrlKey && !e.metaKey) used(); return } used(); if (r === 'confirm') bevDone(b0); else if (r === 'cancel') { setBev(null); p.onStatus(null) } else setBev(r); return }
    if (editing && !modal && (e.ctrlKey || e.metaKey) && !e.altKey && k === 'b') { used(); startBevel(); return }
    // D8-B·C 편집 모드: Tab = 끝 · 1/2/3(숫자판 아님) = 점·변·면 · A/Alt+A · E 밀어내기 · M 합치기(나머지 G·R·S·B·숫자판 보기는 아래 그대로)
    if (editing && !modal && !e.ctrlKey && !e.metaKey) {
      if (k === 'tab') { used(); me.exit(); return }
      if (!e.code.startsWith('Numpad') && (k === '1' || k === '2' || k === '3')) { used(); me.setMode(k === '1' ? 'vert' : k === '2' ? 'edge' : 'face'); return }
      if (k === 'a') { used(); me.all(!e.altKey); return }
      if (k === 'e' && !e.altKey) { used(); startModal('move', null, false, mouse.current, null, true); return }
      if (k === 'm' && !e.altKey) { used(); void me.op('merge'); return }
      if (k === 'i') { used(); setOpKind('inset'); return } // D8-OPS: I = 안쪽 면 넣기(Blender와 같은 키) — 연산 칸
      if (k === 'escape') { used(); if (opKind) { me.cancelTable(); setOpKind(null) } return }
    }
    if (!editing && !modal && k === 'tab' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      used()
      if (!chosen) { p.onStatus('먼저 메시 물체를 눌러 고른 뒤 Tab'); return }
      if (cam) leaveCamera()
      me.enter(chosen); return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && k === 'a' && !modal) { used(); p.onPick(null, null); p.onAlso?.([]); return }
    if (modal && e.key === 'Control') { used(); if (!modal.snap) setModal({ ...modal, snap: true }); return }
    if ((e.ctrlKey || e.metaKey || e.altKey) && !(modal && (k === 'enter' || k === 'escape'))) return // 눈금 맞춤 중(Ctrl)에도 Enter·Esc
    if (modal) {
      const typed = modal.gizmo ? null : typedKey(modal.typed ?? '', e.key)
      if (typed !== null) { used(); setModal({ ...modal, typed }) }
      else if (k === 'x' || k === 'y' || k === 'z') { used(); setModal({ ...modal, axis: modal.axis === k ? null : k }) }
      else if (k === 'enter') { used(); confirm({ ...modal, snap: e.ctrlKey || !!modal.snap }) }
      else if (k === 'escape') { used(); setModal(null); p.onStatus(null) }
      else if ((k === 'g' || k === 'r' || k === 's') && !modal.extrude) { used(); setModal({ ...modal, kind: k === 'g' ? 'move' : k === 'r' ? 'rotate' : 'scale', axis: null, typed: '' }) }
      return
    }
    if (k === 'i') { used(); void keyNow(); return }
    if (k === 'b' && !cam) { used(); setBoxSel({}); p.onStatus('상자 고르기: 끌어서 상자 안의 물체를 더 고름 · Shift+끌기 = 빼기 · Esc 취소'); return }
    if (k === 'g' || k === 'r' || k === 's') { used(); startModal(k === 'g' ? 'move' : k === 'r' ? 'rotate' : 'scale', null, false) }
    else if (k === '1' || k === '3' || k === '7') { used(); if (cam) leaveCamera(); p.onView(numpadView(cam ? (viewFromCamera(cam.matrix, view.dist) ?? view) : view, k)) }
    else if (k === '0') { used(); p.onCameraKey() }
    else if (k === 'home' || k === '.' || e.code === 'NumpadDecimal') { used(); if (cam) leaveCamera(); p.onView(frameView(view, (k === 'home' ? null : fitOfObjects(meshes, chosen)) ?? p.fit, W / Math.max(1, H))) }
    else if (k === 'a' && p.onAlso) { used(); const all = [...new Set(meshes.map((m) => m.object))]; if (all.length) { const first = chosen && all.includes(chosen) ? chosen : all[0]!; if (first !== chosen) p.onPick(first, null); p.onAlso(all.filter((n) => n !== first)) } }
    else if (k === 'escape' && chosen) { used(); p.onPick(null, null); p.onAlso?.([]) }
  }

  // 손잡이(마우스만으로) — 자유 시점에서만. 옮기는 중에는 중심이 따라감 · 크기 상자는 하나만 골랐을 때 그 물체의 축을 따름
  const origin = pivot && !cam ? (tnow && tnow.kind === 'move' ? add(pivot, tnow.delta) : pivot) : null
  // GIZMO-CAM-01: 장면 카메라 시점에서는 손잡이를 그리지 않음(고치기는 자유 시점에서만 — 자유 시점 기준으로 그린 손잡이가 엉뚱한 곳에서 고르기 누름을 가로챘음, TRACE-01 진짜 종단)
  const shape = origin && !cam && !editing && !(modal && !modal.gizmo) ? gizmoShape(view, origin, W, H, p.big ? 78 : 46, tool, roots.length === 1 ? localAxes(roots[0]!.x) : null) : null
  const gizmoDown = (kind: TransformKind, a: Axis | null, e: React.PointerEvent<SVGElement>, via?: Via | 'ring') => {
    e.stopPropagation(); e.preventDefault(); const q = at(e); mouse.current = q; (e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    canvas.current?.focus({ preventScroll: true }) // 끄는 중 Esc(취소)를 받게
    const ring = via === 'ring' && a && shape && origin ? shape.rings.find((r) => r.a === a) : null
    startModal(kind, a, true, q, ring && a && origin ? ringVia(view, origin, a, ring, q, W, H) : via && via !== 'ring' ? via : null)
  }
  const gizmoMove = (e: React.PointerEvent<SVGElement>) => { const m0 = live.current; if (m0?.gizmo) setModal({ ...m0, now: at(e), snap: e.ctrlKey }) }
  const gizmoUp = (e: React.PointerEvent<SVGElement>) => { const m0 = live.current; if (m0?.gizmo) confirm({ ...m0, now: at(e), snap: e.ctrlKey }) }
  const keyUp = (e: React.KeyboardEvent<HTMLCanvasElement>) => { const m0 = live.current; if (m0?.snap && e.key === 'Control') setModal({ ...m0, snap: false }) }
  const frame = cam ? cameraFrameRect(cam, W, H) : null
  const ax = axes(view)
  return <>
    <canvas ref={canvas} tabIndex={0} role="img" aria-label="내장 Blender 장면 3D 보기 — 끌어서 둘러보고, 물체를 눌러 고르고, G·R·S로 고쳐요" data-testid="blend-viewport"
      data-blend-gl={glKind} data-blend-gl-thread={glThread} data-blend-orbit={cam ? '' : `${view.yaw.toFixed(3)},${view.pitch.toFixed(3)},${view.dist.toFixed(3)}`} data-blend-transform={tnow ? transformText(tnow) : ''} data-blend-typed={modal?.typed ?? ''} data-mesh-bevel={bev ? `${bev.affect}|${bevW.toFixed(4)}|${bevelSegments(bev)}` : ''} data-blend-box={boxSel ? (boxSel.from ? 'drag' : 'armed') : ''} data-blend-held={held ? [...held.ms.keys()].join(',') : ''} data-blend-tool={tool} {...rtAttrs}
      style={{ width: '100%', height: '100%', cursor: modal ? 'move' : boxSel ? 'crosshair' : 'grab', touchAction: 'none', outline: 'none' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDragging(false) }} onKeyDown={key} onKeyUp={keyUp} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }} />
    {boxSel?.from && boxSel.to && <div className="blend-box-select" data-testid="blend-box-select" style={{ left: Math.min(boxSel.from.x, boxSel.to.x), top: Math.min(boxSel.from.y, boxSel.to.y), width: Math.abs(boxSel.to.x - boxSel.from.x), height: Math.abs(boxSel.to.y - boxSel.from.y) }} />}
    {frame && <div className="blend-cam-frame" style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }} />}
    {shape && <BlendGizmo shape={shape} W={W} H={H} big={p.big} active={modal?.gizmo ? { kind: modal.kind, axis: modal.axis } : null} onGrab={gizmoDown} onMove={gizmoMove} onUp={gizmoUp} />}
    {!cam && !editing && <GizmoTools tool={tool} onTool={setTool} />}
    {editing && !cam && <MeshCage me={me} view={view} W={W} H={H} preview={tnow && me.pivot && me.st?.cage ? previewPoints(me.st.cage, me.st.sel, tnow, me.pivot) : NO_POINTS} bevel={bevLines} />}
    {editing && <MeshEditBar me={me} onExtrude={() => startModal('move', null, false, mouse.current, null, true)} onBevel={startBevel} onOps={() => setOpKind(opKind ? null : 'inset')} />}
    {editing && opKind && <MeshOpPanel me={me} kind={opKind} onKind={setOpKind} onClose={() => { setOpKind(null); canvas.current?.focus({ preventScroll: true }) }} />}
    {!cam && <svg className="blend-view-gizmo" width={64} height={64} viewBox="-32 -32 64 64" aria-label="보는 방향 — 축을 누르면 그 쪽에서 봄">
      <circle r={30} fill="rgba(20,22,28,.55)" />
      {(['x', 'y', 'z'] as const).map((a) => ({ a, x: AXIS[a][0] * ax.right[0] + AXIS[a][1] * ax.right[1] + AXIS[a][2] * ax.right[2], y: AXIS[a][0] * ax.up[0] + AXIS[a][1] * ax.up[1] + AXIS[a][2] * ax.up[2], z: -(AXIS[a][0] * ax.fwd[0] + AXIS[a][1] * ax.fwd[1] + AXIS[a][2] * ax.fwd[2]) }))
        .sort((m, n) => m.z - n.z).map(({ a, x, y }) => <g key={a} role="button" aria-label={`${a.toUpperCase()}축 쪽에서 보기`} style={{ cursor: 'pointer' }} onPointerDown={(e) => e.stopPropagation()} onClick={() => p.onView(numpadView(view, a === 'x' ? '3' : a === 'y' ? '1' : '7'))}>
          <line x1={0} y1={0} x2={x * 21} y2={-y * 21} stroke={AX_COLOR[a]} strokeWidth={2} /><circle cx={x * 21} cy={-y * 21} r={7} fill={AX_COLOR[a]} /><text x={x * 21} y={-y * 21 + 3} textAnchor="middle" fontSize={8} fontWeight={700} fill="#10131a">{a.toUpperCase()}</text>
        </g>)}
    </svg>}
  </>
}
