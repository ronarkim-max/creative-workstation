/**
 * FX-05 가져온 WAV 샘플을 작품과 함께 이어 가기(사용자 11-26 13:3x "앱 관리 사본 (권장)" — 원본은 읽기만, 앱 데이터에 지문 이름 사본, 작품에는 지문과 원래 경로).
 * 내장 Blender 장면 사본(desktop/blend-store.cjs)과 같은 방식:
 *  - 데스크톱: creativeConnections.sample → desktop/sample-store.cjs(userData/samples/<sha256>.wav). 원래 경로는 preload가 고른 File에서만 읽음.
 *  - 브라우저(데스크톱 다리 없음): 이 브라우저 저장소(IndexedDB cw-samples)에 지문 열쇠로 같은 바이트 — 브라우저는 원래 경로를 모름.
 * 다시 열면(음악 편집 화면·재생이 빠진 샘플을 볼 때) 자동으로 다시 연결: ① 사본 → ② 데스크톱이면 원래 경로(지문이 같을 때만) → ③ 둘 다 없으면 지금 경고 그대로("샘플 파일 없음 … 다시 연결").
 * PCM(소리 스레드에 보내는 것)은 예전처럼 이 세션 보관함(sessionSamples)에 — 작품 파일에는 소리 자체가 들어가지 않는다(형식 그대로 · 옛 작품도 열림).
 */
import { useEffect, useSyncExternalStore } from 'react'
import type { MusicSection } from '../model/music.ts'
import { readWav } from '../loop/music-wav.ts'
import type { Pcm } from '../loop/music-samples.ts'
import type { SampleStoreResult } from './connections.ts'

/** 세션 보관함: 가져온 WAV(sha256 → PCM). 작품 파일에는 이름·크기·지문(+ 원래 경로·길이)만 */
export const sessionSamples = new Map<string, Pcm>()

/** 다시 연결을 못 한 까닭(지문 → 까닭) — 화면 경고에 덧붙임 */
export const sampleWhy = new Map<string, string>()
let version = 0
const listeners = new Set<() => void>()
const bump = () => { version++; for (const f of listeners) f() }
export const sampleStore = {
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  version: () => version,
}

interface Bridge { sample?: (a: { action: 'keep'; sha256: string; bytes: Uint8Array } | { action: 'load'; sha256: string; path?: string } | { action: 'drop'; sha256: string }, file?: File) => Promise<SampleStoreResult> }
const bridge = (): Bridge | undefined => (globalThis as unknown as { creativeConnections?: Bridge }).creativeConnections

// ---------------------------------------------------------------- 브라우저 저장소(데스크톱 다리가 없을 때만)
const DB = 'cw-samples', STORE = 'wav'
function idbRun<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE) }
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error)
  }).then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode), q = f(t.objectStore(STORE))
    t.oncomplete = () => { db.close(); resolve(q.result) }; t.onerror = () => { db.close(); reject(t.error) }; t.onabort = () => { db.close(); reject(t.error) }
  }))
}
const hasIdb = () => { try { return typeof indexedDB !== 'undefined' && !!indexedDB } catch { return false } }

export interface KeepResult { where: 'desktop' | 'browser' | 'none'; path?: string; why?: string; /** 검토 2차: 사본은 남았지만 원래 경로를 앱이 기억하지 못함(사본이 없어지면 다시 연결) */ unremembered?: string }
/**
 * 사람이 고른 WAV를 앱 관리 사본으로(바이트·지문은 화면이 이미 읽음). 실패해도 가져오기는 그대로(이 세션에서는 소리 남) — 까닭을 돌려 화면이 알림.
 */
export async function keepSample(file: File | null, bytes: Uint8Array, sha256: string, pcm: Pcm): Promise<KeepResult> {
  sessionSamples.set(sha256, pcm); sampleWhy.delete(sha256); setDroppedHere(sha256, false); bump()
  const b = bridge()
  if (b?.sample) {
    try {
      const r = await b.sample({ action: 'keep', sha256, bytes }, file ?? undefined)
      if (r.status === 'kept') return { where: 'desktop', ...(r.path ? { path: r.path } : {}), ...(r.path && r.remembered === false ? { unremembered: r.why ?? '원래 경로를 기억하지 못했어요' } : {}) }
      return { where: 'none', why: 'why' in r ? r.why : r.status }
    } catch (e) { return { where: 'none', why: e instanceof Error ? e.message : String(e) } }
  }
  if (!hasIdb()) return { where: 'none', why: '이 브라우저에는 저장소가 없어요' }
  try { await idbRun('readwrite', (s) => s.put(bytes.slice(), sha256)); return { where: 'browser' } } catch (e) { return { where: 'none', why: `브라우저 저장소에 못 넣었어요: ${e instanceof Error ? e.message : String(e)}` } }
}

