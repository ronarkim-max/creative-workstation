/**
 * 음악 처리기(AudioWorklet 'cw-music', MUSIC-V1). 엔진은 music-dsp.ts의 함수 글을 그대로 싣는다(WAV 내보내기와 같은 코드).
 * 메시지(모두 epoch를 가짐 — 다른 세대는 버리고 셈): graph · events · cancel · stop · sample · drop · ping.
 * 보고(report)는 약 4096프레임마다 한 번(샘플마다 보내지 않음): 적용한 음 켜기(id·목표·실제 프레임)·놓침·넘침·보이스 수·트랙 미터.
 * 가져오는 것 없음 — 배포본은 assets/cw-music-worklet.js 파일로(vite.config cwWorklets).
 */
import { masterDsp } from './master-dsp.ts'
import { musicDsp } from './music-dsp.ts'
import { rackKernel } from './rack-dsp.ts'
import { RACK_IMPLS_SRC } from './rack-impls.ts'

export const MUSIC_WORKLET = `const musicDsp = ${musicDsp.toString()};
const masterDsp = ${masterDsp.toString()};
const rackKernel = ${rackKernel.toString()};
const RACK_IMPLS = ${RACK_IMPLS_SRC};
class CwMusic extends AudioWorkletProcessor {
  constructor(options) {
    super(); const o = (options && options.processorOptions) || {}
    this.epoch = o.epoch | 0; this.e = musicDsp(sampleRate, this.epoch, (r) => rackKernel(r, RACK_IMPLS), masterDsp); this.e.frame = currentFrame; this.stale = 0; this.last = currentFrame
    this.port.onmessage = (m) => this.msg(m.data)
  }
  msg(d) {
    if (!d || typeof d !== 'object') return
    if (d.epoch !== this.epoch) { this.stale++; return }
    switch (d.kind) {
      case 'graph': this.e.graph(d.graph); break
      case 'events': this.e.events(d.events); break
      case 'cancel': this.e.cancel(d.groups); break
      case 'stop': this.e.stop(); break
      case 'sample': this.e.setSample(d.id, d.rate, d.ch); break
      case 'drop': this.e.dropSample(d.id); break
      case 'probe': this.e.setProbe(d.track, d.probe); break
      case 'ping': this.port.postMessage({ kind: 'pong', epoch: this.epoch, frame: currentFrame, token: d.token }); break
    }
  }
  process(inputs, outputs) {
    const o = outputs[0]; if (!o || !o[0]) return true
    const L = o[0], R = o[1] || o[0]
    this.e.process(L, R, L.length, currentFrame)
    if (currentFrame - this.last >= 4096) { const r = this.e.report(); r.staleMessages = this.stale; this.port.postMessage(r); this.last = currentFrame }
    return true
  }
}
registerProcessor('cw-music', CwMusic)
`
