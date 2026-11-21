/**
 * VIEW3D-01(사용자 2026-11-21 15:26 "그 공간을 내가 자유자재로 이동하면서 … 진짜 그 공간에서 내가 직접 수정하고 왔다 갔다 할 수 있게 블렌더 방식으로"):
 * 내장 Blender 장면의 실시간 뷰포트 한 칸(큰 화면·작은 칸 공용). 그리기 = blend-gl.ts(WebGL2) · 계산 = blend-orbit.ts.
 *  - 둘러보기(Blender 방식): 끌기 = 돌기(가운데 단추·Alt+왼쪽도) · Shift+끌기 = 밀기 · 휠 = 다가가기 · 숫자판 1/3/7(앞·오른쪽·위) · 0(장면 카메라) · Home/. = 전체(고른 것) 보기.
 *  - 고르기: 눌렀다 떼면(끌지 않고) 그 점의 가장 앞 물체 — 주황 테두리.
 *  - 고치기: G(옮기기)·R(돌리기)·S(크기) → X/Y/Z로 축 묶기 → 마우스 → Enter/왼쪽 = 확정 · Esc/오른쪽 = 취소. 마우스만으로는 고른 물체의 세 화살(끌기 = 그 축으로 옮기기).
 *    확정 = 작품 명령 blend.edit 한 칸(set-transform — 되돌리는 값은 지금 값) → 사이드카가 실제 장면을 고치고 다시 평가. 실행 취소 한 번에 돌아옴.
 *  - 장면 카메라 시점(cam)에서는 그 카메라로 그리기·고르기만(끌면 그 자리에서 자유 시점으로 나옴 — Blender처럼).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId } from '../model/types.ts'
import type { BlendCamera, EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { dispatchBlendEdit } from './blend-client.ts'
import { createRenderer, type GlRenderer } from './blend-gl.ts'
import { cameraFrameRect, pickTri, projectCamera } from './blend-view.ts'
import { AXIS, add, axes, cameraMatrices, commitValue, fitOfObjects, frameView, mul, numpadView, orbit, originOf, pan, pickRay, previewMatrix, projMatrix, rayAt, toScreen, transformFromMouse, transformText, viewFromCamera, viewMatrix, zoom, FOV,
  type Axis, type ObjXform, type OrbitView, type TransformKind, type TransformNow, type ViewFit } from './blend-orbit.ts'

export interface ViewportProps {
  nodeId: NodeId; store?: DocumentStore | null; meshes: readonly EvaluatedMesh[]; evalSeq: number; fit: ViewFit | null
  W: number; H: number; big: boolean
  view: OrbitView; onView: (v: OrbitView) => void
  cam?: BlendCamera | undefined; onLeaveCamera: (v: OrbitView) => void; onCameraKey: () => void
  chosen: string | null; onPick: (object: string | null, source: string | null) => void
  /** 띠에 보일 한 줄(고치는 중 숫자 · 알림) */
  onStatus: (text: string | null) => void
  /** 사람이 시점을 움직이는 중인가(움직이는 동안 큰 그림을 덮지 않게) */
  onMoving?: (moving: boolean) => void
}
interface Modal { kind: TransformKind; axis: Axis | null; start: { x: number; y: number }; now: { x: number; y: number }; gizmo: boolean }
const AX_COLOR: Record<Axis, string> = { x: '#f0606c', y: '#8fd45a', z: '#5b9cf5' }
const xformOf = (meshes: readonly EvaluatedMesh[], object: string | null): ObjXform | null => {
  const x = object ? meshes.find((m) => m.object === object)?.xform : null
  return x && x.matrix?.length === 16 && x.location?.length === 3 ? x : null
}

