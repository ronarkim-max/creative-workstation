import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { aiBuild } from './ai-build-progress.ts'
import { keepPreviousVersionsAll } from './version-autosave.ts'
import { AUTOSAVE_DELAY_MS, AUTOSAVE_KEY, PREVIOUS_KEY, autosaveDelay, autosaveText, clearAutosave, crashLine, newerRecord, parseAutosave, readAutosave, writeAutosave, type AutosaveRead } from './recovery.ts'

const store = (): Storage | null => { try { return window.localStorage } catch { return null } }
const time = (at: number) => new Date(at).toLocaleString()
/** 지금 시각(이벤트·효과 안에서만 부름) */
const now = () => Date.now()
/** AUTOSAVE-DISK-01: 데스크톱이면 자동 저장 파일 다리(브라우저는 없음 — 지금 그대로 이 컴퓨터 저장소만) */
const diskApi = () => window.creativeConnections?.autosaveDisk
type Slot = 'autosave' | 'previous'
const readDisk = (slot: Slot): Promise<{ rec: AutosaveRead; broken: number }> => {
  const d = diskApi(); if (!d) return Promise.resolve({ rec: null, broken: 0 })
  return d({ action: 'read', slot }).then((r) => r.status === 'ok' ? { rec: parseAutosave(r.text), broken: r.broken } : { rec: null, broken: r.status === 'none' ? r.broken : 0 }, () => ({ rec: null, broken: 0 }))
}

/**
 * PROJECT-RECOVERY-01 (Q-03): 원래 작품의 저장 안 된 변경 추적 · 자동 저장 · 바꾸기 전 확인 · 다시 켰을 때 복구.
 * replace = 다른 작품으로 바꾸는 앱의 길(지금 작업은 이 안에서 "직전 작업"으로 따로 남김).
 */
