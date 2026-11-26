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
/** '바꾸기 직전 지금 버전 먼저 쓰기'의 주인들(그린 차례) — 맨 뒤가 주인 · 주인을 내리면 앞 훅이 다시 주인(5차 P2) */
const owners: { flush: () => void }[] = []
/** 디스크 칸을 보호 중인 작품 수명들(복구를 정하기 전·주인이 없어도 previous 칸을 앞지르지 않음 — 5차 P2) */
const heldLives = new Set<Life>()
/** 맡겨 둔 복원(요청 id — 같은 작품에 다시 맡기면 새 id) · target = 이 store를 그리는 훅만 꺼냄(App: 바꿔 넣은 새 store) · 듣는 훅(다시 그리지 않아도 바로 시작) */
type Req = { id: number; workId: string; from: 'recovery' | 'previous'; apply: (r: VersionsRead) => void; target: DocumentStore | null }
let pending: Req | null = null, reqSeq = 0
const reqListeners = new Set<() => void>()
/** 디스크 읽기를 이만큼 기다린 뒤 이 컴퓨터 저장소 것으로 먼저 · 디스크 쓰기 완료를 이만큼 기다린 뒤 '확인하지 못했어요' · 읽기 답이 없거나 실패면 이만큼마다 다시 읽음 */
export const DISK_READ_MS = 3000, DISK_WRITE_MS = 10000, DISK_RETRY_MS = 15000
/** 아직 확인하지 못한 디스크 쓰기들(같은 문구의 미확인 경고를 다른 쓰기의 늦은 성공이 지우지 않게 — 5차 P2) */
const unsureWrites = new Set<number>()
let writeSeq = 0
/** 사람에게 알릴 글 · 또는 지금 보이는 글을 받아 바꾸는 함수(App의 setError — 제 글일 때만 지울 때) */
export type Warn = (m: string | ((current: string) => string)) => void
/** 지금 보이는 글이 m이면 지움(바깥의 다른 알림은 그대로) */
const clearIf = (warn: Warn, m: string) => warn((cur) => (cur === m ? '' : cur))

/** App: 작품을 되살린 직후 그 작품의 버전도 되살려 달라고 맡긴다(실제 복원은 그 작품을 그리는 훅이 한다). target = 바꿔 넣은 store(그 store를 그리는 훅만 꺼냄 — 같은 id의 옛 store는 무시) */
export function requestVersionRestore(workId: string, from: 'recovery' | 'previous', apply: (r: VersionsRead) => void, target: DocumentStore | null = null): void {
  pending = { id: ++reqSeq, workId, from, apply, target }
  reqListeners.forEach((f) => f())
}

/** 버전 기록 한 번 쓰기 = 이 컴퓨터 저장소 + (데스크톱이고 toDisk면) 디스크 칸 'versions'. warn = 사람에게 알릴 글(빈 글 = 앞의 알림을 지움) */
export function persistVersions(workId: string, versions: readonly Version[], at: number, warn: Warn, toDisk = true): void {
  const saved = keptVersions(versions).map(toSaved) // KEEP-STARRED-01: 후보는 별표 한 것만
  const text = versionsText(workId, saved, at)
  lastText = text
  const s = local()
  const w = s ? writeVersions(s, workId, saved, at, VERSIONS_KEY, text) : '이 컴퓨터 저장소를 쓸 수 없어 버전 자동 저장을 못 했어요'
  const d = toDisk ? disk() : undefined
  if (!d) { if (w) warn(w); return }
  // 1차 ⑤: 디스크 쓰기만 실패(예외·거절·빈 답)해도 알림 · 3차: 시간 안에 답이 없으면 '확인하지 못함'(실패라 하지 않음) — 늦게 되면 제 알림일 때만 지움
  const diskFail = (why: string) => warn(w ? `${w} · 앱 데이터 폴더 파일에도 버전을 쓰지 못했어요(${why})` : `버전 자동 저장 파일을 쓰지 못했어요(${why}) · 이 컴퓨터 저장소에는 남아 있어요`)
  const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
  let sent: ReturnType<typeof d>
  try { sent = d({ action: 'write', slot: 'versions', at, text }) } catch (e) { diskFail(msg(e)); return }
  const id = ++writeSeq
  let unsure: string | null = null
  const t = window.setTimeout(() => { unsureWrites.add(id); unsure = `${w ? `${w} · ` : ''}버전 자동 저장 파일 쓰기를 ${DISK_WRITE_MS / 1000}초 동안 확인하지 못했어요(답 없음) · 이 컴퓨터 저장소${w ? '도 못 씀' : '에는 남아 있어요'}`; warn(unsure) }, DISK_WRITE_MS)
  const settle = () => { window.clearTimeout(t); unsureWrites.delete(id) }
  void Promise.resolve(sent).then((r) => {
    settle()
    if (!r) { diskFail('답 없음'); return }
    // 5차 P2: 늦은 성공은 지금 보이는 글이 이 미확인 글이고, 다른 미확인 쓰기가 없을 때만 지움
    if (r.status === 'written') { if (w) warn(`${w} — 앱 데이터 폴더(autosave)의 파일에는 버전을 남겼어요`); else if (unsure !== null && unsureWrites.size === 0) clearIf(warn, unsure); return }
    const why = r.status === 'too-big' ? `버전 기록이 ${Math.round(r.bytes / 1048576)} MB로 파일 한도 ${Math.round(r.max / 1048576)} MB를 넘음` : 'detail' in r ? r.detail : r.status
    diskFail(why)
  }, (e: unknown) => { settle(); diskFail(msg(e)) })
}

