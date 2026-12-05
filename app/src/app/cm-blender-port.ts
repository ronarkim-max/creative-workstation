/**
 * CODE-MODE-HYBRID-01 CM-03 — 묶음(external-group) 걸음 'cm-blender': Code Mode run이 앱 안 Blender 사본에 쓴 것.
 * where = { entry: 사이드카 기록 번호(이 run의 첫 기록) } · before/after = 장면 지문(사이드카 'mcp log' hash).
 *  - 앞으로(채택 때): 쓰기는 미리 보기에서 이미 사본에 있음 → 지금 지문 = after일 때만 '됨'(그새 바뀌면 conflict — 덮지 않음).
 *  - 되돌리기(Ctrl+Z): 지금 지문 = after일 때만 'mcp revert <entry>'(실행 전 장면 사본을 다시 엶) → 답 지문 = before여야 '됨'.
 *    지문이 after도 before도 아니면 사람·다른 쪽이 바꾼 것 → conflict(덮지 않음, 엔진이 needs-person으로 알림).
 *  - 다시 실행: 사이드카는 실행 전 사본만 가지므로 Blender 쪽을 다시 할 수 없다 → refused(정직하게) — 엔진이 앞서 다시 한 걸음을 되돌림.
 * 화면이 보낼 수 있는 mcp 동작(status·log·revert·restore)만 씀 — 코드 실행(command)은 앱 본체만(blender-sidecar.cjs MCP_INTERNAL).
 * CMO-BTX(사용자 11-25 18:18 결정 2): where.pin이 있으면(run 체크포인트) 'mcp restore <pin>' — run 안에서 수백 번 바꿨어도 run 시작 장면으로 한 번에.
 *   (사용자 Ctrl+Z 한 번 = run 하나. 내부 변경 횟수와 무관 · 체크포인트가 없어졌으면 정직하게 refused)
 */
import type { StepPort } from '../loop/external-group.ts'
import type { SidecarReply, SidecarRequest } from '../loop/blend-sidecar.ts'

type Bridge = { blendRequest?: (r: SidecarRequest) => Promise<SidecarReply> } | undefined
const GEN = { work: 'cm-undo', seq: 0 }
let rid = 7_000_000

export function cmBlenderPort(bridge: () => Bridge): StepPort {
  const ask = async (r: { type: 'mcp'; action: 'log' } | { type: 'mcp'; action: 'revert'; entry: number } | { type: 'mcp'; action: 'restore'; pin: number }) => {
    const f = bridge()?.blendRequest
    if (!f) return null
    try { return await f({ id: ++rid, gen: GEN, ...r } as SidecarRequest) } catch { return null }
  }
  const hash = async (): Promise<string | undefined> => {
    const r = await ask({ type: 'mcp', action: 'log' })
    return r && r.ok && r.type === 'mcp' && typeof r.hash === 'string' ? r.hash : undefined
  }
  return {
    async send(step, forward) {
      const now = await hash()
      if (now === undefined) return { status: 'unknown', detail: '앱 안 Blender가 답하지 않아요' }
      if (forward) {
        if (now === step.after) return { status: 'applied', detail: 'Code Mode 후보가 Blender 사본에 있음' }
        if (now === step.before) return { status: 'refused', detail: 'Blender 쪽 다시 실행은 아직 못 해요(실행 전 장면 사본만 있음) — 원래 장면 그대로', now }
        return { status: 'conflict', detail: 'Blender 장면이 그새 바뀌었어요 — 덮지 않음', now }
      }
      if (now === step.before) return { status: 'applied', detail: 'Blender 쪽은 이미 원래 장면' }
      if (now !== step.after) return { status: 'conflict', detail: 'Blender 장면이 Code Mode 뒤에 바뀌어 되돌리지 않았어요(사람 작업 보호)', now }
      const pin = Number(step.where.pin)
      const r = Number.isInteger(pin) && pin > 0 ? await ask({ type: 'mcp', action: 'restore', pin }) : await ask({ type: 'mcp', action: 'revert', entry: Number(step.where.entry) })
      if (!r || !r.ok) return { status: 'refused', detail: `Blender 되돌리기 거절: ${r && !r.ok ? r.error : '답 없음'}` }
      const back = r.type === 'mcp' && typeof r.hash === 'string' ? r.hash : await hash()
      return back === step.before ? { status: 'applied', detail: 'Blender: 실행 전 장면(지문 확인)' } : { status: 'unknown', detail: '되돌렸지만 지문이 원래와 달라요', now: back }
    },
    observe: hash,
  }
}
