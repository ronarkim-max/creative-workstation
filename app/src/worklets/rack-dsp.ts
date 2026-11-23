/**
 * 음악 랙 실행기(MUSIC-RACK). **바깥을 가져오지 않는 함수 하나** — 소리 엔진(music-dsp.ts)이 받아 쓰고, 처리기(cw-music)는 이 함수 글을 그대로 싣는다.
 * 모듈 하나하나의 소리 계산은 worklets/rack/*.ts의 구현 함수(역시 바깥을 가져오지 않음)가 하고, 여기서는
 *   케이블 → 입력 신호 만들기(합산 · 감쇠 · 오프셋 · slew) · 버스(노트·클록) · 실행 순서 · 되먹임(한 구간 늦게) · 스코프 · 보이스 배정
 * 만 한다. 실행 순서·되먹임 표시는 작품에서 그래프를 만들 때(loop/music-graph.ts) 이미 정해서 온다 — 처리기 안에서 정렬하지 않음.
 *
 * 신호: 단자마다 채널 n개(폴리 — 보이스) × 왼·오. 모노 신호는 R = L로 채움. 한 입력에 들어온 케이블들은 채널마다 더함(채널 수 = 가장 많은 쪽 ·
 * 1채널 신호는 모든 채널에 더함). 전압 단위 그대로(오디오 ±5V 보통, 피치 1V/옥, 게이트 10V).
 * 실시간 안전: process 안에서 새 배열을 만들지 않는다(버퍼는 build에서). 구간 길이 n은 이벤트마다 쪼개진 길이(≤ 버퍼 길이).
 */
