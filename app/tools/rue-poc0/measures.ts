/**
 * RUE PoC-0 측정 일곱 가지(정본 PD_UNIFIED_ENGINE_PLAN_20261126.md §9 M1~M7) — 함수 모음. 실행: measure.ts(CLI) · 시험: rue-poc0.test.ts.
 * 모든 값은 이 프로세스(Node, AudioWorklet 아님)에서 잰 것. AudioWorklet 처리기 안과의 차이: 처리기에는 performance가 없고(제품은 Date),
 * 오디오 스레드 우선순위·GC 정지가 다르다 → [PC] 실측이 따로 필요(결과 문서에 [PC 대기]로 적음).
 */
import { loadavg } from 'node:os'
import type { PdEngine } from '../../src/worklets/pd-kernel.ts'
import { BUDGET_MS, TICK, SR, newPd, now, stat, r3, memBytes, voicesPatch, chainPatch, buildSliced, afterStatements, writeTable, tickL, firstNonZero, peaks, type Stat, type Patch } from './lib.ts'

const load = () => loadavg().map(r3)

// ================= M1 패치 크기별 DSP 정렬(__dsp 1) + 재빌드 비용 =================
export interface M1Row { shape: string; signalBoxes: number; connects: number; reps: number
  dspOnMs: Stat; buildTotalMs: Stat; buildSliceMaxMs: Stat; clearTotalMs: Stat; clearSliceMaxMs: Stat; addOneDspOnMs: Stat; tickMs: Stat; firstDspOnMs: number; overBudgetDspOn: number }
export function m1Size(shape: 'voices' | 'chain', boxes: number, reps: number): M1Row {
  const p: Patch = shape === 'voices' ? voicesPatch(boxes) : chainPatch(boxes)
  const e = newPd()
  const dsp: number[] = [], bt: number[] = [], bs: number[] = [], ct: number[] = [], cs: number[] = [], add: number[] = [], tick: number[] = []
  let first = NaN
  for (let r = 0; r < reps + 1; r++) { // r = 0은 데우기(첫 회 값만 따로 남김 — 메모리 자람 포함)
    e.fudi('__dsp 0;')
    const cslices: number[] = []; const c0 = now()
    for (;;) { const t0 = now(), more = e.clearSome(32); cslices.push(now() - t0); if (more <= 0) break }
    const cTot = now() - c0
    const sl = buildSliced(e, p.fudi, 16)
    const t0 = now(); e.fudi('__dsp 1;'); const d = now() - t0
    for (let k = 0; k < 40; k++) { const a = now(); e.render(TICK); tick.push(now() - a) }
    const a0 = now(); e.fudi(`obj 3000 3000 *~ 1;`); const ad = now() - a0 // DSP 켠 채 상자 하나(제품 작은 이어 붙이기 — Pd가 사슬 전체를 다시 짬)
    if (r === 0) { first = d; continue }
    dsp.push(d); bt.push(sl.reduce((x, y) => x + y, 0)); bs.push(Math.max(...sl)); ct.push(cTot); cs.push(Math.max(...cslices)); add.push(ad)
  }
  return { shape, signalBoxes: p.signalBoxes, connects: p.connects, reps, dspOnMs: stat(dsp), buildTotalMs: stat(bt), buildSliceMaxMs: stat(bs), clearTotalMs: stat(ct), clearSliceMaxMs: stat(cs),
    addOneDspOnMs: stat(add), tickMs: stat(tick), firstDspOnMs: first, overBudgetDspOn: dsp.filter((x) => x > BUDGET_MS).length }
}
export interface M1Result { budgetMs: number; rows: M1Row[]; fine: M1Row[]; crossP50: number | null; crossP95: number | null; loadStart: number[]; loadEnd: number[] }
/** 크기 훑기 + 예산을 넘는 곳 앞뒤를 촘촘히 */
export function m1(sizes: number[], reps: number, shapes: ('voices' | 'chain')[] = ['voices', 'chain'], fineSteps = 6): M1Result {
  const loadStart = load(), rows: M1Row[] = []
  for (const sh of shapes) for (const n of sizes) { rows.push(m1Size(sh, n, reps)); log(`M1 ${sh} ${n}: dsp1 p50 ${r3(rows.at(-1)!.dspOnMs.p50)} p95 ${r3(rows.at(-1)!.dspOnMs.p95)} max ${r3(rows.at(-1)!.dspOnMs.max)}`) }
  const v = rows.filter((x) => x.shape === 'voices')
  const fine: M1Row[] = []
  const hiIdx = v.findIndex((x) => x.dspOnMs.p95 > BUDGET_MS)
  if (hiIdx > 0 && fineSteps > 0) {
    const lo = v[hiIdx - 1]!.signalBoxes, hi = v[hiIdx]!.signalBoxes
    for (let k = 1; k <= fineSteps; k++) { const n = Math.round(lo + ((hi - lo) * k) / (fineSteps + 1)); fine.push(m1Size('voices', n, reps)); log(`M1 fine ${n}: p50 ${r3(fine.at(-1)!.dspOnMs.p50)} p95 ${r3(fine.at(-1)!.dspOnMs.p95)}`) }
  }
  const all = [...v, ...fine].sort((a, b) => a.signalBoxes - b.signalBoxes)
  const cross = (k: 'p50' | 'p95') => all.find((x) => x.dspOnMs[k] > BUDGET_MS)?.signalBoxes ?? null
  return { budgetMs: BUDGET_MS, rows, fine, crossP50: cross('p50'), crossP95: cross('p95'), loadStart, loadEnd: load() }
}