/** 버전 목록 모양(사람이 바꾸는 것: 더함·지움·이름·별표·후보) */
const listShape = (l: readonly { id: string; name: string; starred?: boolean; candidate?: boolean }[]) => JSON.stringify(l.map((v) => [v.id, v.name, !!v.starred, !!v.candidate]))

/** 작품 하나(store·id)의 수명: 두 effect가 같은 것을 씀(4차 P2 — 의존성 어긋남 없음) */
interface Life {
  /** 복원 답을 기다림(버전 쓰기 멈춤) */ local: boolean
  /** 디스크 칸(versions·previous-versions) 쓰기 멈춤 — 더 새 디스크 기록을 덮지 않음 */ disk: boolean
  /** 사람 편집 세대(버전 값·버전 목록 바뀜 — 4차 ①: 시각 대신 세대) */ gen: number
  /** 복원이 넣은 목록의 모양(id·이름·별표 — 그 모양으로 바뀐 것은 사람 편집이 아님) */ applied: string | null
  /** 지금 도는 복원(요청 id · 살아 있음) */ run: { id: number; alive: boolean } | null
  /** 마지막으로 꺼낸 요청 id(같은 요청을 두 번 시작하지 않음) */ taken: number
  /** 이 수명의 effect가 정리될 때 아직 끝나지 않은 복원 — 같은 수명(같은 마운트·같은 store)의 effect 재설치(StrictMode·Activity)에서만 이어 감. 진짜 내림·store 교체면 수명째 버려짐(5차 ①) */ resume: Resume | null
}
/** 이어 갈 복원의 상태(거절·넣음·처음 세대·본 가장 새 시각 그대로 — 7차) */
interface Resume { req: Req; startGen: number; appliedAt: number | null; rejected: boolean; seenAt: number | undefined }
/** 디스크 버전 기록 글이 다른 작품의 정상 기록인가(깨진 글과 구분 — 5차 P2) */
const otherWork = (text: string, workId: string) => {
  try {
    const j = JSON.parse(text) as { v?: unknown; workId?: unknown; versions?: unknown; at?: unknown } | null
    // 6차 P2: 형식이 다 맞아야 '다른 작품의 정상 기록'(workId 글자 · at 유한 수 · versions 배열) — 중간 형태는 깨진 글
    return !!j && j.v === 1 && Array.isArray(j.versions) && typeof j.workId === 'string' && j.workId.length > 0 && j.workId !== workId && typeof j.at === 'number' && Number.isFinite(j.at)
  } catch { return false }
}

/**
 * 버전이 바뀌면 자동 저장. 계속 바뀌어도 2초 안에 한 번(CRASH-REC-01과 같은 상한). paused = 복구 물음에 답하기 전(남은 기록을 덮지 않음).
 * 맡겨 둔 복원이 이 작품 것이면 여기서 한다(위 머리말).
 */
