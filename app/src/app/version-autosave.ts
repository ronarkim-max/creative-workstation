/**
 * FX-02(FINAL-COMPLETION 11-26 · SURVEY_A_F D-2 · F-10 — 사용자 "모두 코드로"): 버전(실험 갈래) 자동 저장을 App.tsx 밖 자기 파일로 빼며 두 결함을 고친다.
 * 일반 자동 저장(recovery-ui.tsx)이 CRASH-REC-01·AUTOSAVE-DISK-01에서 고친 것과 **같은 방식**(새 체계 아님):
 *  1) "계속 바뀌면 안 씀": 전에는 버전 안 값이 바뀔 때마다 0.8초 기다림을 새로 시작해, 잇기·AI 짓기처럼 계속 바뀌면 멈출 때까지 한 번도 안 썼다.
 *     → 처음 안 쓴 바뀜이 생긴 시각부터 AUTOSAVE_MAX_WAIT_MS(2초) 안에 한 번은 쓴다(`autosaveDelay` 그대로).
 *  2) 디스크 저장 없음: 데스크톱이면 이 컴퓨터 저장소(localStorage, 출처당 약 10 MB — 버전 32개 × 작품 둘이면 넘기 쉬움)와 함께
 *     앱 데이터 폴더 파일(desktop/autosave-disk.cjs 칸 'versions'·'previous-versions')에도 같은 글을 쓴다.
 *     되살릴 때 둘 중 더 새 기록(쓴 시각 at)을 쓴다 — 일반 자동 저장의 newerRecord와 같은 규칙.
 * 바뀌지 않은 것: 버전 안의 실행 취소 기록은 저장하지 않음 · 후보는 별표 한 것만(KEEP-STARRED-01) · 복구를 정하기 전에는 남은 기록을 덮지 않음.
 */
import { useEffect, useRef } from 'react'
import type { Version } from '../loop/branch.ts'
import type { DocumentStore } from '../model/history.ts'
import type { AutosaveSlot } from './connections.ts'
import { PREVIOUS_VERSIONS_KEY, VERSIONS_KEY, autosaveDelay, keepPreviousVersions, parseVersions, readVersions, versionsText, writeVersions, type VersionsRead } from './recovery.ts'
import { keptVersions, toSaved } from './version-save.ts'

/**
 * 설계 다시 짬(Codex 3차 FAIL 뒤 — 이유): 복원 요청을 모듈 전역 순번(life·active·expect)으로 판정하니 호출 순서(App이 작품을 바꾼 직후 부름 →
 * 훅은 아직 옛 작품)·빠른 답·같은 store·내림마다 새 구멍이 났다. 그래서 **복원을 그 작품을 그리는 훅의 effect 안에서** 한다:
 *  - App은 `requestVersionRestore(작품 id, …)`로 맡겨 두기만 한다. 훅이 그 id의 작품을 처음 그릴 때 꺼내 시작한다(다른 작품을 그리면 버림).
 *  - 그 effect가 정리되면(작품이 바뀜·A→B→A·같은 store에서 id가 바뀜·훅을 내림) 그 복원은 죽고 답은 버린다(살아 있음 = 그 effect 하나).
 *  - 저장 잠금도 그 훅 안 값 하나(hold): 복원 답을 기다리는 동안 이 작품의 버전 쓰기를 멈추고, 다른 작품에는 영향 없음(effect가 다르면 hold도 새로).
 *  - 디스크 읽기가 3초 넘게 늦으면 이 컴퓨터 저장소 것으로 먼저 넣고 저장을 재개하되 **디스크 칸 쓰기는 늦은 답이 올 때까지 멈춘다**(더 새 디스크 기록을 덮지 않음).
 *    늦은 답이 더 새고 그사이 사람 편집이 없으면 그것으로 바꾸고, 편집이 있으면 넣지 않고 알린다(사람 편집 먼저 · 디스크 기록은 덮지 않고 둠 — 이 작품을 여는 동안 디스크 쓰기 멈춤).
 * ASSUMPTION VERSION-OWNER-ONE: 버전 자동 저장 훅은 앱에 하나(App). 둘이면 마지막에 그린 훅이 '바꾸기 직전 쓰기'의 주인(먼저 내린 쪽이 남은 쪽을 지우지 않음).
 */