export function BlendViewport3D(p: ViewportProps) {
  const { meshes, W, H, view, cam, chosen } = p
  const canvas = useRef<HTMLCanvasElement>(null), gl = useRef<GlRenderer | null>(null)
  const [glKind, setGlKind] = useState<'webgl2' | 'none' | ''>('')
  const [modal, setModal] = useState<Modal | null>(null)
  /** 확정한 뒤 새 평가가 올 때까지 미리보기 유지(제자리로 튀지 않게) */
  const [held, setHeld] = useState<{ object: string; m: Float32Array; seq: number } | null>(null)
  const mouse = useRef({ x: W / 2, y: H / 2 })
  const drag = useRef<{ x: number; y: number; button: number; shift: boolean; moved: boolean; id: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  // 시점을 끄는 중 · 고치는 중 · 확정한 값의 새 평가를 기다리는 중에는 큰 그림(내장 Blender 렌더)을 덮지 않음 — 실시간 화면이 보여야 함
  const busyNow = dragging || !!modal || !!held
  useEffect(() => { p.onMoving?.(busyNow) }, [busyNow]) // eslint-disable-line react-hooks/exhaustive-deps
  const xf = xformOf(meshes, chosen)
  const camM = useMemo(() => (cam ? cameraMatrices(cam, W, H, p.fit) : null), [cam, W, H, p.fit])
  const tnow: TransformNow | null = modal && xf && !cam ? transformFromMouse(modal.kind, modal.axis, view, xf, modal.start, modal.now, W, H) : null

  useEffect(() => { const c = canvas.current; if (!c) return; const r = createRenderer(c); gl.current = r; setGlKind(r ? 'webgl2' : 'none'); return () => { r?.dispose(); gl.current = null } }, [])
  useEffect(() => { gl.current?.setMeshes(meshes) }, [meshes, glKind])
  useEffect(() => { if (held && p.evalSeq !== held.seq) setHeld(null) }, [p.evalSeq, held])
  useEffect(() => {
    const c = canvas.current, r = gl.current; if (!c || !r) return
    const dpr = Math.min(2, window.devicePixelRatio || 1), pw = Math.max(1, Math.round(W * dpr)), ph = Math.max(1, Math.round(H * dpr))
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph }
    const preview = new Map<string, Float32Array>()
    if (held) preview.set(held.object, held.m)
    if (tnow && xf && chosen) preview.set(chosen, previewMatrix(xf, tnow))
    r.draw(camM ? { ...camM, selected: chosen, preview, grid: true } : { view: viewMatrix(view), proj: projMatrix(view, W / Math.max(1, H), p.fit?.r ?? 0), selected: chosen, preview, grid: true })
  })
  // 고치는 중에만 숫자 줄을 씀(끝난 뒤에는 건드리지 않음 — 확정이 남긴 알림 '못 고쳤어요…'를 지우지 않게)
  useEffect(() => { if (tnow) p.onStatus(`${transformText(tnow)} · Enter 확정 · Esc 취소 · X/Y/Z 축`) }, [tnow ? transformText(tnow) : '']) // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / Math.max(1, r.width), y: (e.clientY - r.top) * H / Math.max(1, r.height) } }
  const pickAt = (x: number, y: number) => {
    if (cam) { const t = pickTri(projectCamera(meshes, cam, W, H), x, y); p.onPick(t?.object ?? null, t?.source ?? null); return }
    const ray = rayAt(view, x, y, W, H), hit = pickRay(meshes, ray.o, ray.d)
    p.onPick(hit?.object ?? null, hit?.source ?? null)
  }
  const confirm = (m: Modal) => {
    setModal(null); p.onStatus(null)
    if (!xf || !chosen) return
    const t = transformFromMouse(m.kind, m.axis, view, xf, m.start, m.now, W, H), c = commitValue(xf, t)
    if ('why' in c) { p.onStatus(c.why); return }
    if (c.value.every((v, i) => Math.abs(v - c.before[i]!) < 1e-9)) return
    if (!p.store) { p.onStatus('여기서는 장면을 고칠 수 없어요(읽기만)'); return }
    const name = m.kind === 'move' ? '옮기기' : m.kind === 'rotate' ? '돌리기' : '크기'
    const r = dispatchBlendEdit(p.store, p.nodeId, { op: 'set-transform', object: chosen, what: c.what, value: c.value }, { op: 'set-transform', object: chosen, what: c.what, value: c.before }, `3D에서 ${name} · ${chosen}`)
    if (!r.ok) { p.onStatus(`못 고쳤어요: ${r.error.message}`); return }
    setHeld({ object: chosen, m: previewMatrix(xf, t), seq: p.evalSeq })
    p.onStatus(xf.animated ? `${name} 넣음 — 이 물체는 키프레임이 있어 재생 때 값이 덮일 수 있어요` : null)
  }
  const startModal = (kind: TransformKind, axis: Axis | null, gizmo: boolean, from = mouse.current) => {
    if (cam) { p.onStatus('장면 카메라 시점에서는 고르기만 — 끌어서 자유 시점으로 나온 뒤 고쳐요'); return }
    if (!xf) { p.onStatus(chosen ? '이 물체의 변환 값을 사이드카가 주지 않았어요' : '먼저 물체를 눌러 고르세요'); return }
    setModal({ kind, axis, start: { ...from }, now: { ...from }, gizmo })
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
    if (modal && !modal.gizmo) { e.preventDefault(); if (e.button === 0) confirm({ ...modal, now: q }); else { setModal(null); p.onStatus(null) } return }
    drag.current = { ...q, button: e.button, shift: e.shiftKey, moved: false, id: e.pointerId }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* 시험 환경 */ }
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const q = at(e); mouse.current = q
    // Blender처럼 마우스가 올라와 있으면 글쇠가 이 화면으로(다른 칸에 글을 쓰는 중이 아닐 때만)
    // (글 칸·고르기 칸·대화상자 안에 초점이 있으면 뺏지 않음 — 단추에 남은 초점은 가져옴: Esc 뒤 앱이 초점을 다른 단추로 옮겨도 R·S가 다시 먹게)
    const act = typeof document !== 'undefined' ? document.activeElement as HTMLElement | null : null
    if (act !== e.currentTarget && !(act && (/^(INPUT|TEXTAREA|SELECT)$/.test(act.tagName) || act.isContentEditable || act.closest('[role=dialog],[aria-modal=true]')))) e.currentTarget.focus({ preventScroll: true })
    if (modal && !modal.gizmo) { setModal({ ...modal, now: q }); return }
    const d = drag.current; if (!d) return
    const dx = q.x - d.x, dy = q.y - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    if (d.button !== 0 && d.button !== 1) return
    const base = cam ? leaveCamera() : view
    if (!d.moved) setDragging(true)
    d.moved = true; d.x = q.x; d.y = q.y
    p.onView(d.shift || e.shiftKey ? pan(base, dx, dy, H) : orbit(base, dx, dy))
  }
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; drag.current = null
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* 이미 놓임 */ }
    if (!d) return
    if (d.moved) { setDragging(false); return }
    if (d.button === 0) { const q = at(e); pickAt(q.x, q.y) }
  }
  useEffect(() => {
    const c = canvas.current; if (!c) return
    const wheel = (e: WheelEvent) => { e.preventDefault(); e.stopPropagation(); const base = cam ? leaveCamera() : view; p.onView(zoom(base, e.deltaY)) }
    c.addEventListener('wheel', wheel, { passive: false }); return () => c.removeEventListener('wheel', wheel)
  })
  const key = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const k = e.key.toLowerCase(), used = () => { e.preventDefault(); e.stopPropagation() }
    if (modal) {
      if (k === 'x' || k === 'y' || k === 'z') { used(); setModal({ ...modal, axis: modal.axis === k ? null : k }) }
      else if (k === 'enter') { used(); confirm(modal) }
      else if (k === 'escape') { used(); setModal(null); p.onStatus(null) }
      else if (k === 'g' || k === 'r' || k === 's') { used(); setModal({ ...modal, kind: k === 'g' ? 'move' : k === 'r' ? 'rotate' : 'scale', axis: null }) }
      return
    }
    if (k === 'g' || k === 'r' || k === 's') { used(); startModal(k === 'g' ? 'move' : k === 'r' ? 'rotate' : 'scale', null, false) }
    else if (k === '1' || k === '3' || k === '7') { used(); if (cam) leaveCamera(); p.onView(numpadView(cam ? (viewFromCamera(cam.matrix, view.dist) ?? view) : view, k)) }
    else if (k === '0') { used(); p.onCameraKey() }
    else if (k === 'home' || k === '.' || e.code === 'NumpadDecimal') { used(); if (cam) leaveCamera(); p.onView(frameView(view, (k === 'home' ? null : fitOfObjects(meshes, chosen)) ?? p.fit, W / Math.max(1, H))) }
    else if (k === 'escape' && chosen) { used(); p.onPick(null, null) }
  }

  // 고른 물체의 세 화살(마우스만으로 옮기기) — 자유 시점에서만
  const origin = xf && !cam ? (tnow && tnow.kind === 'move' ? add(originOf(xf), tnow.delta) : originOf(xf)) : null
  const o2 = origin ? toScreen(view, origin, W, H) : null
  const arrows = origin && o2 && !(modal && !modal.gizmo) ? (['x', 'y', 'z'] as const).map((a) => {
    const L = 2 * o2.depth * Math.tan(FOV / 2) / Math.max(1, H) * (p.big ? 78 : 46), tip = toScreen(view, add(origin, mul(AXIS[a], L)), W, H)
    return tip ? { a, tip } : null
  }).filter((x): x is { a: Axis; tip: { x: number; y: number; depth: number } } => !!x) : []
  const gizmoDown = (a: Axis) => (e: React.PointerEvent<SVGElement>) => { e.stopPropagation(); e.preventDefault(); const q = at(e); mouse.current = q; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); startModal('move', a, true, q) }
  const gizmoMove = (e: React.PointerEvent<SVGElement>) => { if (modal?.gizmo) setModal({ ...modal, now: at(e) }) }
  const gizmoUp = (e: React.PointerEvent<SVGElement>) => { if (modal?.gizmo) confirm({ ...modal, now: at(e) }) }
  const frame = cam ? cameraFrameRect(cam, W, H) : null
  const ax = axes(view)
  return <>
    <canvas ref={canvas} tabIndex={0} role="img" aria-label="내장 Blender 장면 3D 보기 — 끌어서 둘러보고, 물체를 눌러 고르고, G·R·S로 고쳐요" data-testid="blend-viewport"
      data-blend-gl={glKind} data-blend-orbit={cam ? '' : `${view.yaw.toFixed(3)},${view.pitch.toFixed(3)},${view.dist.toFixed(3)}`} data-blend-transform={tnow ? transformText(tnow) : ''} data-blend-held={held ? held.object : ''}
      style={{ width: '100%', height: '100%', cursor: modal ? 'move' : 'grab', touchAction: 'none', outline: 'none' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDragging(false) }} onKeyDown={key} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }} />
    {frame && <div className="blend-cam-frame" style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }} />}
    {arrows.length > 0 && o2 && <svg className="blend-gizmo" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-label="옮기기 화살(끌기)">
      {arrows.map(({ a, tip }) => <g key={a} role="button" aria-label={`${a.toUpperCase()}축으로 옮기기(끌기)`} data-testid={`blend-gizmo-${a}`} data-tip={`${tip.x.toFixed(1)},${tip.y.toFixed(1)}`} onPointerDown={gizmoDown(a)} onPointerMove={gizmoMove} onPointerUp={gizmoUp} style={{ cursor: 'pointer' }}>
        <line x1={o2.x} y1={o2.y} x2={tip.x} y2={tip.y} stroke={AX_COLOR[a]} strokeWidth={modal?.gizmo && modal.axis === a ? 4 : 2.5} strokeLinecap="round" />
        <circle cx={tip.x} cy={tip.y} r={p.big ? 7 : 5} fill={AX_COLOR[a]} /><circle cx={tip.x} cy={tip.y} r={14} fill="transparent" />
      </g>)}
      <circle cx={o2.x} cy={o2.y} r={3.5} fill="#ffb347" stroke="#201405" />
    </svg>}
    {!cam && <svg className="blend-view-gizmo" width={64} height={64} viewBox="-32 -32 64 64" aria-label="보는 방향 — 축을 누르면 그 쪽에서 봄">
      <circle r={30} fill="rgba(20,22,28,.55)" />
      {(['x', 'y', 'z'] as const).map((a) => ({ a, x: AXIS[a][0] * ax.right[0] + AXIS[a][1] * ax.right[1] + AXIS[a][2] * ax.right[2], y: AXIS[a][0] * ax.up[0] + AXIS[a][1] * ax.up[1] + AXIS[a][2] * ax.up[2], z: -(AXIS[a][0] * ax.fwd[0] + AXIS[a][1] * ax.fwd[1] + AXIS[a][2] * ax.fwd[2]) }))
        .sort((m, n) => m.z - n.z).map(({ a, x, y }) => <g key={a} role="button" aria-label={`${a.toUpperCase()}축 쪽에서 보기`} style={{ cursor: 'pointer' }} onPointerDown={(e) => e.stopPropagation()} onClick={() => p.onView(numpadView(view, a === 'x' ? '3' : a === 'y' ? '1' : '7'))}>
          <line x1={0} y1={0} x2={x * 21} y2={-y * 21} stroke={AX_COLOR[a]} strokeWidth={2} /><circle cx={x * 21} cy={-y * 21} r={7} fill={AX_COLOR[a]} /><text x={x * 21} y={-y * 21 + 3} textAnchor="middle" fontSize={8} fontWeight={700} fill="#10131a">{a.toUpperCase()}</text>
        </g>)}
    </svg>}
  </>
}
