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
  it('실행 취소: 바깥에 지은 것이 있을 때만 데스크톱 되돌리기', async () => {
    const undo = vi.fn(async () => ({ status: 'applied', ok: true, detail: 'TD: 지움' }))
    ;(window as { creativeConnections?: unknown }).creativeConnections = { aiMcpLast: async () => used, aiMcpUndo: undo }
    expect(await undoMcpToo()).toBe('TD: 지움')
    ;(window as { creativeConnections?: unknown }).creativeConnections = { aiMcpLast: async () => ({ ...used, writes: { blender: 0, max: 0, td: 0 } }), aiMcpUndo: undo }
    expect(await undoMcpToo()).toBeNull()
    expect(undo).toHaveBeenCalledTimes(1)
  })
})
