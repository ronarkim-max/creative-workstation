/**
 * 음악 WAV 내보내기(MUSIC-V1): 실시간과 **같은 재생기(MusicPlayer — 블록마다 스스로 계획)·같은 엔진 함수**로 그린다(오디오 장치 없음 — 계산만).
 * MUSIC-PRO 3: 예전에는 범위 전체를 한 번에 계획해 넣었다 — 이제 실시간 처리기와 같은 길(같은 계획 창·같은 넣는 순서)이라 둘의 차이가 구조로 생기지 않는다.
 * 길이 = 시작점부터 bars 마디(FX-10: ticksPerBar = 작품 박자의 마디 · 없으면 4/4) + 꼬리(tail초, 기본 0 — 루프 길이 그대로라 이어 붙이면 이어짐. 꼬리를 주면 딜레이·리버브·릴리즈가 그 안에서 끝남).
 * 돌려주는 것: 스테레오 PCM, 계획 이벤트(틱·프레임), 엔진이 실제 적용한 음 켜기(id·목표·실제 프레임), 통계(놓침·넘침·한계). 바깥 Fill 입력은 fillCycles로만(지어내지 않음).
 */
import { TICKS_PER_BAR } from '../model/music.ts'
import { cardinalRackKernel } from '../worklets/cardinal-rack.ts'
import { cardinalKernel, withCardinal } from '../worklets/cardinal-kernel.ts'
import { cardinalModule, setCardinalModule } from '../worklets/cardinal-module.ts'
import wasmB64 from '../worklets/cardinal/cardinal-lite.wasm?b64'
import { pdKernel, withPd } from '../worklets/pd-kernel.ts'
import { pdIslandKernel } from '../worklets/pd-islands.ts'
import { pdEvReader, type PdEvPack, type PdEvent } from '../worklets/pd-ev.ts'
import type { PdAtom } from '../worklets/pd-msg.ts'
import { pdModule } from '../worklets/pd-module.ts'
import { masterDsp } from '../worklets/master-dsp.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { driveDsp } from '../worklets/drive-dsp.ts'
import { samplesFor } from './music-graph.ts'
import { MusicPlayer, framesBetween, type PlayMusic, type SentEvent } from './music-player.ts'
import { frameToTick, sortEvents, type PlanEvent } from './music-plan.ts'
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
  /** FX-10: 한 마디 틱(작품 박자 — ticksPerBar(beatsPerBar)). bars·fromBar를 이것으로 셈. 없으면 4/4 */
  ticksPerBar?: number
  /** ARRANGE-01: 그릴 범위(틱). 주면 bars·fromBar 대신 이 범위 */
  range?: { from: number; to: number }
  /**
   * ART-TIDEWELL-01: 바깥에서 Pd 트랙 [r 이름]에 오는 값(실시간에는 Blender 면적 잇기·Pd 패널이 pdSend로 보냄)을 WAV에서도 — 그 블록 첫 틱 → { 이름: 값 }.
   * 블록마다 모든 Pd 트랙에(실시간 pd-send와 같은 길: dsp.rackMessage). 없으면 아무것도 안 보냄(시계는 재생기가 늘 보냄)
   */
  pdSends?: (tick: number) => Record<string, number>
  /**
   * RUE P1-msg: 실시간 처리기의 'pd-send'(atoms·at — symbol·list·bang·anything)와 같은 형식 있는 시각 메시지. at = 이 렌더의 프레임(0 = 그리기 시작).
   * 블록마다 그 블록 안 것을 **목록 차례대로** 커널 큐에 넣어(그 블록 직전에 처리기에 도착한 것과 같음) 실시간과 같은 블록 오프셋으로 Pd 시계에(pd-msg.ts —
   * 큐가 시각 차례로 세움). track이 없으면 모든 Pd 트랙. 큐(256)가 차서 거절된 수·시각이 수가 아닌 메시지 수는 결과 pdMsgLoss에(3차 5)
   */
  pdMessages?: readonly { track?: string; send: string; atoms: PdAtom[]; at: number }[]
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
  /** RUE P1-msg: Pd 트랙마다 [s cw_out_…] 사건(실시간 보고와 같은 꼴 · 프레임 = 이 렌더 프레임, 리미터 지연 보정 전) · 손실 셈 */
  pdEvents: Record<string, PdEvent[]>
  pdEvLoss: Record<string, { drop: number; fdrop: number; evicted: number; fevicted: number; unnamed: number; symCut: number }>
  /** RUE P1-msg: pdMessages 중 커널이 받지 않은 수(큐가 참·잘못된 꼴 — rejected) · 시각이 유한한 수가 아니라 넣지 않은 수(badTime) — Pd 트랙마다 */
  pdMsgLoss: Record<string, { rejected: number; badTime: number }>
}

