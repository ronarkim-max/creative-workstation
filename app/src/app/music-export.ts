/**
 * FX-06(D-C2 · C-22·C-23): WAV 내보내기를 화면 줄 밖에서. 예전: music-editor가 renderMusic을 화면 줄에서 동기로 불러 3분 곡에 화면이 50초 멈춤(VM)·진행·취소 없음.
 * 이제: 일꾼 스레드(music-export-worker.ts)가 **같은 renderMusic 계산**(startMusicRender — 끊어 그려도 결과 비트 같음)을 돌리고 진행을 알림 · 취소 = 스레드를 끝냄.
 * 스레드를 못 띄우는 환경이면 화면 줄에서 같은 계산을 1초 분량씩 끊어 그 사이에 화면에 양보(진행·취소 그대로 — 멈춤은 짧아질 뿐 없어지지 않음, 정직하게 '화면 줄'이라고 알림).
 * 스템 = 들리는 트랙마다 그 트랙만 솔로로 같은 엔진(loop/music-stem.ts).
 */
import workerFile from './music-export-worker.ts?worker&url'
import { boxWorkerUrl } from './js-box.ts'
import { startMusicRender, type MusicRender, type MusicRenderOptions } from '../loop/music-render.ts'
import type { PlayMusic } from '../loop/music-player.ts'
import type { Pcm } from '../loop/music-samples.ts'
import { stemMusic } from '../loop/music-stem.ts'
import { loadCardinal } from './cardinal-wasm-load.ts'
import { loadPd } from './pd-wasm-load.ts'
import { restoreSamples, sessionSamples } from './music-sample-store.ts'
import type { EncodeRequest, ExportReply, ExportRequest } from './music-export-worker.ts'
import { encodeExport, encodeRecording, type ExportEncode, type ExportFile, type ExportSummary } from '../loop/music-export-encode.ts'

export type ExportRender = MusicRender & { track?: string }
export interface ExportProgress { job: number; jobs: number; done: number; total: number; where: 'worker' | 'main'; /** 그리기가 끝나고 WAV·ZIP 파일을 쓰는 중(화면 줄에서는 이 동안 취소·진행이 멈춤) */ phase?: 'write' }
export interface ExportResult { renders: ExportRender[]; out?: { files: ExportFile[]; summary: ExportSummary } }
export interface ExportRun { promise: Promise<ExportResult>; cancel: () => void; where: 'worker' | 'main' }
export class ExportCancelled extends Error { constructor() { super('내보내기를 취소했어요') } }

const dev = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV
let seq = 0
const filesOf = (m: PlayMusic): [string, Pcm][] => m.assets.flatMap((a) => (a.kind === 'file' && a.file && sessionSamples.has(a.file.sha256) ? [[a.file.sha256, sessionSamples.get(a.file.sha256)!] as [string, Pcm]] : []))

function makeWorker(): Worker | null {
  try { if (typeof Worker === 'undefined' || (globalThis as { __cwExportMain?: boolean }).__cwExportMain) return null /* 시험: 화면 줄 길 */; return new Worker(boxWorkerUrl(workerFile), { name: 'cw-music-export', type: dev ? 'module' : 'classic' }) } catch { return null }
}