export function useVersionAutosave(versions: readonly Version[], original: DocumentStore, paused: boolean, warn: Warn): void {
  const pendingSince = useRef<number | null>(null)
  const warnRef = useRef(warn)
  useEffect(() => { warnRef.current = warn })
  const workId = original.getSnapshot().document.id
  const lifeRef = useRef<{ key: [DocumentStore, string]; life: Life } | null>(null)
  if (!lifeRef.current || lifeRef.current.key[0] !== original || lifeRef.current.key[1] !== workId) lifeRef.current = { key: [original, workId], life: { local: false, disk: false, gen: 0, applied: null, run: null, taken: 0, resume: null } }
  const life = lifeRef.current.life
  const say = (m: string) => { warnRef.current(m) }
  // 버전 목록 바뀜도 사람 편집(복원이 넣은 목록은 빼고)
  const lastList = useRef(versions)
  useEffect(() => {
    if (lastList.current === versions) return
    lastList.current = versions
    if (life.applied !== null && life.applied === listShape(versions)) { life.applied = null; return }
    life.gen++
  }, [versions, life])
  // 복원(이 작품 수명 안). StrictMode로 effect가 다시 깔려도 같은 수명이면 못 넣은 요청을 이어 감(resume) — 진짜 내림·store 교체면 버림(5차 ①)
  useEffect(() => {
    const hold = (on: boolean) => { life.disk = on; if (on) heldLives.add(life); else heldLives.delete(life) }
    const start = (req: Req, prev: Resume | null = null) => {
      if (pending === req) pending = null // 꺼냄(다른 수명이 다시 꺼내지 않음)
      life.taken = req.id
      if (life.run) life.run.alive = false
      const run = { id: req.id, alive: true }; life.run = run
      /** 5차 ②: 첫 결과를 넣기 전 사람 편집도 지킴(이어 가면 처음 시작한 세대 그대로) */
      const startGen = prev ? prev.startGen : life.gen
      /** appliedAt = 복원 사본을 실제로 넣은 때의 편집 세대 · rejected = 사람 편집 때문에 넣기를 거절함(이 요청은 끝 — 뒤 답도 넣지 않음, 6차 P1) */
      let appliedAt: number | null = prev ? prev.appliedAt : null, rejected = prev ? prev.rejected : false, answered = false, retry = 0
      /** 7차 P1: 읽기 시도 번호 — 최신 시도의 답만 끝냄(옛 시도의 답은 더 새 기록일 때만 반영 · 보호는 풀지 않음) */
      let attempt = 0
      const s = local()
      const mine: VersionsRead = s ? readVersions(s, workId, req.from === 'recovery' ? VERSIONS_KEY : PREVIOUS_VERSIONS_KEY) : { versions: [], dropped: 0 }
      /** 지금까지 본 가장 새 기록의 시각(옛 시도가 더 새 기록을 준 뒤 최신 시도가 비교할 바탕) */
      let seenAt = prev ? prev.seenAt : mine.at
      const put = (r: VersionsRead) => { appliedAt = life.gen; life.local = false; life.applied = listShape(r.versions); req.apply(r) }
      /** 첫 결과 넣기: 시작한 뒤 사람 편집이 있었으면 넣지 않음(편집 먼저) → false */
      const first = (r: VersionsRead) => {
        if (life.gen === startGen) { put(r); return true }
        rejected = true; life.local = false
        say('버전 기록을 되살리기 전에 편집이 있어 넣지 않았어요 · 지금 편집을 그대로 두고 자동 저장해요(디스크의 버전 기록은 확인 전에는 덮지 않아요)')
        return false
      }
      const d = disk()
      if (!d) { first(mine); return () => { run.alive = false } }
      if (appliedAt === null && !rejected) life.local = true
      hold(true)
      const slot: AutosaveSlot = req.from === 'recovery' ? 'versions' : 'previous-versions'
      const t = window.setTimeout(() => {
        if (!run.alive || appliedAt !== null || rejected) return
        if (first(mine)) say(`디스크 버전 기록 읽기 답이 늦어요(${DISK_READ_MS / 1000}초) — 이 컴퓨터 저장소의 기록으로 먼저 열었어요 · 답이 올 때까지 디스크 파일은 덮지 않아요`)
      }, DISK_READ_MS)
      const failed = () => { // 4차 ④: 읽기 실패 ≠ 디스크 기록 없음 → 디스크 칸 계속 덮지 않음 · 다시 읽기는 read()가 예약
        window.clearTimeout(t)
        if (rejected) { say('디스크의 버전 기록을 다시 읽지 못했어요 · 지금 편집을 그대로 두고 이 컴퓨터 저장소에만 자동 저장해요(디스크 파일은 덮지 않아요)'); return } // 7차 P2: 넣은 것 없음 — '열었어요'라 하지 않음
        if (appliedAt === null && !first(mine)) return
        say('디스크의 버전 기록을 읽지 못해 이 컴퓨터 저장소의 기록으로 열었어요 · 디스크 파일은 덮지 않아요(다시 읽을 때까지 버전은 이 컴퓨터 저장소에만 자동 저장)')
      }
      const settle = () => { answered = true; window.clearTimeout(t); window.clearTimeout(retry) }
      /** 더 새 기록을 받았을 때(최신 시도든 옛 시도든): 넣을 수 있으면 넣음 · 아니면 알림. 보호를 푸는 것은 최신 시도의 답만 */
      const takeNewer = (theirs: VersionsRead, latest: boolean) => {
        seenAt = theirs.at
        if (rejected) { say('디스크에 더 새 버전 기록이 늦게 왔지만 되살리기 전에 한 편집이 있어 넣지 않았어요 · 그 디스크 기록은 덮지 않고 둬요(이 작품을 여는 동안 버전은 이 컴퓨터 저장소에만 자동 저장)'); return }
        if (appliedAt === null) { if (first(theirs) && latest) hold(false); return }
        if (life.gen === appliedAt) { put(theirs); if (latest) hold(false); say('디스크의 더 새 버전 기록이 늦게 와서 그것으로 바꿨어요(그사이 편집 없음)'); return }
        say('디스크에 더 새 버전 기록이 늦게 왔지만 그사이 편집이 있어 넣지 않았어요 · 그 디스크 기록은 덮지 않고 둬요(이 작품을 여는 동안 버전은 이 컴퓨터 저장소에만 자동 저장)')
      }
      function read(): void {
        if (!run.alive || answered) return
        const my = ++attempt
        window.clearTimeout(retry); retry = window.setTimeout(read, DISK_RETRY_MS) // 6차 P2: 시도마다 다음 읽기를 예약(답이 계속 없어도 · 실패해도 15초마다)
        let reading: Promise<unknown>
        try { reading = Promise.resolve(d!({ action: 'read', slot })) } catch (e) { reading = Promise.reject(e) }
        void reading.then((r) => {
          if (!run.alive || answered) return
          const latest = my === attempt
          const a = r as { status?: string; text?: string } | undefined
          const theirs = a?.status === 'ok' && typeof a.text === 'string' ? parseVersions(a.text, workId) : null
          const valid = theirs !== null && (theirs.at !== undefined || otherWork(a!.text!, workId)) // 5·6차: 깨진 글 = 읽기 실패
          const newer = !!theirs && theirs.at !== undefined && (seenAt === undefined || theirs.at > seenAt) // 2차 ②: 목록 길이가 아니라 쓴 시각으로
          if (!latest) { if (valid && newer) takeNewer(theirs!, false); return } // 7차 P1: 옛 시도 — 더 새 기록만 반영 · 끝내지 않음
          if (a?.status === 'none') { settle(); if (appliedAt === null && !rejected) first(mine); hold(false); return } // 디스크에 기록 없음 → 덮을 것 없음
          if (!valid) { failed(); return }
          settle()
          if (newer) { takeNewer(theirs!, true); return }
          if (appliedAt === null && !rejected) first(mine)
          hold(false) // 더 새지 않음 → 넣은 것(또는 지금 편집) 그대로 · 디스크 쓰기 재개
        }, () => { if (!run.alive || answered || my !== attempt) return; failed() })
      }
      read()
      return () => {
        run.alive = false; window.clearTimeout(t); window.clearTimeout(retry)
        // 같은 수명에서 다시 깔리면(StrictMode·Activity) 이어 감 — 아직 답이 없을 때만 · 거절·넣음 상태도 그대로(7차: 거절한 요청을 처음부터 다시 시작하지 않음)
        if (!answered) { life.resume = { req, startGen, appliedAt, rejected, seenAt }; life.taken = 0; life.local = false }
      }
    }
    let stop: () => void = () => undefined
    const mineReq = (req: Req) => req.workId === workId && (req.target === null || req.target === original)
    const check = (fresh: boolean) => {
      const resumed = life.resume; life.resume = null
      if (resumed && fresh) { stop(); stop = start(resumed.req, resumed); return }
      const req = pending
      if (!req) return
      if (!mineReq(req)) { if (fresh && req.target === null) pending = null; return } // 대상 없는 요청: 다른 작품을 새로 그리면 버림 · 대상 있는 요청은 그 store가 그려질 때까지 둠
      if (req.id === life.taken) return
      stop(); stop = start(req)
    }
    check(true)
    const onReq = () => check(false)
    reqListeners.add(onReq)
    if (life.disk) heldLives.add(life)
    return () => { reqListeners.delete(onReq); stop(); heldLives.delete(life) }
  }, [life, workId, original])
  // 자동 저장
  useEffect(() => {
    if (paused) return
    let timer = 0
    const flush = () => {
      if (life.local) { timer = window.setTimeout(flush, 200); return } // 복원 답을 기다리는 동안 빈 목록으로 덮지 않음(바뀜 시각은 그대로)
      pendingSince.current = null; persistVersions(workId, versions, Date.now(), (m) => warnRef.current(m), !life.disk)
    }
    const me = { flush: () => { if (life.local) return; window.clearTimeout(timer); flush() } }
    owners.push(me)
    const schedule = () => {
      const at = Date.now()
      if (pendingSince.current === null) pendingSince.current = at
      window.clearTimeout(timer)
      timer = window.setTimeout(flush, autosaveDelay(pendingSince.current, at))
    }
    schedule()
    const offs = versions.map((v) => v.experiment.store.subscribe(() => { life.gen++; schedule() }))
    // 버전 목록이 바뀌어 다시 걸 때도 pendingSince는 남겨 둔다(목록이 계속 바뀌어도 2초 상한이 이어짐)
    return () => { window.clearTimeout(timer); offs.forEach((off) => off()); const i = owners.indexOf(me); if (i >= 0) owners.splice(i, 1) }
  }, [versions, life, workId, paused])
}

