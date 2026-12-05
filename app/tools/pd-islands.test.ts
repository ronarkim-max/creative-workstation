/**
 * RUE P3 · D2 적용 — 실제 엔진(진짜 libpd wasm · Node)으로: D2-T02(출력 표본·메시지 순서 같음) · T03(입출력 지연 같음) · T04(다르면 적용 안 함)
 * · 바뀐 섬만 다시 지음 · 섬 ↔ 트랙 전환 · 메시지가 그 [r]의 섬으로 · 소리 스레드 평상시 할당(따로 프로세스 — tools/pd-islands-alloc.ts).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { pdKernel } from '../src/worklets/pd-kernel.ts'
import { pdIslandKernel } from '../src/worklets/pd-islands.ts'
import { interleaves, verifyIslands } from '../src/loop/pd-island-verify.ts'
import { PD_WASM_SHA256 } from '../src/model/pd-island-plan.ts'
import { withSource, type PdStore } from '../src/model/pd-defs.ts'
import type { MusicPd } from '../src/model/music-pd.ts'
import { ISL } from './pd-islands-alloc.ts'

const WASM = resolve('src/worklets/pd/pd-lite.wasm')
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(WASM)) as never
// oxlint-disable-next-line no-explicit-any
type Any = any
const TWO = 'obj 10 10 osc~ 220;\nobj 10 40 *~ 0.3;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nobj 99 10 phasor~ 3;\nobj 99 40 dac~;\nconnect 3 0 4 0;'
const NOTES = 'obj 20 20 r cw_note;\nobj 20 50 unpack f f f;\nobj 20 80 mtof;\nobj 20 110 osc~;\nobj 20 140 dac~;\nconnect 0 0 1 0;\nconnect 1 1 2 0;\nconnect 2 0 3 0;\nconnect 3 0 4 0;\nobj 300 10 r foo;\nobj 300 40 print foo;\nconnect 5 0 6 0;\nobj 400 10 r bar;\nobj 400 40 t b b;\nobj 400 70 print bar1;\nobj 450 70 print bar2;\nconnect 7 0 8 0;\nconnect 8 0 9 0;\nconnect 8 1 10 0;'
const FILE = '#N canvas 0 50 450 300 12;\n#X obj 10 10 loadbang;\n#X obj 10 40 print lb;\n#X connect 0 0 1 0;\n#N canvas 0 0 200 200 sub 0;\n#X obj 10 10 osc~ 110;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n#X restore 100 100 pd sub;\n#X obj 200 10 osc~ 330;\n#X obj 200 40 dac~;\n#X connect 3 0 4 0;\n'
const file = (s: string) => (withSource({ patch: '' }, s) as { ok: true; store: PdStore }).store as MusicPd

describe('엔진 판', () => {
  it('계획의 엔진 판 = 지금 pd-lite.wasm sha256(바뀌면 이 값과 PD_ISLAND_KERNEL_V를 같이 — 옛 계획은 다시 검증)', () => {
    expect(createHash('sha256').update(readFileSync(WASM)).digest('hex')).toBe(PD_WASM_SHA256)
  })
})

describe('D2-T02·T03 같은 초기 상태·입력으로 차등 렌더 — 비트까지 같음', () => {
  it('독립 두 덩어리 · 음([r cw_note] 미리 보기·늦게 보내기) · 메시지 인쇄 순서 · .pd 정본(하위 패치·[loadbang])', () => {
    for (const pd of [{ patch: TWO }, { patch: NOTES }, file(FILE)] as MusicPd[]) {
      const r = verifyIslands(pd, 't', mod)
      expect(r.ok, r.ok ? '' : r.why).toBe(true)
      if (r.ok) { expect(r.plan.islands.length).toBeGreaterThanOrEqual(2); expect(r.plan.texts!.length).toBe(r.plan.islands.length) }
    }
    const n = verifyIslands({ patch: NOTES }, 't', mod) as Extract<ReturnType<typeof verifyIslands>, { ok: true }>
    expect(n.plan.check!.lines).toBe(6) // foo 0.5 · foo 1 · bar2·bar1 두 번 — [t b b] 차례까지 비교
    const f = verifyIslands(file(FILE), 't', mod) as Extract<ReturnType<typeof verifyIslands>, { ok: true }>
    expect(f.plan.check!.lines).toBe(1) // 짓는 동안 [loadbang] → print
  })
  it('소리 입력([adc~]) · 4채널 출력 — 입력이 있는 섬도 지연 정확히 64(입출력 지연 증가 0)', () => {
    const pd: MusicPd = { patch: ISL, outs: 4, ins: [{ track: 'x', ch: 0 }, { track: 'x', ch: 1 }] }
    const r = verifyIslands(pd, 't', mod)
    expect(r.ok, r.ok ? '' : r.why).toBe(true)
    if (!r.ok) return
    expect(r.plan.check).toMatchObject({ channels: 4, audioIn: true })
    // 따로: 충격 하나 → 트랙·섬 둘 다 64표본 뒤
    const first = (islands: string[] | undefined) => {
      const pi = pdIslandKernel(pdKernel(48000, () => mod), { eager: true }), p: Any = pi.build({ engine: 'pd', patch: ISL, outs: 4, ins: [{ t: -1, c: 0 }, { t: -1, c: 1 }], ...(islands ? { islands } : {}) }, null)
      const L = new Float32Array(256), R = new Float32Array(256), x = [new Float32Array(256), new Float32Array(256)]
      const tr: Any = { frame0: 0, x }
      for (let f = 0; f < 256; f += 64) { tr.frame0 = f; pi.process(p, L.subarray(f, f + 64), R.subarray(f, f + 64), 0, 64, { frame0: f, x: x.map((c) => c.subarray(f, f + 64)) }); if (f === 0) p.inb[0] = 1; else p.inb.fill(0) }
      return x[1]!.findIndex((v) => v !== 0) // [dac~ 4] ← [adc~ 1]만
    }
    expect(first(undefined)).toBe(64); expect(first(r.plan.texts)).toBe(64)
  })
})

describe('증분 검증의 전제(사용자 12-03 21:52): 섬마다 따로 그려 더한 것 = 섬 커널(실제 실행 길)', () => {
  it('비트까지 같음 — 소리 입력·4채널 · 음', () => {
    const r = verifyIslands({ patch: ISL, outs: 4, ins: [{ track: 'x', ch: 0 }, { track: 'x', ch: 1 }] }, 't', mod)
    if (!r.ok) throw new Error(r.why)
    const g = { engine: 'pd', patch: ISL, outs: 4, ins: [{ t: -1, c: 0 }, { t: -1, c: 1 }] }
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { eager: true }), P: Any = pi.build({ ...g, islands: r.plan.texts }, null)
    const alone = r.plan.texts!.map((t) => { const k = pdKernel(48000, () => mod); return { k, p: k.build({ ...g, patch: t }, null) as Any } })
    const F = 64 * 80, A = [new Float32Array(F), new Float32Array(F)], Bs = [new Float32Array(F), new Float32Array(F)], tmp = [new Float32Array(64), new Float32Array(64)]
    const xA = [new Float32Array(64), new Float32Array(64)], xB = [new Float32Array(64), new Float32Array(64)]
    for (let f = 0; f < F; f += 64) {
      pi.process(P, A[0]!.subarray(f, f + 64), A[1]!.subarray(f, f + 64), 0, 64, { frame0: f, x: xA })
      alone.forEach(({ k, p }, j) => { const L = j ? tmp[0]! : Bs[0]!.subarray(f, f + 64), R = j ? tmp[1]! : Bs[1]!.subarray(f, f + 64); k.process(p, L, R, 0, 64, { frame0: f, x: j ? [new Float32Array(64), new Float32Array(64)] : xB }); if (j) for (let i = 0; i < 64; i++) { Bs[0]![f + i]! += tmp[0]![i]!; Bs[1]![f + i]! += tmp[1]![i]! } })
      for (let i = 0; i < 64; i++) { const v = Math.sin(f + i) * 0.3; P.inb[(i % 64) * 2] = v; P.inb[(i % 64) * 2 + 1] = -v; for (const { p } of alone) if (p.nin) { p.inb[(i % 64) * 2] = v; p.inb[(i % 64) * 2 + 1] = -v } }
    }
    expect(Buffer.from(A[0]!.buffer).equals(Buffer.from(Bs[0]!.buffer))).toBe(true)
    expect(Buffer.from(A[1]!.buffer).equals(Buffer.from(Bs[1]!.buffer))).toBe(true)
  })
})

describe('D2-T04 다르거나 판정 불가면 적용 안 함(원래 계획)', () => {
  it('[noise~] 두 섬 — 정적 분석이 묶음(검토 3a) · 그래도 억지로 나누면 렌더가 출력 차이를 잡아 거절(T04 마지막 그물)', () => {
    const pd = { patch: 'obj 10 10 noise~;\nobj 10 40 dac~;\nconnect 0 0 1 0;\nobj 99 10 noise~;\nobj 99 40 dac~;\nconnect 2 0 3 0;' }
    expect(verifyIslands(pd, 't', mod)).toMatchObject({ ok: false, why: expect.stringContaining('나눌 수 없음') })
    const r = verifyIslands(pd, 't', mod, [['0', '1'], ['2', '3']])
    expect(r.ok).toBe(false); expect(!r.ok && r.why).toMatch(/출력 표본이 달라요.*적용 안 함/)
  })
  it('나눌 수 없는 패치 · 엔진 없음 → 거절', () => {
    expect(verifyIslands({ patch: 'obj 0 0 osc~;\nobj 0 30 dac~;\nconnect 0 0 1 0;' }, 't', mod)).toMatchObject({ ok: false, why: expect.stringContaining('나눌 수 없음') })
    expect(verifyIslands({ patch: TWO }, 't', null)).toMatchObject({ ok: false })
  })
  it('인쇄 섞기 판정: 섬 안 차례는 지키고 섬 사이 섞기는 허락 · 개수 다르면 거짓', () => {
    expect(interleaves(['a', 'z', 'b'], [['a', 'b'], ['z']])).toBe(true)
    expect(interleaves(['b', 'a'], [['a', 'b']])).toBe(false)
    expect(interleaves(['x', 'z', 'x', 'y'], [['x', 'y'], ['x', 'z']])).toBe(true) // 욕심 고르기로는 틀리는 꼴
    expect(interleaves(['a'], [['a'], ['a']])).toBe(false)
  })
})

describe('섬 실행(소리 스레드 커널)', () => {
  const texts = (pd: MusicPd) => { const r = verifyIslands(pd, 't', mod); if (!r.ok) throw new Error(r.why); return r.plan.texts! }
  const run = (pi: Any, p: Any, blocks: number) => { const L = new Float32Array(64), R = new Float32Array(64); let peak = 0; for (let b = 0; b < blocks; b++) { pi.process(p, L, R, 0, 64); for (const v of L) peak = Math.max(peak, Math.abs(v)) } return peak }
  it('바뀐 섬만 다시 지음 — 다른 섬 엔진·DSP 정렬 횟수 그대로 · 소리 안 줄임', () => {
    const a = texts({ patch: TWO }), b = texts({ patch: TWO.replace('phasor~ 3', 'phasor~ 5') })
    const changed = a.findIndex((t, i) => t !== b[i]), kept = 1 - changed
    expect(changed).toBeGreaterThanOrEqual(0)
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { eager: true }), p: Any = pi.build({ engine: 'pd', patch: TWO, islands: a }, null)
    run(pi, p, 10)
    const keep = p.isl[kept], keepDsp = keep.dspN, chDsp = p.isl[changed].dspN
    pi.build({ engine: 'pd', patch: 'x', islands: b }, p)
    expect(p.isl[kept]).toBe(keep); expect(keep.want).toBeNull()
    let minGain = 1
    for (let k = 0; k < 40; k++) { run(pi, p, 1); minGain = Math.min(minGain, keep.gain) }
    expect(minGain).toBe(1); expect(keep.dspN).toBe(keepDsp) // 안 바뀐 섬: 줄이지도 다시 정렬하지도 않음
    expect(p.isl[changed].dspN).toBe(chDsp + 1); expect(p.isl[changed].patch).toBe(b[changed]); expect(pi.health(p).building).toBe(false)
  })
  it('트랙 → 섬: 트랙 소리는 그대로 두고 섬 엔진을 준비(부름 하나에 걸음 하나) → 다 지으면 겹쳐 바꿈 → 트랙으로 되돌림 · 줄인 엔진은 다시 씀', () => {
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { SR: 48000, mod: () => mod, playing: () => false }), t0: Any = pi.build({ engine: 'pd', patch: TWO }, null)
    expect(run(pi, t0, 4)).toBeGreaterThan(0)
    const isl = texts({ patch: TWO }), p: Any = pi.build({ engine: 'pd', patch: TWO, islands: isl }, t0)
    expect(p.isl).toEqual([t0]); expect(t0.want).toBeNull(); expect(p.prep.texts).toEqual(isl) // 트랙은 다시 짓지 않음(소리 그대로)
    let blocks = 0, silent = 0
    const L = new Float32Array(128), R = new Float32Array(128)
    while (p.prep && blocks < 400) { pi.process(p, L, R, 0, 128); blocks++; if (Math.max(...L.map(Math.abs)) < 0.01) silent++ }
    expect(p.prep).toBeNull(); expect(silent).toBe(0) // 준비하는 동안 소리가 끊기지 않음(값 기준)
    expect(pi.health(p)).toMatchObject({ isl: 2, prepSteps: 4 }) // 엔진 둘 × 두 걸음
    run(pi, p, 10)
    expect(p.old.length).toBe(0); expect(p.spare).toEqual([t0]) // 트랙 엔진은 줄인 뒤 남겨 둠
    const q: Any = pi.build({ engine: 'pd', patch: TWO }, p)
    expect(q).toBe(p); expect(q.isl.length).toBe(1); expect(q.old.length).toBe(1)
    run(pi, q, 60)
    expect(q.old.length).toBe(0); expect(q.isl[0].patch).toBe(TWO)
    expect(pi.build({ engine: 'pd', patch: TWO }, q)).toBe(q.isl[0]) // 엔진 하나로 풀림(원래 track 길)
  })
  it('정지 중 새 섬 준비(1 → 4 섬): 처리기 부름 한 번의 시간을 잼 — 준비 걸음이 든 부름 · 아닌 부름(오프라인 Node 값 · 실제 장치 아님)', () => {
    const one = 'obj 10 10 osc~ 220;\nobj 10 40 *~ 0.1;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n'
    const four = [0, 1, 2, 3].map((g) => one.replace('osc~ 220', `osc~ ${220 + g * 50}`).replace(/obj (\d+)/g, (_m, x) => `obj ${Number(x) + g * 100}`))
    const join = four.map((t, g) => t.replace(/connect (\d+) (\d+) (\d+) (\d+)/g, (_m, a, b, c, d) => `connect ${+a + g * 3} ${b} ${+c + g * 3} ${d}`)).join('')
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { SR: 48000, mod: () => mod, playing: () => false })
    const t: Any = pi.build({ engine: 'pd', patch: join }, null), L = new Float32Array(128), R = new Float32Array(128)
    for (let b = 0; b < 50; b++) pi.process(t, L, R, 0, 128)
    const r = verifyIslands({ patch: join }, 't', mod)
    expect(r.ok, r.ok ? '' : r.why).toBe(true)
    if (!r.ok) return
    const p: Any = pi.build({ engine: 'pd', patch: join, islands: r.plan.texts }, t)
    const withStep: number[] = [], plain: number[] = []
    let silent = 0
    for (let b = 0; b < 600; b++) {
      const before = p.prepSteps, t0 = performance.now(); pi.process(p, L, R, 0, 128); const ms = performance.now() - t0
      ;(p.prepSteps > before ? withStep : plain).push(ms)
      if (Math.max(...L.map(Math.abs)) < 0.01) silent++
    }
    expect(p.prep).toBeNull(); expect(p.isl.length).toBe(4); expect(silent).toBe(0)
    const mx = (a: number[]) => Math.max(...a)
    console.log('PD_ISLANDS_PREP_CALL_MS', JSON.stringify({ budgetMs: 2.667, stepCalls: withStep.length, steps: withStep.map((x) => +x.toFixed(2)), otherMax: +mx(plain).toFixed(3), over: withStep.filter((x) => x > 2.667).length + plain.filter((x) => x > 2.667).length }))
    expect(withStep.length).toBe(8) // 엔진 넷 × 두 걸음 — 한 부름에 하나씩
  })
  it('재생 중 새 섬 필요(사용자 "정지 중에만"): 준비 걸음 0번 · 엔진 안 만듦 · 지금 계획(트랙) 그대로 · 정지하면 이어서 바꿈 — 부름 시간은 따로 프로세스(Node 오프라인 값)', () => {
    const run2 = () => { const r = spawnSync(process.execPath, [resolve('tools/pd-islands-playing.ts')], { encoding: 'utf8', timeout: 120000, env: { PATH: process.env.PATH, HOME: process.env.HOME } }); expect(r.status, r.stderr).toBe(0); return JSON.parse(/@@PLAY (.*)/.exec(r.stdout)![1]!) as Record<string, number & boolean & { islands: number; prep: boolean }> }
    const x = run2()
    console.log('PD_ISLANDS_PLAYING', JSON.stringify(x))
    expect([x.prepSteps, x.kids, x.sameTrack, x.wait]).toEqual([0, 0, true, true])
    expect(x.afterStop).toEqual({ islands: 2, prep: false })
    expect(x.p99Ms).toBeLessThan(0.267) // 99%가 기한의 10% 밑
    expect(x.over).toBeLessThanOrEqual(1) // 4000번 중 한 번 남짓의 튐은 JIT·OS(같은 프로세스 비교군 baseMaxMs에도 나타남 — 보고에 그대로)
  }, 130_000)
  it('짓는 중인 섬에 온 바로 메시지는 이름마다 마지막 값 하나를 두었다가 다 지은 뒤 배달(검토 2차 C)', () => {
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { eager: true }), a = texts({ patch: NOTES })
    const p: Any = pi.build({ engine: 'pd', patch: NOTES, islands: a }, null)
    run(pi, p, 2)
    const j = p.isl.findIndex((c: Any) => c.patch.includes('print foo'))
    const b = a.map((t, i) => (i === j ? t.replace('print foo', 'print foo2') : t)) // foo 섬만 다시 지음
    pi.build({ engine: 'pd', patch: 'x', islands: b }, p)
    expect(p.isl[j].want).not.toBeNull()
    for (const v of [1, 2, 3]) expect(pi.message(p, { send: 'foo', atoms: [v] })).toBe(true)
    expect(p.holdN).toBe(1)
    for (const c of p.isl) c.eng.log()
    run(pi, p, 60)
    expect(p.holdN).toBe(0)
    expect(p.isl.map((c: Any) => c.eng.log()).join('')).toBe('foo2: 3\n') // 마지막 값만 · 다 지은 뒤
    expect(pi.health(p).msgNoRecv).toBe(0)
  })
  it('검토 3차 1: 짓는 중 둔 값 → 다 지은 직후 새 값이 와도 차례대로(옛 값이 새 값을 덮지 않음) · 33번째 이름이 와도 도착 차례 유지', () => {
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { eager: true }), a = texts({ patch: NOTES })
    const p: Any = pi.build({ engine: 'pd', patch: NOTES, islands: a }, null)
    run(pi, p, 2)
    const j = p.isl.findIndex((c: Any) => c.patch.includes('print foo'))
    pi.build({ engine: 'pd', patch: 'x', islands: a.map((t, i) => (i === j ? t.replace('print foo', 'print foo2') : t)) }, p)
    pi.message(p, { send: 'foo', atoms: [1] })
    for (let b = 0; b < 60 && (p.isl[j].want !== null || p.isl[j].building !== null || p.isl[j].clearing); b++) run(pi, p, 1) // 다 지을 때까지(둔 값은 아직 — 다음 부름 처음에 나감)
    for (const c of p.isl) c.eng.log()
    pi.message(p, { send: 'foo', atoms: [5] }) // 다 지은 직후 · 다음 부름 전
    run(pi, p, 2)
    expect(p.isl.map((c: Any) => c.eng.log()).join('')).toBe('foo2: 1\nfoo2: 5\n')
    // 33번째 이름: 칸이 차면 둔 것을 차례대로 짓는 섬의 시각 큐로(잃지 않음) — 차례 그대로
    const b2 = a.map((t, i) => (i === j ? t.replace('print foo', 'print foo3') : t))
    pi.build({ engine: 'pd', patch: 'y', islands: b2 }, p)
    for (let n = 0; n < 33; n++) pi.message(p, { send: n === 32 ? 'foo' : `zz${n}`, atoms: [n] })
    pi.message(p, { send: 'foo', atoms: [99] })
    for (const c of p.isl) c.eng.log()
    run(pi, p, 80)
    expect(p.isl.map((c: Any) => c.eng.log()).join('')).toBe('foo3: 99\n') // foo는 마지막 값(99) 하나 · zz…는 받는 곳 없음(셈)
    expect(p.holdN).toBe(0)
  })
  it('검토 4차 a: 칸이 차서 내보낼 때 짓는 섬이 둘이면 그 [r]가 글에 있는 섬의 큐로(잃지 않음)', () => {
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { eager: true }), a = texts({ patch: NOTES })
    const p: Any = pi.build({ engine: 'pd', patch: NOTES, islands: a }, null)
    run(pi, p, 2)
    const jf = p.isl.findIndex((c: Any) => c.patch.includes('print foo')), jb = p.isl.findIndex((c: Any) => c.patch.includes('print bar1'))
    pi.build({ engine: 'pd', patch: 'z', islands: a.map((t, i) => (i === jf ? t.replace('print foo', 'print foo4') : i === jb ? t.replace('print bar1', 'print bar9') : t)) }, p)
    pi.message(p, { send: 'foo', atoms: [7] })
    for (let n = 0; n < 32; n++) pi.message(p, { send: `zz${n}`, atoms: [n] }) // 칸이 참 → foo는 [r foo]가 글에 있는 섬 큐로
    for (const c of p.isl) c.eng.log()
    run(pi, p, 80)
    const logs = p.isl.map((c: Any) => c.eng.log())
    expect(logs[jf]).toMatch(/foo4?: 7/) // 그 [r foo]의 섬 큐로 감(바꿔 끼우기 전 줄이는 동안이면 앞 그래프가 받음 — 기존 트랙 다시 짓기와 같은 규칙)
    expect(logs[jb]).not.toMatch(/foo/)
  })
  it('메시지는 그 [r 이름]이 있는 섬으로(받는 곳 없음으로 세지 않음)', () => {
    const pi = pdIslandKernel(pdKernel(48000, () => mod), { eager: true }), p: Any = pi.build({ engine: 'pd', patch: NOTES, islands: texts({ patch: NOTES }) }, null)
    run(pi, p, 2)
    for (const c of p.isl) c.eng.log()
    expect(pi.message(p, { send: 'foo', atoms: [2] })).toBe(true)
    expect(p.isl.map((c: Any) => c.eng.log()).join('')).toContain('foo: 2')
    expect(pi.health(p).msgNoRecv).toBe(0)
  })
  it('소리 스레드 평상시 할당: 섬 셋(입력·4채널) − 원래 계획 ≤ 64 KB / 30000블록 · Pd wasm 할당 0 · 칸 다시 잡기 0', () => {
    const r = spawnSync(process.execPath, ['--single-threaded', resolve('tools/pd-islands-alloc.ts')], { encoding: 'utf8', timeout: 300000, env: { PATH: process.env.PATH, HOME: process.env.HOME } })
    expect(r.status, r.stderr).toBe(0)
    const x = JSON.parse(/@@ALLOC (.*)/.exec(r.stdout)![1]!) as Record<'track' | 'islands', { bytes: number; pd: number; sound: boolean; grows: number; engines: number }>
    console.log('PD_ISLANDS_ALLOC', JSON.stringify(x), 'islands−track', x.islands.bytes - x.track.bytes)
    expect(x.track.sound && x.islands.sound).toBe(true); expect(x.islands.engines).toBe(x.track.engines + 3) // 섬 셋 + 준비 전 트랙 엔진(남겨 둔 것)
    expect([x.track.pd, x.islands.pd, x.track.grows, x.islands.grows]).toEqual([0, 0, 0, 0])
    expect(x.islands.bytes - x.track.bytes).toBeLessThanOrEqual(64 * 1024)
  }, 320_000)
})
