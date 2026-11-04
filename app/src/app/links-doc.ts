import { useSyncExternalStore } from 'react'
import type { Op } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import { defaultLinks, linksOf } from '../model/links.ts'
import type { ExternalLinks } from '../model/types.ts'
import { transaction } from './editing.ts'

/**
 * COMBINE-01: 잇기·합성은 작품 안(Project.links)에 있다. 화면 곳곳(구조 화면의 잇기 칸, 결과 화면 합성, 외부 연결 패널,
 * 중계기)이 "지금 열린 작품"을 읽고 명령으로 바꾼다. App이 지금 작품(A 원본/B 실험)을 알려 준다.
 */
let current: DocumentStore | null = null
const holders = new Set<() => void>()
export const activeDocument = {
  get: () => current,
  set(store: DocumentStore) { if (store === current) return; current = store; holders.forEach((f) => f()) },
  subscribe(f: () => void) { holders.add(f); return () => { holders.delete(f) } },
}

const EMPTY = defaultLinks()
let lastDoc: unknown = null, lastLinks: ExternalLinks = EMPTY
/** 지금 작품의 잇기·합성(바뀔 때만 새 값). */
export function currentLinks(): ExternalLinks {
  const doc = current?.getSnapshot().document
  if (!doc) return EMPTY
  if (doc !== lastDoc) { lastDoc = doc; lastLinks = linksOf(doc) }
  return lastLinks
}
const subscribeAll = (f: () => void) => {
  let off = current?.subscribe(f)
  const offHolder = activeDocument.subscribe(() => { off?.(); off = current?.subscribe(f); f() })
  return () => { off?.(); offHolder() }
}
export const useLinks = (): ExternalLinks => useSyncExternalStore(subscribeAll, currentLinks)
export const subscribeLinks = subscribeAll

/** 잇기·합성 바꾸기(작품 기록에 남아 실행 취소 가능). 실패하면 사람이 읽을 이유를 돌려준다. */
export function editLinks(ops: Op[], label: string, coalesceKey?: string): string | null {
  const store = current
  if (!store) return '작품이 열려 있지 않아요.'
  const r = store.dispatch(transaction(ops, label), coalesceKey ? { coalesceKey } : undefined)
  return r.ok ? null : r.error.message
}