// ================= M2 섬 사이 앞방향·피드백 지연(임펄스) =================
const PASS = (name: string) => `obj 10 10 array define ${name} 64;\nobj 10 40 tabreceive~ ${name};\nobj 10 70 dac~;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n__dsp 1;`
function island(name: string) { const e = newPd(); if (e.fudi(PASS(name)) < 0) throw new Error('island'); return e }
export interface M2Result {
  /** 섬 하나 안 통과(표본) — 0이어야 하네스가 정상 */ intraPass: number
  /** A → Renat gain → B, 같은 64틱 안 위상 순서 */ forwardAB: number
  /** A → gain → B → gain → C */ forwardABC: number
  /** A → B → (gain) → A 고리, 64 틱마다 섞어 부름: 메아리 간격 */ loopTick64: number[]
  /** 같은 고리를 128(처리기 호출) 단위로 섬마다 두 틱씩 부를 때 */ loopQuantum128: number[]
  /** 참고: 섬 하나 안 delwrite~/delread~ 0 고리의 메아리 간격(Pd 자신 규칙) */ intraDelLoop: number[]
  impulseAt: number; gain: number
}
export function m2(impulseAt = 1000, frames = 4096, gain = 0.5): M2Result {
  const ticks = frames / TICK
  const impulse = (t: number) => { const x = new Float32Array(TICK); const k = impulseAt - t * TICK; if (k >= 0 && k < TICK) x[k] = 1; return x }
  // 섬 하나 통과
  const a0 = island('inA'), o0 = new Float32Array(frames)
  for (let t = 0; t < ticks; t++) { writeTable(a0, 'inA', impulse(t)); o0.set(tickL(a0), t * TICK) }
  // 앞방향 A → gain → B (→ gain → C)
  const A = island('inA'), B = island('inB'), C = island('inC'), oB = new Float32Array(frames), oC = new Float32Array(frames)
  for (let t = 0; t < ticks; t++) {
    writeTable(A, 'inA', impulse(t)); const a = tickL(A)
    const g = a.map((v) => v * gain); writeTable(B, 'inB', g); const b = tickL(B); oB.set(b, t * TICK)
    writeTable(C, 'inC', b.map((v) => v * gain)); oC.set(tickL(C), t * TICK)
  }
  // 고리: A 입력 = 임펄스 + gain × (B의 지난 출력) — 64틱 섞어 부르기
  const LA = island('inA'), LB = island('inB'), oL = new Float32Array(frames); let lastB: Float32Array = new Float32Array(TICK)
  for (let t = 0; t < ticks; t++) {
    const inA = impulse(t); for (let i = 0; i < TICK; i++) inA[i] = inA[i]! + gain * lastB[i]!
    writeTable(LA, 'inA', inA); const a = tickL(LA); oL.set(a, t * TICK)
    writeTable(LB, 'inB', a); lastB = tickL(LB)
  }
  // 같은 고리 128 단위: 섬 A 두 틱(B의 지난 128 사용) → 섬 B 두 틱
  const QA = island('inA'), QB = island('inB'), oQ = new Float32Array(frames); let lastB2: Float32Array = new Float32Array(TICK * 2)
  for (let q = 0; q < frames / (TICK * 2); q++) {
    const aOut = new Float32Array(TICK * 2)
    for (let h = 0; h < 2; h++) { const t = q * 2 + h, inA = impulse(t); for (let i = 0; i < TICK; i++) inA[i] = inA[i]! + gain * lastB2[h * TICK + i]!; writeTable(QA, 'inA', inA); aOut.set(tickL(QA), h * TICK) }
    oQ.set(aOut, q * TICK * 2)
    const bOut = new Float32Array(TICK * 2)
    for (let h = 0; h < 2; h++) { writeTable(QB, 'inB', aOut.subarray(h * TICK, h * TICK + TICK)); bOut.set(tickL(QB), h * TICK) }
    lastB2 = bOut
  }
  // 섬 하나 안 delwrite~/delread~ 0 고리(참고)
  const D = newPd()
  D.fudi(['obj 10 10 array define inA 64', 'obj 10 40 tabreceive~ inA', 'obj 10 70 +~', 'obj 10 100 dac~', 'obj 100 100 *~ 0.5', 'obj 100 130 delwrite~ fb 100', 'obj 200 40 delread~ fb 0',
    'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 2 0 4 0', 'connect 4 0 5 0', 'connect 6 0 2 1', '__dsp 1'].map((s) => `${s};`).join('\n'))
  const oD = new Float32Array(frames)
  for (let t = 0; t < ticks; t++) { writeTable(D, 'inA', impulse(t)); oD.set(tickL(D), t * TICK) }
  const gaps = (x: Float32Array) => { const p = peaks(x).slice(0, 5); return p.slice(1).map((v, i) => v - p[i]!) }
  return { intraPass: firstNonZero(o0) - impulseAt, forwardAB: firstNonZero(oB) - impulseAt, forwardABC: firstNonZero(oC) - impulseAt,
    loopTick64: gaps(oL), loopQuantum128: gaps(oQ), intraDelLoop: gaps(oD), impulseAt, gain }
}

