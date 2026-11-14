/**
 * EXP-SAMPLE-SCHED-01 기준선: AudioWorklet 안에서 FM 소리를 직접 계산하고, "변조 관계 바꾸기"를 **샘플 번호로 예약**해 그 샘플에서 한 번 바꾼다.
 * 메시지 = 예약 요청/실행 결과 v1(app/src/loop/sched-msg.ts · docs/working/EXP_SAMPLE_SCHED_20261114.md). 늦음 정책은 TIME-01(shadow.ts와 같은 뜻).
 * 화면(메인 스레드)이 버벅여도 요청이 목표 샘플 전에 닿기만 하면 정확 — 바꾸는 순간을 정하는 것은 소리 스레드의 샘플 번호(currentFrame)다.
 * 실시간 안전: 소리 고리 안에서 새 배열·객체를 만들지 않음(예약 칸은 처음에 잡은 고정 개수). 결과 보내기(postMessage)는 객체를 만든다 — 결과가 있을 때만(박마다 한 번 꼴).
 * 시계 세대(clockEpoch): 이 처리기를 만들 때 정함(processorOptions) — 장치를 다시 시작하면 앱이 새 처리기를 새 세대로 만들고, 옛 세대 요청은 stale-epoch.
 * 가져오는 것 없음 — 배포본은 assets/cw-sched-fm-worklet.js 파일로(vite.config cwWorklets).
 */