// ---------------------------------------------------------------- D3 검토 M3: 지우기(사람이 확인한 뒤) · 지운 표(되살리지 않음)
export const DROPPED_WHY = '지운 녹음 — 사람이 지운 소리라 되살리지 않아요'
const DROPPED_KEY = 'cw.samples.dropped.v1'
function droppedHere(): string[] { try { const j = JSON.parse(globalThis.localStorage?.getItem(DROPPED_KEY) ?? '[]'); return Array.isArray(j) ? j.filter((x) => typeof x === 'string') : [] } catch { return [] } }
function setDroppedHere(sha: string, on: boolean) {
  try { const l = droppedHere(); if (l.includes(sha) === on) return; globalThis.localStorage?.setItem(DROPPED_KEY, JSON.stringify(on ? [...l, sha] : l.filter((x) => x !== sha))) } catch { /* 저장소 없음 — 데스크톱 표가 따로 막음 */ }
}
/** 지운 소리인가(화면이 '지운 녹음'으로 보임) */
export const isDroppedSample = (sha: string) => droppedHere().includes(sha) || sampleWhy.get(sha) === DROPPED_WHY
/**
 * 그 지문의 소리를 앱 데이터에서 지움: 이 세션 메모리 · 데스크톱 앱 관리 사본(+고른 경로 기억) 또는 브라우저 저장소 · 지운 표에 남김.
 * 작품의 참조(옛 판·분기 포함)는 그대로일 수 있으나 다시 열어도 소리는 되살아나지 않고 '지운 녹음'으로 보임. 사람이 고른 원본 파일은 건드리지 않음.
 */
export async function dropSample(sha256: string): Promise<{ ok: true } | { ok: false; why: string }> {
  setDroppedHere(sha256, true) // 먼저 — 지우는 도중에 다시 열려도 되살리지 않게
  sessionSamples.delete(sha256); sampleWhy.set(sha256, DROPPED_WHY); bump()
  const b = bridge()
  try {
    if (b?.sample) { const r = await b.sample({ action: 'drop', sha256 }); if (r.status !== 'dropped') return { ok: false, why: 'why' in r && r.why ? r.why : r.status } }
    else if (hasIdb()) await idbRun('readwrite', (s) => s.delete(sha256))
    return { ok: true }
  } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) } }
}

export interface RestoreResult { restored: { name: string; from: 'copy' | 'source' | 'browser' }[]; missing: { name: string; why: string }[] }
const inflight = new Map<string, Promise<'copy' | 'source' | 'browser' | { why: string }>>()
async function loadOne(sha256: string, path: string | undefined): Promise<'copy' | 'source' | 'browser' | { why: string }> {
  if (droppedHere().includes(sha256)) return { why: DROPPED_WHY } // D3 M3: 사람이 지운 소리 — 옛 판·자동 저장·분기를 열어도 되살리지 않음
  const b = bridge()
  let bytes: Uint8Array | null = null, from: 'copy' | 'source' | 'browser' = 'browser'
  if (b?.sample) {
    const r = await b.sample({ action: 'load', sha256, ...(path ? { path } : {}) })
    if (r.status === 'dropped') return { why: DROPPED_WHY }
    if (r.status !== 'ok') return { why: r.status === 'changed' ? `원래 자리의 파일이 바뀌었어요(지문이 다름)${path ? ` · ${path}` : ''}` : ('why' in r && r.why) || r.status }
    bytes = r.bytes; from = r.from
  } else if (hasIdb()) {
    const v = await idbRun<unknown>('readonly', (s) => s.get(sha256)).catch(() => null)
    if (!(v instanceof Uint8Array)) return { why: '이 브라우저 저장소에 사본이 없어요' }
    bytes = v
  } else return { why: '저장소가 없어요' }
  const pcm = readWav(bytes)
  // D3 P3 메모(12-03): 읽는 await 동안 사람이 지웠으면(dropSample) 되살리지 않음 — 지운 표를 읽은 뒤 다시 봄
  if (droppedHere().includes(sha256) || sampleWhy.get(sha256) === DROPPED_WHY) return { why: DROPPED_WHY }
  sessionSamples.set(sha256, pcm)
  return from
}
/** 작품의 파일 샘플 중 이 세션에 없는 것을 다시 연결(같은 지문을 동시에 두 번 읽지 않음). 끝나면 구독자에게 알림 */
export async function restoreSamples(music: MusicSection | null | undefined): Promise<RestoreResult> {
  const out: RestoreResult = { restored: [], missing: [] }
  const want = (music?.assets ?? []).filter((a) => a.kind === 'file' && a.file && !sessionSamples.has(a.file.sha256))
  if (!want.length) return out
  await Promise.all(want.map(async (a) => {
    const f = a.file!
    let p = inflight.get(f.sha256)
    if (!p) { p = loadOne(f.sha256, f.path).catch((e: unknown) => ({ why: e instanceof Error ? e.message : String(e) })); inflight.set(f.sha256, p) }
    const r = await p; inflight.delete(f.sha256)
    if (typeof r === 'string') { sampleWhy.delete(f.sha256); out.restored.push({ name: f.name, from: r }) } else { sampleWhy.set(f.sha256, r.why); out.missing.push({ name: f.name, why: r.why }) }
  }))
  bump()
  return out
}

/** 음악 편집 화면: 파일 샘플 목록이 바뀌면(작품을 열었을 때 포함) 다시 연결해 보고, 원래 경로에서 다시 들였거나 못 찾았으면 알림 */
export function useSampleRestore(music: MusicSection, notify: (s: string) => void): void {
  useSyncExternalStore(sampleStore.subscribe, sampleStore.version)
  const key = music.assets.filter((a) => a.kind === 'file').map((a) => a.file!.sha256).join(',')
  useEffect(() => {
    if (!key) return
    let live = true
    void restoreSamples(music).then((r) => {
      if (!live) return
      const src = r.restored.filter((x) => x.from === 'source')
      if (src.length) notify(`앱 사본이 없어 원래 자리에서 지문을 맞춰 보고 다시 들였어요: ${src.map((x) => x.name).join(', ')}`)
      if (r.missing.length) notify(`샘플을 다시 연결하지 못했어요 — ${r.missing.map((x) => `${x.name}: ${x.why}`).join(' · ')}`)
    })
    return () => { live = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
}