const local = (): Storage | null => { try { return window.localStorage } catch { return null } }
const disk = () => window.creativeConnections?.autosaveDisk
/** 이번 실행에서 마지막으로 쓴 버전 기록 글(직전 작업으로 옮길 때 디스크에도 같은 글 — 이 컴퓨터 저장소에 못 썼어도) */
let lastText: string | null = null
/** '바꾸기 직전 지금 버전 먼저 쓰기'의 주인(훅 하나) */
let owner: (() => void) | null = null
/** 맡겨 둔 복원(그 작품을 그리는 훅이 꺼냄) */
let pending: { workId: string; from: 'recovery' | 'previous'; apply: (r: VersionsRead) => void } | null = null
/** 디스크 읽기를 이만큼 기다린 뒤 이 컴퓨터 저장소 것으로 먼저 · 디스크 쓰기 완료를 이만큼 기다린 뒤 '확인하지 못했어요' */
export const DISK_READ_MS = 3000, DISK_WRITE_MS = 10000

/** App: 작품을 되살린 직후 그 작품의 버전도 되살려 달라고 맡긴다(실제 복원은 그 작품을 그리는 훅이 한다) */
export function requestVersionRestore(workId: string, from: 'recovery' | 'previous', apply: (r: VersionsRead) => void): void {
  pending = { workId, from, apply }
}

/** 버전 기록 한 번 쓰기 = 이 컴퓨터 저장소 + (데스크톱이고 toDisk면) 디스크 칸 'versions'. warn = 사람에게 알릴 글(빈 글 = 앞의 알림을 지움) */
export function persistVersions(workId: string, versions: readonly Version[], at: number, warn: (m: string) => void, toDisk = true): void {
  const saved = keptVersions(versions).map(toSaved) // KEEP-STARRED-01: 후보는 별표 한 것만
  const text = versionsText(workId, saved, at)
  lastText = text
  const s = local()
  const w = s ? writeVersions(s, workId, saved, at, VERSIONS_KEY, text) : '이 컴퓨터 저장소를 쓸 수 없어 버전 자동 저장을 못 했어요'
  const d = toDisk ? disk() : undefined
  if (!d) { if (w) warn(w); return }
  // 1차 ⑤: 디스크 쓰기만 실패(예외·거절·빈 답)해도 알림 · 3차: 시간 안에 답이 없으면 '확인하지 못함'(실패라 하지 않음) — 늦게 되면 고쳐 알림
  const diskFail = (why: string) => warn(w ? `${w} · 앱 데이터 폴더 파일에도 버전을 쓰지 못했어요(${why})` : `버전 자동 저장 파일을 쓰지 못했어요(${why}) · 이 컴퓨터 저장소에는 남아 있어요`)
  const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
  let sent: ReturnType<typeof d>
  try { sent = d({ action: 'write', slot: 'versions', at, text }) } catch (e) { diskFail(msg(e)); return }
  let unsure = false
  const t = window.setTimeout(() => { unsure = true; warn(`${w ? `${w} · ` : ''}버전 자동 저장 파일 쓰기를 ${DISK_WRITE_MS / 1000}초 동안 확인하지 못했어요(답 없음) · 이 컴퓨터 저장소${w ? '도 못 씀' : '에는 남아 있어요'}`) }, DISK_WRITE_MS)
  void Promise.resolve(sent).then((r) => {
    window.clearTimeout(t)
    if (!r) { diskFail('답 없음'); return }
    if (r.status === 'written') { if (w) warn(`${w} — 앱 데이터 폴더(autosave)의 파일에는 버전을 남겼어요`); else if (unsure) warn(''); return }
    const why = r.status === 'too-big' ? `버전 기록이 ${Math.round(r.bytes / 1048576)} MB로 파일 한도 ${Math.round(r.max / 1048576)} MB를 넘음` : 'detail' in r ? r.detail : r.status
    diskFail(why)
  }, (e: unknown) => { window.clearTimeout(t); diskFail(msg(e)) })
}

