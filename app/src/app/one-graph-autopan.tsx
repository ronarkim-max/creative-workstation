/**
 * ONE-GRAPH-FIX: 하나로 보기에서 선을 잇는·옮기는 동안의 가장자리 밀기. React Flow 기본(autoPanOnConnect)을 끄고 대신 쓴다 —
 * 캔버스 안 가장자리 띠에서만 밀고(멀리 있는 단자에 닿는 힘은 그대로), 캔버스 밖에 놓아 취소하면 화면이 밀려 있지 않다(edgePan).
 * 놓는 순간(pointerup) 바로 멈춤: 바쁜 기계에서 놓은 뒤에도 몇 장 더 밀리던 것도 없앰.
 */
import { useEffect } from 'react'
import { useConnection, useStoreApi } from '@xyflow/react'
import { edgePan } from './one-graph-interact.ts'

export function EdgePan() {
  const on = useConnection((c) => c.inProgress)
  const api = useStoreApi()
  useEffect(() => {
    if (!on) return
    const dom = api.getState().domNode
    if (!dom) return
    let p: { x: number; y: number } | null = null, id = 0, live = true
    const move = (e: PointerEvent) => { p = { x: e.clientX, y: e.clientY } }
    const stop = () => { live = false; cancelAnimationFrame(id) }
    const tick = () => {
      if (!live) return
      if (p) {
        const r = dom.getBoundingClientRect(), s = api.getState()
        const [dx, dy] = edgePan(p.x - r.left, p.y - r.top, r.width, r.height, s.autoPanSpeed)
        if (dx || dy) void s.panBy({ x: dx, y: dy })
      }
      id = requestAnimationFrame(tick)
    }
    document.addEventListener('pointermove', move, true)
    document.addEventListener('pointerup', stop, true); document.addEventListener('pointercancel', stop, true)
    id = requestAnimationFrame(tick)
    return () => { stop(); document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', stop, true); document.removeEventListener('pointercancel', stop, true) }
  }, [on, api])
  return null
}
