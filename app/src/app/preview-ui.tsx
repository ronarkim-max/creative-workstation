import { useEffect, useMemo, useRef } from 'react'
import { motionFromItem } from '../loop/fragment.ts'
import type { LibraryItem } from '../loop/library.ts'
import { PREVIEW_VARIANTS, previewCurve, previewFactor, type PreviewVariant } from '../loop/preview.ts'
import { drawCube } from './cube.ts'

const W = 160, H = 104, CURVE_W = 160, CURVE_H = 34

/**
 * 여러 방식 미리 보고 고르기: 같은 움직임을 세기·똑같이↔새롭게가 다른 방식으로 나란히 돌려 보여 준다.
 * 보기만 할 때는 작품이 바뀌지 않는다. 고르면 그 설정으로 꽂는다(Undo 1단계는 호출한 쪽에서 처리).
 * 후보는 규칙 기반이며 실제 AI가 아니고, 좋고 나쁨의 순위를 매기지 않는다.
 */
export function PreviewPicker({ item, onPick, onClose }: { item: LibraryItem; onPick: (variant: PreviewVariant) => void; onClose: () => void }) {
  const material = useMemo(() => motionFromItem(item), [item])
  const seconds = Math.max(1, material.samples.length / material.rate)
  const span = seconds * 2
  const curves = useMemo(() => PREVIEW_VARIANTS.map((v) => previewCurve(material, v, span)), [material, span])
  const top = useMemo(() => Math.max(1.5, ...curves.flat()), [curves])
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const root = useRef<HTMLElement>(null)
  useEffect(() => { root.current?.focus() }, [])
  useEffect(() => {
    let raf = 0, last = 0, clock = 0
    const spins = PREVIEW_VARIANTS.map(() => 0)
    const step = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now; clock += dt
      PREVIEW_VARIANTS.forEach((v, i) => {
        const el = canvases.current[i], ctx = el?.getContext('2d')
        if (!el || !ctx) return
        const factor = previewFactor(material, clock, v)
        spins[i] = spins[i]! + 0.8 * factor * dt * Math.PI * 2
        el.dataset.factor = factor.toFixed(3)
        ctx.fillStyle = '#08090c'; ctx.fillRect(0, 0, W, H)
        drawCube(ctx, W / 2, H / 2, 26, spins[i]!)
      })
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [material])
  const path = (values: readonly number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * CURVE_W).toFixed(1)},${(CURVE_H - 2 - (v / top) * (CURVE_H - 4)).toFixed(1)}`).join(' ')
  const baseline = (CURVE_H - 2 - (1 / top) * (CURVE_H - 4)).toFixed(1)
  return <section ref={root} className="preview-picker" role="dialog" aria-label="여러 방식 미리보기" tabIndex={-1} onContextMenu={(e) => e.stopPropagation()}
    onKeyDown={(e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      const n = Number(e.key), v = PREVIEW_VARIANTS[n - 1]
      if (v && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); onPick(v) }
    }}>
    <header><strong>여러 방식 미리 보기</strong><span className="muted" title={item.name}>{item.name}</span><button aria-label="미리보기 닫기" title="닫기 (Esc)" onClick={onClose}>×</button></header>
    <div className="preview-grid">
      {PREVIEW_VARIANTS.map((v, i) => <article key={v.id} className="preview-tile" aria-label={`방식 ${i + 1}: ${v.label}`}>
        <canvas ref={(el) => { canvases.current[i] = el }} width={W} height={H} data-testid={`preview-canvas-${v.id}`} role="img" aria-label={`${v.label} 미리보기`} />
        <svg className="preview-curve" width={CURVE_W} height={CURVE_H} viewBox={`0 0 ${CURVE_W} ${CURVE_H}`} role="img" aria-label={`${v.label}의 속도 변화`}>
          <line x1="0" x2={CURVE_W} y1={baseline} y2={baseline} stroke="currentColor" strokeOpacity=".25" strokeDasharray="3 3" />
          <path d={path(curves[i]!)} fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <div className="preview-text"><strong>{i + 1}. {v.label}</strong><span className="muted">{v.hint}</span><small className="muted">세기 {v.strength.toFixed(2)} · 새롭게 {v.novelty.toFixed(2)}</small></div>
        <button className="primary" aria-label={`꽂기: ${v.label}`} onClick={() => onPick(v)}>이걸로 꽂기 <kbd>{i + 1}</kbd></button>
      </article>)}
    </div>
    <p className="muted preview-note">보기만 할 땐 작품이 바뀌지 않아요 · 규칙 기반 후보(실제 AI 아님) · 좋고 나쁨 순서가 아니에요 · 숫자 1~4 / Esc</p>
  </section>
}
