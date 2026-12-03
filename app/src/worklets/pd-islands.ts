/**
 * RUE P3 · D2 적용(소리 스레드): 채택한 섬 계획이면 Pd 트랙 하나를 **섬마다 엔진 하나**로 돌린다(L2 — 바뀐 섬만 다시 짓고, DSP 정렬도 그 섬만).
 * pdKernel을 감싸 같은 모양(build·process·noteOn …)을 낸다 — 섬 계획이 아니면(rack.islands 없음) 그대로 pdKernel(기존 트랙=섬 하나 길 · 비교군·복구 경로).
 *  - 섬 하나 = 기존 커널 상태(P) 하나: 이어 짓기·줄이고 블록마다 나눠 짓기·실패 되돌리기·트랩 막기를 그대로 씀. 글이 같은 섬은 손대지 않음 → 편집한 섬만 다시 지음
 *    (다시 짓는 섬만 소리를 줄이고 다른 섬은 계속 들림).
 *  - 블록 맞춤: 모든 섬이 같은 64프레임 블록 경계에서 그림(새로 만든 섬은 기준 섬의 자리에 맞춤) → 섬 사이 추가 지연 0. 출력 = 섬 출력의 합(첫 섬 + 둘째 + …).
 *  - 음 미리 보기(FX-08): 한 블록 창의 음을 한 번만 music-dsp에서 받아(표 d) 섬마다 다시 보여 줌 · 어떤 섬이 미리 못 받으면 그 섬에만 블록 뒤에 보냄(기존 늦음과 같은 때).
 *  - 메시지: 그 [r 이름]이 있는 섬으로(없으면 짓는 중인 섬 → 큐, 그래도 없으면 첫 섬이 '받는 곳 없음'으로 셈) · 소리 입력: 모은 입력 블록을 섬마다 복사.
 *  - 섬이 새로 생기면 새 엔진(wasm 인스턴스)을 만든다 — VM 7~20 ms라 블록 기한을 넘을 수 있어, 다시 짓는 섬이 다 줄어든(조용한) 블록 경계까지 미룸.
 *    섬이 없어지면 그 엔진은 PD_FADE 동안 줄이고 버림.
 * 평상시 process에는 할당이 없다(칸·닫힘은 섬을 만들 때 한 번 — tools/pd-islands.test.ts가 잼).
 */
// oxlint-disable no-explicit-any
import { PD_FADE, type pdKernel } from './pd-kernel.ts'
const BLOCK = 64, EVMAX = 256, XMAX = 6
type K = ReturnType<typeof pdKernel>

