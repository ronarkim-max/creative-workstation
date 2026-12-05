import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdEngine, pdKernel } from '../src/worklets/pd-kernel.ts'
import { pdOut } from '../src/loop/pd-out.ts'
import { mapValue } from '../src/loop/routes.ts'

// PD-OUT-01 · 진짜 Pd 엔진(pd-lite.wasm — 앱 처리기가 쓰는 같은 파일)을 Node WebAssembly로: [osc~ 1] → [snapshot~] → [s cw_out_lfo] 값이
// 커널 outputs()(= 처리기 보고 trackOut)로 실제로 나오는지 · 그 모양을 메인 스레드 장부가 그대로 받는지. 가짜 아님.
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as object
const SR = 48000
// 잡는 박자: [env~](DSP가 512표본마다 냄) → [t b] → [snapshot~] → [f] → [s cw_out_lfo].
// PD-SNAP-01(11-25 고침): [snapshot~]는 bang에 원소 하나짜리 list로 답함(Pd 0.56 다채널 snapshot~) → 예전에는 libpd listhook이 없어 [s cw_out_…]에 바로 이으면 값이 버려졌음.
// pd_engine.c pde_listhook이 수 하나짜리 list를 수로 받음(Pd pd_defaultlist와 같은 규칙) — 아래 둘째 시험이 바로 잇기·[f] 낀 모양 둘 다 확인
const PATCH = 'obj 10 10 osc~ 1;\nobj 10 40 snapshot~;\nobj 10 70 f;\nobj 10 100 s cw_out_lfo;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 4 0;\nconnect 4 0 5 0;\nconnect 5 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;'

describe('PD-OUT-01 진짜 Pd [s cw_out_lfo] → trackOut', () => {
  it('1 Hz 사인을 512표본마다 잡은 값이 나옴 · −1..1 · 1초 동안 움직임 · 장부가 받아 범위 바꾸기', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: PATCH }, null)
    expect(k.status(p)).toBe('ok')
    const L = new Float32Array(1024), R = new Float32Array(1024), seen: number[] = []
    for (let f = 0; f < SR; f += 1024) { k.process(p, L, R, 0, 1024); const o = k.outputs(p); if (o && typeof o.cw_out_lfo === 'number') seen.push(o.cw_out_lfo) }
    expect(seen.length).toBeGreaterThan(30) // 1024표본(21 ms)마다 한 번 읽음 → 거의 매번 새 값
    expect(Math.min(...seen)).toBeLessThan(-0.9); expect(Math.max(...seen)).toBeGreaterThan(0.9)
    for (const v of seen) expect(Math.abs(v)).toBeLessThanOrEqual(1 + 1e-6)
    pdOut.receive({ 'trk-real': { cw_out_lfo: seen.at(-1)! } })
    const got = pdOut.get('/pd/trk-real', 'cw_out_lfo')!.value
    expect(got).toBe(seen.at(-1))
    expect(mapValue({ inMin: -1, inMax: 1, outMin: 0, outMax: 3, round: false }, got)).toBeCloseTo((got + 1) * 1.5, 9)
    pdOut.clear()
  })
  it('PD-SNAP-01 [osc~ 1] → [snapshot~] → [s cw_out_lfo] 바로 잇기도 값이 옴(사이에 [f] 낀 모양도 그대로) · 여러 원소 list는 받지 않음', () => {
    const run = (patch: string) => {
      const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch }, null)
      const L = new Float32Array(1024), R = new Float32Array(1024), seen: number[] = []
      for (let f = 0; f < SR; f += 1024) { k.process(p, L, R, 0, 1024); const o = k.outputs(p); if (o && typeof o.cw_out_lfo === 'number') seen.push(o.cw_out_lfo) }
      return seen
    }
    const direct = run('obj 10 10 osc~ 1;\nobj 10 40 snapshot~;\nobj 10 70 s cw_out_lfo;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 3 0;\nconnect 3 0 4 0;\nconnect 4 0 1 0;\nconnect 1 0 2 0;')
    const viaF = run(PATCH)
    expect(direct.length).toBeGreaterThan(30)
    expect(Math.min(...direct)).toBeLessThan(-0.9); expect(Math.max(...direct)).toBeGreaterThan(0.9)
    expect(direct).toEqual(viaF) // 같은 Pd 계산 — [f]가 있든 없든 같은 값 열
    // 원소 둘인 list([pack 1 2] → [s])는 한 이름 한 값 장부에 넣지 않음(지어내지 않음) · 원소 하나 list([list 7])는 수
    const e = pdEngine(mod as never, SR)
    e.fudi('obj 10 10 r go;\nmsg 10 40 1 2;\nobj 10 70 s cw_out_two;\nmsg 120 40 list 7;\nobj 120 70 s cw_out_one;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 0 0 3 0;\nconnect 3 0 4 0;')
    e.listen('cw_out_two'); e.listen('cw_out_one'); e.send('go', 1)
    const o = e.take()
    expect(o.cw_out_one).toBe(7)
    expect(o.cw_out_two).toBeUndefined()
  })
  it('SEMPORT-05 Max에서 옮긴 패치(world-lfo.maxpat → maxpat2pd --fudi): [send cw_out_spread]도 들림 · 월드 시계 [r cw_play]로 metro가 돌고 0.5±0.4 · 재생 전에는 값 없음', () => {
    const { execFileSync } = require('node:child_process') as typeof import('node:child_process')
    const patch = execFileSync('python3', ['-I', resolve('../integrations/pd-port/maxpat2pd.py'), resolve('../integrations/pd-port/fixtures/world-lfo.maxpat'), '--fudi'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()
    expect(patch).toMatch(/send cw_out_spread;/)
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch }, null)
    expect(k.status(p)).toBe('ok')
    const L = new Float32Array(1024), R = new Float32Array(1024), seen: number[] = []
    k.process(p, L, R, 0, 1024); expect(k.outputs(p)).toBeNull() // 시계가 안 돌면 metro도 안 돎(지어내지 않음)
    for (let f = 0; f < 4 * SR; f += 1024) { k.message(p, { send: 'cw_play', v: 1 }); k.process(p, L, R, 0, 1024); const o = k.outputs(p); if (o && typeof o.cw_out_spread === 'number') seen.push(o.cw_out_spread) }
    expect(seen.length).toBeGreaterThan(80) // 40 ms마다 → 4초에 ≈100
    expect(Math.min(...seen)).toBeGreaterThan(0.1 - 1e-3); expect(Math.max(...seen)).toBeLessThan(0.9 + 1e-3)
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.7) // 0.25 Hz 한 바퀴 = 4초
  })
})

