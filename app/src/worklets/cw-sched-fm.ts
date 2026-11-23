/**
 * 샘플 정확 FM 목소리(AudioWorklet) — "다음 박에 변조 관계 바꾸기"를 **오디오 샘플 번호로 예약**해 그 샘플에서 한 번 바꾼다(31번 결정 11-15: AudioWorklet 길).
 * 메시지 = 예약 요청/실행 결과 v1(app/src/loop/sched-msg.ts · docs/working/EXP_SAMPLE_SCHED_20261114.md). 늦음 정책 = TIME-01(shadow.ts와 같은 뜻).
 *
 * 앱 FM 목소리(audio-engine.ts의 Web Audio 발진기 두 개)와 같은 식: 출력 = sin(운반파 위상), 운반파 주파수 = carrier + sin(변조기 위상)·(index × modFreq),
 * modFreq = carrier × ratio, index = 기본 지수 × 곱(조절 입력) — 범위·상한은 fm.ts와 같은 값(processorOptions로 받음).
 * 값 두 갈래:
 *  - **AudioParam**(carrier · ratio · indexBase · indexMul): 화면 바퀴가 지금처럼 매 바퀴 setTargetAtTime으로 서서히 넣는다(손 조작·조절 입력).
 *  - **예약 덮어쓰기**: 목표 샘플부터 ratio 또는 indexBase를 그 값으로 덮어쓴다(계단 — 바뀌는 순간이 뜻). AudioParam이 그 값에 닿으면(앱이 작품에
 *    적용한 뒤 그 값을 넣고 { kind:'handoff', requestId }를 보내면) 덮어쓰기를 놓고 다시 AudioParam을 따른다. 작품에 적용하지 못하면 { kind:'release', requestId }로 바로 놓고
 *    { kind:'released' }로 답한다. 덮어쓰기에는 주인(requestId)이 있어 다른 예약의 handoff·release는 무시(Codex 6차).
 * 실시간 안전: 소리 고리 안에서 배열을 새로 만들지 않음(예약 칸은 고정 개수). 결과 보내기(postMessage)만 객체를 만든다(결과가 있을 때만).
 * 시계 세대(clockEpoch): 처리기를 만들 때 정함 — 소리 장치(AudioContext)를 새로 만들면 앱이 새 세대로 새 처리기를 만들고, 옛 세대 요청은 stale-epoch.
 * 가져오는 것 없음 — 배포본은 assets/cw-sched-fm-worklet.js 파일로(vite.config cwWorklets).
 */
