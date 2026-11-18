/**
 * AI-MCP-01(사용자 2026-11-18 23:06 "항상 MCP를 사용하게 해"): AI 짓기 카드 안 한 줄 — 이번 부름이 MCP로 무엇을 했나(쓸 수 있던 프로그램 ·
 * 못 쓴 이유 · 도구 호출 수 · 바깥에 지은 것). 데스크톱 desktop/ai-mcp.cjs의 기록을 그대로 보인다(지어내지 않음). 앱이 아니면(브라우저) 안 보임.
 */
import { useEffect, useState } from 'react'
import type { AiMcpReport } from './connections.ts'
import { mcpLineText } from './ai-mcp-report.ts'

export function AIMcpLine({ when }: { when: number }) {
  const [r, setR] = useState<AiMcpReport | null>(null)
  useEffect(() => {
    let live = true
    void window.creativeConnections?.aiMcpLast?.().then((x) => { if (live) setR(x) }).catch(() => undefined)
    return () => { live = false }
  }, [when])
  if (!r) return null
  const w = r.writes, can = r.used && !r.undone && !!w && !!(w.blender || w.td || w.max)
  return <p className="muted" data-testid="ai-mcp-line">{mcpLineText(r)}
    {can && <> <button onClick={() => { void window.creativeConnections?.aiMcpUndo?.().then(() => window.creativeConnections?.aiMcpLast?.()).then((x) => { if (x) setR(x) }) }}>바깥에 지은 것 되돌리기</button></>}
  </p>
}
