// AI-MCP-01: 카드 한 줄은 데스크톱 기록을 그대로 — 못 쓴 프로그램은 이유와 함께, 바깥에 지은 것이 없으면 되돌리기를 부르지 않음
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mcpLineText, undoMcpToo } from './ai-mcp-report.ts'
import type { AiMcpReport } from './connections.ts'

const used: AiMcpReport = { used: true, servers: { blender: { ok: true, why: '', route: 'installed-mcp' }, td: { ok: false, why: 'TouchDesigner가 앱에 이어져 있지 않아요', route: '' }, max: { ok: true, why: '', route: 'installed-mcp' } }, calls: 5, writes: { blender: 2, max: 1, td: 0 } }

describe('AI-MCP-01 카드 줄', () => {
  afterEach(() => { delete (window as { creativeConnections?: unknown }).creativeConnections })
  it('쓴 프로그램·길·못 쓴 이유·도구 수·지은 것', () => {
    const t = mcpLineText(used)
    expect(t).toContain('앱 안 Blender ✓ · ')
    expect(t).not.toContain('(설치한 MCP)')
    expect(mcpLineText({ ...used, servers: { blender: { ok: true, why: '', route: 'direct' } } })).toContain('앱 안 Blender ✓(앱이 바로)')
    expect(t).toContain('TouchDesigner ✗ TouchDesigner가 앱에 이어져 있지 않아요')
    expect(t).toContain('도구 5번')
    expect(t).toContain('Blender 2번 고침 · Max 1개 더함')
    expect(mcpLineText({ used: false, why: '앱 안 Blender에 열린 3D 장면이 없어요' })).toBe('MCP 안 씀 — 앱 안 Blender에 열린 3D 장면이 없어요')
  })
  it('PK-18: 짓는 도중 실행기가 멈춰 사라진 쓰기는 고친 수에 안 넣고 따로 말함', () => {
    const t = mcpLineText({ used: true, servers: { blender: { ok: true, why: '', route: 'direct', down: '짓는 도중 …' } }, calls: 2, writes: { blender: 0, max: 0, td: 0 }, lost: { blender: 1 } })
    expect(t).not.toContain('Blender 1번 고침'); expect(t).toContain('Blender 실행기가 짓는 도중 멈춰 1번 고친 것이 사라짐')
    expect(mcpLineText({ used: true, servers: { blender: { ok: true, why: '', route: 'direct', down: '짓는 도중 …' } }, calls: 1, writes: { blender: 0, max: 0, td: 0 } })).toContain('짓는 도중 Blender 실행기가 멈췄음')
    expect(mcpLineText(used)).not.toContain('멈')
  })
  it('PC-CARD-01: off(이번 부름에서 뺀 것)는 줄에 안 씀 · pd·app은 사람 이름으로', () => {
    const t = mcpLineText({ used: true, servers: { blender: { ok: true, why: '', route: 'installed-mcp' }, pd: { ok: true, why: '', route: 'installed-mcp' }, app: { ok: true, why: '', route: 'installed-mcp' }, max: { ok: false, why: '이번에는 사람이 빼기로 골랐어요', route: '', off: true } }, calls: 3 })
    expect(t).toBe('MCP: 앱 안 Blender ✓ · 앱 안 Pd ✓ · 앱 안 노드 ✓ · 도구 3번')
  })
  it('실행 취소: 바깥에 지은 것이 있을 때만 데스크톱 되돌리기', async () => {
    const undo = vi.fn(async () => ({ status: 'applied', ok: true, detail: 'TD: 지움' }))
    ;(window as { creativeConnections?: unknown }).creativeConnections = { aiMcpLast: async () => used, aiMcpUndo: undo }
    expect(await undoMcpToo()).toBe('TD: 지움')
    ;(window as { creativeConnections?: unknown }).creativeConnections = { aiMcpLast: async () => ({ ...used, writes: { blender: 0, max: 0, td: 0 } }), aiMcpUndo: undo }
    expect(await undoMcpToo()).toBeNull()
    expect(undo).toHaveBeenCalledTimes(1)
  })
  it('PC-PART-01: Pd만 고쳤어도 카드 실행 취소가 되돌림 · 줄에 Pd 고친 수', async () => {
    const undo = vi.fn(async () => ({ status: 'applied', ok: true, detail: 'Pd: 부름 전 패치로' }))
    ;(window as { creativeConnections?: unknown }).creativeConnections = { aiMcpLast: async () => ({ used: true, calls: 2, writes: { blender: 0, max: 0, td: 0, pd: 2 } }), aiMcpUndo: undo }
    expect(await undoMcpToo()).toBe('Pd: 부름 전 패치로')
    expect(mcpLineText({ used: true, calls: 2, writes: { blender: 0, max: 0, td: 0, pd: 2 } })).toContain('Pd 2번 고침')
  })
  it('Pd 번호 맞추기(사용자 11-26 09:2x 답 4): 실패하면 줄에 이유 · 성공이면 아무 말 없음', () => {
    expect(mcpLineText({ used: true, calls: 1, writes: { blender: 0, max: 0, td: 0, pd: 1 }, pdResync: '번호 맞추기 실패 — 허브 답 없음' })).toContain('Pd 1번 고침 · 번호 맞추기 실패 — 허브 답 없음')
    expect(mcpLineText({ used: true, calls: 1, writes: { blender: 0, max: 0, td: 0, pd: 1 } })).not.toContain('번호 맞추기')
  })
})
