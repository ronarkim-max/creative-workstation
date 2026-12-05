/** 결과 화면(result-stage.tsx)의 2D 그리기 조각 — 파일 상한(arch-budget) 때문에 따로 뺌(동작은 그대로). */
import type { Project } from '../model/types.ts'
import { isShape } from '../loop/fragment.ts'
import { drawCube } from './cube.ts'
import { particlePos, shapeLayout, type ObjectSelection } from '../loop/object.ts'

/** 고른 물체 강조: 입자는 고리 + 첫 입자의 지나온 길, 3D 물체는 점선 원. */
export function drawSelection(ctx: CanvasRenderingContext2D, project: Project, sel: ObjectSelection, phase: number, width: number, height: number) {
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
export function drawShapes(ctx: CanvasRenderingContext2D, project: Project, spins: Map<string, number>, width: number, height: number) {
  const ids = project.composition.nodeOrder.filter((id) => isShape(project.composition.nodes[id]))
  ids.forEach((id, i) => {
    const node = project.composition.nodes[id]!, a = spins.get(id) ?? 0
    const size = (node.params.find((x) => x.id === 'size')?.base ?? 0.22) * Math.min(width, height) * 0.55
    const cx = width * (0.55 - i * 0.16), cy = height * 0.5
    drawCube(ctx, cx, cy, size, a)
  })
}