// ================= M3 L1 다음 인스턴스 준비·교체(하네스 안 시제품) =================
export interface M3Run { quantumMs: number[]; phase: string[]; dspOnMs: number; readyQuanta: number; silentTicks: number; fadeMaxStep: number; steadyMaxStep: number; hardJump: number; overBudget: number }
export interface M3Row { mode: string; oldBoxes: number; newBoxes: number; reps: number
  steady: Stat; prep: Stat; dspQuantum: Stat; fade: Stat; retire: Stat; worst: Stat; overBudgetPerRun: Stat; readyMs: Stat; silentMs: Stat; fadeMaxStep: Stat; steadyMaxStep: Stat; hardJump: Stat; dspOnMs: Stat }
type Policy = 'fixed16' | 'budget'
/** 한 틱 동안 할 준비 일. 돌려줌: 끝났으면 true */
function prepWork(st: { e: PdEngine; t: string; pos: number; clearing: boolean; cslice: number }, policy: Policy): boolean {
  const T0 = now()
  for (;;) {
    if (st.clearing) {
      const t0 = now(), r = st.e.clearSome(st.cslice), d = now() - t0
      if (d > 0.5 && st.cslice > 1) st.cslice >>= 1; else if (d < 0.125 && st.cslice < 32) st.cslice <<= 1 // 제품 커널과 같은 규칙
      if (r <= 0) st.clearing = false
    } else {
      if (st.pos >= st.t.length) return true
      const end = afterStatements(st.t, st.pos, policy === 'fixed16' ? 16 : 4)
      if (st.e.fudiRange(st.t, st.pos, end) < 0) throw new Error('fudi refused')
      st.pos = end
      if (st.pos >= st.t.length) return true
    }
    if (policy === 'fixed16' || now() - T0 > 0.4) return false // budget: 틱마다 0.4 ms까지(호출 하나 = 두 틱 ≈ 0.8 ms)
  }
}
const maxStep = (x: number[], from: number, to: number) => { let m = 0; for (let i = Math.max(1, from); i < Math.min(x.length, to); i++) m = Math.max(m, Math.abs(x[i]! - x[i - 1]!)); return m }
/** L1: A가 소리 내는 동안 B(미리 만든 빈 인스턴스 — 섬마다 둘을 번갈아 씀[ASSUMPTION])에 틱마다 조금씩 짓고 → B __dsp 1 → fadeFrames 동안 직선 크로스페이드 → 바꿔 끼움 → 옛 A는 DSP 끄고 조금씩 지움 */
export function m3Run(oldBoxes: number, newBoxes: number, policy: Policy, fadeFrames = 256, steadyQ = 100): M3Run {
  const A = newPd(); A.fudi(voicesPatch(oldBoxes, 0).fudi); A.fudi('__dsp 1;')
  const B = newPd() // 준비 영역(빈 · DSP 꺼짐)
  const nt = voicesPatch(newBoxes, 7).fudi
  const q: number[] = [], ph: string[] = [], out: number[] = []
  let state = 'steady0', cur = A, nxt = B, g = 0, dspOn = NaN, readyQ = 0, silent = 0, hard = NaN, fadeStart = -1, fadeEnd = -1, qi = 0
  const st = { e: B, t: nt, pos: 0, clearing: false, cslice: 32 }
  const ret = { e: A, t: '', pos: 0, clearing: false, cslice: 32 }
  let retiring = false
  for (; ; qi++) {
    if (state === 'steady0' && qi >= steadyQ) state = 'prep'
    if (state === 'steady1' && !retiring && qi >= readyQ + steadyQ * 2) break
    const label = state === 'prep' ? 'prep' : state === 'fade' ? 'fade' : retiring ? 'retire' : 'steady'
    let lab = label
    const t0 = now()
    for (let h = 0; h < 2; h++) {
      if (state === 'prep') {
        if (prepWork(st, policy)) { const d0 = now(); nxt.fudi('__dsp 1;'); dspOn = now() - d0; state = 'fade'; g = 0; lab = 'dsp'; readyQ = qi }
      } else if (retiring) {
        if (prepWork(ret, policy)) retiring = false
      }
      const a = cur.render(TICK); let silentTick = true
      if (state === 'fade') {
        if (fadeStart < 0) fadeStart = out.length
        const b = nxt.render(TICK)
        if (Number.isNaN(hard)) hard = Math.abs(b[0]! - (out.at(-1) ?? 0))
        for (let i = 0; i < TICK; i++) { const y = a[i * 2]! * (1 - g) + b[i * 2]! * g; out.push(y); if (y !== 0) silentTick = false; g = Math.min(1, g + 1 / fadeFrames) }
        if (g >= 1) { fadeEnd = out.length; const o = cur; cur = nxt; nxt = o; state = 'steady1'; retiring = true; ret.e = o; ret.clearing = true; ret.pos = 0; o.fudi('__dsp 0;') }
      } else for (let i = 0; i < TICK; i++) { const y = a[i * 2]!; out.push(y); if (y !== 0) silentTick = false }
      if (silentTick) silent++
    }
    q.push(now() - t0); ph.push(lab)
  }
  const steadyMax = Math.max(maxStep(out, 0, fadeStart - 64), maxStep(out, fadeEnd + 64, out.length))
  return { quantumMs: q, phase: ph, dspOnMs: dspOn, readyQuanta: readyQ - steadyQ, silentTicks: silent, fadeMaxStep: maxStep(out, fadeStart - 1, fadeEnd + 1), steadyMaxStep: steadyMax, hardJump: hard, overBudget: q.filter((x) => x > BUDGET_MS).length }
}
/** 비교군: 지금 제품 길(같은 인스턴스 — 줄이기 128 → DSP 끔·지우기·16문장씩 짓기 → __dsp 1 → 키우기 128) */
export function m3SameRun(oldBoxes: number, newBoxes: number, steadyQ = 100): M3Run {
  const A = newPd(); A.fudi(voicesPatch(oldBoxes, 0).fudi); A.fudi('__dsp 1;')
  const nt = voicesPatch(newBoxes, 7).fudi
  const q: number[] = [], ph: string[] = [], out: number[] = []
  let state = 'steady0', gain = 1, dspOn = NaN, readyQ = 0, silent = 0, qi = 0, fadeStart = -1, fadeEnd = -1
  const st = { e: A, t: nt, pos: 0, clearing: true, cslice: 32 }
  for (; ; qi++) {
    if (state === 'steady0' && qi >= steadyQ) { state = 'down'; fadeStart = out.length }
    if (state === 'steady1' && qi >= readyQ + steadyQ * 2) break
    let lab = state === 'steady0' || state === 'steady1' ? 'steady' : state === 'build' ? 'prep' : 'fade'
    const t0 = now()
    for (let h = 0; h < 2; h++) {
      if (state === 'build' && gain <= 0) { if (prepWork(st, 'fixed16')) { const d0 = now(); A.fudi('__dsp 1;'); dspOn = now() - d0; state = 'up'; lab = 'dsp'; readyQ = qi } }
      const a = A.render(TICK); let silentTick = true
      for (let i = 0; i < TICK; i++) {
        const y = a[i * 2]! * gain; out.push(y); if (y !== 0) silentTick = false
        if (state === 'down') { gain = Math.max(0, gain - 1 / 128); if (gain <= 0) { state = 'build'; A.fudi('__dsp 0;') } } else if (state === 'up') { gain = Math.min(1, gain + 1 / 128); if (gain >= 1) { state = 'steady1'; fadeEnd = out.length } }
      }
      if (silentTick) silent++
    }
    q.push(now() - t0); ph.push(lab)
  }
  const steadyMax = Math.max(maxStep(out, 0, fadeStart - 64), maxStep(out, fadeEnd + 64, out.length))
  return { quantumMs: q, phase: ph, dspOnMs: dspOn, readyQuanta: readyQ - steadyQ, silentTicks: silent, fadeMaxStep: maxStep(out, fadeStart - 1, fadeEnd + 1), steadyMaxStep: steadyMax, hardJump: NaN, overBudget: q.filter((x) => x > BUDGET_MS).length }
}
export function m3Row(mode: 'L1-fixed16' | 'L1-budget' | 'same', oldBoxes: number, newBoxes: number, reps: number): M3Row {
  const runs: M3Run[] = []
  for (let r = 0; r < reps + 1; r++) { const x = mode === 'same' ? m3SameRun(oldBoxes, newBoxes) : m3Run(oldBoxes, newBoxes, mode === 'L1-fixed16' ? 'fixed16' : 'budget'); if (r > 0) runs.push(x) } // r 0 데우기
  const by = (p: string) => runs.flatMap((x) => x.quantumMs.filter((_, i) => x.phase[i] === p))
  const qms = (TICK * 2 * 1000) / SR
  return { mode, oldBoxes, newBoxes, reps, steady: stat(by('steady')), prep: stat(by('prep')), dspQuantum: stat(by('dsp')), fade: stat(by('fade')), retire: stat(by('retire')),
    worst: stat(runs.map((x) => Math.max(...x.quantumMs))), overBudgetPerRun: stat(runs.map((x) => x.overBudget)), readyMs: stat(runs.map((x) => x.readyQuanta * qms)),
    silentMs: stat(runs.map((x) => (x.silentTicks * TICK * 1000) / SR)), fadeMaxStep: stat(runs.map((x) => x.fadeMaxStep)), steadyMaxStep: stat(runs.map((x) => x.steadyMaxStep)),
    hardJump: stat(runs.map((x) => x.hardJump).filter((x) => !Number.isNaN(x))), dspOnMs: stat(runs.map((x) => x.dspOnMs)) }
}

