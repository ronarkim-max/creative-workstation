/**
 * RUE P3 · D2 적용(소리 스레드): 채택한 섬 계획이면 Pd 트랙 하나를 **섬마다 엔진 하나**로 돌린다(L2 — 바뀐 섬만 다시 짓고, DSP 정렬도 그 섬만).
 * pdKernel을 감싸 같은 모양(build·process·noteOn …)을 낸다 — 섬 계획이 아니면(rack.islands 없음) 그대로 pdKernel(기존 트랙=섬 하나 길 · 비교군·복구 경로).
 *  - 섬 하나 = 기존 커널 상태(P) 하나: 이어 짓기·줄이고 블록마다 나눠 짓기·실패 되돌리기·트랩 막기를 그대로 씀. 섬 수가 같으면 글이 같은 섬은 손대지 않음
 *    → 편집한 섬만 다시 지음(그 섬만 소리를 줄이고 다른 섬은 계속 들림).
 *  - 새 엔진이 있어야 하면(트랙 → 섬 · 섬 수가 바뀜 · 작품을 열 때) **준비**(독립 검토 1차 1): 지금 소리(트랙 또는 지금 섬들)는 그대로 두고,
 *    처리기 부름 하나에 무거운 걸음 하나만(① wasm 인스턴스 ② 초기화 — pd-engine.ts pdEngineSteps) · 다 만들면 숨겨서 그리며 나눠 짓고 ·
 *    모두 다 지으면 블록 경계에서 바꿈(새 섬은 PD_FADE로 키우고 앞 것은 줄임). 줄어든 엔진은 다음 준비에 다시 씀(새로 안 만듦).
 *    한 걸음 자체(VM 1~27 ms)는 쪼갤 수 없어 그 부름은 블록 기한(2.67 ms)을 넘을 수 있음 → **준비는 정지 중에만**(사용자 12-03 21시 "코드로: 정지 중에만" · playing).
 *    재생 중에는 지금 계획(트랙 또는 지금 섬)으로 계속하고 화면에 '정지하면 적용'.
 *  - 블록 맞춤: 모든 섬이 같은 64프레임 블록 경계에서 그림 → 섬 사이 추가 지연 0. 출력 = 섬 출력의 합(첫 섬 + 둘째 + …).
 *  - 음 미리 보기(FX-08): 한 블록 창의 음을 한 번만 music-dsp에서 받아(표 d) 섬마다(준비 중인 섬도) 다시 보여 줌 · 미리 못 받은 섬에만 블록 뒤에 보냄.
 *  - 메시지: 그 [r 이름]이 있는 섬으로(없으면 짓는 중인 섬 → 큐, 그래도 없으면 첫 섬이 '받는 곳 없음'으로 셈) · 준비 중인 섬에도 같이.
 * 평상시 process에는 할당이 없다(칸·닫힘은 섬을 만들 때 한 번 — tools/pd-islands-alloc.ts가 잼).
 */
// oxlint-disable no-explicit-any
import { PD_FADE, type pdKernel } from './pd-kernel.ts'
import { pdEngineSteps } from './pd-engine.ts'
import type { WasmModule } from './cardinal-kernel.ts'
const BLOCK = 64, EVMAX = 256, XMAX = 6, HOLD = 32, SPARE_MAX = 2 // 남겨 두는 엔진(엔진마다 시작 32 MB)
const HIRES = !!(globalThis as any).performance?.now
const clock: () => number = HIRES ? () => (globalThis as any).performance.now() : () => Date.now() // 준비 걸음 시간 재기만(소리에 안 씀) · 처리기 범위에 performance가 없으면 Date(1 ms)
type K = ReturnType<typeof pdKernel>

/**
 * SR·mod: 엔진을 두 걸음으로 만들려면(없으면 한 번에) · eager: 처음 짓기(prev 없음)를 바로(오프라인 검증 — 같은 초기 상태).
 * playing: 재생 중이면 true — 사용자 12-03 21시 "코드로: 정지 중에만": 재생 중에는 준비(엔진 만들기·숨겨 짓기·바꾸기)를 하지 않고 지금 계획으로 계속, 멈추면 이어서.
 */
