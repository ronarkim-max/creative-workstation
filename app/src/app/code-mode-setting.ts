/**
 * D5 / FC-10 과제별 라우터(사용자 2026-12-02 승인 — 정본 docs/working/spec/D1-D9_APPROVED_20261202.html D5): AI 길 고르기 Auto(기본) / Direct / Code Mode.
 * 예전 CM-08 '코드 모드(하이브리드) 켜기' 한 줄을 그대로 바꿈(같은 자리: 명령 검색(⌘K) '설정' 묶음 · 같은 기억 칸 · 같은 데스크톱 통로 cw:code-mode-set).
 * - Auto   = 데스크톱 라우터(desktop/cm-task-route.cjs — LLM 부름 없음)가 과제마다 Direct·Code Mode 중 하나를 골라 그 길 도구만 보임.
 * - Direct = 직접 도구만(예전 '꺼짐') · Code Mode = cm_* 도구만(쓰기는 후보 → 사람 채택).
 * - 예전에 끔으로 기억한 컴퓨터는 Direct 그대로(사람이 고른 것을 덮지 않음) · 예전 켬/기억 없음 = Auto.
 * - 다음 부름 한 번만 다른 길(AI 카드 단추 — ai-route-line.tsx)은 기억하지 않음(데스크톱 메모리).
 * - 환경변수(CW_CODE_MODE)는 Code Mode를 쓸 수 있게 할 뿐 길을 정하지 않음 — 줄 글이 그렇다고 말함.
 */
import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import type { PaletteCommand } from './command-palette.tsx'

export type RouteMode = 'auto' | 'direct' | 'code-mode'
const MODES: RouteMode[] = ['auto', 'direct', 'code-mode']
const KEY = 'cw.codeMode.v1'
type Desk = { on: boolean; mode?: RouteMode; next?: 'direct' | 'code-mode' | null; env: 'off' | 'hybrid-read' | 'hybrid-write'; effective: { hybrid: boolean; write: boolean } }
const read = (): RouteMode => {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as { on?: unknown; mode?: unknown }; return MODES.includes(v.mode as RouteMode) ? (v.mode as RouteMode) : v.on === false ? 'direct' : 'auto' } catch { return 'auto' }
}
let mode = read()
let desk: Desk | null = null, why = ''
const subs = new Set<() => void>()
let ver = 0
const bump = () => { ver++; subs.forEach((f) => f()) }
export const MODE_LABEL: Record<RouteMode, string> = { auto: 'Auto(과제마다 고름)', direct: 'Direct(직접 도구만)', 'code-mode': 'Code Mode(cm_* 도구만)' }

function send(next?: { mode: 'direct' | 'code-mode'; from?: string; fromRoute?: string } | null) {
  const c = typeof window !== 'undefined' ? window.creativeConnections : undefined
  if (!c?.codeModeSet) { desk = null; why = '데스크톱 앱이 아니에요(기억만 함)'; bump(); return Promise.resolve(null) }
  return c.codeModeSet(mode !== 'direct', mode, next).then((d) => { desk = d; why = ''; bump(); return d }, (e: unknown) => { desk = null; why = `데스크톱에 못 보냄: ${e instanceof Error ? e.message : String(e)}`; bump(); return null })
}

export const codeModeSetting = {
  /** 예전 호출자 호환: Direct가 아니면 true */
  get: () => mode !== 'direct',
  mode: () => mode,
  set(next: RouteMode | boolean) {
    mode = typeof next === 'boolean' ? (next ? 'auto' : 'direct') : next
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ on: mode !== 'direct', mode })) } catch { /* 저장 못 해도 이번 실행은 그대로 */ }
    bump(); return send()
  },
  /** AI 카드: 다음 AI 부름 한 번만 그 길(기억 안 함) — 앞 부름의 미채택 후보는 데스크톱이 건드리지 않음 */
  once(to: 'direct' | 'code-mode', from?: string, fromRoute?: string) { return send({ mode: to, ...(from ? { from } : {}), ...(fromRoute ? { fromRoute } : {}) }) },
  /** 앱 시작 때 한 번(기억한 값을 데스크톱에) */
  sync: () => send(),
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  version: () => ver,
  describe() { return { on: mode !== 'direct', mode, desk, why } },
}

const cycle = (m: RouteMode): RouteMode => MODES[(MODES.indexOf(m) + 1) % MODES.length] ?? 'auto'

/** 줄 글 — 지금 실제로 어느 길로 부르는가 */
export function codeModeText(): string {
  const { mode: m, desk: d, why: w } = codeModeSetting.describe()
  const cm = d ? (d.effective.write ? 'Code Mode 쓰기 후보까지' : d.effective.hybrid ? 'Code Mode 읽기만' : 'Code Mode 못 씀') : w || '확인 중'
  const env = d && d.env !== 'off' ? ` · 환경변수로 Code Mode 켜짐(${d.env === 'hybrid-write' ? '쓰기 포함' : '읽기'} — 길은 이 설정이 정함)` : ''
  const once = d && d.next ? ` · 다음 부름 한 번은 ${d.next === 'direct' ? 'Direct' : 'Code Mode'}` : ''
  const now = !d && w ? w : m === 'direct' ? '직접 도구만' : m === 'auto' ? `과제마다 Direct 또는 Code Mode(${cm.replace('Code Mode ', '')})` : cm
  return `AI 길: ${MODE_LABEL[m]} — 다음 AI 부름: ${now}${env}${once} · 누르면 ${MODE_LABEL[cycle(m)]}`
}

const synced = { done: false }
/** 명령 검색 '설정' 묶음의 한 줄(App이 넣음) — 누를 때마다 Auto → Direct → Code Mode */
export function useCodeModeCommand(icon: ReactNode): PaletteCommand {
  useSyncExternalStore(codeModeSetting.subscribe, codeModeSetting.version)
  useEffect(() => { if (!synced.done) { synced.done = true; void codeModeSetting.sync() } }, [])
  return {
    id: 'code-mode', group: '설정', icon,
    label: codeModeText(),
    keywords: ['code mode', 'codemode', '코드 모드', '코드모드', 'direct', 'auto', '라우터', 'router', 'ai 길', 'cm', 'ai', '설정'],
    run: () => { void codeModeSetting.set(cycle(codeModeSetting.mode())) },
  }
}