// ================= M4 섬 개수별 CPU·메모리 =================
export interface M4Row { islands: number; boxesPerIsland: number; quanta: number; createMs: Stat; buildDspMs: Stat; quantumMs: Stat; overBudget: number; wasmBytes: number; rssDeltaMB: number }
export function m4Row(k: number, boxes: number, quanta: number): M4Row {
  const rss0 = process.memoryUsage().rss, cr: number[] = [], bd: number[] = [], isl: PdEngine[] = []
  const p = voicesPatch(boxes)
  for (let i = 0; i < k; i++) { const t0 = now(); const e = newPd(); cr.push(now() - t0); const t1 = now(); e.fudi(p.fudi); e.fudi('__dsp 1;'); bd.push(now() - t1); isl.push(e) }
  const qs: number[] = []
  for (let n = 0; n < quanta + 20; n++) { const t0 = now(); for (let h = 0; h < 2; h++) for (const e of isl) e.render(TICK); if (n >= 20) qs.push(now() - t0) }
  const wasm = isl.reduce((s, e) => s + memBytes(e), 0)
  return { islands: k, boxesPerIsland: p.signalBoxes, quanta, createMs: stat(cr), buildDspMs: stat(bd), quantumMs: stat(qs), overBudget: qs.filter((x) => x > BUDGET_MS).length, wasmBytes: wasm, rssDeltaMB: r3((process.memoryUsage().rss - rss0) / 2 ** 20) }
}