/** 되살릴 버전: 이 컴퓨터 저장소와 디스크 중 더 새 기록(디스크가 없거나 못 읽거나 DISK_READ_MS 안에 답이 없으면 저장소 것) — 바로 부르는 곳용(App은 훅 길) */
export async function restoreVersions(workId: string, from: 'recovery' | 'previous'): Promise<VersionsRead> {
  const s = local()
  const mine: VersionsRead = s ? readVersions(s, workId, from === 'recovery' ? VERSIONS_KEY : PREVIOUS_VERSIONS_KEY) : { versions: [], dropped: 0 }
  const d = disk(); if (!d) return mine
  const slot: AutosaveSlot = from === 'recovery' ? 'versions' : 'previous-versions'
  let r, t = 0
  try { r = await Promise.race([Promise.resolve(d({ action: 'read', slot })), new Promise<null>((res) => { t = window.setTimeout(() => res(null), DISK_READ_MS) })]) } catch { return mine } finally { window.clearTimeout(t) }
  if (!r || r.status !== 'ok') return mine
  const theirs = parseVersions(r.text, workId)
  // 2차 ②: 목록 길이가 아니라 쓴 시각으로(더 새 빈 목록 = 사람이 버전을 지운 것 — 되살리지 않음). at이 없으면 못 읽은 기록 · 다른 작품
  if (theirs.at === undefined) return mine
  return mine.at === undefined || theirs.at > mine.at ? theirs : mine
}