export function useProjectSafety(original: DocumentStore, replace: (p: Project) => DocumentStore | null | void, save: () => boolean, onRestored?: (doc: Project, from: 'recovery' | 'previous', store: DocumentStore | null) => void) {
  const committed = useSyncExternalStore(original.subscribe, original.getCommittedState)
  // 파일로 저장했거나 새로 시작/열었을 때의 판(이 판과 다르면 저장 안 된 변경). rev -1 = 복구한 작업(아직 파일 아님).
  // doc: 그 판의 작품(참조). 실행 취소로 그 작품에 정확히 돌아오면(판 번호는 늘어도) 바뀐 것이 없음 — 11-19 PC: 첫 짓기 카드의 '실행 취소(빈 작품으로)' 뒤
  // 다시 '만들게 하기'를 누르면 빈 작품인데도 '저장하지 않은 변경(3번 바꿈)'을 물었음
  const [clean, setClean] = useState<{ store: DocumentStore; rev: number; doc: Project | null }>({ store: original, rev: committed.revision, doc: committed.document })
  const same = clean.store === original && clean.rev >= 0 && clean.doc === committed.document
  const dirty = clean.store !== original ? false : committed.revision !== clean.rev && !same
  const changes = clean.store === original && clean.rev >= 0 && !same ? Math.max(0, committed.revision - clean.rev) : 0
  if (clean.store !== original) setClean({ store: original, rev: committed.revision, doc: committed.document }) // 새 작품으로 바뀜 = 깨끗한 출발(복구는 아래에서 rev -1로)
  const [warning, setWarning] = useState('')
  // 다시 켰을 때: 저장 안 된 작업이 남아 있으면 묻는다(정할 때까지 자동 저장이 그것을 덮지 않음)
  const [recovery, setRecovery] = useState<AutosaveRead>(() => { const s = store(); const r = s ? readAutosave(s) : null; return r && (!r.ok || r.dirty) ? r : null })
  const [hasPrevious, setHasPrevious] = useState(() => { const s = store(); const r = s ? readAutosave(s, PREVIOUS_KEY) : null; return !!r?.ok })
  const pendingRecovery = useRef(recovery)
  // WIN-KIT-01 · CW-203: 시험 기록이 켜진 실행본이면 켤 때 복구 물음이 나왔는지 남김(꺼졌으면 다리가 아무것도 쓰지 않음 · 작품 내용·이름은 남기지 않음)
  useEffect(() => { const r = pendingRecovery.current; void window.creativeConnections?.deviceNote?.({ kind: 'recovery-probe', prompt: r !== null, ok: r ? r.ok : null, dirty: r && r.ok ? r.dirty : null, nodes: r && r.ok ? r.document.composition.nodeOrder.length : null })?.catch(() => undefined) }, [])
  useEffect(() => { pendingRecovery.current = recovery }, [recovery])
  // CRASH-REC-01: main이 죽은 화면을 다시 띄운 것이면 그 까닭을 기존 복구 알림(남은 작업이 있으면) 또는 알림 줄(없으면)에 한 줄로 — 새 화면 없음
  const [crash, setCrash] = useState<{ reason: string; times: number } | null>(null)
  useEffect(() => { void window.creativeConnections?.crashNote?.()?.then((n) => { if (n && typeof n.reason === 'string') setCrash({ reason: n.reason, times: Number(n.times) || 1 }) }, () => undefined) }, [])
  // 처음 안 쓴 바뀜이 생긴 시각 — 계속 바뀌어도 AUTOSAVE_MAX_WAIT_MS 안에 한 번은 씀(CRASH-REC-01)
  const pendingSince = useRef<number | null>(null)
  // AUTOSAVE-DISK-01: 복구 물음에 이미 답했는지(디스크 답이 늦게 와도 다시 묻지 않게) · 디스크의 직전 작업(이 컴퓨터 저장소보다 새로울 때)
  const answered = useRef(false)
  const diskPrevious = useRef<AutosaveRead>(null)
  /** 자동 저장 한 번 = 이 컴퓨터 저장소 + (데스크톱) 앱 데이터 폴더 파일. 돌려줌: 이 컴퓨터 저장소 실패 알림(없으면 null) — 디스크 결과는 나중에 알림 줄로 */
  const persist = (slot: Slot, project: Project, dirty: boolean, at: number): string | null => {
    const text = autosaveText(project, dirty, at), s = store()
    const w = s ? writeAutosave(s, project, dirty, at, slot === 'autosave' ? AUTOSAVE_KEY : PREVIOUS_KEY, text) : '이 컴퓨터 저장소를 쓸 수 없어요 · 파일로 저장해 두세요'
    const d = diskApi(); if (!d) return w
    void d({ action: 'write', slot, at, text }).then((r) => {
      if (r.status === 'written') { if (w) setWarning(`이 컴퓨터 저장소에는 자동 저장하지 못했지만 앱 데이터 폴더(autosave)의 파일에는 남겼어요 · 그래도 파일로 저장해 두세요`); return }
      const why = r.status === 'too-big' ? `작품이 ${Math.round(r.bytes / 1048576)} MB로 파일 한도 ${Math.round(r.max / 1048576)} MB를 넘음` : 'detail' in r ? r.detail : r.status
      setWarning(w ? `${w} · 앱 데이터 폴더 파일에도 쓰지 못했어요(${why})` : `자동 저장 파일을 쓰지 못했어요(${why}) · 이 컴퓨터 저장소에는 남아 있어요`)
    }, () => undefined)
    return w
  }
  // 데스크톱: 다시 켰을 때 디스크 파일도 본다 — 이 컴퓨터 저장소가 비었거나 더 오래됐으면 디스크 것을 복구 후보로(깨진 저장소 기록은 그대로 먼저 보임)
  useEffect(() => {
    if (!diskApi()) return
    let live = true
    void Promise.all([readDisk('autosave'), readDisk('previous')]).then(([a, p]) => {
      if (!live) return
      const s = store()
      const local = s ? readAutosave(s) : null
      const pick = newerRecord(local, a.rec)
      if (!answered.current && pick && pick === a.rec && pick.ok && pick.dirty) setRecovery(pick)
      const lp = s ? readAutosave(s, PREVIOUS_KEY) : null
      const pp = newerRecord(lp && lp.ok ? lp : null, p.rec)
      if (pp && pp.ok && pp === p.rec) { diskPrevious.current = pp; setHasPrevious(true) }
      const broken = a.broken + p.broken
      if (broken) setWarning(`앱 데이터 폴더(autosave)의 자동 저장 파일 ${broken}개가 깨져 있어 이름 끝에 .broken을 붙여 옆에 두었어요(지우지 않음)`)
    })
    return () => { live = false }
  }, [])

  // 자동 저장(바뀐 뒤 잠깐 기다렸다가). 복구를 아직 정하지 않았으면 먼저 그 작업을 "직전 작업"으로 옮겨 둔다.
  useEffect(() => {
    if (clean.store !== original) return
    if (dirty && pendingSince.current === null) pendingSince.current = now()
    const t = setTimeout(() => {
      pendingSince.current = null
      const s = store(); if (!s && !diskApi()) { setWarning('이 컴퓨터 저장소를 쓸 수 없어 자동 저장이 꺼져 있어요 · 파일로 저장해 두세요'); return }
      if (!dirty) return // 바뀐 것이 없으면 기록을 건드리지 않음(복구를 아직 정하지 않았어도 그대로)
      const r = pendingRecovery.current
      if (r && !r.ok) return // 깨진 기록은 사람이 보기 전에는 덮지 않음
      if (r?.ok) { answered.current = true; persist('previous', r.document, true, r.at); diskPrevious.current = null; setHasPrevious(true); setRecovery(null) } // 정하지 않은 복구 작업은 "직전 작업"으로 옮긴 뒤 씀
      const w = persist('autosave', committed.document, true, now())
      setWarning(w ?? ''); setCrash(null)
      if (!w) void window.creativeConnections?.flushAutosave?.()?.catch(() => undefined) // 데스크톱: 바로 디스크로(앱이 강제로 꺼져도 남게)
    }, pendingSince.current === null ? AUTOSAVE_DELAY_MS : autosaveDelay(pendingSince.current, now()))
    return () => clearTimeout(t)
  }, [committed, dirty, clean.store, original])

  // 브라우저에서 저장 안 된 변경이 있으면 닫기 전에 묻는다. 데스크톱(Electron)은 이 경고가 창 닫기를 말없이 막으므로 쓰지 않고 자동 저장·복구에 맡긴다.
  useEffect(() => {
    if (!dirty || window.creativeConnections) return
    const onBefore = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [dirty])

  const [confirm, setConfirm] = useState<{ label: string; run: () => void } | null>(null)
  /** 앱의 파일 저장(성공하면 true) */
  const saveRef = useRef(save), restoredRef = useRef(onRestored)
  useEffect(() => { saveRef.current = save; restoredRef.current = onRestored })
  /** 지금 작업을 다른 것으로 바꾸는 일: 저장 안 된 변경이 있으면 먼저 묻는다. */
  const guard = (label: string, run: () => void) => {
    // 버전은 파일에 들어가지 않으므로, 깨끗한 작품이어도 바꾸기 전에 "직전 작업" 쪽으로 옮겨 둔다(같은 작품 id일 때만 되살아남)
    if (!dirty) { keepPreviousVersionsAll(); run(); return }
    setConfirm({ label, run })
  }
  const proceed = (saveFirst: (() => boolean) | null) => {
    const c = confirm; if (!c) return
    if (saveFirst && !saveFirst()) return
    if (saveFirst) markSaved()
    { const w = persist('previous', committed.document, true, now()); diskPrevious.current = null; if (!w || diskApi()) setHasPrevious(true); if (w) setWarning(w); keepPreviousVersionsAll() }
    setConfirm(null); c.run()
  }
  /** 파일로 저장했을 때 */
  const markSaved = () => { setClean({ store: original, rev: committed.revision, doc: committed.document }); setWarning(persist('autosave', committed.document, false, now()) ?? '') }
  const restore = (r: AutosaveRead & { ok: true }, from: 'recovery' | 'previous') => {
    const got = replace(r.document)
    // FX-02 6차: 작품을 바꾸지 못했으면(null — 예: 조절 중) 복구를 끝난 것으로 치지 않음(안내·남은 기록 그대로 · 다시 누를 수 있음)
    if (got === null) { setWarning('작품을 바꾸지 못해 복구하지 않았어요 — 조절을 끝낸 뒤 다시 눌러 주세요(남은 기록은 그대로)'); return }
    const next = got ?? null
    restoredRef.current?.(r.document, from, next) // 버전(실험 갈래)도 같은 작품이면 되살림 · next = 바꿔 넣은 store(FX-02 5차: 그 store를 그리는 훅만 복원)
    // 복구한 작업은 아직 파일이 아님 → 저장 안 된 상태로 둔다(다음 렌더에서 새 작품이 깨끗한 출발이 되므로 표시만 남김)
    setPendingDirty(true)
    if (from === 'recovery') { answered.current = true; setRecovery(null); setCrash(null) }
  }
  const [pendingDirty, setPendingDirty] = useState(false)
  if (pendingDirty && clean.store === original && clean.rev !== -1) { setPendingDirty(false); setClean({ store: original, rev: -1, doc: null }) }

  const dialog: ReactNode = confirm && <div className="safety-dialog" role="alertdialog" aria-label="저장하지 않은 변경">
    <p><strong>{confirm.label} 전에</strong> · 저장하지 않은 변경이 있어요{changes ? `(${changes}번 바꿈)` : ''}. 저장하지 않고 계속해도 지금 작업은 이 컴퓨터에 "직전 작업"으로 남아 되찾을 수 있어요.</p>
    <div className="safety-actions">
      <button className="primary" onClick={() => proceed(saveRef.current)}>파일로 저장하고 계속</button>
      <button onClick={() => proceed(null)}>저장하지 않고 계속</button>
      <button onClick={() => setConfirm(null)}>취소</button>
    </div>
  </div>
  // AI-FIRST-SCENE-01(PC 실측 11-19 22:19): 첫 짓기 카드가 떠 있는 동안은 복구 질문을 접어 둔다(카드 위에 겹쳐 보였음) — 카드를 닫으면 다시 · 복구 기록·기능은 그대로
  const building = useSyncExternalStore(aiBuild.subscribe, () => aiBuild.get().status !== 'idle', () => false)
  const prompt: ReactNode = recovery && !building && <div className="safety-dialog recovery" role="alertdialog" aria-label="저장하지 않은 작업 복구">
    {recovery.ok ? <>
      <p><strong>지난번에 저장하지 않은 작업이 남아 있어요</strong> · 「{recovery.document.name}」 · {time(recovery.at)} · 노드 {recovery.document.composition.nodeOrder.length}개 · 이어서 하기 = 이 컴퓨터의 사본을 화면에 열어요(작품 파일은 바꾸지 않음)</p>
      <div className="safety-actions">
        <button className="primary" onClick={() => { if (dirty) setConfirm({ label: '이어서 하기', run: () => restore(recovery, 'recovery') }); else restore(recovery, 'recovery') }}>이어서 하기</button>
        <button onClick={() => { answered.current = true; const s = store(); persist('previous', recovery.document, true, recovery.at); diskPrevious.current = null; keepPreviousVersionsAll(); if (s) clearAutosave(s); if (diskApi()) persist('autosave', recovery.document, false, now()); if (s || diskApi()) setHasPrevious(true); setRecovery(null); setCrash(null) }}>지금은 안 함(직전 작업으로 남김)</button>
      </div>
    </> : <>
      <p><strong>자동 저장 기록을 열 수 없어요</strong> · {recovery.reason}. 기록은 지우지 않았어요(이 컴퓨터 저장소 {AUTOSAVE_KEY}).</p>
      <div className="safety-actions"><button onClick={() => { answered.current = true; setRecovery(null); setCrash(null) }}>닫기</button></div>
    </>}
  </div>
  const restorePrevious = () => {
    const s = store(); const r = newerRecord(s ? readAutosave(s, PREVIOUS_KEY) : null, diskPrevious.current)
    if (!r?.ok) { setWarning(r ? r.reason : '직전 작업이 없어요'); return }
    guard('직전 작업 되찾기', () => restore(r, 'previous'))
  }
  /** 다시 켰을 때 복구 질문에 아직 답하지 않음 — 그동안 버전 자동 저장이 남은 기록을 덮지 않게 */
  const recoveryPending = recovery !== null
  // 알림 줄에 한 줄(복구 알림은 시작 칸과 겹치지 않게 그대로 둠) — 복구를 정하거나 다음 자동 저장 때 지워짐
  const shownWarning = crash && !warning ? crashLine(crash, recovery !== null) : warning
  return { dirty, warning: shownWarning, dialog, prompt, guard, markSaved, hasPrevious, restorePrevious, recoveryPending }
}
