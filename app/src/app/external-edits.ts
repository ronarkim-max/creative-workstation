import { ExternalHistory, pickRedo, pickUndo, type ExternalChange } from '../loop/external-history.ts'
import type { DocumentStore } from '../model/history.ts'
import './connections.ts'

/** 이 실행 동안의 외부 값 바꾸기 기록(TD-WRITE). 앱의 실행 취소/다시 실행과 시간 순서로 섞인다. */
export const externalHistory = new ExternalHistory()

const send = (c: ExternalChange, value: number | boolean) =>
  window.creativeConnections?.tdSet?.({ path: c.path, par: c.par, value }) ?? Promise.resolve({ status: 'not-connected' as const })

/** TD 값 하나를 바꾸고(바꾸기 전 값을 기록) 결과를 돌려준다. */
export async function editTdValue(change: Omit<ExternalChange, 'at' | 'source'>): Promise<'sent' | 'not-connected'> {
  const c: ExternalChange = { ...change, source: 'td', at: Date.now() }
  const r = await send(c, c.after)
  if (r.status === 'sent') externalHistory.record(c)
  return r.status
}

/**
 * 앱 실행 취소/다시 실행 하나로: 작품 기록과 외부 기록 중 시간 순서로 고른다.
 * docUndone = 작품을 되돌린 시각들(다시 실행 순서용, 새 작품 변경이 생기면 비운다).
 */
export function makeUnifiedUndo(onError: (m: string) => void) {
  const docUndone: number[] = []
  const sync = (store: DocumentStore) => { const n = store.getHistory().future.length; if (docUndone.length > n) docUndone.splice(0, docUndone.length - n) }
  return {
    undo(store: DocumentStore) {
      sync(store)
      const which = pickUndo(store.getHistory().past.at(-1)?.timestamp, externalHistory.lastPastAt())
      if (which === 'doc') { const r = store.undo(); if (!r.ok) onError(r.error.message); else docUndone.push(Date.now()) }
      if (which === 'ext') { const c = externalHistory.undo(Date.now())!; void send(c, c.before) }
    },
    redo(store: DocumentStore) {
      sync(store)
      const which = pickRedo(store.getSnapshot().canRedo ? docUndone.at(-1) ?? 0 : undefined, externalHistory.lastUndoneAt())
      if (which === 'doc') { const r = store.redo(); if (!r.ok) onError(r.error.message); else docUndone.pop() }
      if (which === 'ext') { const c = externalHistory.redo()!; void send(c, c.after) }
    },
    /** 다음 실행 취소가 무엇인지(단추 설명용) */
    undoLabel(store: DocumentStore): string | undefined {
      const which = pickUndo(store.getHistory().past.at(-1)?.timestamp, externalHistory.lastPastAt())
      return which === 'ext' ? `TouchDesigner ${externalHistory.peekUndo()!.label}` : which === 'doc' ? store.getSnapshot().undoLabels[0] : undefined
    },
  }
}
