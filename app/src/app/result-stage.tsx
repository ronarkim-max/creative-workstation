import { useEffect, useMemo, useRef } from 'react'
import type { Project } from '../model/types.ts'
import { deriveMock } from './view.ts'

/** Deterministic mock time preview, not source-media playback or the final execution engine. */
export function ResultStage({ project, active }: { project: Project; active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), clock = useRef(0)
  const mock = useMemo(() => deriveMock(project), [project])
  const params = useRef(mock)
  useEffect(() => { params.current = mock }, [mock])
  useEffect(() => {
    const el = canvas.current; if (!el) return
    const ctx = el.getContext('2d'); if (!ctx) return
    let raf = 0, last = 0, width = 1, height = 1
    const render = () => {
      const m = params.current, t = clock.current
      ctx.fillStyle = '#08090c'; ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = `rgba(108,182,255,${.4 + m.amount * .55})`
      for (let i = 0; i < m.count; i++) {
        const x = ((i * .61803398875 + t * m.speed * .012 * Math.sin(i * 1.7)) % 1 + 1) % 1
        const y = ((i * .41421356237 + t * m.speed * .012 * Math.cos(i * 2.3)) % 1 + 1) % 1
        ctx.fillRect(x * width, y * height, 1.5 + m.amount, 1.5 + m.amount)
      }
    }
    const resize = () => { const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; width = Math.max(1,r.width); height = Math.max(1,r.height); el.width = Math.round(width*dpr); el.height = Math.round(height*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); render() }
    const observer = new ResizeObserver(resize); observer.observe(el); resize()
    const step = (now: number) => { if (last) clock.current += Math.min(.1,(now-last)/1000); last = now; render(); raf=requestAnimationFrame(step) }
    if (active) raf=requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); observer.disconnect() }
  }, [active])
  return <section className="result-stage" aria-label="결과 전용 화면" tabIndex={0} data-view-canvas="true" data-manual-topic="결과">
    <div className="stage-picture"><canvas ref={canvas} data-testid="clean-result-canvas" data-speed={mock.speed.toFixed(3)} data-count={mock.count} aria-label="시각 결과 미리보기" role="img" /><small>MOCK 시각 미리보기 · 실제 오디오 출력 미연결</small></div>

  </section>
}
