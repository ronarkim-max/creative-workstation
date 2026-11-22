/**
 * 음악 처리기(AudioWorklet 'cw-music', MUSIC-V1 · MUSIC-PRO 3). **이 파일이 처리기 묶음의 입구**다 — tools/music-worklet-bundle.ts가 rolldown으로
 * 이 파일과 가져오는 것(재생기·계획기·엔진·랙)을 IIFE 글 하나로 묶어 assets/cw-music-worklet.js로 내보낸다(vite.config cwWorklets · 개발 서버도 같은 글).
 * 시퀀서 시계는 여기 있다: MusicPlayer(loop/music-player.ts)가 소리 스레드 안에서 스스로 계획한다 — 메인 스레드(화면)가 멈춰도 놓치지 않음.
 * 메시지(모두 epoch를 가짐 — 다른 세대는 버리고 셈): music(작품 바뀜) · play · stop · fill · sample · drop · probe · ping · cardinal-wasm(카디널 엔진 wasm 모듈 — CARDINAL-WASM-01) · pd-wasm · pd-send(앱 안 Pure Data — PD-LITE-01).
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
  constructor(options?: { processorOptions?: { epoch?: number; renderQuantumSize?: number } }) {
    super()
    const o = (options && options.processorOptions) || {}
    this.epoch = (o.epoch ?? 0) | 0
    const epoch = this.epoch
    this.p = new MusicPlayer(sampleRate, () => musicDsp(sampleRate, epoch, (r: number) => withPd(withCardinal(cardinalRackKernel(r, cardinalModule), cardinalKernel(r, cardinalModule)), pdKernel(r, pdModule)) /* CARDINAL-RACK-01: 랙 트랙도 Rack 엔진 모듈(wasm) — 예전 JS 커널은 비교 시험에만 */, masterDsp, driveDsp))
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
      case 'pd-send': if (typeof d.track === 'string') this.e.rackMessage(d.track, { send: d.name, v: d.v }); break // [r 이름]에 수(작품 연결: 예 3D 면적 → Pd)
      case 'ping': this.port.postMessage({ kind: 'pong', epoch: this.epoch, frame: currentFrame, token: d.token }); break
    }
  }
  process(_inputs: unknown, outputs: Float32Array[][]) {
    const o = outputs[0]; if (!o || !o[0]) return true
    const L = o[0], R = o[1] || o[0]
    this.p.process(L, R, L.length, currentFrame)
    if (currentFrame - this.last >= 4096) { const r = this.p.report(); r.staleMessages = this.stale; r.run = this.run; (r as Msg).cardinalWasm = !!cardinalModule(); (r as Msg).pdWasm = !!pdModule(); if (this.pdNote) (r as Msg).pdNote = this.pdNote; if (this.cardinalNote) (r as Msg).cardinalNote = this.cardinalNote; this.port.postMessage(r); this.last = currentFrame }
    return true
  }
}
registerProcessor('cw-music', CwMusic)
