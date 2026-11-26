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

const local = (): Storage | null => { try { return window.localStorage } catch { return null } }
const disk = () => window.creativeConnections?.autosaveDisk
/** 이번 실행에서 마지막으로 쓴 버전 기록 글(직전 작업으로 옮길 때 디스크에도 같은 글 — 이 컴퓨터 저장소에 못 썼어도) */
let lastText: string | null = null
/**
 * 작품 수명(Codex 2차 검토 P1): 훅이 **다른 원래 작품(store)** 을 볼 때마다 n이 오른다. 복원 요청은 시작할 때의 n을 들고, 넣을 때 같아야 한다
 * (A→B→A처럼 같은 id로 돌아와도 n이 달라 옛 답을 버림). 복원은 App이 그 작품으로 바꾼 직후(아직 옛 작품으로 그려질 때) 부르므로,
 * 시작할 때 "곧 이 id의 작품이 온다"(expect)를 적고 n을 올려 두고, 훅이 그 id의 새 작품을 처음 보면 n을 올리지 않고 받아들인다.
 * ASSUMPTION VERSION-LIFE-ONE: 작품 수명은 앱의 훅 하나(App)가 정한다 — 훅이 여럿이면 마지막으로 다른 작품을 본 훅 기준(지금 제품은 하나).
 */
let life: { n: number; store: DocumentStore | null; id: string | null; expect: string | null } = { n: 0, store: null, id: null, expect: null }
function seeWork(store: DocumentStore): void {
  if (life.store === store) return
  const id = store.getSnapshot().document.id
  if (life.expect !== null && life.expect === id) { life = { ...life, store, id, expect: null }; return }
  life = { n: life.n + 1, store, id, expect: null }
}
/** 지금 버전을 바로 쓰는 길(바꾸기 직전 — 1차 ④) · 훅마다 제 것(내릴 때 제 것만 뺌 — 2차 P2) */
const flushers = new Set<() => void>()
/** 살아 있는 복원 요청 하나(가장 최근 · 그 작품 수명 안) — 이것만 자동 저장을 잠근다(버려진 옛 요청은 잠그지 않음 — 2차 P1) */
let restoreGen = 0
let active: { gen: number; n: number } | null = null
const locked = () => !!active && active.gen === restoreGen && active.n === life.n
/** 디스크가 답을 영영 안 줄 때(2차 P2): 읽기는 이만큼 뒤 이 컴퓨터 저장소 것으로, 쓰기는 이만큼 뒤 알림 */
export const DISK_READ_MS = 3000, DISK_WRITE_MS = 10000
const TIMEOUT = Symbol('timeout')
function within<T>(p: Promise<T>, ms: number): Promise<T | typeof TIMEOUT> {
  let t = 0
  return Promise.race([p, new Promise<typeof TIMEOUT>((r) => { t = window.setTimeout(() => r(TIMEOUT), ms) })]).finally(() => window.clearTimeout(t))
}

/** 버전 기록 한 번 쓰기 = 이 컴퓨터 저장소 + (데스크톱) 디스크 칸 'versions'. warn = 사람에게 알릴 글(빈 글 = 문제없음) */
export function persistVersions(workId: string, versions: readonly Version[], at: number, warn: (m: string) => void): void {
  const saved = keptVersions(versions).map(toSaved) // KEEP-STARRED-01: 후보는 별표 한 것만
  const text = versionsText(workId, saved, at)
  lastText = text
  const s = local()
  const w = s ? writeVersions(s, workId, saved, at, VERSIONS_KEY, text) : '이 컴퓨터 저장소를 쓸 수 없어 버전 자동 저장을 못 했어요'
  const d = disk()
  if (!d) { if (w) warn(w); return }
  let sent: ReturnType<typeof d>
  // Codex 검토 ⑤: 디스크 쓰기만 실패(예외·거절·답 없음)해도 알림
  const diskFail = (why: string) => warn(w ? `${w} · 앱 데이터 폴더 파일에도 버전을 쓰지 못했어요(${why})` : `버전 자동 저장 파일을 쓰지 못했어요(${why}) · 이 컴퓨터 저장소에는 남아 있어요`)
  const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
  try { sent = d({ action: 'write', slot: 'versions', at, text }) } catch (e) { diskFail(msg(e)); return }
  void within(Promise.resolve(sent), DISK_WRITE_MS).then((r) => {
    if (r === TIMEOUT) { diskFail(`답 없음 — ${DISK_WRITE_MS / 1000}초`); return }
    if (!r) { diskFail('답 없음'); return }
    if (r.status === 'written') { if (w) warn(`${w} — 앱 데이터 폴더(autosave)의 파일에는 버전을 남겼어요`); return }
    const why = r.status === 'too-big' ? `버전 기록이 ${Math.round(r.bytes / 1048576)} MB로 파일 한도 ${Math.round(r.max / 1048576)} MB를 넘음` : 'detail' in r ? r.detail : r.status
    diskFail(why)
  }, (e: unknown) => diskFail(msg(e)))
}