/**
 * 버전이 바뀌면 자동 저장. 계속 바뀌어도 2초 안에 한 번(CRASH-REC-01과 같은 상한). paused = 복구 물음에 답하기 전(남은 기록을 덮지 않음).
 * 맡겨 둔 복원이 이 작품 것이면 여기서 한다(위 머리말).
 */
export function useVersionAutosave(versions: readonly Version[], original: DocumentStore, paused: boolean, warn: (m: string) => void): void {
  const pendingSince = useRef<number | null>(null)
  const warnRef = useRef(warn)
  useEffect(() => { warnRef.current = warn })
  /** 이 작품 동안: local = 복원 답을 기다림(버전 쓰기 멈춤) · disk = 디스크 칸 쓰기 멈춤 · edit = 마지막 사람 편집 시각 */
  const hold = useRef({ local: false, disk: false, edit: 0 })
  const workId = original.getSnapshot().document.id
  // 복원(작품마다 하나 — 이 effect가 정리되면 죽음)
  useEffect(() => {
    hold.current = { local: false, disk: false, edit: 0 }
    const req = pending; pending = null
    if (!req || req.workId !== workId) return // 다른 작품을 그림 → 맡겨 둔 것은 버림
    let alive = true, appliedAt: number | null = null
    const h = hold.current
    const s = local()
    const mine: VersionsRead = s ? readVersions(s, workId, req.from === 'recovery' ? VERSIONS_KEY : PREVIOUS_VERSIONS_KEY) : { versions: [], dropped: 0 }
    const put = (r: VersionsRead) => { appliedAt = Date.now(); h.local = false; req.apply(r) }
    const d = disk()
    if (!d) { put(mine); return () => { alive = false } }
    h.local = true; h.disk = true
    const slot: AutosaveSlot = req.from === 'recovery' ? 'versions' : 'previous-versions'
    const t = window.setTimeout(() => { if (alive && appliedAt === null) put(mine) }, DISK_READ_MS) // 늦으면 저장소 것 먼저(디스크 쓰기는 계속 멈춤)
    let reading: Promise<unknown>
    try { reading = Promise.resolve(d({ action: 'read', slot })) } catch (e) { reading = Promise.reject(e) }
    void reading.then((r) => {
      if (!alive) return
      window.clearTimeout(t)
      const a = r as { status?: string; text?: string } | undefined
      const theirs = a?.status === 'ok' && typeof a.text === 'string' ? parseVersions(a.text, workId) : null
      // 2차 ②: 목록 길이가 아니라 쓴 시각으로(더 새 빈 목록 = 사람이 지운 것)
      const newer = !!theirs && theirs.at !== undefined && (mine.at === undefined || theirs.at > mine.at)
      if (appliedAt === null) { put(newer ? theirs! : mine); h.disk = false; return }
      if (!newer) { h.disk = false; return } // 늦은 답이 더 새지 않음 → 넣은 것 그대로 · 디스크 쓰기 재개
      if (h.edit <= appliedAt) { put(theirs!); h.disk = false; warnRef.current('디스크의 더 새 버전 기록이 늦게 와서 그것으로 바꿨어요(그사이 편집 없음)'); return }
      warnRef.current('디스크에 더 새 버전 기록이 늦게 왔지만 그사이 편집이 있어 넣지 않았어요 · 그 디스크 기록은 덮지 않고 둬요(이 작품을 여는 동안 버전은 이 컴퓨터 저장소에만 자동 저장)')
    }, () => { if (!alive) return; window.clearTimeout(t); if (appliedAt === null) put(mine); h.disk = false })
    return () => { alive = false; window.clearTimeout(t) }
  }, [workId, original])
  // 자동 저장
  useEffect(() => {
    if (paused) return
    let timer = 0
    const h = hold.current
    const flush = () => {
      if (h.local) { timer = window.setTimeout(flush, 200); return } // 복원 답을 기다리는 동안 빈 목록으로 덮지 않음(바뀜 시각은 그대로)
      pendingSince.current = null; persistVersions(workId, versions, Date.now(), (m) => warnRef.current(m), !h.disk)
    }
    const flushMe = () => { if (h.local) return; window.clearTimeout(timer); flush() }
    owner = flushMe
    const schedule = () => {
      const at = Date.now()
      if (pendingSince.current === null) pendingSince.current = at
      window.clearTimeout(timer)
      timer = window.setTimeout(flush, autosaveDelay(pendingSince.current, at))
    }
    schedule()
    const offs = versions.map((v) => v.experiment.store.subscribe(() => { h.edit = Date.now(); schedule() }))
    // 버전 목록이 바뀌어 다시 걸 때도 pendingSince는 남겨 둔다(목록이 계속 바뀌어도 2초 상한이 이어짐)
    return () => { window.clearTimeout(timer); offs.forEach((off) => off()); if (owner === flushMe) owner = null }
  }, [versions, workId, paused])
}

