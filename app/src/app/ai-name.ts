/** 지금 고른 AI의 이름(2026-11-07 사용자: "클로드 골랐을 때는 이름에 맞게") — 버튼·알림·실행 취소 이름이 같은 이름을 쓴다.
 *  고르기(LocalModelPicker)가 바꾸고, 화면은 useAIName()으로 따라 바뀐다. 기본은 로컬(Ollama). */
import { useSyncExternalStore } from 'react'

let model = ''
const subs = new Set<() => void>()
export function aiNameOf(m: string): string {
  if (m === 'cli:claude') return 'Claude'
  if (m === 'cli:codex') return 'GPT'
  return '로컬 AI'
}
export const aiName = (): string => aiNameOf(model)
/** 주격 조사 — "Claude가", "GPT가", "로컬 AI가"(셋 다 "가"가 자연스럽게 읽힘) */
export const ga = (name: string): string => `${name}가`
export function setAIModel(m: string): void { if (m !== model) { model = m; subs.forEach((f) => f()) } }
export function useAIName(): string {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, aiName, aiName)
}