// ================= M5 혼합 그래프(섬 N + Renat 노드 M) =================
export interface M5Row { islands: number; renatNodes: number; quanta: number; quantumMs: Stat; overBudget: number }
/** 틱마다 위상 순서: 섬 i 입력 복사(대리 — 제품에 입력 길이 아직 없음: JS 배열 복사로 같은 크기 memcpy) → 섬 i 그리기 → Renat 노드(M/N개, 2차 IIR 스테레오) → 다음 섬 */
export function m5Row(n: number, m: number, quanta: number, boxes = 50): M5Row {
  const isl = Array.from({ length: n }, () => { const e = newPd(); e.fudi(voicesPatch(boxes).fudi); e.fudi('__dsp 1;'); return e })
  const per = Math.ceil(m / n), st = new Float64Array(m * 4), inb = new Float32Array(TICK * 2), buf = new Float32Array(TICK * 2), mix = new Float32Array(TICK * 2)
  const b0 = 0.2, b1 = 0.4, b2 = 0.2, a1 = -0.3, a2 = 0.1
  const qs: number[] = []
  for (let q = 0; q < quanta + 20; q++) {
    const t0 = now()
    for (let h = 0; h < 2; h++) {
      mix.fill(0)
      for (let i = 0; i < n; i++) {
        inb.set(buf) // 경계 복사(대리)
        const v = isl[i]!.render(TICK); buf.set(v)
        for (let j = i * per; j < Math.min(m, (i + 1) * per); j++) { // Renat 노드 하나 = 한 채널 2차 IIR × 2채널(직접형 I, 상태 미리 할당)
          for (let c = 0; c < 2; c++) { let x1 = st[j * 4 + c * 2]!, y1 = st[j * 4 + c * 2 + 1]!; let x2 = 0, y2 = 0
            for (let s = 0; s < TICK; s++) { const x = buf[s * 2 + c]!, y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; buf[s * 2 + c] = y }
            st[j * 4 + c * 2] = x1; st[j * 4 + c * 2 + 1] = y1 }
        }
        for (let s = 0; s < TICK * 2; s++) mix[s] = mix[s]! + buf[s]!
      }
    }
    if (q >= 20) qs.push(now() - t0)
  }
  return { islands: n, renatNodes: m, quanta, quantumMs: stat(qs), overBudget: qs.filter((x) => x > BUDGET_MS).length }
}

