/**
 * UX-MULTISELECT(사용자 2026-11-06 21:07): 익숙한 프로그램식 고르기 규칙 하나를 여러 목록이 같이 쓴다.
 * 클릭 = 그것만 · Ctrl(⌘)+클릭 = 하나씩 더하고 빼기 · Shift+클릭 = 기준에서 거기까지 전체(Ctrl+Shift는 더하기) · Ctrl+A = 전부.
 * 기존 동작(한 개 고르기)은 그대로 — 더하기만(목록마다 따로 만들지 않음).
 */
export interface ListSelection { selection: string[]; anchor: string | null }
export interface Mods { shift?: boolean; ctrl?: boolean }

export function nextSelection(order: readonly string[], current: ListSelection, id: string, mods: Mods = {}): ListSelection {
  if (!order.includes(id)) return current
  if (mods.shift) {
    const from = current.anchor !== null && order.includes(current.anchor) ? order.indexOf(current.anchor) : order.indexOf(id)
    const to = order.indexOf(id), [a, b] = from <= to ? [from, to] : [to, from]
    const range = order.slice(a, b + 1)
    const selection = mods.ctrl ? order.filter((x) => range.includes(x) || current.selection.includes(x)) : range
    return { selection, anchor: current.anchor ?? id }
  }
  if (mods.ctrl) {
    const has = current.selection.includes(id)
    return { selection: has ? current.selection.filter((x) => x !== id) : order.filter((x) => x === id || current.selection.includes(x)), anchor: id }
  }
  return { selection: [id], anchor: id }
}

export const selectAll = (order: readonly string[]): ListSelection => ({ selection: [...order], anchor: order[0] ?? null })
export const modsOf = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): Mods => ({ shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey })
