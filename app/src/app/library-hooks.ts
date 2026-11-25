import { useCallback, useEffect, useRef, useState } from 'react'
import { loadFromBackend, pickBackend } from './library-backend.ts'
import { CAPTURE_LENGTHS, DEFAULT_CAPTURE_LENGTH, type CaptureLength } from '../loop/capture.ts'
import { LIBRARY_BACKUP_KEY, addExternal, addItem, readLibraryChecked, writeLibrary, type LibraryItem, type LibraryState } from '../loop/library.ts'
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

/** AI-EXT-01: AI 문맥이 읽는 지금 라이브러리(읽기만 — 화면이 연 라이브러리의 마지막 상태). 열기 전이면 null */
let libraryLatest: LibraryState | null = null
export const libraryNow = (): LibraryState | null => libraryLatest

/** 라이브러리 상태 + 저장. 저장 실패는 메시지로 알린다(조용히 잃지 않음). */
export function useLibrary() {
  // Q-05: 깨졌거나 읽지 못한 항목이 있으면 원래 기록을 따로 보관한 뒤에만 쓰기(덮어서 잃지 않게). 보관본이 이미 있으면 덮지 않음.
  const [first] = useState(() => {
    const s = store(), r = readLibraryChecked(s)
    if (!r.problem) return { state: r.state, warning: '' }
    let kept = false
    try { if (s && s.getItem(LIBRARY_BACKUP_KEY) === null) s.setItem(LIBRARY_BACKUP_KEY, r.problem.raw); kept = s?.getItem(LIBRARY_BACKUP_KEY) !== null } catch { kept = false }
    const what = r.problem.broken ? '라이브러리 기록을 읽을 수 없어요' : `라이브러리 항목 ${r.problem.dropped}개를 읽지 못했어요(모양이 달라요)`
    return { state: r.state, warning: kept ? `${what} · 원래 기록은 이 컴퓨터 저장소 "${LIBRARY_BACKUP_KEY}"에 그대로 보관했어요` : `${what} · 원래 기록을 따로 보관하지 못했어요 — 새로 잡으면 덮일 수 있어요` }
  })
  const [state, setState] = useState<LibraryState>(first.state)
  const [warning, setWarning] = useState(first.warning)
  // LIB-STORE-Q: 파일(데스크톱)·IndexedDB(브라우저)로. 읽기 전까지는 예전 localStorage 것으로 보이고, 읽으면 맞춘다.
  const [backend] = useState(() => pickBackend())
  const [where, setWhere] = useState<string>(backend ? '' : '이 컴퓨터 저장소(localStorage)')
  const phase = useRef<'loading' | 'ready' | 'blocked'>(backend ? 'loading' : 'ready')
  const latest = useRef(state)
  useEffect(() => { latest.current = state; libraryLatest = state }, [state])
  const dirty = useRef(false)
  const persist = useCallback((next: LibraryState) => {
    if (!backend) { const r = writeLibrary(store(), next); setWarning(r.ok ? '' : r.message); return }
    if (phase.current === 'loading') { dirty.current = true; return }
    if (phase.current === 'blocked') return
    void backend.write(JSON.stringify(next)).then((r) => setWarning(r.ok ? '' : r.message ?? '라이브러리를 쓰지 못했어요'))
  }, [backend])
  useEffect(() => {
    if (!backend) return
    let live = true
    void loadFromBackend(backend, latest.current).then((o) => {
      if (!live) return
      if (o.where) setWhere(o.where)
      if (o.kind === 'error') { phase.current = 'blocked'; setWarning(o.message); return }
      phase.current = o.kind === 'loaded' && o.blockWrites ? 'blocked' : 'ready'
      setState(o.state); latest.current = o.state
      if (o.kind === 'loaded' && o.note) setWarning(o.note)
      if (dirty.current && phase.current === 'ready') { dirty.current = false; persist(o.state) }
    })
    return () => { live = false }
  }, [backend, persist])
  const commit = useCallback((next: LibraryState) => {
    setState(next); latest.current = next
    persist(next)
  }, [persist])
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
  return { state, warning, commit, add, addExternal: addExt, where, backend: backend?.kind ?? 'local' }
}