export const SCHED_FM_WORKLET = String.raw`
const CAP = 64, RECENT = 256
class CwSchedFm extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'carrier', defaultValue: 220, minValue: 0, maxValue: 24000, automationRate: 'a-rate' },
      { name: 'ratio', defaultValue: 1, minValue: 0, maxValue: 64, automationRate: 'a-rate' },
      { name: 'indexBase', defaultValue: 2.5, minValue: 0, maxValue: 64, automationRate: 'a-rate' },
      { name: 'indexMul', defaultValue: 1, minValue: 0, maxValue: 64, automationRate: 'a-rate' },
    ]
  }
  constructor(options) {
    super(); const o = (options && options.processorOptions) || {}
    this.epoch = o.clockEpoch | 0; this.graph = o.graphVersion | 0; this.amp = typeof o.amp === 'number' ? o.amp : 1
    this.rLo = o.ratioMin ?? 0.01; this.rHi = o.ratioMax ?? 16; this.bLo = o.indexMin ?? 0; this.bHi = o.indexMax ?? 10; this.iHi = o.maxIndex ?? 1e9; this.dHi = o.maxDepth ?? 1e9
    this.ovR = NaN; this.ovB = NaN // 덮어쓰기(NaN = 없음)
    // 덮어쓰기의 주인(그 덮어쓰기를 만든 requestId)과 넘겨주기 표시 — Codex 6차: 값이 우연히 같아져도 놓지 않고(넘겨주기를 받은 뒤에만), 주인이 아닌 release·handoff는 무시
    this.ownR = ''; this.ownB = ''; this.hoR = false; this.hoB = false
    this.pc = 0; this.pm = 0
    this.used = new Uint8Array(CAP); this.ids = new Array(CAP).fill(''); this.tf = new Float64Array(CAP); this.pk = new Uint8Array(CAP); this.val = new Float64Array(CAP)
    this.def = new Int32Array(CAP); this.orig = new Float64Array(CAP); this.gv = new Float64Array(CAP); this.lateAt = new Float64Array(CAP)
    this.recent = new Array(RECENT).fill(''); this.rw = 0 // 끝난 id(겹친 요청 판정) — 넘치면 가장 오래된 것부터 잊음
    this.inbox = []; this.applied = 0
    this.port.onmessage = (m) => { if (m.data) this.inbox.push(m.data) }
  }
  out(r) { this.port.postMessage(Object.assign({ v: 1, actualFrame: null, deferred: 0, reason: null }, r)) }
  seen(id) { for (let i = 0; i < RECENT; i++) if (this.recent[i] === id) return true; for (let i = 0; i < CAP; i++) if (this.used[i] && this.ids[i] === id) return true; return false }
  remember(id) { this.recent[this.rw] = id; this.rw = (this.rw + 1) % RECENT }
  base(q) { return { requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: q.clockEpoch, targetFrame: q.targetFrame | 0 } }
  take(q, now) {
    if (!q) return
    if (q.kind === 'graph') { if (Number.isInteger(q.graphVersion)) this.graph = Math.max(this.graph, q.graphVersion); return }
    if (q.kind === 'release' || q.kind === 'handoff') {
      // 주인만: release = 지금 바로 놓고 AudioParam(작품 값)을 따름 · handoff = AudioParam이 그 값에 닿으면 놓음(앱이 같은 값을 넣은 뒤)
      let hit = false
      if (this.ownR && this.ownR === q.requestId) { hit = true; if (q.kind === 'release') { this.ovR = NaN; this.ownR = '' } else this.hoR = true }
      if (this.ownB && this.ownB === q.requestId) { hit = true; if (q.kind === 'release') { this.ovB = NaN; this.ownB = '' } else this.hoB = true }
      if (q.kind === 'release') this.port.postMessage({ kind: 'released', requestId: q.requestId, released: hit, frame: now })
      return
    }
    if (q.kind === 'state') { this.port.postMessage({ kind: 'state', ovRatio: Number.isNaN(this.ovR) ? null : this.ovR, ovIndex: Number.isNaN(this.ovB) ? null : this.ovB, ownRatio: this.ownR || null, ownIndex: this.ownB || null, applied: this.applied, frame: now, tag: q.tag ?? null }); return }
    if (q.v !== 1) return this.out({ requestId: String(q.requestId || '?').slice(0, 64), graphVersion: 0, clockEpoch: 0, targetFrame: 0, status: 'rejected', reason: 'schema-version: 모르는 판 ' + q.v })
    if (q.clockEpoch !== this.epoch) return this.out(Object.assign(this.base(q), { status: 'stale-epoch', reason: 'stale-epoch: 이 처리기 세대 ' + this.epoch }))
    if (q.kind === 'cancel') {
      for (let i = 0; i < CAP; i++) if (this.used[i] && this.ids[i] === q.requestId) { this.used[i] = 0; this.remember(q.requestId); return this.out({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: q.clockEpoch, targetFrame: this.orig[i], status: 'cancelled' }) }
      return this.out({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: q.clockEpoch, targetFrame: 0, status: 'rejected', reason: this.seen(q.requestId) ? 'already-applied: 이미 끝난 예약' : 'unknown-request: 그런 예약 없음' })
    }
    if (this.seen(q.requestId)) return this.out(Object.assign(this.base(q), { status: 'duplicate', reason: 'duplicate: 같은 requestId가 이미 있음' }))
    if (q.graphVersion < this.graph) return this.out(Object.assign(this.base(q), { status: 'stale-graph', reason: 'stale-graph: 지금 판 ' + this.graph + ' > 예약 판 ' + q.graphVersion }))
    const c = q.change
    if (!c || (c.param !== 'modRatio' && c.param !== 'index') || !Number.isFinite(c.value) || !Number.isInteger(q.targetFrame) || q.targetFrame < 0 || !(q.late === 'defer' || q.late === 'cancel' || q.late === 'asap')) return this.out(Object.assign(this.base(q), { status: 'rejected', reason: 'invalid: change·targetFrame·late' }))
    let slot = -1; for (let i = 0; i < CAP; i++) if (!this.used[i]) { slot = i; break }
    if (slot < 0) return this.out(Object.assign(this.base(q), { status: 'rejected', reason: 'full: 예약 칸 ' + CAP + '개가 다 참(조용히 버리지 않음)' }))
    let target = q.targetFrame, deferred = 0
    if (now > target) { // 늦게 닿음 — TIME-01 명시적 정책
      if (q.late === 'cancel' || (q.late === 'defer' && !(q.boundaryFrames > 0))) { this.remember(q.requestId); return this.out(Object.assign(this.base(q), { status: 'late-cancelled', reason: 'late: 닿은 샘플 ' + now + ' > 목표 ' + target + ' — 취소(원본 유지)' })) }
      if (q.late === 'defer') { deferred = Math.ceil((now - target) / q.boundaryFrames); target = target + deferred * q.boundaryFrames }
      else target = now // asap
    }
    this.used[slot] = 1; this.ids[slot] = q.requestId; this.tf[slot] = target; this.pk[slot] = c.param === 'index' ? 1 : 0; this.val[slot] = c.value
    this.def[slot] = deferred; this.orig[slot] = q.targetFrame; this.gv[slot] = q.graphVersion; this.lateAt[slot] = now > q.targetFrame ? now : -1
  }
  process(_in, outputs, P) {
    const out = outputs[0][0], n = out.length, start = currentFrame
    if (this.inbox.length) { const box = this.inbox; this.inbox = []; for (let k = 0; k < box.length; k++) this.take(box[k], start) }
    const inc = 1 / sampleRate, C = P.carrier, R = P.ratio, B = P.indexBase, M = P.indexMul
    for (let i = 0; i < n; i++) {
      const f = start + i
      for (let s = 0; s < CAP; s++) if (this.used[s] && this.tf[s] === f) { // 이 샘플이 목표인 예약 — 정확히 한 번
        if (this.pk[s] === 0) { this.ovR = this.val[s]; this.ownR = this.ids[s]; this.hoR = false } else { this.ovB = this.val[s]; this.ownB = this.ids[s]; this.hoB = false } // 같은 값에 새 예약이면 주인이 바뀜(옛 주인의 release·handoff는 무시)
        this.used[s] = 0; this.remember(this.ids[s]); this.applied++
        const late = this.lateAt[s] >= 0
        this.out({ requestId: this.ids[s], graphVersion: this.gv[s], clockEpoch: this.epoch, targetFrame: this.orig[s], actualFrame: f, deferred: this.def[s], status: this.def[s] > 0 ? 'deferred-applied' : 'applied', reason: late ? (this.def[s] > 0 ? 'late: 닿은 샘플 ' + this.lateAt[s] + ' > 목표 ' + this.orig[s] + ' — 다음 경계로' : 'late: 닿은 샘플 ' + this.lateAt[s] + ' > 목표 ' + this.orig[s] + ' — 가능한 즉시') : null })
      }
      const car = C.length > 1 ? C[i] : C[0], pr = R.length > 1 ? R[i] : R[0], pb = B.length > 1 ? B[i] : B[0], mul = M.length > 1 ? M[i] : M[0]
      // 덮어쓰기를 놓는 때: 주인의 넘겨주기를 받았고 AudioParam이 그 값에 닿음(앱이 작품에 적용한 값을 넣음 — float32라 상대 1e-6)
      if (this.hoR && Math.abs(pr - this.ovR) <= 1e-6 * Math.max(1, Math.abs(this.ovR))) { this.ovR = NaN; this.ownR = ''; this.hoR = false }
      if (this.hoB && Math.abs(pb - this.ovB) <= 1e-6 * Math.max(1, Math.abs(this.ovB))) { this.ovB = NaN; this.ownB = ''; this.hoB = false }
      const ratio = Math.min(this.rHi, Math.max(this.rLo, this.ovR === this.ovR ? this.ovR : pr))
      const base = Math.min(this.bHi, Math.max(this.bLo, this.ovB === this.ovB ? this.ovB : pb))
      const fm = car * ratio, idx = Math.min(this.iHi, base * mul), depth = Math.min(this.dHi, idx * fm)
      // 위상을 먼저 올리고 내보냄(Rust cw_sched와 같은 순서) — 목표 샘플에서 바꾼 값이 그 샘플의 출력부터 들림(시험: 처음 달라지는 샘플 = 목표)
      this.pm += fm * inc; this.pm -= Math.floor(this.pm)
      this.pc += (car + Math.sin(2 * Math.PI * this.pm) * depth) * inc; this.pc -= Math.floor(this.pc)
      out[i] = Math.sin(2 * Math.PI * this.pc) * this.amp
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out)
    return true
  }
}
registerProcessor('cw-sched-fm', CwSchedFm)
`
