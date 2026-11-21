import { VIEW_CANVAS_KEYS } from './view-preferences.ts'
import { throughTd, type AppToTdRelay } from './app-to-td.ts'
import { throughFrameFrom, type ThroughFrame } from '../loop/result-selection.ts'
import { blenderPickAt } from '../loop/blender-pick.ts'
import { causeProbe } from './cause-probe.ts'
import { liveClockTarget, nextClock } from './transport-follow.ts'
import { lanesNow } from '../loop/world-clock.ts'
import React, { useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import type { Project } from '../model/types.ts'
import { deriveOrbit, orbitSpeedAt } from './view.ts'
import { windAt, windShape } from '../loop/signal.ts'
import type { TraceRecorder } from '../loop/trace.ts'
import { isShape, listPlugs, plugFactor } from '../loop/fragment.ts'
import { fmVoices } from '../loop/fm.ts'
import { exprVoices } from '../loop/expr-voice.ts'
import { resultPictureIds } from '../loop/expr-picture.ts'
import { StagePicture, type PictureBackend } from './expr-picture-render.ts'
import { directResultSimIds, resultSimIds } from '../loop/particles.ts'
import { formLayout, formsInRect, pickInForms, resultFormIds, shellParticleScreen, surfaceScreen } from '../loop/form3d.ts'
import { FormRenderer, drawForms2D, type FormBackend } from './form-render.ts'
import { SimLive, pickSimParticle, simParticlesInRect } from '../loop/sim-live.ts'
import { FrameTimes, SLOW_MS } from '../loop/frame-times.ts'
import type { FmVoice } from './audio-engine.ts'
import { resultClock } from './result-clock.ts'
import { drawCube } from './cube.ts'
import { ClockMap } from '../loop/time.ts'
import { usePickAmbig } from './pick-ambig-list.tsx'
import { candidates2D, candidates3D } from '../loop/pick-ambig.ts'
import { emptySelection, simCount, particlePos, particlesInRect, pickParticle, pickShape, shapeLayout, type ObjectSelection } from '../loop/object.ts'

/** Sensor/Noise 노드의 seed·rate (없으면 기본값). 바람 신호(정해진 잡음 식)의 입력 — 신호 보내기·기록용. */
function sensorParams(project: Project): { seed: number; rate: number } {
  const p = project.composition.nodes['node-sensor-noise']?.params
  const seed = p?.find((x) => x.id === 'seed')?.base
  const rate = p?.find((x) => x.id === 'rate')?.base
  return { seed: typeof seed === 'number' && Number.isFinite(seed) ? seed : 7, rate: typeof rate === 'number' && Number.isFinite(rate) ? rate : 0.5 }
}

/**
 * 계속 흐르는 앱 결과 그림(식 그림·실제 입자·3D 형태·궤도 입자·상자) — 모두 작품의 연결대로 계산.
 * 보이는 동안 최근 기록을 recorder에 남겨, 이미 지나간 순간도 잡을 수 있게 한다.
 * 실제 소스 미디어 재생이나 최종 실행 엔진이 아니다.
 */
export function ResultStage({ morph, publishClock = true, project, active, revision = 0, startTime = 0, label = '결과 전용 화면', recorder, blank = false, external = false, pickThrough = false, relay = null, selection, onPick, onThrough, onBlenderPick, onShapeFactor, onSignals, voice, simLive, controlDrag, onContextMenu, onDragOver, onDrop, onDragLeave, children }: {
  project: Project
  /** PD-12 장면 전환(SCENE-01): 이 바퀴에 쓸 연주용 문서(두 장면 사이로 섞인 값). 작품 기록은 그대로 — 없으면 project */
  morph?: (p: Project, t: number) => Project
  /** 이 화면의 결과 시계를 예약 적용(shadow-apply)에 알림 — 메인 화면만(나란히 보기의 두 번째는 false) */
  publishClock?: boolean
  /** P5: 실제 입자 장부(앱이 고른 물체 패널과 같이 씀). 없으면 이 화면 것 */
  simLive?: SimLive
  /** CW-805 끌기 조작기: 있으면 끌기가 값 바꾸기(dx·dy = 화면 비율, 오른쪽·위 +) */
  controlDrag?: { begin(): void; move(dx: number, dy: number): void; end(): void }
  /** 아직 아무것도 시작하지 않음: 아무것도 그리거나 기록하지 않는다. */
  blank?: boolean
  /** 외부 프로그램(TouchDesigner)의 실제 화면이 보이는 중(VISUAL-01): 앱 그림을 숨기고 앱 그림 위 고르기를 막는다. */
  external?: boolean
  /** FOUR-01: TD 화면이 앞이어도 그 안에 앱 그림이 합쳐져 있음 → 누른 자리를 앱 그림 자리로 되돌려 고른다 */
  pickThrough?: boolean
  /** FOUR-01: 앱 결과 그림을 TD의 from_app으로 보내는 줄(없으면 안 보냄) */
  relay?: AppToTdRelay | null
  /** 고른 물체(강조 표시) */
  selection?: ObjectSelection
  /** 클릭·끌어서 영역으로 물체를 고를 때. additive = Shift(더하기/빼기) */
  onPick?: (sel: ObjectSelection, additive: boolean) => void
  /** PK-05: TD 합성 그림 위에서 누를 때마다 그 장의 근거(빈 테두리·오래된 장 판정용) */
  onThrough?: (t: ThroughFrame) => void
  /** PK-06: 맨 앞이 Blender 그림이면 그 그림의 그 자리를 Blender에 묻는다(읽기만) */
  onBlenderPick?: (at: ReturnType<typeof blenderPickAt>) => void
  active: boolean
  revision?: number
  /** 결과 시계 시작값(초). "여기서부터 다시"에서 잡은 순간부터 돌릴 때 쓴다. */
  startTime?: number
  label?: string
  recorder?: TraceRecorder
  /** 매 프레임 첫 3D 물체의 속도 배율(없으면 null). 외부 프로그램으로 내보낼 때 쓴다. */
  onShapeFactor?: (factor: number | null) => void
  /** 실제 소리(C7): 켜져 있으면 매 프레임 FM 설정을 넣는다. */
  voice?: FmVoice
  /** 3단계 내보내기: 매 프레임 결과 시계와 신호들(없는 것은 null). */
  onSignals?: (t: number, signals: { motion: number | null; wind: number; particles: number | null; fm: number | null; sound: number | null; swarm: number | null; surface: number | null }) => void
  onContextMenu?: (e: ReactMouseEvent) => void
  onDragOver?: (e: DragEvent) => void
  /** 놓은 자리의 3D 물체 ID, 없으면 null(기본 대상). */
  onDrop?: (e: DragEvent, target: string | null) => void
  onDragLeave?: (e: DragEvent) => void
  children?: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null), clock = useRef(startTime), phase = useRef(0), spins = useRef(new Map<string, number>())
  // CW-305: 결과 그림 입력에 이어진 실제 입자 시뮬레이션(노드마다 하나, 개수·seed가 바뀌면 새로) — 상태는 이 화면이 돌리는 동안 산다
  // P5: 장부는 앱이 넘겨주면 그것(고른 물체 패널이 상태 조작을 거는 같은 장부), 아니면 이 화면 것
  const [ownSims] = useState(() => new SimLive())
  const ambig = usePickAmbig(onPick) // PICK-AMBIG-01: 겹친 후보가 애매할 때만 작은 목록
  const simBook = simLive ?? ownSims
  const orbit = useMemo(() => deriveOrbit(project), [project]) // MOCK-REMOVE-01: 궤도 입자 — 연결대로(force 입력)
  const sensor = useMemo(() => sensorParams(project), [project])
  const sel = selection ?? emptySelection()
  const morphRef = useRef(morph)
  const publishRef = useRef(publishClock)
  useEffect(() => { publishRef.current = publishClock && active; if (publishClock && !active) resultClock.stop(); return () => { if (publishClock) resultClock.stop() } }, [publishClock, active])
  useEffect(() => { morphRef.current = morph }, [morph])
  const live = useRef({ orbit, sensor, shape: windShape(sensor.seed), revision, recorder, project, blank, sel, onShapeFactor, onSignals, voice, active, simBook, relay })
  useEffect(() => { live.current = { orbit, sensor, shape: windShape(sensor.seed), revision, recorder, project, blank, sel, onShapeFactor, onSignals, voice, active, simBook, relay } }, [orbit, sensor, revision, recorder, project, blank, sel, onShapeFactor, onSignals, voice, active, simBook, relay])
  const canPick = !external || pickThrough
  const drag = useRef<{ x0: number; y0: number; x1: number; y1: number; moved: boolean } | null>(null)
  const size = useRef({ width: 1, height: 1 })
  const redraw = useRef<() => void>(() => undefined)
  const audioMeter = useRef<HTMLElement>(null)
  /** 끌어 놓은 자리의 3D 물체(없으면 null = 기본 대상). 그림 위 좌표로. */
  const dropTarget = (e: DragEvent): string | null => {
    const el = canvas.current; if (!el) return null
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, proj = live.current.project
    if (x < 0 || y < 0 || x > r.width || y > r.height) return null
    // 입자는 그림 전체에 빽빽해 "입자 위에 놓기"가 거의 모든 놓기를 가로채므로, 놓기는 3D 물체만 가린다(입자·소리는 우클릭 메뉴).
    return pickShape(proj, x, y, r.width, r.height)
  }
  const local = (e: { clientX: number; clientY: number }): readonly [number, number] | null => {
    const r = canvas.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    if (!external || !pickThrough) return [x, y]
    // FOUR-01: TD 그림(비율 유지, 가운데)의 그 자리 → 앱 그림의 같은 자리(TD가 앱 그림을 화면 전체에 채워 섞음)
    const td = canvas.current!.parentElement?.querySelector<HTMLCanvasElement>('canvas[data-testid="td-picture"]'), fs = td?.dataset.frameSize?.split('x').map(Number)
    if (!fs || fs.length !== 2) return null
    return throughTd(x, y, r.width, r.height, fs[0]!, fs[1]!)
  }
  const pointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // CW-805: 끌기 조작기가 켜져 있으면 끄는 손짓 = 값 바꾸기(고르기 대신)
    if (controlDrag && !blank && !external && e.button === 0) { const [x, y] = local(e)!; drag.current = { x0: x, y0: y, x1: x, y1: y, moved: false }; e.currentTarget.setPointerCapture?.(e.pointerId); controlDrag.begin(); return }
    // PK-06 / PK-07 (총괄 통합): 외부 그림만 앞이면(앱 그림이 섞이지 않음) 그 그림의 그 자리를 그 프로그램에 묻는다 — 읽기만, 앱 물체 고르기 없음
    if (external && !pickThrough && !blank && e.button === 0) {
      const host = canvas.current!.parentElement
      const bl = onBlenderPick ? host?.querySelector<HTMLCanvasElement>('canvas[data-testid="blender-picture"]') : null
      if (bl && !bl.hidden) { const r = bl.getBoundingClientRect(); onBlenderPick!(blenderPickAt(bl.dataset, r.width, r.height, e.clientX - r.left, e.clientY - r.top)); return }
      const td = onThrough ? host?.querySelector<HTMLCanvasElement>('canvas[data-testid="td-picture"]') : null
      if (td && !td.hidden) { const r = canvas.current!.getBoundingClientRect(), t = throughFrameFrom('TouchDesigner', td.dataset, r.width, r.height, e.clientX - r.left, e.clientY - r.top, performance.now()); if (t) onThrough!(t); return }
    }
    if (!onPick || blank || !canPick || e.button !== 0) return
    if (external && pickThrough && onThrough) { // PK-05: 이 누름이 TD 그림의 어느 장·어느 자리인지(빈 테두리여도 알림)
      const r = canvas.current!.getBoundingClientRect(), td = canvas.current!.parentElement?.querySelector<HTMLCanvasElement>('canvas[data-testid="td-picture"]')
      const t = td ? throughFrameFrom('TouchDesigner', td.dataset, r.width, r.height, e.clientX - r.left, e.clientY - r.top, performance.now()) : null
      if (t) onThrough(t)
    }
    const at = local(e); if (!at) return
    const [x, y] = at; drag.current = { x0: x, y0: y, x1: x, y1: y, moved: false }
    // PD-03 잡아 돌리기(인터뷰 14라운드): 이미 고른 3D 형태 위에서 시작한 끌기 = 그 형태를 돌림(상태 — 작품 문서 그대로, 끌기 한 번 = 상태 기록 하나)
    const scenes = simBook.formScenes(live.current.project), { width, height } = size.current
    // SPIN-UNDER-PARTICLE(2026-11-13): 표면만 본다 — 전에는 누른 자리 9px 안에 껍질 입자가 지나가고 있으면 "입자를 눌렀다"가 되어 돌리기 대신 상자 고르기가 됐고, 고른 형태가 풀렸다
    // (입자는 계속 움직이므로 같은 손짓이 될 때도 안 될 때도 있었음 — 묶인 앱 PD-03 시험이 10번에 1~2번 실패하던 원인). 끌지 않고 누르기만 하면 전처럼 그 입자를 고른다.
    const hit = scenes.length ? pickInForms(scenes, x, y, width, height, undefined, true) : null
    const chosen = hit?.kind === 'surface' ? live.current.sel.form?.find((f) => f.nodeId === hit.sel.nodeId) : undefined
    if (chosen && hit?.kind === 'surface') spinDrag.current = { sel: hit.sel, lastX: x, total: 0 }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const pointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; if (!d) return
    const at = local(e); if (!at) return
    const [x, y] = at; d.x1 = x; d.y1 = y
    if (Math.hypot(x - d.x0, y - d.y0) > 5) d.moved = true
    if (controlDrag) { const { width, height } = size.current; controlDrag.move((x - d.x0) / width, -(y - d.y0) / height); return }
    const sp = spinDrag.current
    if (sp) { const fe = simBook.forms.get(sp.sel.nodeId); if (fe && fe.key === sp.sel.key) { const da = (x - sp.lastX) / Math.max(1, size.current.width) * Math.PI * 2; fe.form.angle += da; sp.total += da } sp.lastX = x; redraw.current(); return }
    redraw.current()
  }
  const pointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; drag.current = null
    if (controlDrag) { if (d) controlDrag.end(); return }
    const sp = spinDrag.current; spinDrag.current = null
    if (sp) { if (Math.abs(sp.total) > 1e-4) simBook.pokeForm(sp.sel, 'spin', sp.total, simBook.lastT, simBook.lastRevision, 'user', true); if (d?.moved) { redraw.current(); return } }
    if (!d || !onPick) return
    const { width, height } = size.current, m = live.current.orbit, p = phase.current, proj = live.current.project
    const hasParticles = m.on
    let next: ObjectSelection
    // PD-03: 3D 형태가 있으면 그 껍질 위 입자·표면은 **그리기와 같은 투영**으로 고른다(전에는 2D 자리로 골라 엉뚱한 입자가 잡혔음)
    const scenes = simBook.formScenes(proj), direct = new Set(directResultSimIds(proj))
    const flat = (xs: ReturnType<typeof simParticlesInRect>) => xs.filter((x) => direct.has(x.nodeId))
    if (scenes.length) {
      let next3: ObjectSelection
      if (d.moved) {
        const r = formsInRect(scenes, d.x0, d.y0, d.x1, d.y1, width, height), flatSel = flat(simParticlesInRect(simBook, d.x0, d.y0, d.x1, d.y1, width, height))
        const sim = [...r.sim.map((x) => ({ nodeId: x.simId, key: x.simKey, indices: x.indices })), ...flatSel]
        const form = r.forms.map((id) => scenes.find((s) => s.id === id)!).map((s) => ({ nodeId: s.id, key: s.key, vertex: 0 }))
        next3 = { particles: [], shapes: [], ...(sim.length ? { sim } : {}), ...(form.length ? { form } : {}) }
      } else {
        const hit = pickInForms(scenes, d.x0, d.y0, width, height)
        next3 = hit?.kind === 'particle' ? { particles: [], shapes: [], sim: [{ nodeId: hit.simId, key: hit.simKey, indices: [hit.index] }] } : hit?.kind === 'surface' ? { particles: [], shapes: [], form: [hit.sel] } : emptySelection()

        ambig.offerAt(candidates3D(proj, scenes, d.x0, d.y0, width, height), d.x0, d.y0, e.shiftKey)
      }
      onPick(next3, e.shiftKey); redraw.current(); return
    }
    if (d.moved) {
      const lx = Math.min(d.x0, d.x1), hx = Math.max(d.x0, d.x1), ly = Math.min(d.y0, d.y1), hy = Math.max(d.y0, d.y1)
      const simSel = simParticlesInRect(simBook, d.x0, d.y0, d.x1, d.y1, width, height)
      next = { particles: hasParticles ? particlesInRect(m.count, p, d.x0, d.y0, d.x1, d.y1, width, height) : [], shapes: shapeLayout(proj, width, height).filter((s) => s.cx >= lx && s.cx <= hx && s.cy >= ly && s.cy <= hy).map((s) => s.id), ...(simSel.length ? { sim: simSel } : {}) }
    } else {
      const shape = pickShape(proj, d.x0, d.y0, width, height)
      const particle = shape ? null : hasParticles ? pickParticle(m.count, p, d.x0, d.y0, width, height, 10) : null
      const simOne = shape || particle !== null ? null : pickSimParticle(simBook, d.x0, d.y0, width, height, 10)
      next = { particles: particle === null ? [] : [particle], shapes: shape ? [shape] : [], ...(simOne ? { sim: [simOne] } : {}) }

      ambig.offerAt(candidates2D(proj, m.count, p, simBook, d.x0, d.y0, width, height), d.x0, d.y0, e.shiftKey)
    }
    onPick(next, e.shiftKey)
    redraw.current()
  }
  const outputs = !!onSignals || !!voice
  const clocks = useRef(new ClockMap()), frameNo = useRef(0)
  const spinDrag = useRef<{ sel: { nodeId: string; key: string; vertex: number }; lastX: number; total: number } | null>(null)
  const formRenderer = useRef<FormRenderer | null>(null), [formBackend, setFormBackend] = useState<FormBackend | null>(null)
  const frames = useRef(new FrameTimes()), frameTick = useRef(0), perfNote = useRef<HTMLDivElement>(null), errorNote = useRef<HTMLDivElement>(null)
  // EXPR-PICTURE-01: 식 그림(그리는 묶음은 expr-picture-render.ts) — 안내 줄 · 어느 길로 그렸는지
  const stagePicture = useRef(new StagePicture()), pictureNote = useRef<HTMLDivElement>(null), [pictureBackend, setPictureBackend] = useState<PictureBackend | null>(null)
  useEffect(() => {
    const el = canvas.current; if (!el) return
    const ctx = el.getContext('2d'); if (!ctx) return
    const pic = stagePicture.current
    let raf = 0, last = 0, width = 1, height = 1
    const render = () => {
      const m = live.current.orbit, p = phase.current
      ctx.fillStyle = '#08090c'; ctx.fillRect(0, 0, width, height)
      if (live.current.blank) return
      // EXPR-PICTURE-01 식 그림: 입자·형태보다 아래(바탕 위)에 먼저 — 픽셀마다 계산한 그림 위에 나머지가 얹힘
      { setPictureBackend(stagePicture.current.paint(ctx, el, pictureNote.current, width, height, window.devicePixelRatio || 1)) }
      const hasParticles = m.on
      ctx.fillStyle = `rgba(108,182,255,${.4 + m.amount * .55})`
      if (hasParticles) for (let i = 0; i < m.count; i++) {
        const [x, y] = particlePos(i, p)
        ctx.fillRect(x * width, y * height, 1.5 + m.amount, 1.5 + m.amount)
      }
      // PD-01 실제 3D 형태(결과 그림 입력에 이어진 것): 결과 바퀴가 계산한 표면 상태를 그대로 그린다. 입자가 형태의 field에 이어져 있으면 형태를 둘러싼 껍질 위에.
      const proj0 = live.current.project, book = live.current.simBook, views = book.formScenes(proj0)
      if (views.length) {
        const sel0 = live.current.sel
        const scenes = views.map((v) => ({ id: v.id, form: v.form, radius: v.radius, field: v.field, selected: !!sel0.form?.some((f) => f.nodeId === v.id) }))
        const r = formRenderer.current ??= new FormRenderer()
        const gl = r.draw(scenes, width, height, window.devicePixelRatio || 1)
        if (gl) ctx.drawImage(gl, 0, 0, width, height); else drawForms2D(ctx, scenes, width, height)
        if (el.dataset.formRender !== r.backend) { el.dataset.formRender = r.backend; setFormBackend(r.backend) }
        // 고른 것 강조(같은 투영): 껍질 위 입자 = 흰 고리, 표면 자리 = 흰 겹고리. 뒤로 돈 것은 흐리게
        const lay = formLayout(views.length, width, height)
        views.forEach((v, i) => {
          const l = lay[i]!
          for (const x of sel0.sim ?? []) if (x.nodeId === v.fieldId && x.key === v.field?.key) for (const k of x.indices.slice(0, 400)) { const p = shellParticleScreen(v, l, k); if (!p) continue; ctx.strokeStyle = p[2] > 0 ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, Math.PI * 2); ctx.stroke() }
          for (const f of sel0.form ?? []) if (f.nodeId === v.id && f.key === v.key) { const p = surfaceScreen(v, l, f.vertex); if (!p) continue; const a = p[2] > 0 ? .35 : .95; ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.5; for (const r0 of [7, 12]) { ctx.beginPath(); ctx.arc(p[0], p[1], r0, 0, Math.PI * 2); ctx.stroke() } }
        })
      }
      // 실제 입자 시뮬레이션(결과에 바로 이어진 것만 2D로): 방향이 보이게 짧은 선(정렬되면 같은 쪽을 향함)
      const direct = new Set(directResultSimIds(proj0))
      for (const [simId, { sim }] of live.current.simBook.entries) {
        if (!direct.has(simId)) continue
        ctx.strokeStyle = 'rgba(255,178,92,.85)'; ctx.lineWidth = 1.4; ctx.beginPath()
        for (let i = 0; i < sim.count; i++) { const x = sim.x[i]! * width, y = sim.y[i]! * height; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(sim.a[i]!) * 5, y + Math.sin(sim.a[i]!) * 5) }
        ctx.stroke()
      }
      drawShapes(ctx, live.current.project, spins.current, width, height)
      drawSelection(ctx, live.current.project, live.current.sel, p, width, height)
      for (const x of live.current.sel.sim ?? []) { const e = live.current.simBook.entries.get(x.nodeId); if (!e || e.key !== x.key) continue; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5; for (const i of x.indices.slice(0, 400)) { ctx.beginPath(); ctx.arc(e.sim.x[i]! * width, e.sim.y[i]! * height, 5, 0, Math.PI * 2); ctx.stroke() } }
      const d = drag.current
      if (d?.moved) { ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1; ctx.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0)); ctx.setLineDash([]) }
    }
    redraw.current = render
    const resize = () => { const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; width = Math.max(1,r.width); height = Math.max(1,r.height); size.current = { width, height }; el.width = Math.round(width*dpr); el.height = Math.round(height*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); render() }
    const observer = new ResizeObserver(resize); observer.observe(el); resize()
    const tick = (now: number) => {
      if (last && !live.current.blank) {
        const dt = Math.min(.1, (now - last) / 1000), { orbit: m, sensor: s, shape, revision: rev, recorder: rec } = live.current
        { const n = nextClock(clock.current, dt, liveClockTarget()); clock.current = n.clock; if (n.jumped) el.dataset.clockJumps = String(Number(el.dataset.clockJumps ?? 0) + 1) } // PD-08A A5: Live 재생에 따라가기(켰을 때만)
        // CW-400: 같은 순간의 시계들(앱 실제 시간 · 결과 시계 · 소리 장치 · 바퀴 번호)을 짝으로 적는다 — 느린 바퀴(0.1초 넘게 건너뜀)·멈춤은 끊김으로 잡힘
        const cm = clocks.current, dev = live.current.voice?.deviceTime() ?? null
        cm.observe('monotonic', now, 'result', clock.current); cm.observe('monotonic', now, 'frame', ++frameNo.current)
        if (dev !== null) cm.observe('monotonic', now, 'audio', dev)
        if (publishRef.current) resultClock.tick(clock.current)
        const proj = lanesNow(morphRef.current ? morphRef.current(live.current.project, clock.current) : live.current.project)
        // 입자에 꽂은 움직임: 입자 속도 배율(꽂은 것이 없으면 1)
        const particleFactor = proj.composition.nodes['node-particle-motion'] ? plugFactor(proj, 'node-particle-motion', clock.current) : 1
        const wind = windAt(clock.current, s.seed, s.rate, shape), speed = m.on ? orbitSpeedAt(proj, clock.current, m.baseSpeed) * particleFactor : 0 // MOCK-REMOVE-01: 빠르기 = force 입력(연결대로) · 바람 값은 신호 보내기용
        phase.current += speed * dt
        el.dataset.wind = wind.toFixed(3)
        el.dataset.particleFactor = particleFactor.toFixed(3)
        // 소리에 꽂은 움직임: FM 세기 배율(실제 소리 출력은 아직 없음 → 숫자로 보여 줌)
        // 소리: 꽂은 움직임 배율 + 실제 소리(켜져 있을 때). 결과의 소리 입력에 이어진 FM 노드마다 한 목소리(붙이거나 복제한 것도).
        // 실제로 나가는 세기는 소리 엔진의 분석기로 잰다.
        const meter = audioMeter.current, v = live.current.voice
        const probeOff = causeProbe.get() // Q-20 잠깐 꺼 보기(작품은 그대로)
        // CW-305/306: 실제 입자 시뮬레이션 한 단계 — force는 그래프대로(바람·Mapper·Delay), 정렬도는 소리 조절이 읽는 지금 값(live)
        // CW-800: 입자와 상태 식을 같은 함수로 한 바퀴(다시 돌리기·원인 비교와 같은 계산)
        const simBook = live.current.simBook, liveVals = simBook.step(proj, clock.current, dt, probeOff), simIds = resultSimIds(proj)
        stagePicture.current.update(proj, clock.current, dt, probeOff.size ? probeOff : undefined, liveVals)
        simBook.lastT = clock.current; simBook.lastRevision = rev
        const exprText = [...simBook.exprs].map(([id, e]) => `${id}:${e.prev.toFixed(3)}${e.finite ? '' : '!'}`).join(',')
        if (el.dataset.stateExpr !== exprText) el.dataset.stateExpr = exprText
        // PD-08 관계 잇기가 이 바퀴에 실제로 한 일(발진기: 평균 이웃/이웃 없는 수 · 입자: 끌림 세기)
        const relText = [...simBook.relations].map(([id, r]) => r.topologyFrom ? `${id}<${r.topologyFrom}:${(r.meanDegree ?? 0).toFixed(2)}/${r.isolated ?? 0}` : `${id}<${r.steerFrom}:${(r.strength ?? 0).toFixed(3)}`).join(',')
        if (el.dataset.relations !== relText) el.dataset.relations = relText
        const formText = resultFormIds(proj).map((id) => `${id}:${(liveVals.get(id) ?? 0).toFixed(3)}`).join(',')
        if (el.dataset.form !== formText) el.dataset.form = formText
        const simText = simIds.map((id) => `${id}:${liveVals.get(id)!.toFixed(3)}`).join(',')
        if (el.dataset.sim !== simText) el.dataset.sim = simText
        const { voices, over } = fmVoices(proj, clock.current, (id) => plugFactor(proj, id, clock.current), probeOff.size ? probeOff : undefined, liveVals)
        const ev = exprVoices(proj, clock.current, probeOff.size ? probeOff : undefined, liveVals)
        v?.update(voices, clock.current, ev.voices)
        // PD-07 식 소리: 몇 개가 소리를 내는지 · 처리기 상태 · 소리 스레드가 알려 준 깨진/잘린 샘플(마지막 0.25초)
        const voiceText = [...ev.voices].map(([id, s]) => { const r = v?.exprReports.get(id); return `${id}:${s.x.toFixed(3)}${s.prog ? '' : '?'}${r ? `:${r.bad}/${r.clipped}/${r.n}` : ''}` }).join(',')
        if (el.dataset.exprVoices !== voiceText) el.dataset.exprVoices = voiceText
        // EXPR-CLOSURE-01: 소리 스레드가 잰 식 계산 부하(예산의 %)와 돈 길 — 잰 값이 있을 때만
        const loadText = [...ev.voices.keys()].map((id) => { const l = v?.exprLoad(id), r = v?.exprReports.get(id); return l === null || l === undefined ? '' : `${id}:${r?.mode ?? '?'}:${l.toFixed(1)}:${r?.clock ?? '?'}` }).filter(Boolean).join(',')
        if (el.dataset.exprLoad !== loadText) el.dataset.exprLoad = loadText
        if (v && el.dataset.exprEngine !== v.exprEngine) el.dataset.exprEngine = v.exprEngine
        const sounding = v?.state === 'on'
        const pluggedIds = new Set(listPlugs(proj).map((x) => x.targetId)), pluggedFm = [...voices.keys()].find((id) => pluggedIds.has(id)) ?? (pluggedIds.has('node-audio-fm') ? 'node-audio-fm' : undefined)
        if (meter) {
          meter.hidden = !pluggedFm && !sounding && !probeOff.size // 잠깐 꺼 본 것이 있으면 숨기지 않음
          if (pluggedFm || sounding || probeOff.size) {
            const head = [...voices.entries()].find(([id]) => !v || v.audible(id)) ?? [...voices.entries()][0], node = head ? proj.composition.nodes[head[0]] : undefined, rms = v ? v.level() : 0
            const fmPlug = pluggedFm ? plugFactor(proj, pluggedFm, clock.current) : 1
            const index = proj.composition.nodes[pluggedFm ?? 'node-audio-fm']?.params.find((x) => x.id === 'index')?.base ?? 0
            meter.dataset.factor = fmPlug.toFixed(3)
            meter.dataset.audioState = sounding ? (voices.size || ev.voices.size ? 'sounding' : 'silent') : 'off'
            meter.dataset.audioVoices = String(voices.size + ev.voices.size)
            meter.dataset.audioVoice = head?.[0] ?? ''
            meter.dataset.audioIndex = head ? head[1].index.toFixed(3) : ''
            meter.dataset.audioLevel = rms.toFixed(4)
            meter.dataset.audioZc = v ? v.zeroCrossHz().toFixed(0) : ''
            meter.dataset.audioHeard = v ? [...voices.keys(), ...ev.voices.keys()].filter((id) => v.audible(id)).join(',') : ''
            const probed = [...probeOff].filter((id) => proj.composition.nodes[id])
            meter.dataset.probeOff = probed.join(',')
            // 들리는 것을 말한다: FM이 하나도 안 들리고(이것만 듣기·끄기) 식 소리가 들리면 식 소리를
            const fmHeard = !v || [...voices.keys()].some((id) => v.audible(id)), exprHeard = [...ev.voices.keys()].filter((id) => !v || v.audible(id))
            const exprLine = `실제 소리 · ${exprHeard.length === 1 ? proj.composition.nodes[exprHeard[0]!]?.label ?? exprHeard[0] : `식 소리 ${exprHeard.length || ev.voices.size}개`}(샘플마다 계산)${v && v.exprEngine !== 'ready' ? ` — ${v.exprEngine}` : ''} · 세기 ${(rms * 100).toFixed(1)}`
            meter.textContent = sounding
              ? (head && (fmHeard || !exprHeard.length) ? `실제 소리 · ${node?.label ?? head[0]} · Carrier ${head[1].carrier.toFixed(0)}Hz · 변조 지수 ${head[1].index.toFixed(2)}${voices.size + ev.voices.size > 1 ? ` 외 ${voices.size + ev.voices.size - 1}개` : ''}${over ? ` (${over}개는 목소리 상한 넘어 안 냄)` : ''} · 세기 ${(rms * 100).toFixed(1)}` : ev.voices.size ? exprLine : '소리 켜짐 · 조용함: 결과(Result)의 소리 입력에 이어진 소리 노드(FM·식 소리)가 없어요')
              : `소리 FM 세기 ${(index * fmPlug).toFixed(2)} (기본 ${index.toFixed(2)} × 꽂은 움직임 ${fmPlug.toFixed(2)}) · 소리 켜기로 들어 보기`
            if (probed.length) meter.textContent += ` · 잠깐 꺼 본 것 ${probed.length}개(${probed.map((id) => proj.composition.nodes[id]!.label).join(', ')}) — 작품은 그대로`
            meter.style.setProperty('--level', String(sounding ? Math.min(1, rms * 4) : Math.min(1, (index * fmPlug) / 10)))
          }
        }
        let first: number | null = null, count = 0
        for (const id of proj.composition.nodeOrder) {
          const node = proj.composition.nodes[id]
          if (!isShape(node)) continue
          const spin = node!.params.find((x) => x.id === 'spin')?.base ?? 0.8, factor = plugFactor(proj, id, clock.current)
          spins.current.set(id, (spins.current.get(id) ?? 0) + spin * factor * dt * Math.PI * 2)
          if (first === null) first = factor
          count++
        }
        el.dataset.shapeCount = String(count)
        el.dataset.shapeFactor = first === null ? '' : first.toFixed(3)
        live.current.onShapeFactor?.(first)
        if (live.current.onSignals) {
          // 소리 쪽 신호는 실제 소리 엔진과 같은 목소리(결과에 이어진 첫 FM 소리, plan/fmVoices 규칙)에서 — 고정 노드 이름이 아님(UCR-SLICE-01)
          const headVoice = voices.entries().next().value as [string, { index: number }] | undefined
          const fmPlugged = !!headVoice && listPlugs(proj).some((x) => x.targetId === headVoice[0])
          live.current.onSignals(clock.current, { motion: first, wind, particles: proj.composition.nodes['node-particle-motion'] ? particleFactor : null, fm: fmPlugged ? plugFactor(proj, headVoice[0], clock.current) : null, sound: headVoice ? headVoice[1].index : null,
            swarm: simIds[0] !== undefined ? liveVals.get(simIds[0]) ?? null : null, surface: resultFormIds(proj)[0] !== undefined ? liveVals.get(resultFormIds(proj)[0]!) ?? null : null })
        }
        const firstSim = simIds[0] !== undefined ? simBook.entries.get(simIds[0]) : undefined
        const firstForm = resultFormIds(proj)[0]
        rec?.push({ t: clock.current, wind, speed, phase: phase.current, amount: m.amount, revision: rev, ...(firstSim ? { sim: { id: simIds[0]!, coherence: liveVals.get(simIds[0]!) ?? 0, speed: firstSim.sim.lastSpeed } } : {}), ...(firstForm ? { form: { id: firstForm, energy: liveVals.get(firstForm) ?? 0 } } : {}) })
        // 기록 길이(0.1초 단위, 바뀔 때만 씀) — 화면 시험의 조건 기다림용(e2e/wait.ts)
        const recorded = rec ? rec.span().toFixed(1) : ''
        if (el.dataset.recorded !== recorded) el.dataset.recorded = recorded
      }
      if (last) {
        frames.current.push(now - last)
        // Q-23: 바퀴가 느리면(소리 조절·TD 신호도 그만큼 늦음) 보이게. 잴 때만 글을 바꿈(1초에 한 번쯤)
        if (++frameTick.current % 60 === 0) {
          const f = frames.current.summary(), note = perfNote.current
          el.dataset.frameP95 = f ? f.p95.toFixed(1) : ''
          el.dataset.slowFrames = f ? String(f.slow) : ''
          const cm = clocks.current, a = cm.convert(cm.stamp('monotonic', now), 'audio')
          el.dataset.clockBreaks = String(cm.breaks.get('monotonic>result') ?? 0)
          el.dataset.audioSkewPpm = a.ok ? a.skewPpm.toFixed(0) : ''
          if (note) {
            const slow = !!f && f.n >= 60 && (f.p95 > SLOW_MS || f.slow >= 10)
            // 글(알림)은 느려질 때 한 번만 바꾸고, 숫자는 title에만 — 화면 읽기 프로그램이 1초마다 읽지 않게(Q-21)
            if (note.hidden === slow) { note.hidden = !slow; if (slow) note.textContent = '결과 계산이 느려요 — 소리 조절·TD로 보내는 값도 그만큼 늦게 바뀌어요' }
            if (slow && f) note.title = `최근 ${f.n}바퀴 중 ${SLOW_MS}ms 넘은 바퀴 ${f.slow}개 · p95 ${f.p95.toFixed(0)}ms`
          }
        }
      }
      last = now; if (live.current.active) { render(); live.current.relay?.offer(el, now) }
    }
    // 한 바퀴에서 예외가 나도 다음 바퀴는 돈다(전에는 rAF 고리가 말없이 끊겨 그림·소리 조절·TD 신호가 모두 멈췄음). 오류는 숨기지 않고 보인다.
    let lastError = ''
    const step = (now: number) => {
      try { tick(now); if (lastError && errorNote.current) { errorNote.current.hidden = true; lastError = '' } }
      catch (e) {
        last = now
        const msg = e instanceof Error ? e.message : String(e)
        if (msg !== lastError) { lastError = msg; console.error('결과 계산 오류', e); const n = errorNote.current; if (n) { n.hidden = false; n.textContent = `결과 계산 중 오류가 나서 이 바퀴는 건너뛰었어요: ${msg.slice(0, 160)}` } }
      }
      raf = requestAnimationFrame(step)
    }
    // 실제 출력(소리·TD로 보내기)이 이어지는 결과 화면은 구조 화면을 보는 동안에도 계속 돈다 — 구조를 고치면 듣는 소리와 TD 값이 바로 바뀌게(Q-06·UCR-SLICE-01). 그림은 보일 때만 그린다.
    if (active || outputs) raf=requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); observer.disconnect(); pic.dispose() }
  }, [active, outputs])
  return <section className="result-stage" aria-label={label} tabIndex={0} data-view-canvas="true" aria-description={VIEW_CANVAS_KEYS} data-manual-topic="결과" onContextMenu={onContextMenu} onDragOver={onDragOver} onDrop={onDrop ? (e) => onDrop(e, dropTarget(e)) : undefined} onDragLeave={onDragLeave}>
    <div className="stage-picture"><canvas ref={canvas} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { if (drag.current && controlDrag) controlDrag.end(); drag.current = null }} data-blank={blank ? 'true' : undefined} data-selected={selection ? `${sel.particles.length}/${sel.shapes.length}${sel.sim?.length ? `/${simCount(sel)}` : ''}` : undefined} className={controlDrag && !blank && !external ? 'pickable control-drag' : (onPick && !blank && canPick) || (external && !pickThrough && !blank && (onBlenderPick || onThrough)) ? 'pickable' : undefined} data-control-drag={controlDrag ? 'on' : undefined} data-external={external ? 'true' : undefined} data-pick-through={external && pickThrough ? 'true' : undefined} data-external-pick={external && !pickThrough && (onBlenderPick || onThrough) ? 'true' : undefined} data-testid="clean-result-canvas" data-speed={orbit.speed.toFixed(3)} data-count={orbit.on ? orbit.count : 0} aria-label="시각 결과 미리보기" role="img" />{ambig.view}<div ref={audioMeter as React.RefObject<HTMLDivElement>} className="audio-plug-meter" data-testid="audio-plug-meter" role="status" aria-live="off" hidden /><div ref={perfNote} className="stage-perf" data-testid="stage-perf" role="status" hidden /><div ref={errorNote} className="stage-perf stage-error" data-testid="stage-error" role="alert" hidden /><div ref={pictureNote} className="stage-perf stage-picture-note" data-testid="stage-picture-note" role="status" hidden />{!blank && !external && <small>{resultPictureIds(project).length ? `식 그림 ${resultPictureIds(project).length}장(픽셀마다 계산 · ${pictureBackend === 'gpu' ? 'GPU WebGL2' : pictureBackend === 'cpu' ? 'CPU 낮은 해상도' : '준비 중'}) · ` : ''}{resultFormIds(project).length ? `실제 3D 형태(표면 계산 CPU · 그리기 ${formBackend === 'canvas2d' ? 'Canvas 2D' : formBackend === 'webgl2' ? 'WebGL2' : '준비 중'})${resultSimIds(project).length ? ' · 실제 입자' : ''}` : resultSimIds(project).length ? `실제 입자 시뮬레이션(CPU)${simLive ? '' : ' · 이 화면에서 처음부터 돈 상태(다른 화면과 같은 상태 아님)'}` : orbit.on ? '앱 그림: 궤도 입자(빠르기 = 이어진 force 입력)' : '앱 그림 없음 — 결과의 그림 입력에 이은 것이 없어요'} · 소리는 "소리 켜기"로 실제 출력(Web Audio FM)</small>}{children}</div>
  </section>
}

