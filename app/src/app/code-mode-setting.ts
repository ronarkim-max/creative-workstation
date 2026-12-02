/**
 * CM-08 사용자 답(2026-11-26 13:3x "재벤치 뒤 결정 (권장)": 구독 한도 안에서 칸마다 3회 더 잰 뒤 다시 묻고, **그동안 설정 칸에 켜기 한 줄만 더한다(기본 끔)**).
 * RUST-ON-01(rust-engine-setting.ts)과 같은 꼴: 새 패널 없이 명령 검색(⌘K) '설정' 묶음의 한 줄.
 * - 기본 켬(CM-08 12-02 사용자 답 '과제별 라우터' — 라우터 설계 전까지 임시 · 이미 끔으로 기억한 컴퓨터는 끔 그대로). 이 컴퓨터에만 기억(localStorage — 작품 파일과 따로). 앱을 켤 때·바꿀 때 데스크톱(cm-setting.cjs)에 보냄.
 * - 켬 = 하이브리드(직접 MCP 도구 + Code Mode cm_* 도구 · 쓰기는 후보 → 사람 채택) — 다음 AI 부름부터.
 * - 환경변수(CW_CODE_MODE·CW_CODE_MODE_WRITE)는 그대로: 그것으로 켜져 있으면 줄 글이 그렇다고 말함(설정으로 끌 수 없음 — 정직하게).
 * - 데스크톱이 없으면(브라우저) 그렇다고 말하고 기억만.
 */
import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import type { PaletteCommand } from './command-palette.tsx'

const KEY = 'cw.codeMode.v1'
type Desk = { on: boolean; env: 'off' | 'hybrid-read' | 'hybrid-write'; effective: { hybrid: boolean; write: boolean } }
const read = (): boolean => { try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as { on?: unknown }; return v.on !== false } catch { return true } } // CM-08 임시 기본 켬: 끔으로 기억했을 때만 끔
let on = read()
let desk: Desk | null = null, why = ''
const subs = new Set<() => void>()
let ver = 0
const bump = () => { ver++; subs.forEach((f) => f()) }

function send() {
  const c = typeof window !== 'undefined' ? window.creativeConnections : undefined
  if (!c?.codeModeSet) { desk = null; why = '데스크톱 앱이 아니에요(기억만 함)'; bump(); return Promise.resolve(null) }
  return c.codeModeSet(on).then((d) => { desk = d; why = ''; bump(); return d }, (e: unknown) => { desk = null; why = `데스크톱에 못 보냄: ${e instanceof Error ? e.message : String(e)}`; bump(); return null })
}

export const codeModeSetting = {
  get: () => on,
  set(next: boolean) { on = next; try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ on })) } catch { /* 저장 못 해도 이번 실행은 그대로 */ } bump(); return send() },
  /** 앱 시작 때 한 번(기억한 값을 데스크톱에) */
  sync: () => send(),
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  version: () => ver,
  describe() { return { on, desk, why } },
}

/** CM-08(12-02): 기본값이 임시라는 것을 줄 글에 늘 보임 */
export const DEFAULT_NOTE = '기본 켬(임시·라우터 대기)'

/** 줄 글 — 지금 실제로 어느 모드로 부르는가 */
export function codeModeText(): string {
  const { on: o, desk: d, why: w } = codeModeSetting.describe()
  const now = d ? (d.effective.write ? '하이브리드(쓰기 후보까지)' : d.effective.hybrid ? '하이브리드(읽기만)' : '예전 길(직접 도구만)') : w || '확인 중'
  const env = d && d.env !== 'off' ? ` · 환경변수로 켜짐(${d.env === 'hybrid-write' ? '쓰기 포함' : '읽기'} — 설정으로 못 끔)` : ''
  return `코드 모드(하이브리드) ${o ? '켜짐' : '꺼짐'} — 다음 AI 부름: ${now}${env} · ${DEFAULT_NOTE} · 누르면 ${o ? '끄기' : '켜기'}`
}

const synced = { done: false }
/** 명령 검색 '설정' 묶음의 한 줄(App이 넣음) */
export function useCodeModeCommand(icon: ReactNode): PaletteCommand {
  useSyncExternalStore(codeModeSetting.subscribe, codeModeSetting.version)
  useEffect(() => { if (!synced.done) { synced.done = true; void codeModeSetting.sync() } }, [])
  return {
    id: 'code-mode', group: '설정', icon,
    label: codeModeText(),
    keywords: ['code mode', 'codemode', '코드 모드', '코드모드', '하이브리드', 'hybrid', 'cm', 'ai', '설정'],
    run: () => { void codeModeSetting.set(!codeModeSetting.get()) },
  }
}