/** 섞은 것(mix)과 스템(트랙 ID들)을 그림. onProgress는 일마다·약 1초 분량마다 */
export function exportMusic(music: PlayMusic, opts: Omit<MusicRenderOptions, 'files' | 'pdSends'>, o: { mix?: boolean; stems?: string[]; encode?: ExportEncode; onProgress?: (p: ExportProgress) => void } = {}): ExportRun {
  const mix = o.mix ?? true, stems = o.stems ?? []
  // 검토 11-26: 다시 연 작품의 샘플을 앱 사본에서 다시 들이는 중이면 끝날 때까지 기다린 뒤 PCM을 모음(그 사이에 누르면 샘플 없는 WAV가 됐음)
  const ready = restoreSamples(music).catch(() => null)
  const w = makeWorker()
  if (w) {
    const id = ++seq
    let cancelled = false, settled = false // 검토 2차: 끝(성공·오류·취소)이 나면 준비가 늦게 끝나도 이 스레드에 다시 보내지 않음
    const mods = Promise.all([music.tracks.some((t) => t.cardinal || t.rack) ? loadCardinal() : null, music.tracks.some((t) => t.pd) ? loadPd() : null]) // 화면이 이미 컴파일한 모듈을 넘김(스레드에서 다시 컴파일하면 몇 초)
    let reject: (e: Error) => void = () => {}
    const promise = new Promise<ExportResult>((resolve, rej) => {
      reject = rej
      w.onmessage = (e: MessageEvent<ExportReply>) => {
        const r = e.data; if (r.id !== id) return
        if (settled) return
        if (r.kind === 'progress') o.onProgress?.({ job: r.job, jobs: r.jobs, done: r.done, total: r.total, where: 'worker', ...(r.phase ? { phase: r.phase } : {}) })
        else if (r.kind === 'done') { settled = true; w.terminate(); resolve({ renders: r.renders, ...(r.out ? { out: r.out } : {}) }) }
        else { settled = true; w.terminate(); rej(new Error(r.error)) }
      }
      w.onerror = (e) => { e.preventDefault(); if (settled) return; settled = true; w.terminate(); rej(new Error(e.message || '내보내기 스레드 오류')) }
    })
    void Promise.all([mods.catch(() => [null, null] as const), ready]).then(([[cardinal, pd]]) => {
      if (cancelled || settled) return // 취소·오류(스레드 끝냄) 뒤에는 보내지 않음
      try { w.postMessage({ id, mods: { cardinal, pd }, music, opts, files: filesOf(music), stems, mix, ...(o.encode ? { encode: o.encode } : {}) } satisfies ExportRequest) }
      catch (e) { settled = true; w.terminate(); reject(e instanceof Error ? e : new Error(String(e))) }
    })
    return { promise, where: 'worker', cancel: () => { if (cancelled || settled) return; cancelled = settled = true; w.terminate(); reject(new ExportCancelled()) } }
  }
  // 스레드 없음: 화면 줄에서 끊어 그림(같은 계산)
  let cancelled = false, onCancel: () => void = () => {}
  const stopped = new Promise<never>((_, rej) => { onCancel = () => rej(new ExportCancelled()) }); stopped.catch(() => undefined)
  /** 로딩(샘플 복원·엔진)은 취소가 오면 그 자리에서 끝냄(검토 2차) — 기다리던 일은 그대로 끝나지만 결과를 쓰지 않음 */
  const orCancel = <T,>(p: Promise<T>): Promise<T> => Promise.race([p, stopped])
  const promise = (async () => {
    await orCancel(ready)
    const files = filesOf(music)
    if (music.tracks.some((t) => t.cardinal || t.rack)) await orCancel(loadCardinal())
    if (music.tracks.some((t) => t.pd)) await orCancel(loadPd())
    const map = new Map(files), jobs: { music: PlayMusic; track?: string }[] = [...(mix ? [{ music }] : []), ...stems.map((t) => ({ music: stemMusic(music, t), track: t }))], out: ExportRender[] = []
    for (let j = 0; j < jobs.length; j++) {
      const job = startMusicRender(jobs[j]!.music, { ...opts, files: (h) => map.get(h) ?? null })
      for (;;) {
        if (cancelled) throw new ExportCancelled()
        const end = job.step(24000)
        o.onProgress?.({ job: j, jobs: jobs.length, done: job.done, total: job.total, where: 'main' })
        if (end) break
        await new Promise((r) => setTimeout(r, 0))
      }
      out.push({ ...job.finish(), ...(jobs[j]!.track ? { track: jobs[j]!.track } : {}) })
    }
    // 화면 줄 길: WAV 글쓰기·ZIP 한 번은 끊지 못함 — 단계 신호 phase 'write'(화면이 '파일 쓰는 중'으로 보임)를 보내고, 한 번 양보해 그려지게·눌린 취소를 받음
    if (o.encode) { o.onProgress?.({ job: jobs.length - 1, jobs: jobs.length, done: 1, total: 1, where: 'main', phase: 'write' }); await new Promise((r) => setTimeout(r, 0)) }
    if (cancelled) throw new ExportCancelled()
    return { renders: out, ...(o.encode ? { out: encodeExport(music, out, o.encode, mix) } : {}) }
  })()
  return { promise, where: 'main', cancel: () => { cancelled = true; onCancel() } }
}

/** FX-12: 녹음한 소리를 WAV 파일로(일꾼 스레드 — 없으면 화면 줄에서) */
export async function encodeRecorded(L: Float32Array, R: Float32Array, sampleRate: number, encode: ExportEncode): Promise<{ files: ExportFile[]; summary: ExportSummary }> {
  const w = makeWorker()
  if (!w) return encodeRecording(L, R, sampleRate, encode)
  const id = ++seq
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<ExportReply>) => { const r = e.data; if (r.id !== id || r.kind === 'progress') return; w.terminate(); if (r.kind === 'done' && r.out) resolve(r.out); else reject(new Error(r.kind === 'error' ? r.error : '파일을 못 만들었어요')) }
    w.onerror = (e) => { e.preventDefault(); w.terminate(); reject(new Error(e.message || '내보내기 스레드 오류')) }
    w.postMessage({ id, pcm: { L, R, sampleRate }, encode } satisfies EncodeRequest, [L.buffer, R.buffer])
  })
}