/**
 * 버전이 바뀌면 자동 저장. 계속 바뀌어도 2초 안에 한 번(CRASH-REC-01과 같은 상한). paused = 복구 물음에 답하기 전(남은 기록을 덮지 않음).
 */
export function useVersionAutosave(versions: readonly Version[], original: DocumentStore, paused: boolean, warn: (m: string) => void): void {
  const pendingSince = useRef<number | null>(null)
  const warnRef = useRef(warn)
  useEffect(() => { warnRef.current = warn })
  useEffect(() => {
    seeWork(original)
    if (paused) return
    let timer = 0
    const flush = () => {
      // 이 작품의 살아 있는 복원 답을 기다리는 동안은 빈 목록으로 남은 기록을 덮지 않음(바뀜 시각은 그대로 — 답이 오면 바로)
      if (locked()) { timer = window.setTimeout(flush, 200); return }
      pendingSince.current = null; persistVersions(original.getSnapshot().document.id, versions, Date.now(), (m) => warnRef.current(m))
    }
    // 바꾸기 직전 지금 버전 먼저: 살아 있는 복원을 기다리는 중이면 쓰지 않음(지금 목록은 복원 전 빈 것 — 남은 기록을 덮게 됨)
    const flushMe = () => { if (locked()) return; window.clearTimeout(timer); flush() }
    flushers.add(flushMe)
    const schedule = () => {
      const at = Date.now()
      if (pendingSince.current === null) pendingSince.current = at
      window.clearTimeout(timer)
      timer = window.setTimeout(flush, autosaveDelay(pendingSince.current, at))
    }
    schedule()
    const offs = versions.map((v) => v.experiment.store.subscribe(schedule))
    // 버전 목록이 바뀌어 다시 걸 때도 pendingSince는 남겨 둔다(목록이 계속 바뀌어도 2초 상한이 이어짐)
    return () => { window.clearTimeout(timer); offs.forEach((off) => off()); flushers.delete(flushMe) }
  }, [versions, original, paused])
}

/** 되살릴 버전: 이 컴퓨터 저장소와 디스크 중 더 새 기록(디스크가 없거나 못 읽으면 저장소 것) */
export async function restoreVersions(workId: string, from: 'recovery' | 'previous'): Promise<VersionsRead> {
  const s = local()
  const mine: VersionsRead = s ? readVersions(s, workId, from === 'recovery' ? VERSIONS_KEY : PREVIOUS_VERSIONS_KEY) : { versions: [], dropped: 0 }
  const d = disk(); if (!d) return mine
  const slot: AutosaveSlot = from === 'recovery' ? 'versions' : 'previous-versions'
  let r
  try { r = await within(Promise.resolve(d({ action: 'read', slot })), DISK_READ_MS) } catch { return mine }
  if (r === TIMEOUT || r?.status !== 'ok') return mine
  const theirs = parseVersions(r.text, workId)
  // Codex 검토 ②: 목록 길이가 아니라 쓴 시각으로(더 새 빈 목록 = 사람이 버전을 지운 것 — 되살리지 않음). at이 없으면 못 읽은 기록 · 다른 작품
  if (theirs.at === undefined) return mine
  return mine.at === undefined || theirs.at > mine.at ? theirs : mine
}

/**
 * 복원해서 넣기(Codex 검토 ③): 답이 늦게 오는 동안 다른 작품으로 바뀌었거나 새 복원이 시작됐으면 그 답은 버린다.
 * 기다리는 동안 버전 자동 저장은 쓰지 않는다(빈 목록이 남은 기록을 덮지 않게 — 끝나면 바뀜 시각부터 다시).
 */
export async function restoreVersionsInto(workId: string, from: 'recovery' | 'previous', apply: (r: VersionsRead) => void): Promise<void> {
  const gen = ++restoreGen
  life = { ...life, n: life.n + 1, expect: workId } // 곧 이 작품이 온다(App이 바꾼 직후) — 그 작품을 처음 보면 같은 수명
  const me = { gen, n: life.n }
  active = me
  try {
    const r = await restoreVersions(workId, from)
    if (gen !== restoreGen || me.n !== life.n || (life.id !== null && life.id !== workId)) return
    apply(r)
  } finally { if (active === me) active = null }
}

/** 다른 작품으로 바꾸기 직전: 버전 기록을 "직전 작업" 칸으로(이 컴퓨터 저장소 + 디스크) */
export function keepPreviousVersionsAll(): void {
  flushers.forEach((f) => f()) // Codex 검토 ④: 아직 안 쓴 지금 버전을 먼저 쓴다(기다리던 타이머는 취소) — 복구를 정하기 전(paused)이면 길이 없어 남은 기록 그대로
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