// ================= M7 실시간 vs 오프라인 일관성(같은 커널) =================
const M7_PATCH = ['obj 10 10 noise~', 'obj 10 40 *~ 0.05', 'obj 100 10 osc~ 440', 'obj 200 10 r go', 'obj 200 40 vline~', 'obj 100 70 *~', 'obj 300 10 phasor~ 3', 'obj 400 10 r lev', 'obj 400 40 sig~', 'obj 300 70 *~',
  'obj 300 100 lop~ 1200', 'obj 10 130 +~', 'obj 10 160 +~', 'obj 10 190 dac~',
  'connect 0 0 1 0', 'connect 2 0 5 0', 'connect 3 0 4 0', 'connect 4 0 5 1', 'connect 6 0 9 0', 'connect 7 0 8 0', 'connect 8 0 9 1', 'connect 9 0 10 0', 'connect 1 0 11 0', 'connect 5 0 11 1', 'connect 11 0 12 0', 'connect 10 0 12 1', 'connect 12 0 13 0', 'connect 12 0 13 1']
  .map((s) => `${s};`).join('\n')
type Ev = { at: number; name: string; n: number; a: number; b: number }
const M7_EVENTS: Ev[] = [{ at: 10000, name: 'go', n: 2, a: 1, b: 5 }, { at: 20017, name: 'lev', n: 1, a: 0.3, b: 0 }, { at: 30001, name: 'go', n: 2, a: 0, b: 50 }]
/** chunk 프레임씩 그리기. how: 'none' 메시지 없음 · 'at' 조각 처음에 표본 오프셋 예약(pde_at — 제품 FX-08 길) · 'boundary' 그 표본이 든 조각 처음에 바로(오프셋 없음 — 순진한 처리기 길) */
export function m7Render(chunk: number, frames: number, how: 'none' | 'at' | 'boundary'): Float32Array {
  const e = newPd(); e.fudi(M7_PATCH); e.fudi('__dsp 1;')
  const out = new Float32Array(frames * 2)
  for (let f = 0; f < frames; f += chunk) {
    if (how !== 'none') for (const ev of M7_EVENTS) if (ev.at >= f && ev.at < f + chunk) e.at(ev.name, ev.n, ev.a, ev.b, 0, how === 'at' ? ev.at - f : 0)
    out.set(e.render(chunk), f * 2)
  }
  return out
}
export interface M7Result { frames: number; chunks: number[]; noneEqual: boolean; atEqual: boolean
  /** 'at' 결과를 첫 조각 크기 결과와 비교: 처음 다른 표본(-1 같음) · 가장 큰 차이 · 다른 표본 수 */ atFirstDiff: number[]; atMaxAbsDiff: number[]; atDiffCount: number[]; boundaryDiffers: number[]; boundaryFirstDiff: number[]; freshInstanceEqual: boolean; vlineStartAt: number }