export function pdIslandKernel(pk: K) {
  let cur: any = null
  const collect = (k: number, f: number, id: number, p: number, v: number) => {
    const P = cur; if (P.cN >= EVMAX) return false
    const j = P.cN++; P.cK[j] = k; P.cF[j] = f; P.cId[j] = id; P.cP[j] = p; P.cV[j] = v; return true
  }
  /** 섬 커널이 부르는 미리 보기: 이 블록 창은 처음 부른 섬이 music-dsp에서 받아 두고, 섬마다 다시 보여 줌 */
  const replay = (from: number, to: number, visit: (k: number, f: number, id: number, p: number, v: number) => boolean) => {
    const P = cur
    if (P.cFrom !== from) { P.cFrom = from; P.cN = 0; if (P.tr && P.tr.ahead) P.tr.ahead(from, to, collect) }
    for (let j = 0; j < P.cN; j++) if (!visit(P.cK[j], P.cF[j], P.cId[j], P.cP[j], P.cV[j]) && P.dN < EVMAX) { const q = P.dN++; P.dJ[q] = j }
  }
  const live = (c: any) => c.want ?? c.building ?? c.patch
  const busy = (c: any) => c.want !== null || c.clearing || c.building !== null
  const ref = (P: any) => { for (const c of P.isl) if (c.eng && c.eng.ok && !c.trap) return c; return P.isl[0] }
  const childG = (g: any, patch: string) => ({ engine: 'pd', patch, ...(g.ins ? { ins: g.ins } : {}), ...(g.outs ? { outs: g.outs } : {}), ...(g.fx ? { fx: true } : {}), ...(g.rec ? { rec: g.rec } : {}) })
  function align(P: any, c: any) { const r = ref(P); if (!r || r === c) return; c.at = r.at; c.frames = r.frames; c.blk = r.blk; c.buf.fill(0) }
  function mirror(P: any) {
    const c = P.isl[0]
    P.nout = c.nout; P.ins = c.ins; P.fx = c.fx; P.rec = c.rec
    if (P.nin !== c.nin || !P.inb) { P.nin = c.nin; P.inb = new Float32Array(BLOCK * c.nin) }
  }
  function parent(g: any) {
    return { engine: 'pd', isl: [] as any[], old: [] as any[], pend: [] as string[], g, patch: g.patch, req: g.patch, nin: -1, nout: 2, ins: [], inb: null as Float32Array | null, fx: false, rec: null,
      sL: new Float32Array(BLOCK), sR: new Float32Array(BLOCK), sx: Array.from({ length: XMAX }, () => new Float32Array(BLOCK)), oL: new Float32Array(BLOCK), oR: new Float32Array(BLOCK),
      trc: { frame0: 0, ahead: undefined as any, x: null as Float32Array[] | null }, tr: null as any,
      cFrom: NaN, cN: 0, cK: new Float64Array(EVMAX), cF: new Float64Array(EVMAX), cId: new Float64Array(EVMAX), cP: new Float64Array(EVMAX), cV: new Float64Array(EVMAX), dN: 0, dJ: new Int32Array(EVMAX),
      dspSeen: [] as number[], dspLast: 0 }
  }
  function build(g: any, prev: any): any {
    const want: string[] | null = Array.isArray(g.islands) && g.islands.length > 1 ? g.islands : null
    if (!want) {
      if (!prev || !prev.isl) return pk.build(g, prev)
      const c0 = pk.build(g, prev.isl[0]) // 섬 → 트랙(원래 계획): 첫 섬 엔진이 트랙 글로 다시 짓고(줄이고 나눠서), 나머지는 줄여 버림
      if (prev.isl.length === 1 && !prev.old.length && !prev.pend.length) return c0
      for (let k = 1; k < prev.isl.length; k++) { prev.isl[k].rg = 1; prev.old.push(prev.isl[k]) }
      prev.isl = [c0]; prev.pend = []; prev.g = g; prev.patch = prev.req = g.patch; mirror(prev); return prev
    }
    const P = prev && prev.isl ? prev : parent(g)
    if (!prev) { P.isl = want.map((t) => pk.build(childG(g, t), null)); for (const c of P.isl) align(P, c); mirror(P); return P } // 처음: 섬마다 바로 다 지음(트랙 처음 짓기와 같은 때 · 같은 초기 상태)
    const olds: any[] = prev ? (prev.isl ? prev.isl.slice() : [prev]) : []
    const next: any[] = new Array(want.length).fill(null), rest: string[] = []
    // 글이 같은 섬은 그대로(바뀐 섬만 다시 지음)
    want.forEach((t, k) => { const j = olds.findIndex((c) => c && live(c) === t); if (j >= 0) { next[k] = pk.build(childG(g, t), olds[j]); olds[j] = null } })
    const free = olds.filter((c) => c)
    want.forEach((t, k) => { if (next[k]) return; const c = free.shift(); if (c) next[k] = pk.build(childG(g, t), c); else rest.push(t) })
    for (const c of free) { c.rg = 1; P.old.push(c) }
    P.isl = next.filter((c) => c); P.pend = rest; P.g = g; P.patch = P.req = g.patch
    if (!P.isl.length) P.isl.push(pk.build(childG(g, P.pend.shift()!), null))
    for (const c of P.isl) if (c !== P.isl[0]) align(P, c)
    mirror(P)
    return P
  }
  /** 미룬 새 섬 엔진: 다시 짓는 섬이 모두 조용해졌을 때(또는 다시 짓는 섬이 없을 때) 한 경계에 하나 */
  function grow(P: any) {
    for (const c of P.isl) if (busy(c) && c.gain > 0) return
    const t = P.pend.shift()!, c = pk.build(childG(P.g, ''), null)
    const d = pk.build(childG(P.g, t), c); align(P, d); P.isl.push(d)
  }
  function process(P: any, L: Float32Array, R: Float32Array, o: number, n: number, tr?: any) {
    if (!P.isl) { pk.process(P, L, R, o, n, tr); return }
    cur = P; P.tr = tr || null
    const x = tr && tr.x, nx = x ? Math.min(x.length, XMAX) : 0, grid = P.nin > 0 && !!tr, trc = P.trc
    let i = 0
    while (i < n) {
      const r = ref(P)
      let len = grid ? BLOCK - ((tr.frame0 + i) % BLOCK) : r.at >= BLOCK ? BLOCK : BLOCK - r.at
      if (len > n - i) len = n - i
      const edge = grid ? (tr.frame0 + i) % BLOCK === 0 : r.at >= BLOCK
      if (edge && P.pend.length) grow(P)
      P.cFrom = NaN
      for (let k = 0; k < P.isl.length; k++) {
        const c = P.isl[k]
        if (edge && P.nin > 0 && c.inb.length === P.inb.length) c.inb.set(P.inb)
        let ct: any
        if (tr) { trc.frame0 = tr.frame0 + i; trc.ahead = tr.ahead ? replay : undefined; trc.x = k === 0 ? x : x ? P.sx : null; ct = trc }
        P.dN = 0
        if (k === 0) pk.process(c, L, R, o + i, len, ct)
        else {
          pk.process(c, P.sL, P.sR, 0, len, ct)
          for (let j = 0; j < len; j++) { L[o + i + j]! += P.sL[j]!; R[o + i + j]! += P.sR[j]! }
          for (let q = 0; q < nx; q++) { const xs = x[q], s = P.sx[q]; for (let j = 0; j < len; j++) xs[o + i + j] += s[j] }
        }
        for (let q = 0; q < P.dN; q++) { const j = P.dJ[q]; if (P.cK[j] === 3) pk.noteOn(c, P.cId[j], P.cP[j], P.cV[j]); else pk.noteOff(c, P.cId[j]) } // 미리 못 받은 음: 블록 뒤(기존 늦음과 같은 때)
      }
      for (let k = P.old.length - 1; k >= 0; k--) { // 없어진 섬: 줄이며 더하고 다 줄면 버림
        const c = P.old[k]
        pk.process(c, P.oL, P.oR, 0, len, undefined)
        for (let j = 0; j < len; j++) { const gg = c.rg; L[o + i + j]! += P.oL[j]! * gg; R[o + i + j]! += P.oR[j]! * gg; c.rg = gg > 1 / PD_FADE ? gg - 1 / PD_FADE : 0 }
        if (c.rg <= 0) { for (let q = k; q < P.old.length - 1; q++) P.old[q] = P.old[q + 1]; P.old.length-- }
      }
      i += len
    }
    cur = null
  }
  function message(P: any, m: any): boolean {
    if (!P.isl) return pk.message(P, m)
    const name = m && typeof m.send === 'string' ? m.send : null
    if (name !== null) {
      for (let k = 0; k < P.isl.length; k++) { const c = P.isl[k]; if (c.eng && c.eng.ok && !busy(c) && c.eng.M && c.eng.M.hasRecv(name)) return pk.message(c, m) }
      for (const c of P.isl) if (busy(c)) return pk.message(c, m) // 짓는 중인 섬 — 다 지은 뒤 배달(기존 track 길과 같음)
    }
    return pk.message(P.isl[0], m)
  }
  function health(P: any) {
    if (!P.isl) return pk.health(P)
    const hs = P.isl.map((c: any) => pk.health(c)), n = P.isl.length + P.pend.length, h = { ...hs[0], ...(n > 1 ? { isl: n } : {}) } // 섬 → 트랙 바꾸는 중(엔진 하나 + 줄이는 것)은 섬 표시 안 함
    let last = P.dspLast
    hs.forEach((x: any, k: number) => { if (x.dspN !== P.dspSeen[k]) { P.dspSeen[k] = x.dspN; last = k } })
    P.dspLast = Math.min(last, hs.length - 1)
    for (const key of ['late', 'overflow', 'dspN', 'msgLate', 'msgEarly', 'msgNoRecv', 'msgBad', 'msgSymCap', 'msgNoEngine', 'msgDrop', 'evDrop', 'evSymOver', 'evSymCut', 'evCut']) h[key] = hs.reduce((a: number, x: any) => a + x[key], 0)
    h.building = hs.some((x: any) => x.building) || P.pend.length > 0
    h.stale = hs.some((x: any) => x.stale)
    h.note = hs.map((x: any) => x.note).find((s: string) => s) ?? ''
    h.dspMs = hs[P.dspLast].dspMs; h.dspWhat = hs[P.dspLast].dspWhat
    h.dspIsl = hs.map((x: any) => x.dspMs)
    return h
  }
  return {
    ...pk, build, process, message, health,
    noteOn: (P: any, id: number, p: number, v: number) => { if (!P.isl) { pk.noteOn(P, id, p, v); return } for (let k = 0; k < P.isl.length; k++) pk.noteOn(P.isl[k], id, p, v) },
    noteOff: (P: any, id: number) => { if (!P.isl) { pk.noteOff(P, id); return } for (let k = 0; k < P.isl.length; k++) pk.noteOff(P.isl[k], id) },
    stop: (P: any) => { if (!P.isl) { pk.stop(P); return } for (let k = 0; k < P.isl.length; k++) pk.stop(P.isl[k]) },
    active: (P: any) => pk.active(P.isl ? P.isl[0] : P),
    status: (P: any) => pk.status(P.isl ? P.isl[0] : P),
    outputs: (P: any) => { if (!P.isl) return pk.outputs(P); let o: Record<string, number> | null = null; for (const c of P.isl) { const v = pk.outputs(c); if (v) o = o ? Object.assign(o, v) : v } return o },
    events: (P: any) => { if (!P.isl) return pk.events(P); for (const c of P.isl) if (c.heard && c.heard.size) return pk.events(c); return pk.events(P.isl[0]) },
  }
}
