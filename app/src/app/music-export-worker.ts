/**
 * FX-06 음악 WAV 내보내기 일꾼 스레드(Worker): 화면 줄 밖에서 **같은 renderMusic 계산**(startMusicRender — 끊어 그려도 결과 비트 같음)을 돌려
 * 진행을 알리고, 취소는 화면이 이 스레드를 끝냄(terminate). 스레드에는 작품 음악 사본·샘플 PCM만 있고 파일·소리 장치·다리는 없다.
 * 일 하나 = 섞은 것(mix) + 고른 트랙 스템(그 트랙만 솔로 — 같은 엔진·같은 마스터). encode를 주면 WAV 글쓰기·음량 재기·이벤트 로그·스템 ZIP까지 여기서
 * (긴 곡에서 그것만으로도 화면이 몇 초 멈췄음) — 화면은 받은 바이트를 내려받기만 한다.
 */
import { startMusicRender, type MusicRender, type MusicRenderOptions } from '../loop/music-render.ts'
import type { PlayMusic } from '../loop/music-player.ts'
import type { Pcm } from '../loop/music-samples.ts'
import { loadPd } from './pd-wasm-load.ts'
import { setCardinalModule } from '../worklets/cardinal-module.ts'
import { setPdModule } from '../worklets/pd-module.ts'
import { stemMusic } from '../loop/music-stem.ts'
import { encodeExport, encodeRecording, type ExportEncode, type ExportFile, type ExportSummary } from '../loop/music-export-encode.ts'

/** FX-12: 녹음한 소리(들은 그대로)를 WAV로만 — 그리기 없음 */
export interface EncodeRequest { id: number; pcm: { L: Float32Array; R: Float32Array; sampleRate: number }; encode: ExportEncode }
export interface ExportRequest { id: number; pcm?: undefined; /** 화면이 이미 컴파일한 엔진 wasm 모듈(스레드에 그대로 넘김 — 다시 컴파일하지 않음) */ mods?: { cardinal?: WebAssembly.Module | null; pd?: WebAssembly.Module | null }; music: PlayMusic; opts: Omit<MusicRenderOptions, 'files' | 'pdSends'>; files: [string, Pcm][]; stems: string[]; mix: boolean; encode?: ExportEncode }
export type ExportReply =
  | { id: number; kind: 'progress'; job: number; jobs: number; done: number; total: number; phase?: 'write' }
  | { id: number; kind: 'done'; renders: (MusicRender & { track?: string })[]; out?: { files: ExportFile[]; summary: ExportSummary } }
  | { id: number; kind: 'error'; error: string }

const STEP = 48000 // 한 번에 그릴 프레임(약 1초) — 그 사이에 진행을 알림
const scope = self as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: { data: ExportRequest | EncodeRequest }) => void) | null }
scope.onmessage = async (e) => {
  const q = e.data
  if (q.pcm) { // FX-12 녹음 → WAV(화면 줄에서 디더·글쓰기를 안 하게)
    try { const enc = encodeRecording(q.pcm.L, q.pcm.R, q.pcm.sampleRate, q.encode); scope.postMessage({ id: q.id, kind: 'done', renders: [], out: enc } satisfies ExportReply, enc.files.map((f) => f.bytes.buffer as ArrayBuffer)) }
    catch (err) { scope.postMessage({ id: q.id, kind: 'error', error: String(err instanceof Error ? err.message : err).slice(0, 300) } satisfies ExportReply) }
    return
  }
  try {
    if (q.mods?.cardinal) setCardinalModule(q.mods.cardinal) // 화면이 컴파일한 같은 모듈 — 없으면 render가 같은 바이트를 컴파일
    if (q.mods?.pd) setPdModule(q.mods.pd); else if (q.music.tracks.some((t) => t.pd)) await loadPd() // Pd 트랙도 같은 wasm으로(메인과 같은 바이트)
    const files = new Map(q.files)
    const jobs: { music: PlayMusic; track?: string }[] = [...(q.mix ? [{ music: q.music }] : []), ...q.stems.map((t) => ({ music: stemMusic(q.music, t), track: t }))]
    const out: (MusicRender & { track?: string })[] = []
    for (let j = 0; j < jobs.length; j++) {
      const job = startMusicRender(jobs[j]!.music, { ...q.opts, files: (h) => files.get(h) ?? null })
      scope.postMessage({ id: q.id, kind: 'progress', job: j, jobs: jobs.length, done: 0, total: job.total } satisfies ExportReply)
      while (!job.step(STEP)) scope.postMessage({ id: q.id, kind: 'progress', job: j, jobs: jobs.length, done: job.done, total: job.total } satisfies ExportReply)
      out.push({ ...job.finish(), ...(jobs[j]!.track ? { track: jobs[j]!.track } : {}) })
    }
    if (q.encode) { // 화면은 바이트만 받음(소리 배열은 보내지 않음)
      scope.postMessage({ id: q.id, kind: 'progress', job: jobs.length - 1, jobs: jobs.length, done: 1, total: 1, phase: 'write' } satisfies ExportReply) // 단계 신호: 파일 쓰는 중(검토 3차)
      const enc = encodeExport(q.music, out, q.encode, q.mix), slim = out.map((r) => ({ ...r, L: new Float32Array(0), R: new Float32Array(0) }))
      scope.postMessage({ id: q.id, kind: 'done', renders: slim, out: enc } satisfies ExportReply, enc.files.map((f) => f.bytes.buffer as ArrayBuffer))
    } else scope.postMessage({ id: q.id, kind: 'done', renders: out } satisfies ExportReply, out.flatMap((r) => [r.L.buffer, r.R.buffer]))
  } catch (err) { scope.postMessage({ id: q.id, kind: 'error', error: String(err instanceof Error ? err.message : err).slice(0, 300) } satisfies ExportReply) }
}
