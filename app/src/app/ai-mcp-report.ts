/** AI-MCP-01: 카드 한 줄 글·바깥 되돌리기(화면 없는 도움 함수 — ai-mcp-line.tsx가 씀) */
import type { AiMcpReport } from './connections.ts'

const NAMES: Record<string, string> = { blender: '앱 안 Blender', td: 'TouchDesigner', max: 'Max' }
const ROUTE: Record<string, string> = { 'installed-mcp': '설치한 MCP', direct: '앱이 바로' }

export function mcpLineText(r: AiMcpReport): string {
  if (!r.used) return `MCP 안 씀 — ${r.why ?? '이유 모름'}`
  const per = Object.entries(r.servers ?? {}).map(([k, v]) => v.ok ? `${NAMES[k] ?? k}(${ROUTE[v.route] ?? v.route})` : `${NAMES[k] ?? k} 안 됨: ${v.why}`)
  const w = r.writes ?? { blender: 0, max: 0, td: 0 }
  const made = [w.blender && `Blender ${w.blender}번 고침`, w.td && `TD ${w.td}개 지음`, w.max && `Max ${w.max}개 더함`].filter(Boolean).join(' · ')
  return `MCP: ${per.join(' · ')} · 도구 ${r.calls ?? 0}번${made ? ` · ${made}` : ''}${r.undone ? ' · 되돌림' : ''}`
}

/** 카드의 '실행 취소' — 작품과 함께, 이번 부름이 바깥(앱 안 Blender·TD·Max)에 지은 것도 거꾸로 */
export async function undoMcpToo(): Promise<string | null> {
  const r = await window.creativeConnections?.aiMcpLast?.().catch(() => null)
  const w = r?.writes
  if (!r?.used || r.undone || !w || !(w.blender || w.td || w.max)) return null
  const u = await window.creativeConnections?.aiMcpUndo?.().catch((e: unknown) => ({ status: 'rejected', ok: false, detail: String(e) }))
  return u ? u.detail : null
}
