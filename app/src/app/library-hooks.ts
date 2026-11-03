import { useCallback, useState } from 'react'
import { CAPTURE_LENGTHS, DEFAULT_CAPTURE_LENGTH, type CaptureLength } from '../loop/capture.ts'
import { addExternal, addItem, readLibrary, writeLibrary, type LibraryItem, type LibraryState } from '../loop/library.ts'
import type { ExternalItem } from '../loop/external-fragment.ts'

const LENGTH_KEY = 'cw.capture-length.v1'
const store = (): Storage | null => { try { return window.localStorage } catch { return null } }

export function readCaptureLength(): CaptureLength {
  try {
    const v = Number(store()?.getItem(LENGTH_KEY))
    return (CAPTURE_LENGTHS as readonly number[]).includes(v) ? (v as CaptureLength) : DEFAULT_CAPTURE_LENGTH
  } catch { return DEFAULT_CAPTURE_LENGTH }
}
export function writeCaptureLength(v: CaptureLength): void { try { store()?.setItem(LENGTH_KEY, String(v)) } catch { /* 선택 기억 실패는 작업을 막지 않는다 */ } }

/** 라이브러리 상태 + 저장. 저장 실패는 메시지로 알린다(조용히 잃지 않음). */
export function useLibrary() {
  const [state, setState] = useState<LibraryState>(() => readLibrary(store()))
  const [warning, setWarning] = useState('')
  const commit = useCallback((next: LibraryState) => {
    setState(next)
    const r = writeLibrary(store(), next)
    setWarning(r.ok ? '' : r.message)
  }, [])
  const add = useCallback((item: LibraryItem): string | null => {
    const next = addItem(state, item)
    if ('error' in next) return next.error
    commit(next); return null
  }, [state, commit])
  const addExt = useCallback((item: ExternalItem): string | null => {
    const next = addExternal(state, item)
    if ('error' in next) return next.error
    commit(next); return null
  }, [state, commit])
  return { state, warning, commit, add, addExternal: addExt }
}

