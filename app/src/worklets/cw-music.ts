/**
 * 음악 처리기(AudioWorklet 'cw-music', MUSIC-V1 · MUSIC-PRO 3). **이 파일이 처리기 묶음의 입구**다 — tools/music-worklet-bundle.ts가 rolldown으로
 * 이 파일과 가져오는 것(재생기·계획기·엔진·랙)을 IIFE 글 하나로 묶어 assets/cw-music-worklet.js로 내보낸다(vite.config cwWorklets · 개발 서버도 같은 글).
 * 시퀀서 시계는 여기 있다: MusicPlayer(loop/music-player.ts)가 소리 스레드 안에서 스스로 계획한다 — 메인 스레드(화면)가 멈춰도 놓치지 않음.
 * 메시지(모두 epoch를 가짐 — 다른 세대는 버리고 셈): music(작품 바뀜) · play · stop · fill · sample · drop · probe · ping · cardinal-wasm(카디널 엔진 wasm 모듈 — CARDINAL-WASM-01) · pd-wasm · pd-send(앱 안 Pure Data — PD-LITE-01)
 *  · rec-start · rec-buf · rec-stop(FX-12 들은 그대로 녹음: 이 처리기가 내는 마스터 출력을 조각으로 메인에 — 조각 버퍼는 메시지 처리에서만 만들고(블록마다 할당 없음 — 조각이 찰 때 메시지 하나만) 메인이 돌려줌, 모자라면 버린 프레임을 셈).
 * 보고(report)는 약 4096프레임마다 한 번: 적용·놓침·넘침·보이스·미터 + 새로 계획한 이벤트·편집 기록·구간. play·편집 직후에는 구간(seg)을 바로 알림.
 * 구간·보고에는 재생 번호(run — play 메시지가 줌)가 실림: 멈춘 동안의 보고에도 지난 재생의 구간이 남아 있기 때문(PLAY-START-01).
 * WAV 내보내기(loop/music-render.ts)도 같은 MusicPlayer를 같은 순서로 부른다.
 */
import { MusicPlayer } from '../loop/music-player.ts'
import { masterDsp } from './master-dsp.ts'
import { musicDsp } from './music-dsp.ts'
import { driveDsp } from './drive-dsp.ts'
import { cardinalRackKernel } from './cardinal-rack.ts'
import { cardinalKernel, withCardinal } from './cardinal-kernel.ts'
import { cardinalModule, setCardinalModule } from './cardinal-module.ts'
import { pdKernel, withPd } from './pd-kernel.ts'
import { pdIslandKernel } from './pd-islands.ts'
import { pdModule, setPdModule } from './pd-module.ts'

// AudioWorkletGlobalScope(타입 라이브러리에 없음)
declare const AudioWorkletProcessor: new () => { readonly port: MessagePort }
declare function registerProcessor(name: string, c: unknown): void
declare const sampleRate: number
declare const currentFrame: number
/** 처리기 블록 길이(Chrome renderSizeHint 이후) — 없는 환경도 있음 */
declare const renderQuantumSize: number | undefined

// oxlint-disable-next-line no-explicit-any
type Msg = Record<string, any>

