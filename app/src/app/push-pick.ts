/**
 * #118 남은 일 — 결과 화면 한 번 누름으로 밀어내기 장의 입자 하나를 고른다(result-stage pointerUp이 부름 — 기존 고르기 길에 한 줄로).
 *  - CPU 길: 장부 배열에서 바로(동기) → 같은 누름의 고르기에 들어감(애매하면 PICK-AMBIG 목록에도 — loop/pick-ambig.ts).
 *  - GPU 길: 그때만 GPU에서 그 조각(id·위치·속도)을 비동기로 읽고, 답이 오면 onPick으로 따로 알림. 바퀴·소리는 기다리지 않는다.
 *    그 사이 다른 것을 누르면(다음 누름) 늦은 답은 버린다(seq). 세대가 바뀌었으면 실행기가 버린다.
 */
import type { Project } from '../model/types.ts'
import type { SimLive } from '../loop/sim-live.ts'
import { directResultPushIds } from '../loop/push-node.ts'
import { pickPushCpu, pushClip, pushScreen, type PushPick } from '../loop/push-pick.ts'
import type { ObjectSelection } from '../loop/object.ts'
import { pushHostOf } from './push-field-host.ts'

let seq = 0
/** 시험·PC 실측용: 마지막 GPU 고르기(요청 시각·답 시각·결과) */
export const pushPickLog: { asked: number; answered: number | null; hit: boolean | null; stale: boolean }[] = []

/**
 * other = 같은 누름이 이미 다른 것(도형·입자)을 골랐나 — 그러면 밀어내기 입자는 안 고름(우선순위 I118-PICK-ORDER) · 이전 GPU 답도 버림.
 * 돌려줌: CPU 길에서 고른 것(없으면 null). GPU 길은 null을 돌려주고 답이 오면 onLate(고른 것만 담은 선택).
 */
export function pickPush(book: SimLive, p: Project, x: number, y: number, w: number, h: number, other: boolean, onLate: (sel: ObjectSelection) => void, radiusPx = 10): PushPick | null {
  const my = ++seq
  if (other) return null
  const cpu = pickPushCpu(book, p, x, y, w, h, radiusPx)
  if (cpu) return cpu.pick
  const host = pushHostOf(book); if (!host) return null
  for (const id of directResultPushIds(p)) {
    const e = book.pushes.get(id); if (!e || e.backend !== 'webgpu') continue
    const c = pushClip(x, y, w, h, radiusPx), log = { asked: performance.now(), answered: null as number | null, hit: null as boolean | null, stale: false }
    pushPickLog.push(log); if (pushPickLog.length > 20) pushPickLog.shift()
    const gen = e.gen, key = e.key
    void host.pick(id, gen, c.cx, c.cy, c.rx, c.ry).then((r) => {
      log.answered = performance.now(); log.hit = !!r
      if (my !== seq || !r) { log.stale = my !== seq; return }
      onLate({ particles: [], shapes: [], push: [{ nodeId: id, key, gen, id: r.id, tick: r.tick, backend: 'webgpu', pos: r.pos, vel: r.vel }] })
    })
    return null // 노드가 여럿이면 작품 순서의 첫 것(ASSUMPTION — 겹친 GPU 장의 애매함 목록은 아직)
  }
  return null
}

/** 고른 밀어내기 입자 강조: CPU 길은 지금 배열 자리에 고리 · GPU 길은 셰이더 강조(읽기 없음). data-push-pick에 무엇을 골랐는지 */
export function paintPushPicks(ctx: CanvasRenderingContext2D, book: SimLive, sel: ObjectSelection, el: HTMLElement, w: number, h: number): void {
  const host = pushHostOf(book), tags: string[] = [], chosen = new Map<string, number>()
  for (const x of sel.push ?? []) {
    const e = book.pushes.get(x.nodeId), live = !!e && e.gen === x.gen && e.key === x.key
    tags.push(`${x.nodeId}:${x.gen}:${x.id}:${x.backend}:${live ? 'live' : 'old'}`)
    if (!live) continue
    if (e!.backend === 'cpu' && e!.cpu && x.id < e!.ran) {
      const [sx, sy] = pushScreen(e!.cpu.pos[4 * x.id]!, e!.cpu.pos[4 * x.id + 1]!, e!.settings.bound, w, h)
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.stroke()
    } else if (e!.backend === 'webgpu') chosen.set(x.nodeId, x.id)
  }
  if (host) for (const id of host.runs.keys()) host.select(id, chosen.get(id) ?? null)
  const tag = tags.join(',')
  if ((el.dataset.pushPick ?? '') !== tag) { if (tag) el.dataset.pushPick = tag; else delete el.dataset.pushPick }
}
