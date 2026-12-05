/**
 * CMO-CAPS(사용자 11-25 18:18 결정 3) — 묶음(external-group) 걸음 'cm-ext': Code Mode run이 Max(우리 패치 안 cwai_ 물체)·TD(/cw_ai 안)에 더해 사람이 채택한 것.
 * where = { runId } — 화면은 **runId만** 보냄(이름·경로를 못 보냄): 데스크톱이 그 run이 채택한 것만 지우고 다시 읽어 확인(cw:cm-adopt 'undo-ext' · 신뢰 프레임만).
 *  - 앞으로(채택 때): 미리 보기에서 이미 Max·TD에 있음 → 됨.
 *  - 되돌리기(Ctrl+Z): 'undo-ext' → 확인되면 됨 · 남았거나 못 읽으면 unknown(되돌렸다고 말하지 않음).
 *  - 다시 실행: 지운 물체를 다시 지을 기록이 없음 → refused(정직하게 — cm-blender와 같은 꼴).
 */
import type { StepPort } from '../loop/external-group.ts'

type Adopt = { cmAdopt?: (p: { action: 'undo-ext'; runId: string }) => Promise<{ status?: string; detail?: string; error?: { detail?: string } }> } | undefined

export function cmExtPort(bridge: () => Adopt): StepPort {
  const undone = new Set<string>()
  return {
    async send(step, forward) {
      const runId = String(step.where.runId || '')
      if (forward) return undone.has(runId) ? { status: 'refused', detail: 'Max·TD 쪽 다시 실행은 못 해요(지운 것을 다시 지을 기록이 없음)' } : { status: 'applied', detail: 'Code Mode 후보가 Max·TD에 있음' }
      const f = bridge()?.cmAdopt
      if (!f) return { status: 'unknown', detail: '데스크톱이 답하지 않아요' }
      let r
      try { r = await f({ action: 'undo-ext', runId }) } catch (e) { return { status: 'unknown', detail: e instanceof Error ? e.message : String(e) } }
      if (r && r.status === 'ok') { undone.add(runId); return { status: 'applied', detail: r.detail || 'Max·TD: 이 run이 더한 것 지움(readback 확인)' } }
      return { status: r && r.status === 'rejected' ? 'refused' : 'unknown', detail: (r && (r.detail || r.error?.detail)) || 'Max·TD 되돌리기 답 없음' }
    },
    observe: async (step) => (undone.has(String(step.where.runId || '')) ? 'absent' : 'present'),
  }
}