export const SCHED_FM_WORKLET = String.raw`
const CAP = 64, RECENT = 256
class CwSchedFm extends AudioWorkletProcessor {
  constructor(options) {
    super(); const o = (options && options.processorOptions) || {}
    this.carrier = o.carrier || 220; this.ratio = o.modRatio || 1; this.index = o.index || 2.5
    this.epoch = o.clockEpoch | 0; this.graph = o.graphVersion | 0
    this.pc = 0; this.pm = 0 // 위상(0~1, double)
    // 예약 칸(고정 개수): 쓰는 중 · 요청 id · 목표 샘플 · 바꿀 것(0 = modRatio, 1 = index) · 값 · 미룬 수 · 원래 목표 · 판 · 늦음 정책 · 경계
    this.used = new Uint8Array(CAP); this.ids = new Array(CAP).fill(''); this.tf = new Float64Array(CAP); this.pk = new Uint8Array(CAP); this.val = new Float64Array(CAP)
    this.def = new Int32Array(CAP); this.orig = new Float64Array(CAP); this.gv = new Float64Array(CAP)
    this.recent = new Array(RECENT).fill(''); this.rw = 0 // 최근에 끝난 id(겹친 요청 판정) — 넘치면 가장 오래된 것부터 잊음(그 뒤 같은 id는 새 요청으로 봄 · 보고에 적음)
    this.inbox = []; this.applied = 0; this.n = 0
    this.port.onmessage = (m) => { if (m.data) this.inbox.push(m.data) }
  }
  out(r) { this.port.postMessage(Object.assign({ v: 1, actualFrame: null, deferred: 0, reason: null }, r)) }
  seen(id) { for (let i = 0; i < RECENT; i++) if (this.recent[i] === id) return true; for (let i = 0; i < CAP; i++) if (this.used[i] && this.ids[i] === id) return true; return false }
  remember(id) { this.recent[this.rw] = id; this.rw = (this.rw + 1) % RECENT }
  base(q) { return { requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: q.clockEpoch, targetFrame: q.targetFrame | 0 } }
  take(q, now) {
    // 받는 쪽 검사(메인 쪽 checkRequest와 같은 규칙 — 처리기는 메인을 믿지 않음)
    if (!q || q.kind === 'graph') { if (q && Number.isInteger(q.graphVersion)) this.graph = Math.max(this.graph, q.graphVersion); return }
    if (q.v !== 1) return this.out({ requestId: String(q.requestId || '?'), graphVersion: 0, clockEpoch: 0, targetFrame: 0, status: 'rejected', reason: 'schema-version: 모르는 판 ' + q.v })
    if (q.clockEpoch !== this.epoch) return this.out(Object.assign(this.base(q), { status: 'stale-epoch', reason: 'stale-epoch: 이 처리기 세대 ' + this.epoch }))
    if (q.kind === 'cancel') {
      for (let i = 0; i < CAP; i++) if (this.used[i] && this.ids[i] === q.requestId) { this.used[i] = 0; this.remember(q.requestId); return this.out({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: q.clockEpoch, targetFrame: this.orig[i], status: 'cancelled' }) }
      return this.out({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: q.clockEpoch, targetFrame: 0, status: 'rejected', reason: this.seen(q.requestId) ? 'already-applied: 이미 끝난 예약' : 'unknown-request: 그런 예약 없음' })
    }
    if (this.seen(q.requestId)) return this.out(Object.assign(this.base(q), { status: 'duplicate', reason: 'duplicate: 같은 requestId가 이미 있음' }))
    if (q.graphVersion < this.graph) return this.out(Object.assign(this.base(q), { status: 'stale-graph', reason: 'stale-graph: 지금 판 ' + this.graph + ' > 예약 판 ' + q.graphVersion }))
    const c = q.change
    if (!c || (c.param !== 'modRatio' && c.param !== 'index') || !Number.isFinite(c.value) || !Number.isInteger(q.targetFrame) || q.targetFrame < 0) return this.out(Object.assign(this.base(q), { status: 'rejected', reason: 'invalid: change·targetFrame' }))
    let slot = -1; for (let i = 0; i < CAP; i++) if (!this.used[i]) { slot = i; break }
    if (slot < 0) return this.out(Object.assign(this.base(q), { status: 'rejected', reason: 'full: 예약 칸 ' + CAP + '개가 다 참(조용히 버리지 않음)' }))
    let target = q.targetFrame, deferred = 0
    if (now > target) { // 늦게 닿음 — TIME-01 명시적 정책
      if (q.late === 'cancel' || (q.late === 'defer' && !(q.boundaryFrames > 0))) { this.remember(q.requestId); return this.out(Object.assign(this.base(q), { status: 'late-cancelled', reason: 'late: 닿은 샘플 ' + now + ' > 목표 ' + target + ' — 취소(원본 유지)' })) }
      if (q.late === 'defer') { deferred = Math.ceil((now - target) / q.boundaryFrames); target = target + deferred * q.boundaryFrames }
      else target = now // asap
    }
    this.used[slot] = 1; this.ids[slot] = q.requestId; this.tf[slot] = target; this.pk[slot] = c.param === 'index' ? 1 : 0; this.val[slot] = c.value
    this.def[slot] = deferred; this.orig[slot] = q.targetFrame; this.gv[slot] = q.graphVersion; this.late = this.late || {}; this.late[slot] = now > q.targetFrame ? now : -1
  }
  process(_in, outputs) {
    const out = outputs[0][0], n = out.length, start = currentFrame
    if (this.inbox.length) { const box = this.inbox; this.inbox = []; for (let k = 0; k < box.length; k++) this.take(box[k], start) }
    const inc = 1 / sampleRate
    for (let i = 0; i < n; i++) {
      const f = start + i
      // 이 샘플이 목표인 예약 적용(정확히 한 번 — 적용하면 칸을 비움)
      for (let s = 0; s < CAP; s++) if (this.used[s] && this.tf[s] === f) {
        if (this.pk[s] === 0) this.ratio = this.val[s]; else this.index = this.val[s]
        this.used[s] = 0; this.remember(this.ids[s]); this.applied++
        const late = this.late && this.late[s] >= 0
        this.out({ requestId: this.ids[s], graphVersion: this.gv[s], clockEpoch: this.epoch, targetFrame: this.orig[s], actualFrame: f, deferred: this.def[s], status: this.def[s] > 0 ? 'deferred-applied' : 'applied', reason: late ? (this.def[s] > 0 ? 'late: 닿은 샘플 ' + this.late[s] + ' > 목표 ' + this.orig[s] + ' — 다음 경계로' : 'late: 닿은 샘플 ' + this.late[s] + ' > 목표 ' + this.orig[s] + ' — 가능한 즉시') : null })
      }
      const fm = this.carrier * this.ratio
      const mod = Math.sin(2 * Math.PI * this.pm) * this.index * fm
      out[i] = Math.sin(2 * Math.PI * this.pc) * 0.2
      this.pc += (this.carrier + mod) * inc; this.pc -= Math.floor(this.pc)
      this.pm += fm * inc; this.pm -= Math.floor(this.pm)
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out)
    return true
  }
}
registerProcessor('cw-sched-fm', CwSchedFm)
`

/** 시험·비교용 기준 계산(처리기와 같은 식, 같은 double 계산 → Float32): 바뀌는 샘플 목록대로 그린다 */
export function renderSchedFm(frames: number, sampleRate: number, init: { carrier: number; modRatio: number; index: number }, changes: readonly { frame: number; param: 'modRatio' | 'index'; value: number }[]): Float32Array {
  const out = new Float32Array(frames), inc = 1 / sampleRate
  let { modRatio: ratio, index } = init, pc = 0, pm = 0
  const carrier = init.carrier
  for (let f = 0; f < frames; f++) {
    for (const c of changes) if (c.frame === f) { if (c.param === 'modRatio') ratio = c.value; else index = c.value }
    const fm = carrier * ratio, mod = Math.sin(2 * Math.PI * pm) * index * fm
    out[f] = Math.sin(2 * Math.PI * pc) * 0.2
    pc += (carrier + mod) * inc; pc -= Math.floor(pc)
    pm += fm * inc; pm -= Math.floor(pm)
  }
  return out
}
