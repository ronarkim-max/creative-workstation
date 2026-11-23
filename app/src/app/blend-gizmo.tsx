/**
 * VIEW3D-04: 3D 화면의 손잡이(마우스만으로 고치기) — 옮기기 화살 · 돌리기 고리(X/Y/Z) · 크기 상자(축) + 균일 크기 고리 · 도구 고르기 단추.
 * 그리기만(계산 = blend-multi.ts). 잡기·끌기·놓기는 부모(blend-viewport.tsx)가 받아 미리보기·확정.
 */
import type { Axis, TransformKind } from './blend-orbit.ts'
import type { GizmoShape, GizmoTool, Via } from './blend-multi.ts'

const AX_COLOR: Record<Axis, string> = { x: '#f0606c', y: '#8fd45a', z: '#5b9cf5' }
type PE = React.PointerEvent<SVGElement>
export interface GizmoProps {
  shape: GizmoShape; W: number; H: number; big: boolean
  /** 지금 끄는 손잡이(굵게) */ active: { kind: TransformKind; axis: Axis | null } | null
  onGrab: (kind: TransformKind, axis: Axis | null, e: PE, via?: Via | 'ring') => void
  onMove: (e: PE) => void; onUp: (e: PE) => void
}
export function BlendGizmo({ shape: s, W, H, big, active, onGrab, onMove, onUp }: GizmoProps) {
  const on = (k: TransformKind, a: Axis | null) => active?.kind === k && active.axis === a
  const h = (k: TransformKind, a: Axis | null, via?: Via | 'ring') => ({ onPointerDown: (e: PE) => onGrab(k, a, e, via), onPointerMove: onMove, onPointerUp: onUp, style: { cursor: 'pointer' } as const })
  const b = big ? 6 : 4.5
  return <svg className="blend-gizmo" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-label="손잡이(끌기): 화살 = 옮기기 · 고리 = 돌리기 · 상자 = 크기">
    {s.rings.map(({ a, pts }) => { const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + (pts.length === 64 ? 'Z' : ''), m = pts[Math.floor(pts.length / 8)]!
      return <g key={`r${a}`} role="button" aria-label={`${a.toUpperCase()}축 둘레로 돌리기(끌기)`} data-testid={`blend-ring-${a}`} data-at={`${m.x.toFixed(1)},${m.y.toFixed(1)}`} {...h('rotate', a, 'ring')}>
        <path d={d} fill="none" stroke={AX_COLOR[a]} strokeWidth={on('rotate', a) ? 4 : 2} /><path d={d} fill="none" stroke="transparent" strokeWidth={14} /></g> })}
    {s.uniform > 0 && s.boxes.length > 0 && s.arrows.length === 0 && <g role="button" aria-label="전체 크기(끌기)" data-testid="blend-scale-all" data-at={`${(s.o.x + s.uniform).toFixed(1)},${s.o.y.toFixed(1)}`} {...h('scale', null)}>
      <circle cx={s.o.x} cy={s.o.y} r={s.uniform} fill="none" stroke="#e8e8ee" strokeWidth={on('scale', null) ? 3.5 : 1.8} /><circle cx={s.o.x} cy={s.o.y} r={s.uniform} fill="none" stroke="transparent" strokeWidth={14} /></g>}
    {s.boxes.map(({ a, tip, via }) => <g key={`s${a}`} role="button" aria-label={`${a.toUpperCase()}축 크기(끌기)`} data-testid={`blend-scale-${a}`} data-tip={`${tip.x.toFixed(1)},${tip.y.toFixed(1)}`} {...h('scale', a, via)}>
      <line x1={s.o.x} y1={s.o.y} x2={tip.x} y2={tip.y} stroke={AX_COLOR[a]} strokeWidth={on('scale', a) ? 4 : 2} strokeLinecap="round" strokeDasharray={s.arrows.length ? '3 3' : undefined} />
      <rect x={tip.x - b} y={tip.y - b} width={b * 2} height={b * 2} fill={AX_COLOR[a]} stroke="#10131a" /><circle cx={tip.x} cy={tip.y} r={13} fill="transparent" /></g>)}
    {s.arrows.map(({ a, tip }) => <g key={`m${a}`} role="button" aria-label={`${a.toUpperCase()}축으로 옮기기(끌기)`} data-testid={`blend-gizmo-${a}`} data-tip={`${tip.x.toFixed(1)},${tip.y.toFixed(1)}`} {...h('move', a)}>
      <line x1={s.o.x} y1={s.o.y} x2={tip.x} y2={tip.y} stroke={AX_COLOR[a]} strokeWidth={on('move', a) ? 4 : 2.5} strokeLinecap="round" />
      <circle cx={tip.x} cy={tip.y} r={big ? 7 : 5} fill={AX_COLOR[a]} /><circle cx={tip.x} cy={tip.y} r={14} fill="transparent" /></g>)}
    <circle cx={s.o.x} cy={s.o.y} r={3.5} fill="#ffb347" stroke="#201405" />
  </svg>
}

const TOOLS: { id: GizmoTool; text: string; tip: string }[] = [
  { id: 'move', text: '옮기기', tip: '화살을 끌어 옮기기(글쇠 G)' }, { id: 'rotate', text: '돌리기', tip: '고리를 끌어 돌리기(글쇠 R)' },
  { id: 'scale', text: '크기', tip: '상자를 끌어 그 축만 · 흰 고리를 끌어 전체 크기(글쇠 S)' }, { id: 'all', text: '모두', tip: '화살·고리·상자를 한꺼번에' },
]
export function GizmoTools({ tool, onTool }: { tool: GizmoTool; onTool: (t: GizmoTool) => void }) {
  return <div className="blend-tools3d" role="group" aria-label="손잡이 고르기">
    {TOOLS.map((t) => <button key={t.id} aria-pressed={tool === t.id} data-testid={`blend-tool-${t.id}`} title={t.tip} onClick={() => onTool(t.id)}>{t.text}</button>)}
  </div>
}