/** 다른 작품으로 바꾸기 직전: 버전 기록을 "직전 작업" 칸으로(이 컴퓨터 저장소 + 디스크 — 그 작품의 디스크 칸 보호 중이면 디스크는 안 씀) */
export function keepPreviousVersionsAll(): void {
  owners.at(-1)?.flush() // 1차 ④: 아직 안 쓴 지금 버전을 먼저 쓴다(기다리던 타이머 취소) — 복구를 정하기 전(paused)·복원 답을 기다리는 중이면 쓰지 않음(남은 기록 그대로)
  const s = local()
  if (s) keepPreviousVersions(s)
  const d = disk(); if (!d) return
  if (heldLives.size) return // 4차 ⑤ · 5차: 주인이 없거나 복구를 정하기 전이어도: 아직 확인 못 한 더 새 디스크 기록을 previous 칸으로도 앞지르지 않음
  let text = lastText
  if (text === null && s) { try { text = s.getItem(VERSIONS_KEY) } catch { text = null } }
  const put = (t: string) => { try { const at = Number((JSON.parse(t) as { at?: unknown }).at); if (Number.isFinite(at)) void Promise.resolve(d({ action: 'write', slot: 'previous-versions', at, text: t })).catch(() => undefined) } catch { /* 깨진 글·다리 오류는 옮기지 않음(작품 바꾸기를 막지 않음) */ } }
  if (text !== null) { put(text); return }
  // 이번 실행에서 아직 안 썼고 저장소에도 없음 → 지난 실행의 디스크 기록을 옮김
  try { void Promise.resolve(d({ action: 'read', slot: 'versions' })).then((r) => { if (r?.status === 'ok') put(r.text) }, () => undefined) } catch { /* 다리 오류 — 바꾸기를 막지 않음 */ }
}