// oxlint-disable-next-line max-lines-per-function
export function rackKernel(SR: number, IMPLS: Record<string, (k: any) => (spec: any) => (io: any, n: number) => void>) {
  const MAXCH = 8, MAXN = 2048
  const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
  const blep = (t: number, dt: number) => { if (t < dt) { const x = t / dt; return x + x - x * x - 1 } if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1 } return 0 }
  const seeded = (s: number) => { let x = (s >>> 0) || 0x9e3779b9; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296 } }
  const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
  // 4차 B-spline PolyBLEP·BLAMP — 식·근거는 music-dsp.ts의 같은 이름(처리기에 글로 따로 실리므로 같은 식을 둠)
  const g4 = (x: number) => (x < 1 ? 0.5 - (2 * x) / 3 + (x * x * x) / 3 - (x * x * x * x) / 8 : ((2 - x) * (2 - x) * (2 - x) * (2 - x)) / 24)
  const h4 = (x: number) => { if (x < 1) { const x2 = x * x; return 7 / 30 - x / 2 + x2 / 3 - (x2 * x2) / 12 + (x2 * x2 * x) / 40 } const u = 2 - x; return (u * u * u * u * u) / 120 }
  const blep4 = (t: number, dt: number) => { let r = 0; const w = dt + dt; if (t < w) r -= 2 * g4(t / dt); if (t > 1 - w) r += 2 * g4((1 - t) / dt); return r }
  const blamp = (t: number, dt: number) => { let r = 0; const w = dt + dt; if (t < w) r += h4(t / dt); if (t > 1 - w) r += h4((1 - t) / dt); return r }
  const K = { SR, clamp, blep, blep4, blamp, seeded, hash, TAU: Math.PI * 2, MAXCH }
  const built: Record<string, (spec: any) => (io: any, n: number) => void> = {}
  for (const k of Object.keys(IMPLS)) built[k] = IMPLS[k]!(K)

  type Sig = { n: number; L: Float32Array[]; R: Float32Array[]; st: boolean }
  const sig = (): Sig => ({ n: 1, L: Array.from({ length: MAXCH }, () => new Float32Array(MAXN)), R: Array.from({ length: MAXCH }, () => new Float32Array(MAXN)), st: false })
  type Cab = { fm: number; fo: number; tm: number; ti: number; atten: number; offset: number; slew: number; shape: number; back: boolean; sl: Float64Array; id: string }
  type M = { id: string; type: string; bypass: boolean; p: number[]; base: number[]; maps: any[]; names: string[]; ins: Sig[]; outs: Sig[]; con: boolean[]; bus: number[]; cabIn: Cab[][]; run: ((io: any, n: number) => void) | null; io: any; sample: string; lastN: number }
  type Voice = { on: boolean; id: number; pitch: number; vel: number; gate: boolean; trig: boolean; age: number }
  type Rack = { hw: number; mods: M[]; order: number[]; cables: Cab[]; voices: Voice[]; outMod: number; probe: { m: number; side: number; port: number } | null; probeBuf: Float32Array; probeW: number; frame0: number }
  // 버스 번호: 1 pitch · 2 gate · 3 vel · 4 trig · 5 clock (music-graph와 같은 약속)

  function build(g: any, prev: Rack | null, sampleOf: (id: string) => any): Rack {
    const old = new Map<string, M>(); if (prev) for (const m of prev.mods) old.set(m.id, m)
    const oldCab = new Map<string, Cab>(); if (prev) for (const c of prev.cables) oldCab.set(c.id, c)
    const mods: M[] = g.mods.map((s: any) => {
      const o = old.get(s.id), same = !!o && o.type === s.type && o.ins.length === s.nin && o.outs.length === s.nout
      const m: M = {
        id: s.id, type: s.type, bypass: !!s.bypass, p: s.p.slice(), base: s.p.slice(), maps: [], names: s.names, ins: same ? o!.ins : Array.from({ length: s.nin }, sig), outs: same ? o!.outs : Array.from({ length: s.nout }, sig),
        con: s.con.slice(), bus: s.bus.slice(), cabIn: Array.from({ length: s.nin }, () => []), run: null, io: null, sample: s.sample || '', lastN: same ? o!.lastN : 0,
      }
      // 같은 모듈 ID·종류면 구현 상태(위상·엔벨로프·지연선)를 이어 씀 — 값만 바뀌어도 소리가 끊기지 않게
      if (same && o!.run) { m.run = o!.run; m.io = o!.io; m.io.p = m.p; m.io.ins = m.ins; m.io.outs = m.outs; m.io.con = m.con; m.io.outCon = s.outCon; m.io.members = s.members | 0; m.io.bypass = m.bypass; m.io.sample = sampleOf(m.sample) }
      else {
        const f = built[s.type]
        m.io = { p: m.p, ix: Object.fromEntries(s.names.map((nm: string, i: number) => [nm, i])), ins: m.ins, outs: m.outs, con: m.con, outCon: s.outCon, members: s.members | 0, stereoIn: s.stIn, stereoOut: s.stOut, inIx: s.inIx, outIx: s.outIx, bus: null, id: s.id, bypass: m.bypass, sample: sampleOf(m.sample), seed: hash(s.id) }
        m.run = f ? f(m.io) : null
      }
      return m
    })
    const cables: Cab[] = g.cables.map((c: any) => {
      const oc = oldCab.get(c.id)
      const cab: Cab = { id: c.id, fm: c.fm, fo: c.fo, tm: c.tm, ti: c.ti, atten: c.atten, offset: c.offset, slew: c.slew, shape: c.shape, back: !!c.back, sl: oc ? oc.sl : new Float64Array(MAXCH * 2) }
      mods[c.tm]!.cabIn[c.ti]!.push(cab)
      return cab
    })
    // qmap 가리킴: 대상 모듈이 돌기 직전에 기준값 + qmap 슬롯 값(막대 몫)을 씀 — 기준값(base)은 그대로 보관
    for (const e of (g.maps || [])) { const t = mods[e.tm]; if (t && mods[e.q]) t.maps.push({ q: mods[e.q], slot: e.slot, tp: e.tp, lo: e.lo, hi: e.hi, log: e.log, int: e.int }) }
    const voices = prev ? prev.voices : Array.from({ length: MAXCH }, () => ({ on: false, id: -1, pitch: 60, vel: 1, gate: false, trig: false, age: 0 }))
    const r: Rack = { hw: prev ? prev.hw : 0, mods, order: g.order.slice(), cables, voices, outMod: mods.findIndex((m) => m.type === 'out'), probe: prev ? prev.probe : null, probeBuf: prev ? prev.probeBuf : new Float32Array(1024), probeW: prev ? prev.probeW : 0, frame0: 0 }
    return r
  }

  function noteOn(r: Rack, id: number, pitch: number, vel: number) {
    let pick: Voice | null = null, best = -1
    for (const v of r.voices) if (!v.on) { pick = v; break }
    if (!pick) for (const v of r.voices) if (!v.gate && v.age > best) { pick = v; best = v.age }
    if (!pick) for (const v of r.voices) if (v.age > best) { pick = v; best = v.age }
    if (!pick) return
    for (const v of r.voices) v.age++
    const slot = r.voices.indexOf(pick); if (slot + 1 > r.hw) r.hw = slot + 1 // 버스 채널 수 = 지금까지 쓴 보이스 칸(모노 선율은 1채널 — 놀고 있는 칸까지 발진기를 돌리지 않음)
    pick.on = true; pick.id = id; pick.pitch = pitch; pick.vel = vel; pick.gate = true; pick.trig = true; pick.age = 0
  }
  function noteOff(r: Rack, id: number) { for (const v of r.voices) if (v.on && v.id === id && v.gate) { v.gate = false } }
  function stop(r: Rack) { for (const v of r.voices) { v.gate = false; v.on = false; v.trig = false } }
  const busCh = (r: Rack) => (r.hw > 0 ? r.hw : 1)

  // ------------------------------------------------------------ 입력 만들기
  function fillBus(dst: Sig, bus: number, r: Rack, n: number, tr: any) {
    if (bus === 5) { // 16분 클록(반 주기 게이트) — 트랜스포트 버스
      dst.n = 1; dst.st = false
      const L = dst.L[0]!
      for (let i = 0; i < n; i++) { const beat = tr.beat0 + i * tr.dBeat; L[i] = (beat * 4) - Math.floor(beat * 4) < 0.5 ? 10 : 0 }
      return
    }
    dst.n = busCh(r); dst.st = false
    for (let c = 0; c < dst.n; c++) {
      const v = r.voices[c]!, L = dst.L[c]!
      const val = bus === 1 ? (v.pitch - 60) / 12 : bus === 2 ? (v.gate ? 10 : 0) : bus === 3 ? v.vel * 10 : 0
      if (bus === 4) { for (let i = 0; i < n; i++) L[i] = 0; if (v.trig) L[0] = 10 } else for (let i = 0; i < n; i++) L[i] = val
    }
  }
  function gather(r: Rack, m: M, ii: number, n: number, tr: any) {
    const dst = m.ins[ii]!, cabs = m.cabIn[ii]!
    if (!cabs.length) {
      if (m.bus[ii]) { fillBus(dst, m.bus[ii]!, r, n, tr); return }
      dst.n = 1; dst.st = false; dst.L[0]!.fill(0, 0, n); return
    }
    let ch = 1, st = false
    for (const c of cabs) { const s = r.mods[c.fm]!.outs[c.fo]!; if (s.n > ch) ch = s.n; if (s.st) st = true }
    dst.n = ch; dst.st = st
    for (let k = 0; k < ch; k++) { dst.L[k]!.fill(0, 0, n); if (st) dst.R[k]!.fill(0, 0, n) }
    for (const c of cabs) {
      const src = r.mods[c.fm]!, s = src.outs[c.fo]!, sn = c.back ? Math.min(n, src.lastN) : n
      const a = c.atten, off = c.offset
      // slew: 1 = 약 1/3초(매뉴얼). 모양: 왼쪽(-) = 내림만 느리게 쪽으로, 오른쪽(+) = 오름 쪽으로
      const tau = c.slew > 0 ? c.slew * 0.333 * SR : 0
      const kUp = tau > 0 ? 1 - Math.exp(-1 / Math.max(1, tau * (1 + Math.max(0, c.shape) * 3) / (1 + Math.max(0, -c.shape) * 3))) : 1
      const kDn = tau > 0 ? 1 - Math.exp(-1 / Math.max(1, tau * (1 + Math.max(0, -c.shape) * 3) / (1 + Math.max(0, c.shape) * 3))) : 1
      for (let k = 0; k < ch; k++) {
        const sk = s.n === 1 ? 0 : k
        if (s.n > 1 && k >= s.n) continue
        const sl = s.L[sk]!, sr = s.st ? s.R[sk]! : sl, dl = dst.L[k]!, dr = dst.R[k]!
        let yl = c.sl[k * 2]!, yr = c.sl[k * 2 + 1]!
        for (let i = 0; i < n; i++) {
          const j = i < sn ? i : sn - 1
          let xl = j >= 0 ? sl[j]! * a + off : off, xr = j >= 0 ? sr[j]! * a + off : off
          if (tau > 0) { yl += (xl - yl) * (xl > yl ? kUp : kDn); yr += (xr - yr) * (xr > yr ? kUp : kDn); xl = yl; xr = yr }
          dl[i] = dl[i]! + xl; if (st) dr[i] = dr[i]! + xr
        }
        c.sl[k * 2] = yl; c.sl[k * 2 + 1] = yr
      }
    }
    if (!st) for (let k = 0; k < ch; k++) dst.R[k]!.set(dst.L[k]!.subarray(0, n))
  }

  function applyMaps(m: M) {
    for (let i = 0; i < m.p.length; i++) m.p[i] = m.base[i]!
    for (const e of m.maps) {
      const mo = e.q.io && e.q.io.mapOut; if (!mo) continue
      const add = mo[e.slot]; if (!(add === add) || add === 0) continue // NaN(꽂히지 않음)·0은 그대로
      const v = m.p[e.tp]!, lo = e.lo, hi = e.hi
      const u = e.log && lo > 0 ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo)
      const x = clamp(u + add, 0, 1)
      let y = e.log && lo > 0 ? lo * Math.pow(hi / lo, x) : lo + x * (hi - lo)
      if (e.int) y = Math.round(y)
      m.p[e.tp] = y
    }
  }
  /** 랙 한 구간: 트랙 L/R의 o..o+n에 씀(더함 아님 — 덮어씀) */
  function process(r: Rack, outL: Float32Array, outR: Float32Array, o: number, n: number, tr: any) {
    for (const mi of r.order) {
      const m = r.mods[mi]!
      for (let ii = 0; ii < m.ins.length; ii++) gather(r, m, ii, n, tr)
      if (m.maps.length) applyMaps(m)
      m.io.bus = tr; m.io.voices = r.voices; m.io.nv = busCh(r)
      if (m.run && !m.bypass) m.run(m.io, n)
      else { for (const s of m.outs) { s.n = 1; s.st = false; s.L[0]!.fill(0, 0, n); s.R[0]!.fill(0, 0, n) } if (m.run && m.bypass && m.ins.length && m.outs.length) { const a = m.ins[0]!, b = m.outs[0]!; b.n = a.n; b.st = a.st; for (let k = 0; k < a.n; k++) { b.L[k]!.set(a.L[k]!.subarray(0, n)); b.R[k]!.set(a.R[k]!.subarray(0, n)) } } }
      m.lastN = n
    }
    for (const v of r.voices) { v.trig = false; if (!v.gate && v.on) v.on = false }
    const om = r.outMod >= 0 ? r.mods[r.outMod]! : null
    if (!om || om.bypass) { for (let i = 0; i < n; i++) { outL[o + i] = 0; outR[o + i] = 0 } }
    else {
      const s = om.ins[0]!, lvl = om.p[0] ?? 1
      for (let i = 0; i < n; i++) { let l = 0, rr = 0; for (let k = 0; k < s.n; k++) { l += s.L[k]![i]!; rr += s.R[k]![i]! } outL[o + i] = (l / 5) * lvl; outR[o + i] = (rr / 5) * lvl }
    }
    if (r.probe) {
      const pm = r.mods[r.probe.m]; const s = pm ? (r.probe.side ? pm.outs[r.probe.port] : pm.ins[r.probe.port]) : null
      if (s) for (let i = 0; i < n; i++) { let v = 0; for (let k = 0; k < s.n; k++) v += s.L[k]![i]!; r.probeBuf[r.probeW] = v; r.probeW = (r.probeW + 1) % r.probeBuf.length }
    }
  }
  function refreshSample(r: Rack, id: string, smp: any) { for (const m of r.mods) if (m.sample === id && m.io) m.io.sample = smp }
  function setProbe(r: Rack, p: { m: number; side: number; port: number } | null) { r.probe = p; r.probeBuf.fill(0); r.probeW = 0 }
  function readProbe(r: Rack): number[] { const out: number[] = []; const b = r.probeBuf; for (let i = 0; i < b.length; i++) out.push(b[(r.probeW + i) % b.length]!); return out }
  function active(r: Rack) { let c = 0; for (const v of r.voices) if (v.on) c++; return c }
  function paramOf(r: Rack, id: string, name: string) { const m = r.mods.find((x) => x.id === id); const i = m ? m.names.indexOf(name) : -1; return m && i >= 0 ? m.p[i]! : NaN }
  return { build, refreshSample, noteOn, noteOff, stop, process, setProbe, readProbe, active, paramOf }
}
export type RackKernel = ReturnType<typeof rackKernel>
