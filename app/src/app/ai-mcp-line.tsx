/**
 * AI-MCP-01(사용자 2026-11-18 23:06 "항상 MCP를 사용하게 해"): AI 짓기 카드 안 한 줄 — 이번 부름이 MCP로 무엇을 했나(쓸 수 있던 프로그램 ·
 * 못 쓴 이유 · 도구 호출 수 · 바깥에 지은 것). 데스크톱 desktop/ai-mcp.cjs의 기록을 그대로 보인다(지어내지 않음). 앱이 아니면(브라우저) 안 보임.
 */
import { useEffect, useState } from 'react'
import type { AiMcpReport } from './connections.ts'
import { mcpLineText } from './ai-mcp-report.ts'
import { aiApps } from './ai-apps.tsx'
import { appNotice } from './app-notice.ts'
import { AIRouteLine } from './ai-route-line.tsx'

/** UNDO-WHY-01: Blender 되돌리기가 거절됐으면 장면은 그대로 — '되돌린 장면을 작품에 남김'(onUndone)을 하지 않음(옛 실행본 답 = parts 없음 → 예전 그대로) */
const blenderBack = (u: { parts?: { app: string; ok: boolean }[] } | undefined) => !u?.parts || u.parts.every((x) => x.app !== 'blender' || x.ok)

/** onUndone: '바깥에 지은 것 되돌리기' 뒤 — 앱 안 Blender 장면이 MCP 전으로 돌아갔으면 그 장면을 작품에도(AI-BLEND-KEEP-01: 안 그러면 다시 열 때 떠 둔 사본의 AI 것이 돌아옴) */
export function AIMcpLine({ when, onUndone }: { when: number; onUndone?: () => Promise<unknown> }) {
  const [r, setR] = useState<AiMcpReport | null>(null)
  useEffect(() => {
    let live = true
    void window.creativeConnections?.aiMcpLast?.().then((x) => { if (!live) return; setR(x); if (x?.pdVerify?.length && x.pdVerify.at(-1)!.includes('실패')) appNotice(x.pdVerify.at(-1)!) }).catch(() => undefined) // PD-INTEG: Pd 소리 검사 실패는 알림으로도
    return () => { live = false }
  }, [when])
  const [maxNote, setMaxNote] = useState('')
  if (!r) return null
  const w = r.writes, can = r.used && !r.undone && !!w && !!(w.blender || w.td || w.max)
  // 11-19 PC: Max가 켜져 있어도 구조 다리 패치가 안 열려 있으면 못 씀 — 한 번 눌러 다리 패치 열기(이미 켜진 Max면 그 안에서 엶 · 사람 작품 패치는 안 엶)
  const picked = aiApps.picked(), maxOff = r.servers?.max && !r.servers.max.ok && !r.servers.max.off && (!picked || picked.includes('max')) && !!window.creativeConnections?.appRunStart // PICK-APPS-01: 안 고른 Max는 단추도 없음
  return <p className="muted" data-testid="ai-mcp-line">{mcpLineText(r)}
    {can && <> <button onClick={() => { void window.creativeConnections?.aiMcpUndo?.().then((u) => (blenderBack(u) ? onUndone?.() : undefined)).then(() => window.creativeConnections?.aiMcpLast?.()).then((x) => { if (x) setR(x) }) }}>바깥에 지은 것 되돌리기</button></>}
    {r.route && r.route.selectedRoute !== 'hybrid' && <AIRouteLine route={r.route} />}
    {maxOff && <> <button onClick={() => { void window.creativeConnections!.appRunStart!({ app: 'max' }).then((x) => setMaxNote(`Max: ${x.status === 'launching' ? '다리 패치 여는 중 — 붙으면 다시 만들게 하기' : x.status === 'not-installed' ? 'Max 못 찾음' : x.status}`)).catch((e: unknown) => setMaxNote(`Max: ${String(e instanceof Error ? e.message : e).slice(0, 60)}`)) }}>Max 다리 열기</button>{maxNote && <> {maxNote}</>}</>}
  </p>
}
