/**
 * 음악 WAV 내보내기(MUSIC-V1): 실시간과 **같은 계획기·같은 엔진 함수**로 그린다(오디오 장치 없음 — 계산만).
 * 길이 = 시작점부터 bars 마디(4/4) + 꼬리(tail초, 기본 0 — 루프 길이 그대로라 이어 붙이면 이어짐. 꼬리를 주면 딜레이·리버브·릴리즈가 그 안에서 끝남).
 * 돌려주는 것: 스테레오 PCM, 계획 이벤트(틱·프레임), 엔진이 실제 적용한 음 켜기(id·목표·실제 프레임), 통계(놓침·넘침·한계). 바깥 Fill 입력은 fillCycles로만(지어내지 않음).
 */
import { TICKS_PER_BAR, type MusicSection } from '../model/music.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { masterDsp } from '../worklets/master-dsp.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { driveDsp } from '../worklets/drive-dsp.ts'
import { EventIds, engineGraph, samplesFor, toEngineEvents, type EngineEvent } from './music-graph.ts'
import { planRange, tickToFrame, type PlanEvent } from './music-plan.ts'
import type { Pcm } from './music-samples.ts'

export interface MusicRenderOptions {
  sampleRate?: number
  bars?: number
  /** 시작점(마디, 0부터). 그 앞에서 시작해 시작점을 덮는 지속음·락은 시작점에서 다시(계획기 restoreAt) — FX 꼬리는 프리롤 없이 보장 안 함 */
  fromBar?: number
  tail?: number
  /** Fill을 켠 회차(트랙 ID → 회차 목록) */
  fillCycles?: Record<string, number[]>
  /** 가져온 파일 샘플(sha256 → PCM) */
  files?: (sha256: string) => Pcm | null
  block?: number
}
export interface MusicRender {
  L: Float32Array; R: Float32Array; sampleRate: number; frames: number
  plan: (PlanEvent & { frame: number })[]
  applied: { note: string; target: number; actual: number }[]
  stats: { missed: number; late: number; overflow: number; clipped: number; applied: number; voicesLeft: number }
  missingSamples: string[]
  peak: number; rms: number
  /** 마스터 리미터 지연(프레임, 끄면 0) — 파일에서는 보정해 잘라냄 · 실시간은 이만큼 늦게 들림 */
  latency: number
}

export function renderMusic(music: MusicSection, o: MusicRenderOptions = {}): MusicRender {
  const sr = o.sampleRate ?? 48000, bars = o.bars ?? music.bars, block = o.block ?? 128
  const startTick = Math.max(0, Math.round(o.fromBar ?? 0)) * TICKS_PER_BAR, endTick = startTick + bars * TICKS_PER_BAR, seg = { tick: startTick, frame: 0 }
  const frames = tickToFrame(endTick, music.bpm, sr, seg) + Math.round((o.tail ?? 0) * sr)
  const fill = o.fillCycles ? (t: string, c: number) => !!o.fillCycles![t]?.includes(c) : undefined
  const plan = planRange(music, startTick, endTick, { ...(fill ? { fill } : {}), ...(startTick > 0 ? { restoreAt: startTick } : {}) })
  const ids = new EventIds(), ev: EngineEvent[] = toEngineEvents(music, plan, sr, seg, ids)
  const dsp = musicDsp(sr, 0, (r: number) => rackKernel(r, RACK_IMPLS), masterDsp, driveDsp)
  const { pcm, missing } = samplesFor(music, o.files ?? (() => null))
  for (const [id, p] of pcm) dsp.setSample(id, p.rate, p.ch)
  dsp.graph(engineGraph(music, seg))
  dsp.events(ev)
  // 마스터 리미터 지연(lat 프레임, 끄면 0) 보정: 엔진은 실시간과 똑같이 lat 늦게 내고, 파일은 그만큼 더 그린 뒤 앞을 잘라 타임라인에 맞춤(DAW 내보내기의 지연 보정과 같은 뜻).
  // → WAV의 프레임 = 계획·이벤트 로그의 프레임. 실시간 재생은 같은 lat만큼 늦게 들림(보고 latency).
  const lat = dsp.latency, total = frames + lat
  const FL = new Float32Array(total), FR = new Float32Array(total)
  const applied: MusicRender['applied'] = []
  let missed = 0, late = 0, overflow = 0, clipped = 0, nApplied = 0
  const bl = new Float32Array(block), br = new Float32Array(block)
  for (let f = 0; f < total; f += block) {
    const n = Math.min(block, total - f)
    const sl = n === block ? bl : bl.subarray(0, n), sr2 = n === block ? br : br.subarray(0, n)
    dsp.process(sl, sr2, n, f)
    FL.set(sl, f); FR.set(sr2, f)
    if (((f / block) | 0) % 64 === 63 || f + n >= total) {
      const r = dsp.report() as { missed: number; late: number; overflow: number; clipped: number; applied: number[] }
      for (let i = 0; i < r.applied.length; i += 3) applied.push({ note: ids.noteText.get(r.applied[i]!) ?? String(r.applied[i]), target: r.applied[i + 1]!, actual: r.applied[i + 2]! })
      ;({ missed, late, overflow, clipped } = r); nApplied = r.applied.length ? nApplied + r.applied.length / 3 : nApplied
    }
  }
  const L = lat ? FL.slice(lat) : FL, R = lat ? FR.slice(lat) : FR
  let peak = 0, sum = 0
  for (let i = 0; i < frames; i++) { const a = Math.max(Math.abs(L[i]!), Math.abs(R[i]!)); if (a > peak) peak = a; sum += (L[i]! * L[i]! + R[i]! * R[i]!) / 2 }
  return {
    L, R, sampleRate: sr, frames,
    plan: plan.map((e) => ({ ...e, frame: tickToFrame(e.tick, music.bpm, sr, seg) })),
    applied, stats: { missed, late, overflow, clipped, applied: nApplied, voicesLeft: dsp.activeVoices() },
    missingSamples: missing, peak, rms: Math.sqrt(sum / Math.max(1, frames)), latency: lat,
  }
}
