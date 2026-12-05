/**
 * RUE P1-io 검토 1차 D4 회귀: 재생 중 입출력 설정이 바뀔 때 무음 — 등급 실제 엔진(music-dsp + 진짜 libpd wasm, Node).
 * 고치기 전: 입력 수 1 → 2에서 이어지는 입력([adc~ 1])이 64표본 0(새 입력 칸을 0으로 잡음 — 검토 재현 /tmp/p1io-review/zz-review-trans.ts).
 * 고친 뒤: 겹치는 채널을 옮겨 0표본 · 출력 수 2 → 4(입력 없는 예전 길)도 0 · 입력 0 → 1(지금 블록이 64 격자)도 0 · 처리기 블록 96에서도.
 * 입력 1 → 0은 THRU가 조용해지는 것이 맞음(입력이 없어짐) — 그 뜻도 확인.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { musicDsp } from '../src/worklets/music-dsp.ts'
import { masterDsp } from '../src/worklets/master-dsp.ts'
import { driveDsp } from '../src/worklets/drive-dsp.ts'
import { pdKernel, withPd } from '../src/worklets/pd-kernel.ts'
import { engineGraph } from '../src/loop/music-graph.ts'
import { song, type T } from './pd-io-fixture.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as object
const SRC = 'obj 10 10 sig~ 0.5;\nobj 10 40 dac~ 1 2 3;\nconnect 0 0 1 0;\nconnect 0 0 1 1;\nconnect 0 0 1 2;\n'
const THRU1 = 'obj 10 10 adc~ 1 2;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 0 0 1 1;\n' // [adc~ 1]만 소리로
const SIG = 'obj 10 10 sig~ 0.25;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 0 0 1 1;\n'
/** a로 40블록 → b로 바꾸고 40블록. 바꾼 자리 앞 256 ~ 뒤 1024표본 안 0인 표본 수 · 바꾼 뒤 200표본 값 */
function gap(a: T[], b: T[], block = 128) {
  const e = musicDsp(48000, 0, (r: number) => withPd({}, pdKernel(r, () => mod as never)), masterDsp, driveDsp)
  e.graph(engineGraph(song(a))); e.prepare(block)
  const L = new Float32Array(block), R = new Float32Array(block), out: number[] = []; let f = 0
  const go = (n: number) => { for (let i = 0; i < n; i++) { e.process(L, R, block, f); f += block; for (let j = 0; j < block; j++) out.push(L[j]!) } }
  go(40); const at = out.length; e.graph(engineGraph(song(b))); go(40)
  let z = 0; for (let i = at - 256; i < at + 1024; i++) if (Math.abs(out[i]!) < 1e-9) z++
  return { zeros: z, before: out[at - 1]!, after: out[at + 200]! }
}
const src: T = { id: 'src', pd: { patch: SRC, outs: 3 }, gain: -60 }
const dst = (ins: { track: string; ch: number }[], patch = THRU1): T => ({ id: 'dst', pd: { patch, ...(ins.length ? { ins } : {}) } })

it('입력 수 1 → 2: 이어지는 [adc~ 1]에 무음 0표본(고치기 전 64)', () => {
  expect(gap([src, dst([{ track: 'src', ch: 0 }])], [src, dst([{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }])])).toMatchObject({ zeros: 0, after: 0.5 })
})
it('입력 수 1 → 2, 처리기 블록 96: 0표본', () => {
  expect(gap([src, dst([{ track: 'src', ch: 0 }])], [src, dst([{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }])], 96)).toMatchObject({ zeros: 0, after: 0.5 })
})
it('원천만 바꿈(같은 수) · 입력 0 → 1(블록 128·96) · 출력 2 → 4(입력 없는 예전 길): 0표본', () => {
  expect(gap([src, dst([{ track: 'src', ch: 0 }])], [src, dst([{ track: 'src', ch: 1 }])]).zeros).toBe(0)
  for (const b of [128, 96]) expect(gap([src, dst([], SIG)], [src, dst([{ track: 'src', ch: 0 }], SIG)], b)).toMatchObject({ zeros: 0, after: 0.25 })
  expect(gap([{ id: 's', pd: { patch: SIG } }], [{ id: 's', pd: { patch: SIG, outs: 4 } }])).toMatchObject({ zeros: 0, after: 0.25 })
})
it('입력 1 → 0: THRU는 조용해짐(입력이 없어짐 — 맞는 뜻)', () => {
  const r = gap([src, dst([{ track: 'src', ch: 0 }])], [src, dst([])])
  expect(r.before).toBe(0.5); expect(r.after).toBe(0)
})