export function pdIslandKernel(k: K, o: { SR?: number; mod?: () => WasmModule | null; eager?: boolean; playing?: () => boolean } = {}) {
  let cur: any = null
  const collect = (kk: number, f: number, id: number, p: number, v: number) => {
    const P = cur; if (P.cN >= EVMAX) return false
    const j = P.cN++; P.cK[j] = kk; P.cF[j] = f; P.cId[j] = id; P.cP[j] = p; P.cV[j] = v; return true
  }
  /** 섬 커널이 부르는 미리 보기: 이 블록 창은 처음 부른 섬이 music-dsp에서 받아 두고, 섬마다 다시 보여 줌 */
  const replay = (from: number, to: number, visit: (kk: number, f: number, id: number, p: number, v: number) => boolean) => {
    const P = cur
    if (P.cFrom !== from) { P.cFrom = from; P.cN = 0; if (P.tr && P.tr.ahead) P.tr.ahead(from, to, collect) }
    for (let j = 0; j < P.cN; j++) if (!visit(P.cK[j], P.cF[j], P.cId[j], P.cP[j], P.cV[j]) && P.dN < EVMAX) { const q = P.dN++; P.dJ[q] = j }
  }
  const live = (c: any) => c.want ?? c.building ?? c.patch
  const busy = (c: any) => c.want !== null || c.clearing || c.building !== null
  const ref = (P: any) => { for (const c of P.isl) if (c.eng && c.eng.ok && !c.trap) return c; return P.isl[0] }
  const childG = (g: any, patch: string) => ({ engine: 'pd', patch, ...(g.ins ? { ins: g.ins } : {}), ...(g.outs ? { outs: g.outs } : {}), ...(g.fx ? { fx: true } : {}), ...(g.rec ? { rec: g.rec } : {}) })
  const trackG = (g: any) => { const { islands: _x, ...rest } = g; return rest }
  function align(P: any, c: any) { const r = ref(P); if (!r || r === c) return; c.at = r.at; c.frames = r.frames; c.blk = r.blk; c.buf.fill(0) }
  function mirror(P: any) {
    const c = P.isl[0]
    P.nout = c.nout; P.ins = c.ins; P.fx = c.fx; P.rec = c.rec
    if (P.nin !== c.nin || !P.inb) { P.nin = c.nin; P.inb = new Float32Array(BLOCK * c.nin) }
  }
  function parent(g: any) {
    return { engine: 'pd', isl: [] as any[], old: [] as any[], spare: [] as any[], prep: null as null | { texts: string[]; kids: any[]; steps: { step(): any } | null }, g, patch: g.patch, req: g.patch, nin: -1, nout: 2, ins: [], inb: null as Float32Array | null, fx: false, rec: null,
      sL: new Float32Array(BLOCK), sR: new Float32Array(BLOCK), sx: Array.from({ length: XMAX }, () => new Float32Array(BLOCK)), oL: new Float32Array(BLOCK), oR: new Float32Array(BLOCK),
      trc: { frame0: 0, ahead: undefined as any, x: null as Float32Array[] | null }, tr: null as any,
      cFrom: NaN, cN: 0, cK: new Float64Array(EVMAX), cF: new Float64Array(EVMAX), cId: new Float64Array(EVMAX), cP: new Float64Array(EVMAX), cV: new Float64Array(EVMAX), dN: 0, dJ: new Int32Array(EVMAX),
      dspSeen: [] as number[], dspLast: 0, prepSteps: 0, prepMaxMs: 0, prepWait: false,
      /** 짓는 중인 섬에 온 바로 메시지(시각 없음)를 이름마다 마지막 것 하나씩 둠 → 다 지은 뒤 그 [r]의 섬에(검토 2차 C · 칸은 미리) */ hold: new Array(HOLD).fill(null) as any[], holdSeq: new Float64Array(HOLD), holdN: 0, seq: 0 }
  }
  /** 준비 시작(또는 새 글로 다시): 이미 만든 준비 엔진·남는 엔진은 다시 씀(그 섬 글로 나눠 다시 짓기) */
  function prepare(P: any, texts: string[]) {
    const reuse: any[] = P.prep ? P.prep.kids : []
    P.prep = { texts, kids: [], steps: null }
    for (const t of texts) { const c = reuse.shift() ?? P.spare.shift(); if (!c) break; const d = k.build(childG(P.g, t), c); align(P, d); P.prep.kids.push(d) }
    for (const c of reuse) if (P.spare.length < SPARE_MAX) P.spare.push(c)
  }
  function build(g: any, prev: any): any {
    const want: string[] | null = Array.isArray(g.islands) && g.islands.length > 1 ? g.islands : null
    if (!want) {
      if (!prev || !prev.isl) return k.build(g, prev)
      const c0 = k.build(g, prev.isl[0]) // 섬 → 트랙(원래 계획): 첫 섬 엔진이 트랙 글로 다시 짓고(줄이고 나눠서), 나머지는 줄여 버림
      if (prev.isl.length === 1 && !prev.old.length && !prev.prep) return c0
      for (let j = 1; j < prev.isl.length; j++) { prev.isl[j].rg = 1; prev.old.push(prev.isl[j]) }
      prev.isl = [c0]; prev.prep = null; prev.spare = []; prev.g = g; prev.patch = prev.req = g.patch; mirror(prev); return prev
    }
    if (!prev && o.eager) { const P = parent(g); P.isl = want.map((t) => k.build(childG(g, t), null)); for (const c of P.isl) align(P, c); mirror(P); return P } // 오프라인 검증: 섬마다 바로 다 지음(같은 초기 상태)
    if (!prev || !prev.isl) { // 트랙 → 섬 · 작품을 열 때: 지금 소리는 트랙 엔진 하나(처음이면 예전처럼 하나만 바로) · 섬은 준비
      const t = k.build(trackG(g), prev), P = parent(g)
      P.isl = [t]; mirror(P); prepare(P, want); return P
    }
    const P = prev
    P.g = g; P.patch = P.req = g.patch
    if (P.prep || want.length !== P.isl.length) { prepare(P, want); return P } // 섬 수가 바뀜 → 새 섬 묶음을 준비해 한 번에 바꿈(지금 섬은 그대로 들림)
    // 섬 수가 같음: 글이 같은 섬은 그대로(바뀐 섬만 다시 지음)
    const olds: any[] = P.isl.slice(), next: any[] = new Array(want.length).fill(null)
    want.forEach((t, j) => { const i = olds.findIndex((c) => c && live(c) === t); if (i >= 0) { next[j] = k.build(childG(g, t), olds[i]); olds[i] = null } })
    const free = olds.filter((c) => c)
    want.forEach((t, j) => { if (!next[j]) next[j] = k.build(childG(g, t), free.shift()) })
    P.isl = next; mirror(P)
    return P
  }
  /** 준비 한 걸음(처리기 부름마다 무거운 것 하나): 엔진 만들기 두 걸음 → 빈 글로 받아 그 섬 글을 나눠 짓기 시작 · 다 지었으면 바꿈 */
  function prepStep(P: any) {
    const pr = P.prep
    if (pr.kids.length < pr.texts.length) {
      const t0 = clock(), t = pr.texts[pr.kids.length]!
      const take = (c: any) => { const d = k.build(childG(P.g, t), c); align(P, d); pr.kids.push(d) }
      const m = o.mod ? o.mod() : null
      if (!m || !o.SR) take(k.build(childG(P.g, ''), null)) // 모듈을 모름(시험 등): 한 번에
      else if (!pr.steps) { pr.steps = pdEngineSteps(m, o.SR); pr.steps.step() } // ① wasm 인스턴스
      else { const e = pr.steps.step(); pr.steps = null; if (e) take(k.adopt(childG(P.g, ''), e)) } // ② 초기화 → 빈 글 엔진 → 그 섬 글을 나눠 짓기 시작
      const ms = clock() - t0; P.prepSteps++; if (ms > P.prepMaxMs) P.prepMaxMs = ms
      return
    }
    for (let j = 0; j < pr.kids.length; j++) { const c = pr.kids[j]; if (busy(c) || c.patch !== pr.texts[j]) return }
    for (const c of P.isl) { c.rg = 1; P.old.push(c) }
    P.isl = pr.kids; P.prep = null
    for (const c of P.isl) c.gain = 0 // 새 섬은 커널이 PD_FADE로 키움 · 앞 것은 old에서 줄임(겹쳐 바꿈)
    mirror(P)
  }
  function draw(P: any, c: any, L: Float32Array, R: Float32Array, at: number, len: number, ct: any, edge: boolean) {
    if (edge && P.nin > 0 && c.inb.length === P.inb.length) c.inb.set(P.inb)
    P.dN = 0
    k.process(c, L, R, at, len, ct)
    for (let q = 0; q < P.dN; q++) { const j = P.dJ[q]; if (P.cK[j] === 3) k.noteOn(c, P.cId[j], P.cP[j], P.cV[j]); else k.noteOff(c, P.cId[j]) } // 미리 못 받은 음: 블록 뒤(기존 늦음과 같은 때)
  }
  function process(P: any, L: Float32Array, R: Float32Array, o0: number, n: number, tr?: any) {
    if (!P.isl) { k.process(P, L, R, o0, n, tr); return }
    cur = P; P.tr = tr || null
    if (P.prep) { P.prepWait = !!(o.playing && o.playing()); if (!P.prepWait) prepStep(P) } // 재생 중: 준비 안 함(지금 계획 그대로) — 정지하면 이어서
    if (P.holdN) flushHold(P)
    const x = tr && tr.x, nx = x ? Math.min(x.length, XMAX) : 0, grid = P.nin > 0 && !!tr, trc = P.trc
    let i = 0
    while (i < n) {
      const r = ref(P)
      let len = grid ? BLOCK - ((tr.frame0 + i) % BLOCK) : r.at >= BLOCK ? BLOCK : BLOCK - r.at
      if (len > n - i) len = n - i
      const edge = grid ? (tr.frame0 + i) % BLOCK === 0 : r.at >= BLOCK
      P.cFrom = NaN
      if (tr) { trc.frame0 = tr.frame0 + i; trc.ahead = tr.ahead ? replay : undefined }
      for (let j = 0; j < P.isl.length; j++) {
        const c = P.isl[j]
        if (tr) trc.x = j === 0 ? x : x ? P.sx : null
        if (j === 0) { draw(P, c, L, R, o0 + i, len, tr ? trc : undefined, edge); continue }
        draw(P, c, P.sL, P.sR, 0, len, tr ? trc : undefined, edge)
        for (let q = 0; q < len; q++) { L[o0 + i + q]! += P.sL[q]!; R[o0 + i + q]! += P.sR[q]! }
        for (let q = 0; q < nx; q++) { const xs = x[q], s = P.sx[q]; for (let w = 0; w < len; w++) xs[o0 + i + w] += s[w] }
      }
      if (P.prep && !P.prepWait) { if (tr) trc.x = x ? P.sx : null; for (let j = 0; j < P.prep.kids.length; j++) draw(P, P.prep.kids[j], P.sL, P.sR, 0, len, tr ? trc : undefined, edge) } // 준비 중: 숨겨서 그림(나눠 짓기·음 상태가 이어지게 — 소리는 버림)
      for (let j = P.old.length - 1; j >= 0; j--) { // 없어진 것: 줄이며 더하고 다 줄면 남는 엔진으로(다음 준비에 다시 씀)
        const c = P.old[j]
        k.process(c, P.oL, P.oR, 0, len, undefined)
        for (let q = 0; q < len; q++) { const gg = c.rg; L[o0 + i + q]! += P.oL[q]! * gg; R[o0 + i + q]! += P.oR[q]! * gg; c.rg = gg > 1 / PD_FADE ? gg - 1 / PD_FADE : 0 }
        if (c.rg <= 0) { for (let q = j; q < P.old.length - 1; q++) P.old[q] = P.old[q + 1]; P.old.length--; if (P.spare.length < SPARE_MAX) P.spare.push(c) }
      }
      i += len
    }
    cur = null
  }
  const recvIn = (c: any, name: string) => c.eng && c.eng.ok && !busy(c) && c.eng.M && c.eng.M.hasRecv(name)
  /** 다 지은 섬이 생기면 둔 메시지를 그 [r]의 섬(과 준비 중인 섬)에 — 아직 짓는 섬이 있고 받는 곳이 없으면 계속 둠 */
  /** 둔 메시지를 도착 차례(holdSeq)대로 배달 — force가 아니면 아직 받을 섬이 짓는 중인 첫 것에서 멈춤(뒤 것이 앞질러 가지 않게 · 검토 3차 1) */
  function flushHold(P: any, force = false) {
    while (P.holdN) {
      let j = -1
      for (let q = 0; q < HOLD; q++) if (P.hold[q] && (j < 0 || P.holdSeq[q] < P.holdSeq[j])) j = q
      const m = P.hold[j]
      let to: any = null
      for (const c of P.isl) if (recvIn(c, m.send)) { to = c; break }
      if (!to && !force && P.isl.some(busy)) return
      P.hold[j] = null; P.holdN--
      if (P.prep) for (const c of P.prep.kids) if (recvIn(c, m.send)) { k.message(c, m); break }
      if (!to && force) { // 칸이 참(메시지 처리 중 — 그리기 밖이라 새 객체·정규식 됨): 그 [r]가 글에 있는 짓는 섬(들)의 시각 큐에 지난 시각으로 → 다 지은 뒤 첫 블록에 차례대로(늦음으로 셈 · 검토 4차 a)
        const rx = new RegExp(`(^|[\\s;])(r|receive)\\s+${m.send.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[;,]`), tm = { send: m.send, atoms: Array.isArray(m.atoms) ? m.atoms : [m.v], at: 0 }
        const bs = P.isl.filter((c: any) => busy(c) && rx.test(live(c)))
        if (bs.length) { for (const c of bs) k.message(c, tm); continue }
        const b = P.isl.find(busy); if (b) { k.message(b, tm); continue } }
      k.message(to ?? P.isl[0], m) // 다 지었는데 받는 곳이 없으면 첫 섬이 '받는 곳 없음'으로 셈(기존과 같음)
    }
  }
  /** 이름마다 마지막 값 하나를 도착 차례와 함께 둠(칸은 미리 · 할당 없음) */
  function hold(P: any, m: any) {
    let free = -1
    for (let q = 0; q < HOLD; q++) { const h = P.hold[q]; if (h && h.send === m.send) { P.hold[q] = m; P.holdSeq[q] = ++P.seq; return } if (!h && free < 0) free = q }
    if (free < 0) { flushHold(P, true); free = 0 } // 칸이 다 참: 둔 것을 차례대로 다 내보낸 뒤 새 것을 둠(차례 유지)
    P.hold[free] = m; P.holdSeq[free] = ++P.seq; P.holdN++
  }
  function message(P: any, m: any): boolean {
    if (!P.isl) return k.message(P, m)
    const name = m && typeof m.send === 'string' ? m.send : null
    if (name !== null && m.at === undefined && P.holdN) { // 바로 메시지 · 둔 것이 있음: 먼저 둔 것을 차례대로 · 아직 둔 것이 남으면 이것도 그 뒤에(앞지르지 않게)
      flushHold(P)
      if (P.holdN) { hold(P, m); return true }
    }
    if (name !== null && P.prep) for (let j = 0; j < P.prep.kids.length; j++) { const c = P.prep.kids[j]; if (recvIn(c, name)) { k.message(c, m); break } } // 준비 중인 섬에도(바꾼 뒤 값이 이어지게)
    if (name !== null) {
      for (let j = 0; j < P.isl.length; j++) { const c = P.isl[j]; if (recvIn(c, name)) return k.message(c, m) }
      if (m.at === undefined && P.isl.some(busy)) { hold(P, m); return true } // 바로 메시지 · 짓는 중인 섬이 있음 → 둠(시각 있는 메시지는 커널 큐가 받음)
      for (const c of P.isl) if (busy(c)) return k.message(c, m) // 시각 있는 메시지 → 짓는 섬의 큐(다 지은 뒤 배달)
    }
    return k.message(P.isl[0], m)
  }
  function health(P: any) {
    if (!P.isl) return k.health(P)
    const hs = P.isl.map((c: any) => k.health(c)), n = P.isl.length, h = { ...hs[0], ...(n > 1 ? { isl: n } : {}), ...(P.prep ? { islPrep: P.prep.texts.length } : {}) } // isl = 지금 도는 섬 수 · islPrep = 준비 중인 섬 수
    let last = P.dspLast
    hs.forEach((x: any, j: number) => { if (x.dspN !== P.dspSeen[j]) { P.dspSeen[j] = x.dspN; last = j } })
    P.dspLast = Math.min(last, hs.length - 1)
    for (const key of ['late', 'overflow', 'dspN', 'msgLate', 'msgEarly', 'msgNoRecv', 'msgBad', 'msgSymCap', 'msgNoEngine', 'msgDrop', 'evDrop', 'evSymOver', 'evSymCut', 'evCut']) h[key] = hs.reduce((a: number, x: any) => a + x[key], 0)
    h.building = hs.some((x: any) => x.building) || !!P.prep
    h.stale = hs.some((x: any) => x.stale)
    h.note = hs.map((x: any) => x.note).find((s: string) => s) ?? ''
    h.dspMs = hs[P.dspLast].dspMs; h.dspWhat = hs[P.dspLast].dspWhat
    if (n > 1) h.dspIsl = hs.map((x: any) => x.dspMs)
    if (P.prepSteps) { h.prepSteps = P.prepSteps; h.prepMaxMs = P.prepMaxMs }
    if (P.prep && P.prepWait) h.prepWait = true // 재생 중이라 준비를 미룸 — 정지하면 섬 계획으로 // 섬 엔진 준비 걸음 수 · 가장 오래 걸린 걸음(처리기 부름 안 — 실측)
    return h
  }
  return {
    ...k, build, process, message, health,
    noteOn: (P: any, id: number, p: number, v: number) => { if (!P.isl) { k.noteOn(P, id, p, v); return } for (let j = 0; j < P.isl.length; j++) k.noteOn(P.isl[j], id, p, v); if (P.prep) for (let j = 0; j < P.prep.kids.length; j++) k.noteOn(P.prep.kids[j], id, p, v) },
    noteOff: (P: any, id: number) => { if (!P.isl) { k.noteOff(P, id); return } for (let j = 0; j < P.isl.length; j++) k.noteOff(P.isl[j], id); if (P.prep) for (let j = 0; j < P.prep.kids.length; j++) k.noteOff(P.prep.kids[j], id) },
    stop: (P: any) => { if (!P.isl) { k.stop(P); return } for (let j = 0; j < P.isl.length; j++) k.stop(P.isl[j]); if (P.prep) for (let j = 0; j < P.prep.kids.length; j++) k.stop(P.prep.kids[j]) },
    active: (P: any) => k.active(P.isl ? P.isl[0] : P),
    status: (P: any) => k.status(P.isl ? P.isl[0] : P),
    outputs: (P: any) => { if (!P.isl) return k.outputs(P); let r: Record<string, number> | null = null; for (const c of P.isl) { const v = k.outputs(c); if (v) r = r ? Object.assign(r, v) : v } return r },
    events: (P: any) => { if (!P.isl) return k.events(P); for (const c of P.isl) if (c.heard && c.heard.size) return k.events(c); return k.events(P.isl[0]) },
  }
}
