/** AI-MCP-01: 카드 한 줄 글·바깥 되돌리기(화면 없는 도움 함수 — ai-mcp-line.tsx가 씀) */
import type { AiMcpReport } from './connections.ts'
import { aiApps } from './ai-apps.tsx'

const NAMES: Record<string, string> = { blender: '앱 안 Blender', td: 'TouchDesigner', max: 'Max', pd: '앱 안 Pd', app: '앱 안 노드' } // PC-CARD-01: 'pd'·'app'이 날 이름으로 보였음
const ROUTE: Record<string, string> = { 'installed-mcp': '설치한 MCP', direct: '앱이 바로' }

export function mcpLineText(r: AiMcpReport): string {
  if (!r.used) return `MCP 안 씀 — ${r.why ?? '이유 모름'}`
  // 11-19 사용자 "짧은 표현": 앱별 칩 한 줄(✓ = 이번에 씀 · ✗ = 못 씀과 짧은 이유). 길은 설치한 MCP가 기본, '앱이 바로'일 때만 덧붙임
  // PICK-APPS-01(사용자 11-21 14:31): 사람이 빼기로 고른 앱은 줄에 안 씀('못 씀'으로 보이지 않게)
  const picked = aiApps.picked() // off = 이번 부름에서 뺀 것(사람이 뺐거나, 동시 짓기에서 다른 부름이 맡음) — 안 씀
  const per = Object.entries(r.servers ?? {}).filter(([k, v]) => !v.off && (!picked || k === 'app' || picked.includes(k as never))).map(([k, v]) => v.ok ? `${NAMES[k] ?? k} ✓${v.route && v.route !== 'installed-mcp' ? `(${ROUTE[v.route] ?? v.route})` : ''}` : `${NAMES[k] ?? k} ✗ ${v.why}`)
  const w = r.writes ?? { blender: 0, max: 0, td: 0 }
  const made = [w.blender && `Blender ${w.blender}번 고침`, w.td && `TD ${w.td}개 지음`, w.max && `Max ${w.max}개 더함`, w.pd && `Pd ${w.pd}번 고침`].filter(Boolean).join(' · ')
  // PK-18: 짓는 도중 실행기가 멈춰 사라진 쓰기는 '고침'에 넣지 않고 따로(성공으로 치지 않음)
  const lost = r.lost?.blender ? ` · Blender 실행기가 짓는 도중 멈춰 ${r.lost.blender}번 고친 것이 사라짐` : Object.values(r.servers ?? {}).some((v) => v.down) ? ' · 짓는 도중 Blender 실행기가 멈췄음' : ''
  const pdv = r.pdVerify?.length ? ` · ${r.pdVerify.at(-1)}` : '' // PD-INTEG: 넣은 뒤 진짜 Pd 소리 검사
  const pdr = r.pdResync ? ` · ${r.pdResync}` : '' // 사용자 11-26 09:2x 답 4: 설치한 Pd MCP 번호 맞추기 실패(삼키지 않음)
  return `MCP: ${per.join(' · ')} · 도구 ${r.calls ?? 0}번${made ? ` · ${made}` : ''}${lost}${pdv}${pdr}${r.undone ? ' · 되돌림' : ''}`
}

/** 카드의 '실행 취소' — 작품과 함께, 이번 부름이 바깥(앱 안 Blender·TD·Max)에 지은 것도 거꾸로 */
export async function undoMcpToo(): Promise<string | null> {
  const r = await window.creativeConnections?.aiMcpLast?.().catch(() => null)
  const w = r?.writes
  if (!r?.used || r.undone || !w || !(w.blender || w.td || w.max || w.pd)) return null // PC-PART-01: Pd만 고친 부름도 되돌림(데스크톱 undoOne이 Pd를 앎)
  const u = await window.creativeConnections?.aiMcpUndo?.().catch((e: unknown) => ({ status: 'rejected', ok: false, detail: String(e) }))
  return u ? u.detail : null
}