export function m7(frames = 4096 * 12, chunks = [64, 128, 4096]): M7Result {
  const eq = (a: Float32Array, b: Float32Array) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  const firstDiff = (a: Float32Array, b: Float32Array) => { for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return i >> 1; return -1 }
  const none = chunks.map((c) => m7Render(c, frames, 'none')), at = chunks.map((c) => m7Render(c, frames, 'at')), bd = chunks.map((c) => m7Render(c, frames, 'boundary'))
  // [vline~] 시작 표본: 'at' 결과와 'none' 결과가 처음 다른 표본
  const maxAbs = (a: Float32Array, b: Float32Array) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - b[i]!)); return m }
  const cnt = (a: Float32Array, b: Float32Array) => { let k = 0; for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) k++; return k }
  return { frames, chunks, noneEqual: none.every((x) => eq(x, none[0]!)), atEqual: at.every((x) => eq(x, at[0]!)),
    atFirstDiff: at.map((x) => firstDiff(x, at[0]!)), atMaxAbsDiff: at.map((x) => maxAbs(x, at[0]!)), atDiffCount: at.map((x) => cnt(x, at[0]!)),
    boundaryDiffers: bd.map((x) => (eq(x, at[0]!) ? 0 : 1)), boundaryFirstDiff: bd.map((x) => firstDiff(x, at[0]!)),
    freshInstanceEqual: eq(m7Render(128, frames, 'at'), at[1]!), vlineStartAt: firstDiff(at[0]!, none[0]!) }
}

let quiet = false
export const setQuiet = (q: boolean) => { quiet = q }
function log(s: string) { if (!quiet) process.stderr.write(s + '\n') }
