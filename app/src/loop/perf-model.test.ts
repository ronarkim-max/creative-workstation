import { expect } from 'vitest'
import { it } from 'vitest'
import { ParticleSim } from './particles.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { controlAt } from './control-graph.ts'
import { fmVoices } from './fm.ts'
import { plan } from './plan.ts'
// FX-15(SURVEY_E_R4 E-D5): 측정 시험은 정해진 바퀴 수(3×600 + 600, 300×3)를 다 돌아야 뜻이 있다 — vitest 기본 5초 한도는 일의 크기가 아니라 기계 빠르기에 걸려
// 부하 ≥10에서 시간 초과로 실패했다(오늘 부하 16~18: 28 s · 8 s). 판정(p95 < 8 ms · 지문)은 그대로, 시간 한도만 명시.
const MEASURE_TIMEOUT = 120_000
const pct = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(q * (s.length - 1))]! }
// CW-405 · CW-408: 결과 바퀴 한 번에 드는 CPU 비용(입자 단계 · 조절 그래프+소리 · 계획). 이 컨테이너 CPU 기준 기록 — 사용자 PC 값 아님. 상한은 넉넉하게(16.7ms 바퀴 안).
it('CW-405 바퀴 비용 모델: 입자 수별 단계 비용과 조절·소리 계산', () => {
  for (const n of [300, 1000, 2000]) {
    const s = new ParticleSim(n, 11), c: number[] = []
    for (let i = 0; i < 600; i++) { const a = performance.now(); s.step(1 / 60, { speed: 1, coupling: 0.1, noise: 0.5 }, 0.5); c.push(performance.now() - a) }
    console.info('[CW-405] ' + `sim n=${n} step p50 ${pct(c, .5).toFixed(3)} p95 ${pct(c, .95).toFixed(3)} max ${pct(c, 1).toFixed(3)}`); if (n === 300) expect(pct(c, .95)).toBeLessThan(8)
  }
  const p = simExampleProject(), c: number[] = [], d: number[] = []
  for (let i = 0; i < 600; i++) { const a = performance.now(); controlAt(p, SIM, 'force', i / 60); fmVoices(p, i / 60, () => 1, undefined, new Map([[SIM, .3]])); c.push(performance.now() - a); const b = performance.now(); plan(p); d.push(performance.now() - b) }
  console.info('[CW-405] ' + `control+fm p50 ${pct(c, .5).toFixed(3)} p95 ${pct(c, .95).toFixed(3)} · plan p95 ${pct(d, .95).toFixed(3)}`)
}, MEASURE_TIMEOUT)

// CW-408 무손실 확인: 최적화 전 코드와 비트까지 같은 상태(2026-11-07 옛 코드와 직접 비교해 같음을 확인한 뒤 값 고정). 바뀌면 시뮬레이션 뜻이 바뀐 것.
const fnv = (u: Uint8Array) => { let h = 0x811c9dc5; for (const b of u) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h.toString(16) }
it('CW-408 입자 최적화 전후 상태가 비트까지 같다(고정 지문)', () => {
  const out: string[] = []
  for (const n of [10, 300, 2000]) {
    const s = new ParticleSim(n, 3)
    for (let i = 0; i < 300; i++) s.step(1 / 60, { speed: 1.3, coupling: 0.2, noise: 0.4 }, (i % 17) / 8)
    out.push(fnv(new Uint8Array(s.a.buffer)) + fnv(new Uint8Array(s.x.buffer)) + fnv(new Uint8Array(s.y.buffer)))
  }
  expect(out).toEqual(FINGERPRINT)
}, MEASURE_TIMEOUT)
const FINGERPRINT = ['b5e789d51aa59f038e51eaa', '6545e25b7342835af25e4c73', '9bd71f2cba04f4f729c473bc']
