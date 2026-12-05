/**
 * ONE-GRAPH-UI: 하나로 보기의 손짓 → 편집(OneEdit) 바꾸기. 순수 함수(시험 가능) — 화면은 one-graph-view.tsx.
 * CW-906(포인터만인 조작엔 키보드 대안): 단자 단추에 초점 → Enter(집기) → 다른 단자 Enter(잇기) · Esc(놓기).
 * 고른 선이 있으면 단자 Enter = 그 선의 그 끝을 옮기기(retarget), Delete = 끊기.
 */
import type { End as OneEnd, OneEdit, OneGraph } from './one-graph-model.ts'

export type Pick = { end: OneEnd; dir: 'in' | 'out' }
export interface KeyState { pick: Pick | null; edge: string | null }
export const KEY0: KeyState = { pick: null, edge: null }
export type KeyAction =
  | { type: 'port'; end: OneEnd; dir: 'in' | 'out' }
  | { type: 'edge'; edge: string | null }
  | { type: 'escape' }
  | { type: 'delete' }

/** 결과: 새 상태 + 내보낼 편집(있으면) */
export function keyStep(g: OneGraph, s: KeyState, a: KeyAction): { state: KeyState; edit?: OneEdit } {
  switch (a.type) {
    case 'escape': return { state: KEY0 }
    case 'edge': return { state: { pick: null, edge: a.edge } }
    case 'delete': return s.edge ? { state: KEY0, edit: { type: 'disconnect', edge: s.edge } } : { state: s }
    case 'port': {
      // 선을 고른 채 단자를 누르면: 그 단자와 같은 방향의 끝을 그 단자로 옮김
      if (s.edge && !s.pick) {
        const e = g.edges.find((x) => x.id === s.edge)
        if (!e) return { state: KEY0 }
        const ed = retargetEdit(g, e.id, a.dir === 'out' ? a.end : e.from, a.dir === 'in' ? a.end : e.to)
        return ed ? { state: KEY0, edit: ed } : { state: s }
      }
      if (!s.pick) return { state: { pick: { end: a.end, dir: a.dir }, edge: null } }
      if (same(s.pick.end, a.end)) return { state: KEY0 } // 같은 단자 다시 = 놓기
      if (s.pick.dir === a.dir) return { state: { pick: { end: a.end, dir: a.dir }, edge: null } } // 같은 방향 = 집은 것 바꾸기
      const from = s.pick.dir === 'out' ? s.pick.end : a.end, to = s.pick.dir === 'out' ? a.end : s.pick.end
      return { state: KEY0, edit: { type: 'connect', from, to } }
    }
  }
}
export const same = (a: OneEnd, b: OneEnd) => a.node === b.node && a.port === b.port

/** 선 끝 옮기기(끌기 onReconnect · 키보드): 옛 선 + 새 양 끝 → 바뀐 한 끝만 retarget. 같으면 없음 · 두 끝이 다 바뀌면(한 손짓으로는 없음) 없음. */
export function retargetEdit(g: OneGraph, edgeId: string, from: OneEnd, to: OneEnd): OneEdit | null {
  const e = g.edges.find((x) => x.id === edgeId)
  if (!e) return null
  const f = same(e.from, from), t = same(e.to, to)
  if (f && t) return null
  if (!f && !t) return null
  return f ? { type: 'retarget', edge: edgeId, end: 'to', to } : { type: 'retarget', edge: edgeId, end: 'from', to: from }
}

/** 핸들 id ↔ 단자 id(방향을 붙여 같은 이름의 입출력이 겹치지 않게) */
export const handleOf = (dir: 'in' | 'out', port: string) => `${dir}:${port}`
export const portOfHandle = (h: string | null | undefined) => (h ? h.replace(/^(in|out):/, '') : '')

/**
 * 잇는 중 가장자리 밀기(ONE-GRAPH-FIX): 캔버스 **안** 가장자리 띠(band px)에 손이 있을 때만 그쪽으로 화면을 민다(멀리 있는 단자까지 끌어 잇기).
 * 캔버스 **밖**으로 나가면 = 놓아서 취소하려는 뜻이라 밀지 않는다 — React Flow 기본 autoPanOnConnect는 밖에서도 가장 빠르게 밀어서,
 * 밖에 놓아 취소한 뒤 화면이 시간(그린 장 수)에 따라 아무만큼 밀려 있고, 가장자리 가까이 간 단자가 손 밑에서 빠져나갔다.
 * x·y = 캔버스 왼쪽 위 기준 손 위치 · 답 = 이번 장에 옮길 화면 [dx, dy](React Flow panBy 방향: 왼쪽 가장자리 → +x).
 */
export function edgePan(x: number, y: number, w: number, h: number, speed = 15, band = 40): [number, number] {
  if (!(x >= 0 && y >= 0 && x <= w && y <= h)) return [0, 0]
  const v = (p: number, size: number) => p < band ? (band - p) / band : p > size - band ? -(p - (size - band)) / band : 0
  return [v(x, w) * speed, v(y, h) * speed]
}
