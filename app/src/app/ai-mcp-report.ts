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
  return `MCP: ${per.join(' · ')} · 도구 ${r.calls ?? 0}번${made ? ` · ${made}` : ''}${lost}${pdv}${pdr}${undoneText(r)}`
}

/** UNDO-WHY-01(사용자 11-26 09:2x "코드로"): 되돌리기를 해 본 뒤의 줄 — 다 됐을 때만 '되돌림' · 거절·일부 실패면 그렇다고 + 앱마다 이유(데스크톱 글 그대로) */
function undoneText(r: AiMcpReport): string {
  if (!r.undone) return ''
  const u = r.undoResult
  if (!u || u.ok) return ' · 되돌림' // 옛 실행본 기록(undoResult 없음)은 예전 그대로
  return ` · ${u.partial ? '일부만 되돌림' : '되돌리지 못함'} — ${u.text}`
}

export type OutsideUndo = { ok: boolean; partial: boolean; text: string }

/** 카드의 '실행 취소' — 작품과 함께, 이번 부름이 바깥(앱 안 Blender·TD·Max·Pd)에 지은 것도 거꾸로. 돌려줌: 데스크톱 결과(바깥에 지은 것이 없으면 null) */
export async function undoMcpToo(): Promise<OutsideUndo | null> {
  const r = await window.creativeConnections?.aiMcpLast?.().catch(() => null)
  const w = r?.writes
  if (!r?.used || r.undone || !w || !(w.blender || w.td || w.max || w.pd)) return null // PC-PART-01: Pd만 고친 부름도 되돌림(데스크톱 undoOne이 Pd를 앎)
  const u = await window.creativeConnections?.aiMcpUndo?.().catch((e: unknown) => ({ status: 'rejected', ok: false, partial: false, detail: String(e) }))
  return u ? { ok: !!u.ok, partial: !!u.partial, text: u.detail } : null
}

/** UNDO-WHY-01: 카드 '실행 취소'는 앱 작품을 먼저 되돌리고 카드를 닫음 — 바깥 앱 되돌리기가 거절·일부 실패면 알림 글(앱 작품만 되돌았다고 · 이유). 다 됐으면 null */
export function undoOutsideNotice(u: OutsideUndo | null): string | null {
  if (!u || u.ok) return null
  return `앱 작품은 빈 작품으로 되돌렸어요 · 바깥 앱은 ${u.partial ? '일부만 되돌렸어요' : '되돌리지 못했어요'} — ${u.text}`
}