/** 고른 물체 강조: 입자는 고리 + 첫 입자의 지나온 길, 3D 물체는 점선 원. */
function drawSelection(ctx: CanvasRenderingContext2D, project: Project, sel: ObjectSelection, phase: number, width: number, height: number) {
  if (!sel.particles.length && !sel.shapes.length) return
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5
  for (const i of sel.particles.slice(0, 400)) {
    const [x, y] = particlePos(i, phase)
    ctx.beginPath(); ctx.arc(x * width + 1, y * height + 1, 5, 0, Math.PI * 2); ctx.stroke()
  }
  const first = sel.particles[0]
  if (first !== undefined) {
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath()
    let prev: [number, number] | null = null
    for (let k = 0; k <= 30; k++) {
      const [x, y] = particlePos(first, phase - k * 0.4)
      if (prev && Math.hypot(prev[0] - x, prev[1] - y) < 0.2) ctx.lineTo(x * width + 1, y * height + 1); else ctx.moveTo(x * width + 1, y * height + 1)
      prev = [x, y]
    }
    ctx.stroke()
  }
  ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,255,255,.85)'
  for (const s of shapeLayout(project, width, height)) if (sel.shapes.includes(s.id)) { ctx.beginPath(); ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2); ctx.stroke() }
  ctx.setLineDash([])
}

/** 3D 상자(앱 그림): 회전하는 와이어 정육면체. 꽂힌 움직임에 따라 회전 속도가 변한다. */
function drawShapes(ctx: CanvasRenderingContext2D, project: Project, spins: Map<string, number>, width: number, height: number) {
  const ids = project.composition.nodeOrder.filter((id) => isShape(project.composition.nodes[id]))
  ids.forEach((id, i) => {
    const node = project.composition.nodes[id]!, a = spins.get(id) ?? 0
    const size = (node.params.find((x) => x.id === 'size')?.base ?? 0.22) * Math.min(width, height) * 0.55
    const cx = width * (0.55 - i * 0.16), cy = height * 0.5
    drawCube(ctx, cx, cy, size, a)
  })
}
