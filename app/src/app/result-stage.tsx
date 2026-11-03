import { useEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import type { Project } from '../model/types.ts'
import { deriveMock } from './view.ts'
import { windAt, windShape } from '../loop/signal.ts'
import type { TraceRecorder } from '../loop/trace.ts'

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
export function ResultStage({ project, active, revision = 0, recorder, onContextMenu, children }: {
  project: Project
  active: boolean
  revision?: number
  recorder?: TraceRecorder
  onContextMenu?: (e: ReactMouseEvent) => void
  children?: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null), clock = useRef(0), phase = useRef(0)
  const mock = useMemo(() => deriveMock(project), [project])
  const sensor = useMemo(() => sensorParams(project), [project])
  const live = useRef({ mock, sensor, shape: windShape(sensor.seed), revision, recorder })
  useEffect(() => { live.current = { mock, sensor, shape: windShape(sensor.seed), revision, recorder } }, [mock, sensor, revision, recorder])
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
        rec?.push({ t: clock.current, wind, speed, phase: phase.current, amount: m.amount, revision: rev })
      }
      last = now; render(); raf = requestAnimationFrame(step)
    }
    if (active) raf=requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); observer.disconnect() }
  }, [active])
  return <section className="result-stage" aria-label="결과 전용 화면" tabIndex={0} data-view-canvas="true" data-manual-topic="결과" onContextMenu={onContextMenu}>
    <div className="stage-picture"><canvas ref={canvas} data-testid="clean-result-canvas" data-speed={mock.speed.toFixed(3)} data-count={mock.count} aria-label="시각 결과 미리보기" role="img" /><small>MOCK 시각 미리보기 · 바람 신호 MOCK · 실제 오디오 출력 미연결</small>{children}</div>
  </section>
}
