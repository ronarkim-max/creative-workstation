/**
 * #118 3단계 — 결과 화면에 입자 밀어내기 장을 그린다(결과의 그림 입력에 바로 이어진 것만).
 *  - WebGPU 길: 실행기(push-field-host)가 compute가 쓴 pos 버퍼를 그대로 캔버스 텍스처에 그리고 2D 결과 그림에 얹음(프레임마다 CPU 복사 없음).
 *  - CPU 길: 장부의 CPU 상태에서 실제로 돈 입자(ran개)만 점으로. GPU 상태를 CPU 배열인 척 하지 않는다.
 *  - 투영(ASSUMPTION I118-VIEW): 정면 직교 — 화면 가로 = X, 세로 = Y(위가 +), 상자 [−bound, bound]를 화면 전체에. Z는 GPU 길에서 밝기만.
 *  - 계산 길·상한·이유는 결과 화면 안내 줄(stage-push-note)과 data-push에 그대로(숨기지 않음).
 */
import type { Project } from '../model/types.ts'
import type { SimLive } from '../loop/sim-live.ts'
import { directResultPushIds } from '../loop/push-node.ts'
import { pushHostOf } from './push-field-host.ts'

export function paintPushFields(ctx: CanvasRenderingContext2D, book: SimLive, p: Project, el: HTMLElement, note: HTMLElement | null, w: number, h: number, dpr: number): void {
  const ids = directResultPushIds(p), host = pushHostOf(book), lines: string[] = [], tags: string[] = []
  for (const id of ids) {
    const e = book.pushes.get(id); if (!e) continue
    let drawn: string = (e.backend === 'webgpu' && host?.paint(id, ctx, w, h, dpr)) || 'none' // 'gpu' 캔버스 표시 · 'gpu-read' 그려서 읽어 얹기
    if (drawn === 'none' && e.backend === 'cpu' && e.cpu) {
      const b = e.settings.bound, pos = e.cpu.pos
      ctx.fillStyle = 'rgba(255,190,110,.9)'
      for (let i = 0; i < e.ran; i++) ctx.fillRect((pos[4 * i]! / b * 0.5 + 0.5) * w - 0.75, (0.5 - pos[4 * i + 1]! / b * 0.5) * h - 0.75, 1.5, 1.5)
      drawn = 'cpu'
    }
    lines.push(`${p.composition.nodes[id]?.label ?? id}: ${e.label}`)
    tags.push(`${id}:${e.backend}:${drawn}:${e.value.toFixed(4)}:${e.ran}:${e.gen}:${e.valueTick}`)
  }
  const tag = tags.join(',')
  if (el.dataset.push !== tag) el.dataset.push = tag
  if (note) { const text = lines.join(' · '); if (note.textContent !== text) note.textContent = text; note.hidden = !text }
}
