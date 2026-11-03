const CUBE: [number, number, number][] = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]
const CUBE_EDGES: [number, number][] = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]

/** 3D 물체(MOCK): 회전하는 와이어 정육면체를 그린다. 결과 화면과 여러 방식 미리보기가 같이 쓴다. */
export function drawCube(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, a: number, color = 'rgba(255,196,120,.9)', lineWidth = 1.5): void {
  const pts = CUBE.map(([x, y, z]) => {
    const x1 = x * Math.cos(a) - z * Math.sin(a), z1 = x * Math.sin(a) + z * Math.cos(a)
    const y1 = y * Math.cos(a * 0.6) - z1 * Math.sin(a * 0.6), z2 = y * Math.sin(a * 0.6) + z1 * Math.cos(a * 0.6)
    const k = 3 / (4 + z2)
    return [cx + x1 * size * k, cy + y1 * size * k] as const
  })
  ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.beginPath()
  for (const [p, q] of CUBE_EDGES) { ctx.moveTo(pts[p]![0], pts[p]![1]); ctx.lineTo(pts[q]![0], pts[q]![1]) }
  ctx.stroke()
}
