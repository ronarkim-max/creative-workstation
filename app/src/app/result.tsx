import { useEffect, useMemo, useRef } from 'react'
import { FreePanel } from './free-panel.tsx'
import type { AIGroupId } from './ai-groups.ts'
import type { Project } from '../model/types.ts'
import { deriveMock, resultProducer, upstream, type MockResult } from './view.ts'

interface Props {
  project: Project
  selectedId: string | null
  onSelect: (id: string) => void
  onAI?: (id: AIGroupId) => void
  paused: boolean
}

interface Dot { x: number; y: number; vx: number; vy: number }

const PARTICLES = resultProducer('particles')
const AUDIO = resultProducer('audio')

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const panel = (selected: boolean): React.CSSProperties => ({
  border: `1px solid ${selected ? '#6cb6ff' : '#333'}`,
  boxShadow: selected ? '0 0 0 1px #6cb6ff' : 'none',
  background: '#111',
  borderRadius: 4,
  padding: 8,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  minWidth: 0,
})

const btn: React.CSSProperties = {
  background: '#222', color: '#ddd', border: '1px solid #444', borderRadius: 3,
  padding: '2px 8px', font: 'inherit', fontSize: 12, cursor: 'pointer', alignSelf: 'flex-start',
}

export function ResultView({ project, selectedId, onSelect, onAI, paused }: Props) {
  const mock = useMemo(() => deriveMock(project), [project])
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const mockRef = useRef<MockResult>(mock)
  const pausedRef = useRef(paused)
  const drawRef = useRef<(() => void) | null>(null)
  mockRef.current = mock
  pausedRef.current = paused

  // 애니메이션 루프는 마운트 시 한 번만 만든다. 값은 ref로 읽어 프레임마다 setState 하지 않는다.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let ctx: CanvasRenderingContext2D | null = null
    try { ctx = canvas.getContext('2d') } catch { ctx = null }
    if (!ctx) return // jsdom 등 캔버스 미지원: 안전하게 정적 상태 유지
    const c = ctx
    let w = 1, h = 1, raf = 0, last = 0
    let dots: Dot[] = []
    const sync = (n: number) => {
      while (dots.length < n) {
        const a = Math.random() * Math.PI * 2
        dots.push({ x: Math.random() * w, y: Math.random() * h, vx: Math.cos(a), vy: Math.sin(a) })
      }
      if (dots.length > n) dots = dots.slice(0, n)
    }
    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      const r = canvas.getBoundingClientRect()
      const previousWidth = w, previousHeight = h
      w = Math.max(1, r.width); h = Math.max(1, r.height)
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      for (const d of dots) {
        d.x = previousWidth <= 1 ? Math.random() * w : Math.min(w, d.x * w / previousWidth)
        d.y = previousHeight <= 1 ? Math.random() * h : Math.min(h, d.y * h / previousHeight)
      }
      draw()
    }
    const draw = () => {
      const m = mockRef.current
      sync(m.count)
      c.fillStyle = '#0b0b0d'; c.fillRect(0, 0, w, h)
      c.fillStyle = `rgba(108,182,255,${0.35 + 0.6 * m.amount})`
      const size = 1 + 1.5 * m.amount
      for (const d of dots) c.fillRect(d.x, d.y, size, size)
    }
    const step = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0
      last = t
      const m = mockRef.current
      if (!pausedRef.current && !reducedMotion()) {
        const v = m.speed * 40 * dt
        for (const d of dots) {
          d.x += d.vx * v; d.y += d.vy * v
          if (d.x < 0 || d.x > w) { d.vx = -d.vx; d.x = Math.min(w, Math.max(0, d.x)) }
          if (d.y < 0 || d.y > h) { d.vy = -d.vy; d.y = Math.min(h, Math.max(0, d.y)) }
        }
      }
      draw()
      raf = requestAnimationFrame(step)
    }
    drawRef.current = draw
    resize()
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(canvas) }
    else window.addEventListener('resize', resize)
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener('resize', resize)
      drawRef.current = null
    }
  }, [])

  useEffect(() => { drawRef.current?.() }, [mock, paused])

  const bars = 32
  const level = mock.audioLevel
  const cycles = 1 + mock.carrier / 200
  const points = Array.from({ length: 64 }, (_, i) => {
    const x = (i / 63) * 200
    const y = 30 - Math.sin((i / 63) * Math.PI * 2 * cycles) * 26 * level
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  const pSel = selectedId === PARTICLES
  const aSel = selectedId === AUDIO
  const related = useMemo(() => ({
    particles: selectedId !== null && upstream(project, PARTICLES).nodeIds.includes(selectedId),
    audio: selectedId !== null && upstream(project, AUDIO).nodeIds.includes(selectedId),
  }), [project, selectedId])

  return (
    <section className="result-root" aria-label="결과" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', minHeight: 320, color: '#ddd', fontSize: 12 }}>
      <FreePanel id="particles" title="파티클"><div className="result-particles" style={panel(related.particles)}>
        <div className="result-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span>파티클 (MOCK)</span>
          <span>{mock.count}개 · 속도 {mock.speed.toFixed(2)}{paused ? ' · 일시정지' : ''}</span>
        </div>
        <canvas
          ref={canvasRef}
          className="result-canvas"
          data-testid="result-canvas"
          data-speed={mock.speed.toFixed(3)}
          data-count={mock.count}
          role="img"
          aria-label={`파티클 MOCK 미리보기, ${mock.count}개, 속도 ${mock.speed.toFixed(2)}`}
          onClick={() => onSelect(PARTICLES)}
          style={{ width: '100%', flex: 1, minHeight: 240, display: 'block', cursor: 'pointer', background: '#0b0b0d' }}
        />
        <button type="button" className="result-select" style={btn} aria-pressed={pSel} onClick={() => onSelect(PARTICLES)}>
          Particle Motion 노드 선택
        </button>
        {onAI && <div className="ai-function-group"><strong>생성과 움직임</strong><span>입자 수 · 속도</span><button type="button" onClick={() => onAI('particle-behavior')}>생성과 움직임 AI 조정</button></div>}
      </div>
      </FreePanel><FreePanel id="audio" title="오디오"><div className="result-audio" style={panel(related.audio)}>
        <div className="result-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span>오디오 (MOCK · 소리 없음)</span>
          <span>{Math.round(mock.carrier)} Hz · 레벨 {Math.round(level * 100)}%</span>
        </div>
        <svg
          className="result-audio-mock"
          data-testid="audio-mock"
          data-level={level.toFixed(3)}
          viewBox="0 0 200 80"
          preserveAspectRatio="none"
          role="img"
          aria-label={`오디오 MOCK 파형, 소리 없음, 레벨 ${Math.round(level * 100)}%`}
          style={{ width: '100%', flex: 1, minHeight: 160, background: '#0b0b0d' }}
        >
          <line x1="0" y1="30" x2="200" y2="30" stroke="#333" strokeWidth="0.5" />
          <polyline points={points} fill="none" stroke="#6cb6ff" strokeWidth="1" />
          {Array.from({ length: bars }, (_, i) => (
            <rect key={i} x={i * (200 / bars) + 0.5} y="66" width={200 / bars - 1} height="12"
              fill={i / bars < level ? '#6cb6ff' : '#262626'} />
          ))}
        </svg>
        <button type="button" className="result-select" style={btn} aria-pressed={aSel} onClick={() => onSelect(AUDIO)}>
          Audio FM 노드 선택
        </button>
        {onAI && <div className="ai-function-group"><strong>FM 음색</strong><span>반송파 주파수 · 변조 깊이</span><button type="button" onClick={() => onAI('audio-timbre')}>FM 음색 AI 조정</button></div>}
      </div>
    </FreePanel></section>
  )
}
