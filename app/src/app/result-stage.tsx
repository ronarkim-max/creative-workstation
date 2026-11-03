import { useEffect, useMemo, useRef, type DragEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import type { Project } from '../model/types.ts'
import { deriveMock } from './view.ts'
import { windAt, windShape } from '../loop/signal.ts'
import type { TraceRecorder } from '../loop/trace.ts'
import { isShape, plugFactor } from '../loop/fragment.ts'

/** Sensor/Noise 노드의 seed·rate (없으면 기본값). MOCK 바람 신호의 입력이다. */
function sensorParams(project: Project): { seed: number; rate: number } {
  const p = project.composition.nodes['node-sensor-noise']?.params
  const seed = p?.find((x) => x.id === 'seed')?.base
  const rate = p?.find((x) => x.id === 'rate')?.base
  return { seed: typeof seed === 'number' && Number.isFinite(seed) ? seed : 7, rate: typeof rate === 'number' && Number.isFinite(rate) ? rate : 0.5 }
}

/**
 * 계속 흐르는 MOCK 결과. 바람(MOCK 신호)에 따라 입자 속도가 변하고 가끔 멈칫한다.
 * 보이는 동안 최근 기록을 recorder에 남겨, 이미 지나간 순간도 잡을 수 있게 한다.
 * 실제 소스 미디어 재생이나 최종 실행 엔진이 아니다.
 */
export function ResultStage({ project, active, revision = 0, startTime = 0, label = '결과 전용 화면', recorder, onContextMenu, onDragOver, onDrop, onDragLeave, children }: {
  project: Project
  active: boolean
  revision?: number
  /** 결과 시계 시작값(초). "여기서부터 다시"에서 잡은 순간부터 돌릴 때 쓴다. */
  startTime?: number
  label?: string
  recorder?: TraceRecorder
  onContextMenu?: (e: ReactMouseEvent) => void
  onDragOver?: (e: DragEvent) => void
  onDrop?: (e: DragEvent) => void
  onDragLeave?: (e: DragEvent) => void
  children?: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null), clock = useRef(startTime), phase = useRef(0), spins = useRef(new Map<string, number>())
  const mock = useMemo(() => deriveMock(project), [project])
  const sensor = useMemo(() => sensorParams(project), [project])
  const live = useRef({ mock, sensor, shape: windShape(sensor.seed), revision, recorder, project })
  useEffect(() => { live.current = { mock, sensor, shape: windShape(sensor.seed), revision, recorder, project } }, [mock, sensor, revision, recorder, project])
  useEffect(() => {
    const el = canvas.current; if (!el) return
    const ctx = el.getContext('2d'); if (!ctx) return
    let raf = 0, last = 0, width = 1, height = 1
    const render = () => {
      const m = live.current.mock, p = phase.current
      ctx.fillStyle = '#08090c'; ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = `rgba(108,182,255,${.4 + m.amount * .55})`
      for (let i = 0; i < m.count; i++) {
        const x = ((i * .61803398875 + p * .012 * Math.sin(i * 1.7)) % 1 + 1) % 1
        const y = ((i * .41421356237 + p * .012 * Math.cos(i * 2.3)) % 1 + 1) % 1
        ctx.fillRect(x * width, y * height, 1.5 + m.amount, 1.5 + m.amount)
      }
      drawShapes(ctx, live.current.project, spins.current, width, height)
    }
    const resize = () => { const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; width = Math.max(1,r.width); height = Math.max(1,r.height); el.width = Math.round(width*dpr); el.height = Math.round(height*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); render() }
    const observer = new ResizeObserver(resize); observer.observe(el); resize()
    const step = (now: number) => {
      if (last) {
        const dt = Math.min(.1, (now - last) / 1000), { mock: m, sensor: s, shape, revision: rev, recorder: rec } = live.current
        clock.current += dt
        const wind = windAt(clock.current, s.seed, s.rate, shape), speed = m.speed * wind
        phase.current += speed * dt
        el.dataset.wind = wind.toFixed(3)
        const proj = live.current.project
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
        rec?.push({ t: clock.current, wind, speed, phase: phase.current, amount: m.amount, revision: rev })
      }
      last = now; render(); raf = requestAnimationFrame(step)
    }
    if (active) raf=requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); observer.disconnect() }
  }, [active])
  return <section className="result-stage" aria-label={label} tabIndex={0} data-view-canvas="true" data-manual-topic="결과" onContextMenu={onContextMenu} onDragOver={onDragOver} onDrop={onDrop} onDragLeave={onDragLeave}>
    <div className="stage-picture"><canvas ref={canvas} data-testid="clean-result-canvas" data-speed={mock.speed.toFixed(3)} data-count={mock.count} aria-label="시각 결과 미리보기" role="img" /><small>MOCK 시각 미리보기 · 바람 신호 MOCK · 실제 오디오 출력 미연결</small>{children}</div>
  </section>
}

const CUBE: [number, number, number][] = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]
const CUBE_EDGES: [number, number][] = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]

/** 3D 물체(MOCK): 회전하는 와이어 정육면체. 꽂힌 움직임에 따라 회전 속도가 변한다. */
function drawShapes(ctx: CanvasRenderingContext2D, project: Project, spins: Map<string, number>, width: number, height: number) {
  const ids = project.composition.nodeOrder.filter((id) => isShape(project.composition.nodes[id]))
  ids.forEach((id, i) => {
    const node = project.composition.nodes[id]!, a = spins.get(id) ?? 0
    const size = (node.params.find((x) => x.id === 'size')?.base ?? 0.22) * Math.min(width, height) * 0.55
    const cx = width * (0.55 - i * 0.16), cy = height * 0.5
    const pts = CUBE.map(([x, y, z]) => {
      const x1 = x * Math.cos(a) - z * Math.sin(a), z1 = x * Math.sin(a) + z * Math.cos(a)
      const y1 = y * Math.cos(a * 0.6) - z1 * Math.sin(a * 0.6), z2 = y * Math.sin(a * 0.6) + z1 * Math.cos(a * 0.6)
      const k = 3 / (4 + z2)
      return [cx + x1 * size * k, cy + y1 * size * k] as const
    })
    ctx.strokeStyle = 'rgba(255,196,120,.9)'; ctx.lineWidth = 1.5; ctx.beginPath()
    for (const [p, q] of CUBE_EDGES) { ctx.moveTo(pts[p]![0], pts[p]![1]); ctx.lineTo(pts[q]![0], pts[q]![1]) }
    ctx.stroke()
  })
}
