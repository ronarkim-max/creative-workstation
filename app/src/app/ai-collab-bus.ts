import type { Project } from '../model/types.ts'
import { externalContext, type AIContext } from '../loop/ai-collab.ts'
import { structureStores } from '../loop/td-structure.ts'

/**
 * AI-COLLAB-01 입구 버스: 어디서든 같은 "AI에게"를 부르게(소품 끈을 App까지 늘이지 않음 — App.tsx 상한).
 *  · focus: 지금 고른 것의 문맥 만드는 함수(마지막으로 고른 곳이 이김) — 단축키 Ctrl+I가 이것을 엶
 *  · open: 단추가 바로 그 문맥으로 엶
 * 문맥은 열 때 그 순간 문서로 한 번 만든다(뒤 선택이 바뀌어도 열린 대상은 그대로 — 기존 AI 칸과 같은 규칙).
 */
export type ContextMaker = (doc: Project) => AIContext | null

let focus: { make: ContextMaker; where: string } | null = null
let request: { id: number; make: ContextMaker; where: string } | null = null
let seq = 0
const subs = new Set<() => void>()
const emit = () => { for (const s of subs) s() }

export const aiCollabBus = {
  /** 고른 것이 바뀔 때 부름(null = 그곳 선택이 풀림 — 그곳이 지금 초점일 때만 지움) */
  setFocus(where: string, make: ContextMaker | null) {
    if (make) focus = { make, where }
    else if (focus?.where === where) focus = null
    emit()
  },
  focus: () => focus,
  open(where: string, make: ContextMaker) { request = { id: ++seq, make, where }; emit() },
  /** 단축키: 지금 초점으로 엶 — 초점이 없으면 false */
  openFocus(): boolean { if (!focus) return false; request = { id: ++seq, make: focus.make, where: focus.where }; emit(); return true },
  request: () => request,
  take(id: number) { if (request?.id === id) { request = null; emit() } },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}

/** 단축키(Ctrl/⌘ + I) — 입력 칸 안에서도 동작(AI에게 묻는 것은 글을 바꾸지 않음) */
export const isAICollabKey = (e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; isComposing?: boolean }) =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !e.isComposing && e.key.toLowerCase() === 'i'

/** 외부 앱(TD·Blender) 단계 문맥 — 지금 받은 구조에서 그 단계를 찾아 상수 숫자 값만(식·드라이버는 덮어쓰지 않음) */
export function externalMaker(source: 'td' | 'blender', path: string) {
  return () => {
    const op = structureStores[source].get()?.structure.ops.find((o) => o.path === path)
    if (!op) return null
    return externalContext(source, op, (p, par) => { const v = structureStores[source].get()?.structure.ops.find((o) => o.path === p)?.pars.find((x) => x.name === par)?.value; return typeof v === 'number' ? v : null })
  }
}