/** 되살릴 버전: 이 컴퓨터 저장소와 디스크 중 더 새 기록(디스크가 없거나 못 읽으면 저장소 것) */
export async function restoreVersions(workId: string, from: 'recovery' | 'previous'): Promise<VersionsRead> {
  const s = local()
  const mine: VersionsRead = s ? readVersions(s, workId, from === 'recovery' ? VERSIONS_KEY : PREVIOUS_VERSIONS_KEY) : { versions: [], dropped: 0 }
  const d = disk(); if (!d) return mine
  const slot: AutosaveSlot = from === 'recovery' ? 'versions' : 'previous-versions'
  let r
  try { r = await d({ action: 'read', slot }) } catch { return mine }
  if (r?.status !== 'ok') return mine
  const theirs = parseVersions(r.text, workId)
  // Codex 검토 ②: 목록 길이가 아니라 쓴 시각으로(더 새 빈 목록 = 사람이 버전을 지운 것 — 되살리지 않음). at이 없으면 못 읽은 기록 · 다른 작품
  if (theirs.at === undefined) return mine
  return mine.at === undefined || theirs.at > mine.at ? theirs : mine
}

/** 다른 작품으로 바꾸기 직전: 버전 기록을 "직전 작업" 칸으로(이 컴퓨터 저장소 + 디스크) */
export function keepPreviousVersionsAll(): void {
  owner?.() // 1차 ④: 아직 안 쓴 지금 버전을 먼저 쓴다(기다리던 타이머 취소) — 복구를 정하기 전(paused)·복원 답을 기다리는 중이면 쓰지 않음(남은 기록 그대로)
  const s = local()
  if (s) keepPreviousVersions(s)
  const d = disk(); if (!d) return
  let text = lastText
  if (text === null && s) { try { text = s.getItem(VERSIONS_KEY) } catch { text = null } }
  const put = (t: string) => { try { const at = Number((JSON.parse(t) as { at?: unknown }).at); if (Number.isFinite(at)) void Promise.resolve(d({ action: 'write', slot: 'previous-versions', at, text: t })).catch(() => undefined) } catch { /* 깨진 글·다리 오류는 옮기지 않음(작품 바꾸기를 막지 않음) */ } }
  if (text !== null) { put(text); return }
  // 이번 실행에서 아직 안 썼고 저장소에도 없음 → 지난 실행의 디스크 기록을 옮김
  try { void Promise.resolve(d({ action: 'read', slot: 'versions' })).then((r) => { if (r?.status === 'ok') put(r.text) }, () => undefined) } catch { /* 다리 오류 — 바꾸기를 막지 않음 */ }
}
