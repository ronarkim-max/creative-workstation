/** AudioWorklet 탭 처리기 원문(소리 스레드). 가져오는 것 없음 — Node·vitest·Playwright·vite.config 어디서나 같은 글. 배포본은 이 글을 vite 플러그인이 assets/cw-tap-worklet.js 파일로 내보내 'self'로 싣는다(blob: URL은 배포본 CSP가 막음 — real-app 2026-11-09). */
export const TAP_WORKLET = String.raw`
class CwTap extends AudioWorkletProcessor {
  constructor(options) {
    super()
    const o = (options && options.processorOptions) || {}
    this.size = o.chunk || 2048; this.pool = []
    for (let i = 0; i < (o.pool || 8); i++) this.pool.push(new Float32Array(this.size))
    this.on = !!o.on; this.cur = null; this.fill = 0; this.start = 0; this.dropped = 0; this.disc = false; this.noted = false
    this.port.onmessage = (m) => { const d = m.data || {}; if (d.give && d.give.length === this.size) this.pool.push(d.give); if ('on' in d) { this.on = !!d.on; if (!this.on) this.reset() } }
  }
  // 버린 수만 알림(덩어리 없이) — 덩어리가 다 떨어지면 "다음 덩어리"가 끝내 안 올 수 있어(메인이 계속 늦음·꺼짐·그리기 끝), 버린 샘플을 0개로 보고하는 일이 없게
  note(frame) { if (!this.dropped) return; this.port.postMessage({ frame, n: 0, data: null, dropped: this.dropped, disconnected: false }); this.dropped = 0 }
  reset() { this.note(currentFrame); if (this.cur) { this.pool.push(this.cur); this.cur = null } this.fill = 0 }
  flush() { if (!this.cur || !this.fill) return; this.port.postMessage({ frame: this.start, n: this.fill, data: this.cur, dropped: this.dropped, disconnected: this.disc }, [this.cur.buffer]); this.cur = null; this.fill = 0; this.dropped = 0; this.disc = false }
  process(inputs, outputs) {
    const out = outputs[0][0], n = out.length, inp = inputs[0], src = inp && inp.length ? inp[0] : null
    if (src) for (let i = 0; i < n; i++) out[i] = src[i]; else for (let i = 0; i < n; i++) out[i] = 0
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out)
    if (!this.on) return true
    const frame = currentFrame
    if (this.cur && frame !== this.start + this.fill) this.flush()
    let i = 0
    while (i < n) {
      if (!this.cur) {
        const b = this.pool.pop()
        // 버리기 시작한 순간 곧바로 한 번 알리고, 버리는 동안은 덩어리 하나만큼 쌓일 때마다(메시지 폭주 없이). 나머지는 다음 덩어리·꺼질 때 함께
        if (!b) { this.dropped += n - i; if (!this.noted || this.dropped >= this.size) { this.note(frame + i); this.noted = true } break }
        this.cur = b; this.start = frame + i; this.fill = 0; this.noted = false
      }
      const k = Math.min(n - i, this.size - this.fill), cur = this.cur
      if (src) for (let j = 0; j < k; j++) cur[this.fill + j] = src[i + j]; else { for (let j = 0; j < k; j++) cur[this.fill + j] = 0; this.disc = true }
      this.fill += k; i += k
      if (this.fill === this.size) this.flush()
    }
    return true
  }
}
registerProcessor('cw-tap', CwTap)
`
