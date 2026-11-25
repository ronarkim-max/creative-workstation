import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdKernel } from '../src/worklets/pd-kernel.ts'
import { pdOut } from '../src/loop/pd-out.ts'
import { mapValue } from '../src/loop/routes.ts'

// PD-OUT-01 · 진짜 Pd 엔진(pd-lite.wasm — 앱 처리기가 쓰는 같은 파일)을 Node WebAssembly로: [osc~ 1] → [snapshot~] → [s cw_out_lfo] 값이
// 커널 outputs()(= 처리기 보고 trackOut)로 실제로 나오는지 · 그 모양을 메인 스레드 장부가 그대로 받는지. 가짜 아님.
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as object
const SR = 48000
// 잡는 박자: [env~](DSP가 512표본마다 냄) → [t b] → [snapshot~] → [f] → [s cw_out_lfo].
// 주의(실측 11-25): [snapshot~]를 [s cw_out_…]에 **바로** 이으면 trackOut에 값이 오지 않음([print]에는 찍힘) — 사이에 [f]를 두면 옴. 원인은 C 쪽(pd_engine.c floathook ↔ libpd) 미확인 · 아래 둘째 시험이 지금 모습을 적어 둠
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
  it('실측 기록: [snapshot~] → [s cw_out_…] 바로 잇기는 값이 안 옴(사이에 [f]면 옴) — 바뀌면 이 시험이 알려 줌', () => {
    const run = (patch: string) => {
      const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch }, null)
      const L = new Float32Array(1024), R = new Float32Array(1024); let n = 0
      for (let i = 0; i < 10; i++) { k.process(p, L, R, 0, 1024); if (k.outputs(p)) n++ }
      return n
    }
    expect(run('obj 10 10 osc~ 1;\nobj 10 40 snapshot~;\nobj 10 70 s cw_out_lfo;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 3 0;\nconnect 3 0 4 0;\nconnect 4 0 1 0;\nconnect 1 0 2 0;')).toBe(0)
    expect(run(PATCH)).toBeGreaterThan(5)
  })
})