class CwMusic extends AudioWorkletProcessor {
  epoch: number
  p: MusicPlayer
  e: MusicPlayer['dsp']
  stale = 0
  cardinalNote = ''
  pdNote = ''
  last: number
  /** FX-12 녹음: 켬 · 번호 · 조각 길이 · 빈 조각 · 채우는 조각 · 그 안 자리 · 버린 프레임 · 녹음한 프레임 */
  rec: { id: number; size: number; pool: [Float32Array, Float32Array][]; cur: [Float32Array, Float32Array] | null; pos: number; dropped: number; frames: number; start: number; mic: boolean; beat0: number } | null = null
  /** D3 Capture: 마이크가 안 이어진 블록은 0으로 씀(시계 자리 유지) — 처음 한 번 만든 0 칸 */
  private zeros = new Float32Array(128)
  constructor(options?: { processorOptions?: { epoch?: number; renderQuantumSize?: number } }) {
    super()
    const o = (options && options.processorOptions) || {}
    this.epoch = (o.epoch ?? 0) | 0
    const epoch = this.epoch
    this.p = new MusicPlayer(sampleRate, () => musicDsp(sampleRate, epoch, (r: number) => withPd(withCardinal(cardinalRackKernel(r, cardinalModule), cardinalKernel(r, cardinalModule)), pdIslandKernel(pdKernel(r, pdModule, epoch), { SR: r, mod: pdModule, playing: () => !!this.p && this.p.playing })) /* RUE P1-msg: 사건 세대 기준 = 이 처리기 epoch(처리기마다) · CARDINAL-RACK-01: 랙 트랙도 Rack 엔진 모듈(wasm) — 예전 JS 커널은 비교 시험에만 */, masterDsp, driveDsp))
    this.e = this.p.dsp
    this.e.frame = currentFrame; this.last = currentFrame
    // 블록 크기는 고정이라 가정하지 않음(MUSIC-PRO 2): 전역 renderQuantumSize → processorOptions → 없으면 Web Audio 기본 블록. 처음 한 번 버퍼를 맞춰 두고, process는 받은 출력 길이를 씀
    const rq = typeof renderQuantumSize === 'number' && renderQuantumSize > 0 ? renderQuantumSize : ((o.renderQuantumSize ?? 0) | 0) > 0 ? (o.renderQuantumSize! | 0) : 128
    this.e.prepare(rq)
    this.port.onmessage = (m: MessageEvent) => this.msg(m.data as Msg)
  }
  /** PLAY-START-01: 지금 재생 번호(메인이 play마다 +1) — 구간·보고에 실어 메인이 지난 재생의 구간을 새 재생에 쓰지 않게 */
  private run = 0
  private seg() { this.port.postMessage({ kind: 'seg', epoch: this.epoch, run: this.run, seg: this.p.seg, bpm: this.p.bpm, frame: this.e.frame }) }
  msg(d: Msg) {
    if (!d || typeof d !== 'object') return
    if (d.epoch !== this.epoch) { this.stale++; return }
    switch (d.kind) {
      case 'music': this.p.setMusic(d.music); this.seg(); break
      case 'play': this.run = typeof d.run === 'number' ? d.run : this.run; this.p.play(d.music, d.fromTick ?? 0, d.startFrame); this.seg(); break
      case 'stop': this.p.stop(); break
      case 'fill': this.p.setFill(!!d.on); break
      case 'sample': this.e.setSample(d.id, d.rate, d.ch); break
      case 'drop': this.e.dropSample(d.id); break
      case 'probe': this.e.setProbe(d.track, d.probe); break
      case 'cardinal-wasm': { // 바이트를 받아 여기서 컴파일(WebAssembly.Module을 보내면 처리기에서 messageerror로 떨어짐 — Chrome 실측 11-18)
        const WA = (globalThis as { WebAssembly?: { Module: new (b: unknown) => object } }).WebAssembly
        let m: object | null = d.module && WA && d.module instanceof WA.Module ? d.module : null
        try { if (!m && WA && d.bytes) m = new WA.Module(d.bytes) } catch (e) { this.cardinalNote = `compile failed: ${e instanceof Error ? e.message : String(e)}` }
        this.cardinalNote = m ? 'ok' : this.cardinalNote || `no module (${typeof d.module})`
        setCardinalModule(m); this.p.refreshGraph(); break
      }
      case 'pd-wasm': { // PD-LITE-01: 카디널과 같은 길(바이트 → 여기서 컴파일)
        const WA = (globalThis as { WebAssembly?: { Module: new (b: unknown) => object } }).WebAssembly
        let m: object | null = null
        try { if (WA && d.bytes) m = new WA.Module(d.bytes) } catch (e) { this.pdNote = `compile failed: ${e instanceof Error ? e.message : String(e)}` }
        this.pdNote = m ? 'ok' : this.pdNote || 'no bytes'
        setPdModule(m); this.p.refreshGraph(); break
      }
      case 'pd-send': if (typeof d.track === 'string') { if (Array.isArray(d.atoms)) { const m = this.pdMsg; m.send = d.name; m.atoms = d.atoms; m.at = d.at; this.e.rackMessage(d.track, m); m.atoms = null } else this.e.rackMessage(d.track, { send: d.name, v: d.v }) } break // [r 이름]에 수(작품 연결: 예 3D 면적 → Pd) · RUE P1-msg: atoms(symbol·list·bang·anything)·at(엔진 프레임)
      case 'rec-start': { // 조각 버퍼를 여기서(메시지 처리) 미리 만듦 — 그리기 중 할당 없음
        const size = Math.max(1024, Math.min(1 << 18, (d.size | 0) || 16384)), n = Math.max(2, Math.min(64, (d.pool | 0) || 16))
        // D3 Capture(source 'mic'): 마스터 대신 처리기 둘째 입력(마이크 · DSP 전)을 같은 프레임 시계로 · 시작 박(작품 위치)도 남김 — 다시 낼 때 박 자리로 맞춤
        const pl = this.p as unknown as { seg: { tick: number; frame: number }; bpm: number }
        this.rec = { id: d.id | 0, size, pool: Array.from({ length: n }, () => [new Float32Array(size), new Float32Array(size)] as [Float32Array, Float32Array]), cur: null, pos: 0, dropped: 0, frames: 0, start: currentFrame, mic: d.source === 'mic', beat0: pl.seg.tick / 3840 + ((currentFrame - pl.seg.frame) * pl.bpm) / (60 * sampleRate) }
        break
      }
      case 'rec-buf': if (this.rec && (d.id === undefined || d.id === this.rec.id) && d.L instanceof Float32Array && d.R instanceof Float32Array && d.L.length === this.rec.size) this.rec.pool.push([d.L, d.R]); break
      case 'rec-stop': { const r = this.rec; if (!r || (d.id !== undefined && d.id !== r.id)) break; this.rec = null; if (r.cur && r.pos) this.port.postMessage({ kind: 'rec', epoch: this.epoch, id: r.id, n: r.pos, L: r.cur[0], R: r.cur[1] }, [r.cur[0].buffer, r.cur[1].buffer]); this.port.postMessage({ kind: 'rec-end', epoch: this.epoch, id: r.id, frames: r.frames, dropped: r.dropped, start: r.start, sampleRate, beat0: r.beat0, source: r.mic ? 'mic' : 'master' }); break }
      case 'mic': this.p.micMonitor = d.monitor === true; this.p.refreshGraph(); break // D3: 모니터링 허락(런타임) — 마이크가 닿는 트랙을 스피커로 낼지
      case 'ping': this.port.postMessage({ kind: 'pong', epoch: this.epoch, frame: currentFrame, token: d.token }); break
    }
  }
  /** FX-12: 이 블록의 마스터 출력(작품이 낸 소리 그대로 — 듣기 볼륨·듣기 보호 리미터 앞)을 조각에 이어 씀. 조각이 차면 메인에 넘김(버퍼째) */
  record(L: Float32Array, R: Float32Array) {
    const r = this.rec!
    let i = 0
    while (i < L.length) {
      if (!r.cur) { const b = r.pool.pop(); if (!b) { r.dropped += L.length - i; return } r.cur = b; r.pos = 0 }
      const k = Math.min(L.length - i, r.size - r.pos)
      const a = r.cur[0], b = r.cur[1], p = r.pos
      for (let j = 0; j < k; j++) { a[p + j] = L[i + j]!; b[p + j] = R[i + j]! } // subarray 보기도 만들지 않음(블록마다 할당 없음)
      r.pos += k; i += k; r.frames += k
      if (r.pos === r.size) { this.port.postMessage({ kind: 'rec', epoch: this.epoch, id: r.id, n: r.size, L: r.cur[0], R: r.cur[1] }, [r.cur[0].buffer, r.cur[1].buffer]); r.cur = null }
    }
  }
  /** RUE P1-msg: 받은 메시지를 커널에 전할 객체(한 벌 — 커널은 그 자리에서 칸에 옮겨 담음). 받은 메시지 자체(역직렬화)는 플랫폼 몫 */
  private pdMsg: { send: unknown; atoms: unknown; at: unknown } = { send: '', atoms: null, at: undefined }
  /** RUE P1-msg: 보고의 Pd 사건 칸(trackEv[트랙].b — pd-ev.ts)을 옮김(복사하지 않음 · 돌려받지 않음 — 보고마다 쓴 만큼의 새 칸). 목록은 한 벌을 고쳐 씀 */
  private moves: ArrayBuffer[] = []
  private evMoves(r: Msg): ArrayBuffer[] {
    this.moves.length = 0
    const t = r.trackEv as Record<string, { b?: Float64Array | null } | undefined> | undefined
    if (t) for (const id in t) { const b = t[id]?.b; if (b && b.buffer.byteLength) this.moves.push(b.buffer as ArrayBuffer) }
    return this.moves
  }
  process(inputs: Float32Array[][] | undefined, outputs: Float32Array[][]) {
    const o = outputs[0]; if (!o || !o[0]) return true
    const L = o[0], R = o[1] || o[0]
    const ii = inputs && inputs[0] // RUE P1.5: 앱 그래프 소리(공용 AudioContext의 버스) — 안 이어지면 빈 목록 → null(Pd 원천 '@app' = 0)
    this.e.appIn(ii && ii[0] ? ii[0] : null, ii && ii[1] ? ii[1] : null)
    const mi = inputs && inputs[1] // D3: 마이크 실시간(공용 AudioContext의 마이크 버스 — 권한·Live일 때만 이어짐)
    this.e.micIn(mi && mi[0] ? mi[0] : null, mi && mi[1] ? mi[1] : null)
    if (this.rec && this.rec.mic) { const z = this.zeros.length === L.length ? this.zeros : (this.zeros = new Float32Array(L.length)); this.record(mi && mi[0] ? mi[0] : z, mi && mi[1] ? mi[1] : mi && mi[0] ? mi[0] : z) } // DSP 전 입력
    this.p.process(L, R, L.length, currentFrame)
    if (this.rec && !this.rec.mic) this.record(L, R)
    if (currentFrame - this.last >= 4096) { const r = this.p.report(); r.staleMessages = this.stale; r.run = this.run; (r as Msg).cardinalWasm = !!cardinalModule(); (r as Msg).pdWasm = !!pdModule(); if (this.pdNote) (r as Msg).pdNote = this.pdNote; if (this.cardinalNote) (r as Msg).cardinalNote = this.cardinalNote; this.port.postMessage(r, this.evMoves(r)); this.last = currentFrame }
    return true
  }
}
registerProcessor('cw-music', CwMusic)
