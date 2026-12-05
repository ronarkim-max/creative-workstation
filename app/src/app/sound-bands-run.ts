/**
 * BAND-LINK-01 실행기(화면 스레드): 공용 소리 장치의 분석기(shared-audio meter — 그래프 소리 + 시퀀서가 스피커로 나가는 그대로)를
 * 약 30번/초 읽어 크기·대역 값 넷(loop/sound-bands.ts)을 만들고,
 *  - 작품 music.bands.to에 든 프로그램으로 보낸다: TD·Max = 데스크톱 streamSeq(OSC /cw/band/<이름> — TD 7401 · Max 7405) · Pd = 앱 안 Pd 트랙마다 [r cw_band_<이름>]
 *  - 앱 안 Blender 잇기는 band:<이름> 값을 끌어감(blend-link-run이 values()를 읽음 — 설정과 상관없이 잇기가 고르면)
 *  - 화면(음악 탭의 막대)은 subscribe로 봄
 * 소리 스레드에는 아무것도 더하지 않음(AnalyserNode는 브라우저 것 · 읽기는 화면 타이머). 소리가 없으면 값 0을 한 번 보내고 멈춤(같은 0을 계속 보내지 않음).
 */
import { BAND_NAMES, SILENT, bandAddress, bandPdName, bandValues, type BandValues } from '../loop/sound-bands.ts'
import { appAudio } from './shared-audio.ts'
import { activeDocument } from './links-doc.ts'
import { musicTransport } from './music-shared.ts'

const READ_MS = 33, SEND_MS = 50
type Bridge = { streamSeq?: (x: { target: 'touchdesigner' | 'max'; messages: { address: string; args: number[] }[] }) => Promise<unknown> }
const bridge = (): Bridge | undefined => (globalThis as unknown as { creativeConnections?: Bridge }).creativeConnections

class SoundBandsRun {
  private now: BandValues = SILENT
  private live = false
  private timer: ReturnType<typeof setInterval> | null = null
  private freq: Float32Array<ArrayBuffer> | null = null
  private time: Float32Array<ArrayBuffer> | null = null
  private lastSend = 0
  private sentSilent = true
  private subs = new Set<() => void>()
  /** 보낸 수(앱마다) — 화면·시험이 봄 */
  readonly sent: Record<'touchdesigner' | 'max' | 'pd', number> = { touchdesigner: 0, max: 0, pd: 0 }
  values = (): BandValues => this.now
  /** 소리가 나는 중이라 값이 살아 있나(아니면 0) */
  active = (): boolean => this.live
  subscribe = (f: () => void) => { this.subs.add(f); this.ensure(); return () => { this.subs.delete(f) } }
  ensure() { if (!this.timer && typeof setInterval === 'function') this.timer = setInterval(() => this.tick(), READ_MS) }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null }

  /** 한 번 읽기(시험이 바로 부름 · at = 지금 시각 ms) */
  tick(at = Date.now()) {
    const ctx = appAudio.current()
    let v = SILENT, live = false
    if (ctx && ctx.state === 'running') {
      const m = appAudio.meter(ctx)
      if (!this.freq || this.freq.length !== m.frequencyBinCount) this.freq = new Float32Array(m.frequencyBinCount)
      if (!this.time || this.time.length !== m.fftSize) this.time = new Float32Array(m.fftSize)
      m.getFloatFrequencyData(this.freq); m.getFloatTimeDomainData(this.time)
      v = bandValues(this.freq, this.time, ctx.sampleRate); live = true
    }
    const changed = BAND_NAMES.some((n) => v[n] !== this.now[n]) || live !== this.live
    this.now = v; this.live = live
    if (changed) this.subs.forEach((f) => f())
    this.send(at)
  }

  private send(at: number) {
    const to = activeDocument.get()?.getSnapshot().document.music?.bands?.to ?? []
    if (!to.length || at - this.lastSend < SEND_MS) return
    const silent = BAND_NAMES.every((n) => this.now[n] === 0)
    if (silent && this.sentSilent) return
    this.lastSend = at; this.sentSilent = silent
    const v = this.now
    for (const app of to) {
      if (app === 'pd') {
        let any = false
        for (const t of musicTransport.current?.tracks ?? []) if (t.pd?.patch) for (const n of BAND_NAMES) any = musicTransport.pdSend(t.id, bandPdName(n), v[n]) || any
        if (any) this.sent.pd++
        continue
      }
      const b = bridge()
      if (!b?.streamSeq) continue
      this.sent[app]++
      void b.streamSeq({ target: app, messages: BAND_NAMES.map((n) => ({ address: bandAddress(n), args: [v[n]] })) }).catch(() => undefined)
    }
  }
}

export const soundBands = new SoundBandsRun()