/** CARDINAL-RACK-01: WAV·시험은 처리기 메시지를 기다리지 않고 같은 wasm 바이트를 바로(동기) 컴파일 — 메인 스레드 동기 컴파일 한도(8MB) 안의 크기 */
function ensureCardinal() {
  if (cardinalModule()) return
  try { const bin = atob(wasmB64), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); setCardinalModule(new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(b)) } catch { /* 못 하면 랙 트랙은 조용(상태 waiting-wasm) */ }
}
/**
 * FX-06: 조금씩 그리기 — 같은 계산을 블록 묶음으로 끊어(step) 일꾼 스레드가 진행을 알리고 취소할 수 있게. renderMusic은 이것을 한 번에 끝까지 돌린 것이라
 * 두 길의 결과는 비트까지 같다(같은 순서의 같은 연산 — 끊는 자리만 다름).
 */
export interface MusicRenderJob {
  /** 그릴 전체 프레임(리미터 지연 보정 포함) */
  readonly total: number
  /** 지금까지 그린 프레임 */
  readonly done: number
  /** 블록 단위로 최대 maxFrames만큼 더 그림. 끝났으면 true */
  step(maxFrames: number): boolean
  /** 다 그린 뒤 결과(끝나기 전에 부르면 끝까지 그림) */
  finish(): MusicRender
}
export function renderMusic(music: PlayMusic, o: MusicRenderOptions = {}): MusicRender { return startMusicRender(music, o).finish() }
export function startMusicRender(music: PlayMusic, o: MusicRenderOptions = {}): MusicRenderJob {
  ensureCardinal()
  const sr = o.sampleRate ?? 48000, bars = o.bars ?? music.bars, block = o.block ?? 128
  const tpb = o.ticksPerBar && o.ticksPerBar > 0 ? o.ticksPerBar : TICKS_PER_BAR
  const startTick = o.range ? Math.max(0, Math.round(o.range.from)) : Math.max(0, Math.round(o.fromBar ?? 0)) * tpb, endTick = o.range ? Math.max(startTick + 1, Math.round(o.range.to)) : startTick + bars * tpb, seg = { tick: startTick, frame: 0 }
  const frames = framesBetween(music, startTick, endTick, sr) + Math.round((o.tail ?? 0) * sr) // 템포 지도가 있으면 구간마다(CW-302 S2)
  const fill = o.fillCycles ? (t: string, c: number) => !!o.fillCycles![t]?.includes(c) : undefined
  const sent: SentEvent[] = []
  const player = new MusicPlayer(sr, () => musicDsp(sr, 0, (r: number) => withPd(withCardinal(cardinalRackKernel(r, cardinalModule), cardinalKernel(r, cardinalModule)), pdIslandKernel(pdKernel(r, pdModule), { eager: true })), masterDsp, driveDsp), { ...(fill ? { fill } : {}), noLoop: true, onSent: (e) => sent.push(e), endTick })
  const dsp = player.dsp
  const { pcm, missing } = samplesFor(music, o.files ?? (() => null))
  for (const [id, p] of pcm) dsp.setSample(id, p.rate, p.ch)
  player.play(music, startTick, 0)
  // 마스터 리미터 지연(lat 프레임, 끄면 0) 보정: 엔진은 실시간과 똑같이 lat 늦게 내고, 파일은 그만큼 더 그린 뒤 앞을 잘라 타임라인에 맞춤(DAW 내보내기의 지연 보정과 같은 뜻).
  // → WAV의 프레임 = 계획·이벤트 로그의 프레임. 실시간 재생은 같은 lat만큼 늦게 들림(보고 latency).
  const lat = dsp.latency, total = frames + lat
  const FL = new Float32Array(total), FR = new Float32Array(total)
  const applied: MusicRender['applied'] = []
  let missed = 0, late = 0, overflow = 0, clipped = 0, nApplied = 0
  const bl = new Float32Array(block), br = new Float32Array(block)
  let f = 0
  // RUE P1-msg: 형식 있는 시각 메시지(at 차례 — 같은 at은 목록 차례)와 사건 읽기(트랙마다)
  // 블록 번호 → 그 블록의 메시지(목록 차례). 시각이 유한한 수가 아니면 넣지 않고 셈(뒤를 막지 않음)
  const msgLoss = new Map<string, { rejected: number; badTime: number }>(), loss = (id: string) => { let l = msgLoss.get(id); if (!l) { l = { rejected: 0, badTime: 0 }; msgLoss.set(id, l) } return l }
  const pdIds = music.tracks.filter((t) => t.pd).map((t) => t.id)
  for (const id of pdIds) loss(id)
  const byBlock = new Map<number, NonNullable<MusicRenderOptions['pdMessages']>[number][]>()
  for (const m of o.pdMessages ?? []) {
    if (!(typeof m.at === 'number' && Number.isFinite(m.at))) { for (const id of pdIds) if (!m.track || m.track === id) loss(id).badTime++; continue }
    const k = Math.max(0, Math.floor(m.at / block)); let l = byBlock.get(k); if (!l) { l = []; byBlock.set(k, l) } l.push(m)
  }
  const evRead = new Map<string, ReturnType<typeof pdEvReader>>()
  const readEv = (trackEv: unknown) => {
    if (!trackEv || typeof trackEv !== 'object') return
    for (const [tid, pk] of Object.entries(trackEv as Record<string, PdEvPack | undefined>)) {
      if (!pk || !pk.b) continue
      let rd = evRead.get(tid); if (!rd) { rd = pdEvReader(Infinity); evRead.set(tid, rd) }
      rd.read(pk)
    }
  }
  const step = (maxFrames: number): boolean => {
  const stop = Math.min(total, f + Math.max(block, maxFrames))
  for (; f < stop; f += block) {
    const n = Math.min(block, total - f)
    const sl = n === block ? bl : bl.subarray(0, n), sr2 = n === block ? br : br.subarray(0, n)
    for (const m of byBlock.get(f / block) ?? []) for (const id of pdIds) if (!m.track || m.track === id) { if (!dsp.rackMessage(id, { send: m.send, atoms: m.atoms, at: m.at })) loss(id).rejected++ }
    if (o.pdSends) { const v = o.pdSends(Math.max(0, frameToTick(f, player.bpm, sr, player.seg))); for (const t of music.tracks) if (t.pd) for (const [k, x] of Object.entries(v)) dsp.rackMessage(t.id, { send: k, v: x }) }
    player.process(sl, sr2, n, f)
    FL.set(sl, f); FR.set(sr2, f)
    if (Math.floor((f + n) / 4096) > Math.floor(f / 4096) || f + n >= total) { // 실시간 처리기와 같은 4096프레임마다(사건 칸을 같은 주기로 읽음 — 3차 4)
      const r = dsp.report() as { missed: number; late: number; overflow: number; clipped: number; applied: number[]; trackEv?: unknown }
      readEv(r.trackEv)
      for (let i = 0; i < r.applied.length; i += 3) applied.push({ note: player.noteText(r.applied[i]!) ?? String(r.applied[i]), target: r.applied[i + 1]!, actual: r.applied[i + 2]! })
      ;({ missed, late, overflow, clipped } = r); nApplied = r.applied.length ? nApplied + r.applied.length / 3 : nApplied
    }
  }
  return f >= total
  }
  let result: MusicRender | null = null
  const finish = (): MusicRender => {
  if (result) return result
  while (!step(Infinity)) { /* 끝까지 */ }
  const L = lat ? FL.slice(lat) : FL, R = lat ? FR.slice(lat) : FR
  let peak = 0, sum = 0
  for (let i = 0; i < frames; i++) { const a = Math.max(Math.abs(L[i]!), Math.abs(R[i]!)); if (a > peak) peak = a; sum += (L[i]! * L[i]! + R[i]! * R[i]!) / 2 }
  result = {
    L, R, sampleRate: sr, frames,
    plan: sortEvents(sent.map(({ n: _n, id: _id, frame: _f, ...e }) => e as PlanEvent)).map((e) => ({ ...e, frame: framesBetween(music, seg.tick, e.tick, sr) + seg.frame })),
    applied, stats: { missed, late, overflow, clipped, applied: nApplied, voicesLeft: dsp.activeVoices() },
    missingSamples: missing, peak, rms: Math.sqrt(sum / Math.max(1, frames)), latency: lat,
    pdEvents: Object.fromEntries([...evRead].map(([id, rd]) => [id, rd.since(null)])),
    pdEvLoss: Object.fromEntries([...evRead].map(([id, rd]) => [id, { drop: rd.st.drop, fdrop: rd.st.fdrop, evicted: rd.st.evicted, fevicted: rd.st.fevicted, unnamed: rd.st.unnamed, symCut: rd.st.symCut }])),
    pdMsgLoss: Object.fromEntries(msgLoss),
  }
  return result
  }
  return { total, get done() { return Math.min(f, total) }, step, finish }
}
