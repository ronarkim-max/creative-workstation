/**
 * CW-206 외부 실행 취소가 "결과 불명"일 때 (마스터 플랜 P2, 감사 Q-02 남은 것).
 * 실행 취소를 보냈는데 TD가 답하지 않으면(멈춤·끊김) 앱은 기록을 "되돌린 것"으로 옮긴다 — 실제로 TD가 되돌렸는지는 모른다.
 * 그 기록도 "확인 안 됨"이어야 하고, 다음 TD 구조에서 값을 보고 정리돼야 한다:
 *   값 = 바꾸기 전 → 실행 취소가 실제로 됐음(확인) · 값 = 바꾼 값 → 안 됐음(되돌린 것 목록에서 빼고 다시 "실행 취소할 것"으로).
 * 전에는 표시도 정리도 없어서, TD에는 바꾼 값이 남았는데 앱은 되돌렸다고 보이고, 다시 실행은 TD가 거절해(기대값 다름) 기록이 갇혔다.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { ExternalResult } from './connections.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { structureStores, type TdStructure } from '../loop/td-structure.ts'
import { editExternalValue, externalHistory, makeUnifiedUndo } from './external-edits.ts'

type Edit = { path: string; par: string; value: number | boolean; expect?: number | boolean }
let tdValue = 1
let answer: (e: Edit) => ExternalResult = () => ({ status: 'applied' })
const sent: Edit[] = []
const install = () => {
  ;(window as unknown as { creativeConnections: unknown }).creativeConnections = {
    tdSet: async (e: Edit) => {
      sent.push(e)
      const r = answer(e)
      if (r.status === 'applied') { if (e.expect !== undefined && e.expect !== tdValue) return { status: 'rejected', detail: 'changed in TouchDesigner since the app saw it' }; tdValue = e.value as number }
      return r
    },
  }
}
const structure = (v: number): TdStructure => ({ v: 1, root: '/cw_probe', ops: [{ path: '/cw_probe/c', name: 'c', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value0', label: 'v', value: v, mode: 'constant' }] }] })
const flush = () => new Promise((r) => setTimeout(r, 0))
afterEach(() => { delete (window as unknown as { creativeConnections?: unknown }).creativeConnections })

describe('CW-206 결과 불명인 외부 실행 취소', () => {
  it('답이 없던 실행 취소는 "확인 안 됨" — TD 값이 그대로(바꾼 값)면 실행 취소할 것으로 되돌아와 다시 실행 취소할 수 있다', async () => {
    install(); tdValue = 1; answer = () => ({ status: 'applied' })
    const store = createDocumentStore(createSeedProject())
    const errors: string[] = []
    const u = makeUnifiedUndo((m) => errors.push(m))
    expect((await editExternalValue('td', { path: '/cw_probe/c', par: 'value0', before: 1, after: 2, label: 'v' })).status).toBe('applied')
    expect(tdValue).toBe(2)
    // TD가 멈춰 답이 없음 — 실제로는 되돌리지 않았다
    answer = () => ({ status: 'unknown', detail: 'no answer in 3 s' })
    const realSet = (window as unknown as { creativeConnections: { tdSet: (e: Edit) => Promise<ExternalResult> } }).creativeConnections.tdSet
    ;(window as unknown as { creativeConnections: { tdSet: unknown } }).creativeConnections.tdSet = async (e: Edit) => { sent.push(e); return answer(e) } // 값 안 바뀜
    u.undo(store); await flush()
    expect(errors.at(-1)).toContain('결과 불명')
    expect(u.undoLabel(store)).toBeUndefined() // 앱은 되돌린 것으로 옮김(이 시점엔 모름)
    // 다음 구조: TD 값은 여전히 2 → 실행 취소가 안 됐음 → 다시 "실행 취소할 것"
    structureStores.td.set(structure(2)); await flush()
    expect(u.undoLabel(store)).toContain('v')
    // TD가 돌아오면 다시 실행 취소가 실제로 된다
    ;(window as unknown as { creativeConnections: { tdSet: unknown } }).creativeConnections.tdSet = realSet; answer = () => ({ status: 'applied' })
    u.undo(store); await flush()
    expect(tdValue).toBe(1)
    expect(errors.filter((m) => m.includes('못 했어요'))).toEqual([])
  })

  it('답이 없었지만 실제로는 되돌려졌으면(TD 값 = 바꾸기 전) 확인되고, 다시 실행이 된다', async () => {
    install(); tdValue = 1; answer = () => ({ status: 'applied' })
    const store = createDocumentStore(createSeedProject())
    const errors: string[] = []
    const u = makeUnifiedUndo((m) => errors.push(m))
    await editExternalValue('td', { path: '/cw_probe/c', par: 'value0', before: 1, after: 3, label: 'w' })
    const realSet = (window as unknown as { creativeConnections: { tdSet: (e: Edit) => Promise<ExternalResult> } }).creativeConnections.tdSet
    ;(window as unknown as { creativeConnections: { tdSet: unknown } }).creativeConnections.tdSet = async (e: Edit) => { tdValue = e.value as number; return { status: 'unknown' } } // 적용은 됐고 답만 없음
    u.undo(store); await flush()
    expect(tdValue).toBe(1)
    structureStores.td.set(structure(1)); await flush()
    expect(externalHistory.peekRedo()?.unconfirmed).toBeUndefined()
    ;(window as unknown as { creativeConnections: { tdSet: unknown } }).creativeConnections.tdSet = realSet
    u.redo(store); await flush()
    expect(tdValue).toBe(3)
    expect(errors.filter((m) => m.includes('못 했어요'))).toEqual([])
  })
})
