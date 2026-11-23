/** MCP-UNDO-01(사용자 2026-11-08 "권장하는 대로"): MCP로 뒤에서 지은 것은 앱의 실행 취소 한 번으로 통째로 지우고, 다시 실행하면 다시 짓는다. 못 지은 것은 기록하지 않는다. */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { buildExternal, externalHistory, makeUnifiedUndo } from './external-edits.ts'

const calls: string[] = []
let built = false, buildAnswer: 'applied' | 'rejected' = 'applied'
const install = () => {
  ;(window as unknown as { creativeConnections: unknown }).creativeConnections = {
    mcpBuild: async ({ build }: { build: string }) => { calls.push(`build:${build}`); if (buildAnswer === 'applied') built = true; return { status: buildAnswer, detail: buildAnswer === 'applied' ? 'ok' : 'Blender off', ms: 5 } },
    mcpUndo: async ({ build }: { build: string }) => { calls.push(`undo:${build}`); built = false; return { status: 'applied', detail: 'removed' } },
  }
}
const flush = () => new Promise((r) => setTimeout(r, 0))
afterEach(() => { delete (window as unknown as { creativeConnections?: unknown }).creativeConnections })

describe('MCP-UNDO-01 뒤에서 짓기 되돌리기', () => {
  it('지으면 실행 취소 한 칸 → 실행 취소 = 그 짓기만 지움 → 다시 실행 = 다시 지음 · 실패한 짓기는 기록 안 함', async () => {
    install(); calls.length = 0; built = false; buildAnswer = 'applied'
    const store = createDocumentStore(createSeedProject()), errors: string[] = []
    const u = makeUnifiedUndo((m) => errors.push(m))
    const before = externalHistory.entries().length
    expect((await buildExternal('probe-test', 'blender', '시험 짓기 Blender')).status).toBe('applied')
    expect(built).toBe(true)
    expect(externalHistory.entries().length).toBe(before + 1)
    expect(u.undoLabel(store)).toContain('뒤에서 짓기: 시험 짓기 Blender')
    u.undo(store); await flush(); await flush()
    expect(calls).toEqual(['build:probe-test', 'undo:probe-test']); expect(built).toBe(false)
    u.redo(store); await flush(); await flush()
    expect(calls.at(-1)).toBe('build:probe-test'); expect(built).toBe(true)
    buildAnswer = 'rejected'
    const n = externalHistory.entries().length
    expect((await buildExternal('probe-test-td', 'td', '시험 짓기 TD')).status).toBe('rejected')
    expect(externalHistory.entries().length).toBe(n)
    expect(errors).toEqual([])
  })
})
